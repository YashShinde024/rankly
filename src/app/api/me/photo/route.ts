import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import {
  getAdminDb,
  isProductionDeployment,
} from "@/lib/firebase/admin";
import {
  getUserPhotoSnapshot,
  getUserPhotoPath,
  recordCleanupTask,
  setUserPhoto,
  restoreUserPhotoSnapshot,
  FirestoreUnavailableError,
} from "@/lib/firebase/firestore-repo";
import { MAX_PHOTO_BYTES, MAX_PHOTO_BYTES_MB, detectImage } from "@/lib/api/image-validate";
import { enforceActionRateLimit, requireVerifiedEmailUser } from "@/lib/account/guard";

export const dynamic = "force-dynamic";

/**
 * POST /api/me/photo — upload an optional profile photo.
 * DELETE /api/me/photo — remove it (photoURL cleared, blob deleted).
 *
 * SECURITY (Phase 3 Step 2):
 *   - Identity comes exclusively from the verified Firebase ID token; a user
 *     can only ever write to users/{their-own-uid}. Guarded by
 *     requireActiveUser — deactivated/deleting accounts cannot upload.
 *   - The client's declared MIME type is NEVER trusted: bytes are sniffed via
 *     magic numbers (JPEG/PNG/WebP only — SVG and everything else rejected),
 *     dimensions are parsed from headers, hard size caps are enforced BEFORE
 *     storage.
 *   - Only the resulting URL is persisted in Firestore (never the binary).
 *   - REPLACEMENT SAFETY: the NEW blob is uploaded and its metadata written +
 *     verified BEFORE the old blob is deleted. If the upload fails the old
 *     photo remains; if the Firestore write fails the new blob is cleaned up.
 *
 * Storage: Vercel Blob under avatars/{uid}/… as private objects. Rankly
 * serves each server-owned object through /api/profile-photo/[uid], so the
 * browser never receives a provider URL or Blob credential. Without Blob
 * configured the endpoint answers 503 rather than storing binaries in
 * Firestore.
 */

function jsonError(status: number, error: string, message: string) {
  return NextResponse.json({ success: false, error, message }, { status });
}

function profilePhotoUrl(uid: string): string {
  // The Blob store is private. Serve its validated, server-owned object via
  // Rankly instead of persisting a provider URL that the browser cannot read.
  return `/api/profile-photo/${encodeURIComponent(uid)}?v=${randomBytes(8).toString("hex")}`;
}

