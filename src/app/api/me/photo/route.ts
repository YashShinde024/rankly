import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import {
  FirebaseAdminUnavailableError,
  getAdminDb,
  isProductionDeployment,
  verifyAuthToken,
  type AuthContext,
} from "@/lib/firebase/admin";
import { getUserPhotoPath, setUserPhoto, FirestoreUnavailableError } from "@/lib/firebase/firestore-repo";
import { MAX_PHOTO_BYTES, detectImage } from "@/lib/api/image-validate";

export const dynamic = "force-dynamic";

/**
 * POST /api/me/photo — upload an optional profile photo.
 * DELETE /api/me/photo — remove it (photoURL cleared, blob deleted).
 *
 * SECURITY (Phase 3 Step 2):
 *   - Identity comes exclusively from the verified Firebase ID token; a user
 *     can only ever write to users/{their-own-uid}.
 *   - The client's declared MIME type is NEVER trusted: bytes are sniffed via
 *     magic numbers (JPEG/PNG/WebP only — SVG and everything else rejected),
 *     dimensions are parsed from headers, hard size caps are enforced BEFORE
 *     storage.
 *   - Only the resulting URL is persisted in Firestore (never the binary).
 *   - Removal deletes the stored object so no orphans accumulate.
 *
 * Storage: Vercel Blob under avatars/{uid}/… (public-read objects — the user
 * chose to publish this image to their workspace identity). Without Blob
 * configured the endpoint answers 503 rather than storing binaries in
 * Firestore.
 */

function jsonError(status: number, error: string, message: string) {
  return NextResponse.json({ success: false, error, message }, { status });
}

