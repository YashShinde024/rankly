// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * PHOTO REPLACEMENT SAFETY (Phase 19) — the old blob must only be deleted
 * AFTER the new upload + Firestore write + read-back verification succeed.
 *
 *   P1  upload failure          → old photo untouched, no metadata change
 *   P2  Firestore write failure → NEW blob cleaned up, old photo intact
 *   P3  read-back mismatch      → NEW blob cleaned up, old photo intact
 *   P4  full success            → old blob deleted LAST, new path persisted
 */

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => ({
    collection: () => ({
      doc: () => ({
        get: async () => ({
          exists: true,
          data: () => ({
            // Read-back can be forced to diverge via __readbackOverride.
            photoURL: (globalThis as { __readbackOverride?: string }).__readbackOverride ?? globalThis.__blobUrl,
            photoPath: globalThis.__blobPath,
          }),
        }),
      }),
    }),
  }),
  isProductionDeployment: () => false,
  isAdminConfigured: () => true,
  FirebaseAdminUnavailableError: class extends Error {},
  verifyAuthToken: vi.fn(),
}));

const state: {
  photoPath: string | null;
  setUserPhotoCalls: Array<{ url?: string; path?: string } | null>;
  cleanupTasks: Array<{ uid: string; blobPath?: string | null }>;
  __failSetUserPhoto?: boolean;
} = {
  photoPath: "avatars/user-uid/old.png",
  setUserPhotoCalls: [],
  cleanupTasks: [],
};

vi.mock("@/lib/firebase/firestore-repo", () => ({
  FirestoreUnavailableError: class extends Error {},
  consumeRateLimit: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 })),
  getAccountStatus: vi.fn(async () => "active"),
  getUserPhoto: vi.fn(async () => state.photoPath ? { url: "https://blob.test/old.png", path: state.photoPath } : null),
  getUserPhotoSnapshot: vi.fn(async () => state.photoPath ? { url: "https://blob.test/old.png", path: state.photoPath, source: "custom" } : { url: null, path: null, source: null }),
  getUserPhotoPath: vi.fn(async () => state.photoPath),
  recordCleanupTask: vi.fn(async (uid: string, task: { blobPath?: string | null }) => state.cleanupTasks.push({ uid, blobPath: task.blobPath })),
  setUserPhoto: vi.fn(async (_uid: string, photo: { url: string; path: string } | null) => {
    state.setUserPhotoCalls.push(photo);
    if (state.__failSetUserPhoto) throw new Error("firestore write failed");
    if (photo) { globalThis.__blobUrl = photo.url; globalThis.__blobPath = photo.path; }
  }),
  restoreUserPhotoSnapshot: vi.fn(async (_uid: string, photo: { url: string | null; path: string | null }) => {
    state.setUserPhotoCalls.push(photo.path && photo.url ? { url: photo.url, path: photo.path } : null);
  }),
}));

const blobMock = vi.hoisted(() => ({
  put: vi.fn(),
  del: vi.fn(),
  get: vi.fn(),
}));
vi.mock("@vercel/blob", () => blobMock);

import { POST as photoPOST, DELETE as photoDELETE } from "../src/app/api/me/photo/route";
import { GET as profilePhotoGET } from "../src/app/api/profile-photo/[uid]/route";
import { verifyAuthToken } from "@/lib/firebase/admin";
import { consumeRateLimit } from "@/lib/firebase/firestore-repo";
import { MAX_PHOTO_BYTES } from "@/lib/api/image-validate";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  var __blobUrl: string | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  var __blobPath: string | undefined;
}