export async function POST(req: NextRequest) {
  const requestId = randomBytes(8).toString("hex");
  console.log(`[photo] requestId=${requestId} stage=PHOTO_REQUEST_RECEIVED status=ok`);
  const auth = await requireVerifiedEmailUser(req);
  if ("res" in auth) return auth.res;
  const uid = auth.ctx.uid;
  console.log(`[photo] requestId=${requestId} stage=AUTH_VERIFIED status=ok`);

  // Uploads can allocate up to 10MB, invoke Blob storage, and replace server
  // metadata. Bound them per verified UID before parsing multipart bytes.
  const limited = await enforceActionRateLimit("photo-upload", uid, 12, 60 * 60 * 1000);
  if (limited) return limited;

  const db = getAdminDb();
  if (isProductionDeployment() && !db) {
    console.error("[photo] stage=CONFIG production deployment without Firestore configuration");
    return jsonError(503, "FIRESTORE_NOT_CONFIGURED", "Rankly's profile storage isn't configured on this deployment.");
  }
  if (!db) {
    console.error("[photo] stage=CONFIG Firestore unavailable locally");
    return jsonError(503, "FIRESTORE_UNAVAILABLE", "Rankly's profile storage isn't available right now.");
  }

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
  if (!blobToken) {
    console.error("[photo] stage=STORAGE status=unavailable code=PHOTO_STORAGE_UNAVAILABLE provider=vercel-blob");
    return jsonError(
      503,
      "PHOTO_STORAGE_UNAVAILABLE",
      "PHOTO STORAGE UNAVAILABLE"
    );
  }

  // Parse multipart body with a strict size ceiling.
  let form: FormData;
  try {
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (declared > MAX_PHOTO_BYTES + 64 * 1024) {
      console.error("[photo] stage=REQUEST_PARSE status=error code=PHOTO_TOO_LARGE declaredSize=" + declared);
      return jsonError(413, "PHOTO_TOO_LARGE", `Photos must be ${MAX_PHOTO_BYTES_MB} or smaller.`);
    }
    form = await req.formData();
    console.log(`[photo] requestId=${requestId} stage=MULTIPART_PARSED status=ok`);
  } catch {
    console.error("[photo] stage=REQUEST_PARSE status=error code=INVALID_REQUEST");
    return jsonError(400, "INVALID_REQUEST", "Send the photo as multipart form data under a 'photo' field.");
  }

  const file = form.get("photo");
  if (!(file instanceof File)) {
    console.error("[photo] stage=VALIDATE status=error code=MISSING_PHOTO");
    return jsonError(400, "MISSING_PHOTO", "Attach an image in the 'photo' field.");
  }
  if (file.size === 0) {
    console.error(`[photo] requestId=${requestId} stage=IMAGE_VALIDATED status=error code=INVALID_IMAGE size=0`);
    return jsonError(400, "INVALID_IMAGE", "Choose a non-empty JPEG, PNG, or WebP image.");
  }
  if (file.size > MAX_PHOTO_BYTES) {
    console.error("[photo] stage=VALIDATE status=error code=PHOTO_TOO_LARGE size=" + file.size);
    return jsonError(413, "PHOTO_TOO_LARGE", `Photos must be ${MAX_PHOTO_BYTES_MB} or smaller.`);
  }

  // Magic-byte validation — client MIME is ignored entirely.
  let buffer: Buffer;
  try {
    buffer = Buffer.from(await file.arrayBuffer());
  } catch {
    console.error("[photo] stage=VALIDATE status=error code=INVALID_PHOTO");
    return jsonError(400, "INVALID_PHOTO", "Couldn't read that file. Try a different image.");
  }
  const detected = detectImage(buffer);
  if (!detected) {
    console.error("[photo] requestId=" + requestId + " stage=IMAGE_VALIDATED status=error code=INVALID_IMAGE size=" + buffer.length);
    return jsonError(
      400,
      "INVALID_IMAGE",
      `Use a JPEG, PNG or WebP image up to ${MAX_PHOTO_BYTES_MB}. SVGs and other formats aren't supported.`
    );
  }

  console.log(`[photo] requestId=${requestId} stage=IMAGE_VALIDATED status=ok mime=${detected.mime} size=${buffer.length} dims=${detected.width}x${detected.height}`);

  try {
    // Remember the full previous pointer FIRST (never delete yet). It is
    // needed to undo a failed metadata verification safely.
    const previousPhoto = await getUserPhotoSnapshot(uid);
    const previousPath = previousPhoto.path;

    const { put, del } = await import("@vercel/blob");

    // 1. Upload the NEW blob under the user's own prefix.
    const path = `avatars/${uid}/${Date.now()}-${randomBytes(8).toString("hex")}.${detected.ext}`;
    let savedPhotoUrl: string;
    let blobPathname: string;

    try {
      console.log(`[photo] requestId=${requestId} stage=BLOB_UPLOAD_STARTED status=ok`);
      const blob = await put(path, buffer, {
        access: "private",
        contentType: detected.mime,
        token: blobToken,
        addRandomSuffix: false,
      });
      // Persist the provider-returned canonical pathname, never a value from
      // the browser. It must still remain inside this user's server prefix.
      blobPathname = blob.pathname;
      if (!blobPathname.startsWith(`avatars/${uid}/`)) {
        await del(blobPathname, { token: blobToken }).catch(() => {});
        console.error("[photo] stage=BLOB_PUT status=error code=PHOTO_STORAGE_PATH_INVALID");
        return jsonError(502, "PHOTO_STORAGE_PATH_INVALID", "Couldn't save your photo right now. Please try again.");
      }
      savedPhotoUrl = profilePhotoUrl(uid);
      console.log(`[photo] requestId=${requestId} stage=BLOB_UPLOAD_COMPLETED status=ok`);
    } catch (putErr) {
      console.error("[photo] stage=BLOB_PUT status=error code=PHOTO_BLOB_UPLOAD_FAILED:", putErr instanceof Error ? putErr.message : putErr);
      return NextResponse.json(
        { success: false, error: "PHOTO_BLOB_UPLOAD_FAILED", message: "Couldn't save your photo right now. Please try again." },
        { status: 502 }
      );
    }

    // 2. Write new photo metadata.
    try {
      console.log(`[photo] requestId=${requestId} stage=FIRESTORE_WRITE_STARTED status=ok`);
      await setUserPhoto(uid, { url: savedPhotoUrl, path: blobPathname });
      console.log(`[photo] requestId=${requestId} stage=FIRESTORE_WRITE_COMPLETED status=ok`);
    } catch (dbErr) {
      if (dbErr instanceof FirestoreUnavailableError) throw dbErr;
      // Firestore rejected the profile update AFTER the blob upload — clean
      // up the new blob so no orphan is left behind.
      console.error("[photo] stage=FIRESTORE_WRITE status=error code=PHOTO_PROFILE_WRITE_FAILED:", dbErr instanceof Error ? dbErr.message : dbErr);
      await del(blobPathname, { token: blobToken }).catch((cleanupErr) =>
        console.error("[photo] stage=CLEANUP_NEW_BLOB failed:", cleanupErr instanceof Error ? cleanupErr.message : cleanupErr)
      );
      return NextResponse.json(
        { success: false, error: "PHOTO_SAVE_FAILED", message: "Couldn't save your photo right now. Please try again." },
        { status: 503 }
      );
    }

    // 3. Read-back verify BEFORE touching the old object.
    let readBackOk = false;
    try {
      console.log(`[photo] requestId=${requestId} stage=READBACK_STARTED status=ok`);
      const saved = await getAdminDb()!.collection("users").doc(uid).get();
      readBackOk = saved.data()?.photoURL === savedPhotoUrl && saved.data()?.photoPath === blobPathname;
      console.log(`[photo] requestId=${requestId} stage=READBACK_COMPLETED status=${readBackOk ? "ok" : "mismatch"}`);
    } catch (readErr) {
      console.error("[photo] stage=READ_BACK status=error code=PHOTO_PROFILE_READBACK_FAILED:", readErr instanceof Error ? readErr.message : readErr);
    }
    if (!readBackOk) {
      // Do not remove a blob while Firestore may still point at it. Restore
      // the old pointer first, then clean up the new object.
      try {
        await restoreUserPhotoSnapshot(uid, previousPhoto);
        console.error("[photo] stage=ROLLBACK_METADATA status=ok code=PHOTO_PROFILE_READBACK_FAILED");
      } catch (rollbackErr) {
        console.error("[photo] stage=ROLLBACK_METADATA status=error code=PHOTO_PROFILE_ROLLBACK_FAILED:", rollbackErr instanceof Error ? rollbackErr.message : rollbackErr);
        return jsonError(503, "PHOTO_READBACK_FAILED", "We couldn't confirm your photo. Please retry.");
      }
      await del(blobPathname, { token: blobToken }).catch(async (cleanupErr) => {
        console.error("[photo] stage=CLEANUP_NEW_BLOB status=error:", cleanupErr instanceof Error ? cleanupErr.message : cleanupErr);
        await recordCleanupTask(uid, {
          type: "photo-blob",
          blobPath: blobPathname,
          detail: "new blob cleanup failed after profile read-back rollback",
        }).catch(() => {});
      });
      return NextResponse.json(
        { success: false, error: "PHOTO_READBACK_FAILED", message: "We couldn't save your photo. Your previous photo is still intact." },
        { status: 503 }
      );
    }

    // 4. ONLY NOW delete the old blob (best-effort; failures logged for the
    // recoverable cleanup pass but never block the completed replacement).
    if (previousPath && previousPath !== "inline" && previousPath !== blobPathname) {
      await del(previousPath, { token: blobToken }).catch(async (delErr) => {
        console.error("[photo] stage=BLOB_DELETE_OLD status=warn code=PHOTO_BLOB_ORPHANED:", delErr instanceof Error ? delErr.message : delErr);
        await recordCleanupTask(uid, {
          type: "photo-blob",
          blobPath: previousPath,
          detail: "old blob cleanup failed after verified replacement",
        }).catch(() => {});
      });
    }

    return NextResponse.json({ success: true, photoURL: savedPhotoUrl }, { status: 200 });
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) {
      return jsonError(503, "FIRESTORE_UNAVAILABLE", "Rankly's profile storage isn't available right now.");
    }
    console.error("[photo] upload failed (unexpected):", err instanceof Error ? err.message : err);
    return jsonError(503, "PHOTO_UPLOAD_FAILED", "Couldn't save your photo right now. Please try again.");
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireVerifiedEmailUser(req);
  if ("res" in auth) return auth.res;
  const uid = auth.ctx.uid;

  try {
    const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
    const previousPath = await getUserPhotoPath(uid);
    if (previousPath && previousPath !== "inline" && !blobToken) {
      return jsonError(503, "PHOTO_STORAGE_NOT_CONFIGURED", "Photo storage isn't configured, so your existing photo can't be removed yet.");
    }
    let blobCleanupPending = false;
    if (previousPath && previousPath !== "inline" && blobToken) {
      const { del } = await import("@vercel/blob");
      try {
        await del(previousPath, { token: blobToken });
      } catch (err) {
        // The profile pointer can still be safely cleared, but retain a
        // server-only reconciliation task for the orphaned object.
        blobCleanupPending = true;
        await recordCleanupTask(uid, {
          type: "photo-blob",
          blobPath: previousPath,
          detail: err instanceof Error ? err.message : "blob deletion failed",
        });
      }
    }
    await setUserPhoto(uid, null);
    const saved = await getAdminDb()!.collection("users").doc(uid).get();
    const data = saved.data() ?? {};
    if (typeof data.photoURL === "string" || typeof data.photoPath === "string") {
      return jsonError(500, "PHOTO_REMOVE_READBACK_FAILED", "Your photo removal could not be confirmed. Please try again.");
    }
    return NextResponse.json({ success: true, blobCleanupPending }, { status: 200 });
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) {
      return jsonError(503, "FIRESTORE_UNAVAILABLE", "Rankly's profile storage isn't available right now.");
    }
    console.error("[DELETE /api/me/photo] Failed:", err);
    return jsonError(500, "PHOTO_REMOVE_FAILED", "Couldn't remove your photo right now. Please try again.");
  }
}