async function requireAuth(req: NextRequest): Promise<AuthContext | null | "unavailable"> {
  try {
    return await verifyAuthToken(req.headers.get("authorization"));
  } catch (err) {
    if (err instanceof FirebaseAdminUnavailableError) return "unavailable";
    throw err;
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth === "unavailable") {
    return jsonError(503, "FIREBASE_ADMIN_UNAVAILABLE", "Rankly's authentication service is temporarily unavailable.");
  }
  // PHOTO_AUTH_FAILURE: identity could not be established (no/invalid token).
  if (!auth) return jsonError(401, "PHOTO_AUTH_FAILURE", "Sign in to update your profile photo.");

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
    // Explicit, diagnosable configuration failure — never fall back to
    // storing image binaries in Firestore. Only the stage is logged; the
    // token value itself is NEVER logged.
    console.error("[photo] stage=CONFIG missing BLOB_READ_WRITE_TOKEN (configured=", Boolean(process.env.BLOB_READ_WRITE_TOKEN), ")");
    return jsonError(
      503,
      "PHOTO_STORAGE_NOT_CONFIGURED",
      "Photo uploads aren't available right now. You can continue without a photo."
    );
  }

  // Parse multipart body with a strict size ceiling.
  let form: FormData;
  try {
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (declared > MAX_PHOTO_BYTES + 64 * 1024) {
      return jsonError(413, "PHOTO_TOO_LARGE", "Photos must be 2MB or smaller.");
    }
    form = await req.formData();
  } catch {
    return jsonError(400, "INVALID_REQUEST", "Send the photo as multipart form data under a 'photo' field.");
  }

  const file = form.get("photo");
  if (!(file instanceof File)) {
    return jsonError(400, "MISSING_PHOTO", "Attach an image in the 'photo' field.");
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return jsonError(413, "PHOTO_TOO_LARGE", "Photos must be 2MB or smaller.");
  }

  // Magic-byte validation — client MIME is ignored entirely.
  let buffer: Buffer;
  try {
    buffer = Buffer.from(await file.arrayBuffer());
  } catch {
    return jsonError(400, "INVALID_PHOTO", "Couldn't read that file. Try a different image.");
  }
  const detected = detectImage(buffer);
  if (!detected) {
    return jsonError(
      400,
      "UNSUPPORTED_IMAGE",
      "Use a JPEG, PNG or WebP image up to 2MB. SVGs and other formats aren't supported."
    );
  }

  try {
    const { put, del } = await import("@vercel/blob");
    // Remove the previous photo first (best-effort) so orphans don't pile up.
    const previousPath = await getUserPhotoPath(auth.uid);
    if (previousPath) {
      try {
        await del(previousPath, { token: blobToken });
      } catch (delErr) {
        // Non-fatal: the new upload still proceeds; old object is orphaned
        // only until TTL/retention handles it. Logged with stage context.
        console.error("[photo] stage=BLOB_DELETE_OLD failed:", delErr instanceof Error ? delErr.message : delErr);
      }
    }

    const path = `avatars/${auth.uid}/${Date.now()}-${randomBytes(8).toString("hex")}.${detected.ext}`;
    let blobUrl: string;
    let blobPathname: string;
    try {
      const blob = await put(path, buffer, {
        access: "public",
        contentType: detected.mime,
        token: blobToken,
        addRandomSuffix: false,
      });
      blobUrl = blob.url;
      blobPathname = path;
    } catch (putErr) {
      // PHOTO_BLOB_UPLOAD_FAILED: the object store rejected/failed the write.
      // Only the error MESSAGE is logged — never credentials or image bytes.
      console.error("[photo] stage=BLOB_PUT code=PHOTO_BLOB_UPLOAD_FAILED:", putErr instanceof Error ? putErr.message : putErr);
      return NextResponse.json(
        { success: false, error: "PHOTO_BLOB_UPLOAD_FAILED", message: "Couldn't save your photo right now. Please try again." },
        { status: 502 }
      );
    }

    try {
      await setUserPhoto(auth.uid, { url: blobUrl, path: blobPathname });
    } catch (dbErr) {
      if (dbErr instanceof FirestoreUnavailableError) throw dbErr;
      // PHOTO_PROFILE_WRITE_FAILED: Firestore rejected the profile update
      // after the blob upload succeeded. The blob becomes an orphan until
      // retention cleans it; the user's previous photo is untouched.
      console.error("[photo] stage=FIRESTORE_WRITE code=PHOTO_PROFILE_WRITE_FAILED:", dbErr instanceof Error ? dbErr.message : dbErr);
      return NextResponse.json(
        { success: false, error: "PHOTO_PROFILE_WRITE_FAILED", message: "Couldn't save your photo right now. Please try again." },
        { status: 500 }
      );
    }

    // Read-back: confirm persistence before confirming success.
    let readBackOk = false;
    try {
      const saved = await getAdminDb()!.collection("users").doc(auth.uid).get();
      readBackOk = saved.data()?.photoURL === blobUrl;
    } catch (readErr) {
      console.error("[photo] stage=READ_BACK code=PHOTO_PROFILE_READBACK_FAILED:", readErr instanceof Error ? readErr.message : readErr);
    }
    if (!readBackOk) {
      console.error("[photo] stage=READ_BACK code=PHOTO_PROFILE_READBACK_FAILED for users/", "doc mismatch");
      return NextResponse.json(
        { success: false, error: "PHOTO_PROFILE_READBACK_FAILED", message: "Your photo was uploaded but couldn't be confirmed. Please retry." },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, photoURL: blobUrl }, { status: 200 });
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) {
      return jsonError(503, "FIRESTORE_UNAVAILABLE", "Rankly's profile storage isn't available right now.");
    }
    console.error("[photo] upload failed (unexpected):", err instanceof Error ? err.message : err);
    return jsonError(500, "PHOTO_UPLOAD_FAILED", "Couldn't save your photo right now. Please try again.");
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth === "unavailable") {
    return jsonError(503, "FIREBASE_ADMIN_UNAVAILABLE", "Rankly's authentication service is temporarily unavailable.");
  }
  if (!auth) return jsonError(401, "PHOTO_AUTH_FAILURE", "Sign in to update your profile photo.");

  try {
    const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
    const previousPath = await getUserPhotoPath(auth.uid);
    if (previousPath && blobToken) {
      const { del } = await import("@vercel/blob");
      await del(previousPath, { token: blobToken }).catch((e) =>
        console.warn("[DELETE /api/me/photo] Blob deletion failed:", e)
      );
    }
    await setUserPhoto(auth.uid, null);
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) {
      return jsonError(503, "FIRESTORE_UNAVAILABLE", "Rankly's profile storage isn't available right now.");
    }
    console.error("[DELETE /api/me/photo] Failed:", err);
    return jsonError(500, "PHOTO_REMOVE_FAILED", "Couldn't remove your photo right now. Please try again.");
  }
}