function pngRequest(): NextRequest {
  // Minimal valid PNG header (magic + IHDR dims).
  const bytes = Buffer.alloc(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.writeUInt32BE(16, 8); bytes.write("IHDR", 12, "ascii");
  bytes.writeUInt32BE(64, 16); bytes.writeUInt32BE(64, 20);
  const form = new FormData();
  form.append("photo", new File([new Uint8Array(bytes)], "a.png", { type: "image/png" }));
  return new NextRequest("http://localhost:3000/api/me/photo", {
    method: "POST",
    headers: { authorization: "Bearer t" },
    body: form,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  state.photoPath = "avatars/user-uid/old.png";
  state.setUserPhotoCalls = [];
  state.cleanupTasks = [];
  delete (state as unknown as { __failSetUserPhoto?: boolean }).__failSetUserPhoto;
  globalThis.__blobUrl = undefined;
  globalThis.__blobPath = undefined;
  process.env.BLOB_READ_WRITE_TOKEN = "test-blob-token";
  vi.mocked(verifyAuthToken).mockResolvedValue({
    uid: "user-uid", email: "user@example.com", name: null, picture: null,
    provider: "password", authTime: Date.now() - 1000, emailVerified: true,
  });
  blobMock.put.mockResolvedValue({
    url: "https://blob.test/new.png",
    pathname: "avatars/user-uid/new.png",
  });
  blobMock.del.mockResolvedValue({});
  blobMock.get.mockResolvedValue(null);
});

describe("photo replacement safety", () => {
  it("rate-limits uploads before parsing or sending bytes to Blob storage", async () => {
    vi.mocked(consumeRateLimit).mockResolvedValueOnce({ allowed: false, retryAfterSeconds: 60 });

    const res = await photoPOST(pngRequest());

    expect(res.status).toBe(429);
    expect(blobMock.put).not.toHaveBeenCalled();
  });

  it("P1: blob upload failure leaves the previous photo completely untouched", async () => {
    blobMock.put.mockRejectedValue(new Error("storage down"));
    const res = await photoPOST(pngRequest());
    expect(res.status).toBe(502);
    // Old blob NOT deleted; metadata write never attempted.
    expect(blobMock.del).not.toHaveBeenCalled();
    expect(state.setUserPhotoCalls).toHaveLength(0);
  });

  it("P2: firestore write failure cleans up the NEW blob and keeps the old one", async () => {
    (state as unknown as { __failSetUserPhoto?: boolean }).__failSetUserPhoto = true;
    const res = await photoPOST(pngRequest());
    expect(res.status).toBe(503);
    const deletedPaths = blobMock.del.mock.calls.map((c) => c[0] as string);
    // The NEW blob was cleaned up…
    expect(deletedPaths.some((p) => p !== "avatars/user-uid/old.png")).toBe(true);
    // …and the OLD blob was never touched.
    expect(deletedPaths).not.toContain("avatars/user-uid/old.png");
  });

  it("P3: a read-back mismatch rolls the new blob back instead of orphaning it", async () => {
    // Force the read-back to return a DIFFERENT url than what was written.
    (globalThis as { __readbackOverride?: string }).__readbackOverride = "https://blob.test/wrong";
    const res = await photoPOST(pngRequest());
    expect(res.status).toBe(503);
    const deletedPaths = blobMock.del.mock.calls.map((c) => c[0] as string);
    // New blob cleaned up, old blob untouched.
    expect(deletedPaths.some((p) => p !== "avatars/user-uid/old.png")).toBe(true);
    expect(deletedPaths).not.toContain("avatars/user-uid/old.png");
    expect(state.setUserPhotoCalls).toEqual([
      expect.objectContaining({ path: expect.stringContaining("avatars/user-uid/") }),
      { url: "https://blob.test/old.png", path: "avatars/user-uid/old.png" },
    ]);
    delete (globalThis as { __readbackOverride?: string }).__readbackOverride;
  });

  it("P4: success deletes the OLD blob only after verified persistence", async () => {
    const res = await photoPOST(pngRequest());
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      success: true,
      photoURL: expect.stringMatching(/^\/api\/profile-photo\/user-uid\?v=[a-f0-9]{16}$/),
    });
    expect(blobMock.put).toHaveBeenCalledWith(
      expect.stringMatching(/^avatars\/user-uid\//),
      expect.any(Buffer),
      expect.objectContaining({ access: "private" })
    );
    const deletedPaths = blobMock.del.mock.calls.map((c) => c[0] as string);
    expect(deletedPaths).toEqual(["avatars/user-uid/old.png"]);
    // Metadata write happened exactly once with the new location.
    expect(state.setUserPhotoCalls).toHaveLength(1);
    expect(state.setUserPhotoCalls[0]).toMatchObject({ path: expect.stringContaining("avatars/user-uid/") });
  });

  it("queues old-blob cleanup after a verified replacement when deletion fails", async () => {
    blobMock.del.mockRejectedValueOnce(new Error("old object unavailable"));

    const res = await photoPOST(pngRequest());

    expect(res.status).toBe(200);
    expect(state.cleanupTasks).toEqual([{ uid: "user-uid", blobPath: "avatars/user-uid/old.png" }]);
  });

  it("DELETE removes the stored object and clears the pointer", async () => {
    const req = new NextRequest("http://localhost:3000/api/me/photo", {
      method: "DELETE",
      headers: { authorization: "Bearer t" },
    });
    const res = await photoDELETE(req);
    expect(res.status).toBe(200);
    expect(blobMock.del).toHaveBeenCalledWith("avatars/user-uid/old.png", expect.anything());
    expect(state.setUserPhotoCalls.at(-1)).toBeNull();
  });

  it("DELETE records cleanup when Blob deletion fails instead of claiming full cleanup", async () => {
    blobMock.del.mockRejectedValueOnce(new Error("blob unavailable"));
    const req = new NextRequest("http://localhost:3000/api/me/photo", {
      method: "DELETE",
      headers: { authorization: "Bearer t" },
    });
    const res = await photoDELETE(req);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ success: true, blobCleanupPending: true });
    expect(state.cleanupTasks).toEqual([{ uid: "user-uid", blobPath: "avatars/user-uid/old.png" }]);
    expect(state.setUserPhotoCalls.at(-1)).toBeNull();
  });

  it("the single production byte ceiling is 10MB and enforced server-side", async () => {
    expect(MAX_PHOTO_BYTES).toBe(10 * 1024 * 1024);
    const big = Buffer.alloc(MAX_PHOTO_BYTES + 1, 0xff);
    big[0] = 0x89; big[1] = 0x50; big[2] = 0x4e; big[3] = 0x47;
    const form = new FormData();
    form.append("photo", new File([new Uint8Array(big)], "big.png"));
    const req = new NextRequest("http://localhost:3000/api/me/photo", {
      method: "POST",
      headers: { authorization: "Bearer t" },
      body: form,
    });
    const res = await photoPOST(req);
    expect(res.status).toBe(413);
  });

  it("accepts an image exactly at the 10MB boundary", async () => {
    const exact = Buffer.alloc(MAX_PHOTO_BYTES, 0);
    exact.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    exact.write("IHDR", 12, "ascii");
    exact.writeUInt32BE(64, 16); exact.writeUInt32BE(64, 20);
    const form = new FormData();
    form.append("photo", new File([new Uint8Array(exact)], "exact.png", { type: "image/png" }));
    const res = await photoPOST(new NextRequest("http://localhost:3000/api/me/photo", {
      method: "POST", headers: { authorization: "Bearer t" }, body: form,
    }));
    expect(res.status).toBe(200);
  });

  it("rejects zero-byte and malformed image files as stable 400 errors", async () => {
    for (const file of [
      new File([], "empty.png", { type: "image/png" }),
      new File(["not-an-image"], "bad.png", { type: "image/png" }),
    ]) {
      const form = new FormData();
      form.append("photo", file);
      const res = await photoPOST(new NextRequest("http://localhost:3000/api/me/photo", {
        method: "POST", headers: { authorization: "Bearer t" }, body: form,
      }));
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toMatchObject({ success: false, error: "INVALID_IMAGE" });
    }
  });

  it("rejects multipart values that are not a File", async () => {
    const form = new FormData();
    form.append("photo", "not-a-file");
    const res = await photoPOST(new NextRequest("http://localhost:3000/api/me/photo", {
      method: "POST", headers: { authorization: "Bearer t" }, body: form,
    }));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({ success: false, error: "MISSING_PHOTO" });
  });

  it("ignores client-supplied ownership and pathname fields", async () => {
    const bytes = Buffer.alloc(24);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    bytes.write("IHDR", 12, "ascii");
    bytes.writeUInt32BE(64, 16); bytes.writeUInt32BE(64, 20);
    const form = new FormData();
    form.append("photo", new File([new Uint8Array(bytes)], "a.png", { type: "image/png" }));
    form.append("uid", "another-user");
    form.append("photoPath", "avatars/another-user/owned.png");
    const res = await photoPOST(new NextRequest("http://localhost:3000/api/me/photo", {
      method: "POST", headers: { authorization: "Bearer t" }, body: form,
    }));

    expect(res.status).toBe(200);
    expect(blobMock.put).toHaveBeenCalledWith(
      expect.stringMatching(/^avatars\/user-uid\//),
      expect.any(Buffer),
      expect.anything()
    );
  });

  it("streams a private Blob only through the server-owned avatar proxy", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new Uint8Array([1, 2, 3])); controller.close(); },
    });
    blobMock.get.mockResolvedValue({
      statusCode: 200,
      stream,
      blob: { contentType: "image/png" },
    });

    const res = await profilePhotoGET(
      new NextRequest("http://localhost:3000/api/profile-photo/user-uid", { headers: { authorization: "Bearer t" } }),
      { params: Promise.resolve({ uid: "user-uid" }) }
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(blobMock.get).toHaveBeenCalledWith(
      "avatars/user-uid/old.png",
      expect.objectContaining({ access: "private" })
    );
  });

  it("does not reveal a private avatar to an unauthenticated or another-user viewer", async () => {
    vi.mocked(verifyAuthToken).mockResolvedValueOnce(null);
    const anonymous = await profilePhotoGET(
      new NextRequest("http://localhost:3000/api/profile-photo/user-uid"),
      { params: Promise.resolve({ uid: "user-uid" }) }
    );
    expect(anonymous.status).toBe(404);
    expect(blobMock.get).not.toHaveBeenCalled();

    vi.mocked(verifyAuthToken).mockResolvedValueOnce({
      uid: "another-user", email: null, name: null, picture: null, provider: "password", authTime: Date.now(),
    });
    const crossUser = await profilePhotoGET(
      new NextRequest("http://localhost:3000/api/profile-photo/user-uid", { headers: { authorization: "Bearer other" } }),
      { params: Promise.resolve({ uid: "user-uid" }) }
    );
    expect(crossUser.status).toBe(404);
    expect(blobMock.get).not.toHaveBeenCalled();
  });

  it("rejects invalid uid and stored paths before reading Blob", async () => {
    const traversal = await profilePhotoGET(
      new NextRequest("http://localhost:3000/api/profile-photo/%2E%2E%2Fother", { headers: { authorization: "Bearer t" } }),
      { params: Promise.resolve({ uid: "../other" }) }
    );
    expect(traversal.status).toBe(404);
    expect(blobMock.get).not.toHaveBeenCalled();

    state.photoPath = "avatars/another-user/private.png";
    const invalidStoredPath = await profilePhotoGET(
      new NextRequest("http://localhost:3000/api/profile-photo/user-uid", { headers: { authorization: "Bearer t" } }),
      { params: Promise.resolve({ uid: "user-uid" }) }
    );
    expect(invalidStoredPath.status).toBe(404);
    expect(blobMock.get).not.toHaveBeenCalled();
  });

  it("returns explicit 503 PHOTO_STORAGE_UNAVAILABLE when BLOB_READ_WRITE_TOKEN is unset", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    const res = await photoPOST(pngRequest());
    expect(res.status).toBe(503);
    const data = await res.json();
    expect(data.success).toBe(false);
    expect(data.error).toBe("PHOTO_STORAGE_UNAVAILABLE");
    expect(state.setUserPhotoCalls).toHaveLength(0);
  });
});
