import { NextRequest, NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { FirestoreUnavailableError, getUserPhoto } from "@/lib/firebase/firestore-repo";

export const dynamic = "force-dynamic";

const FIREBASE_UID = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * Streams a profile avatar from the private Blob store. The blob pathname is
 * looked up exclusively from Firestore; neither a pathname nor a Blob token
 * can be controlled or observed by the browser.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ uid: string }> }
) {
  const { uid } = await params;
  if (!FIREBASE_UID.test(uid)) {
    return new NextResponse(null, { status: 404 });
  }

  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) {
    return new NextResponse(null, { status: 503 });
  }

  try {
    const photo = await getUserPhoto(uid);
    if (!photo || !photo.path.startsWith(`avatars/${uid}/`)) {
      return new NextResponse(null, { status: 404 });
    }

    const result = await get(photo.path, { access: "private", token });
    if (!result || result.statusCode !== 200 || !result.stream) {
      return new NextResponse(null, { status: 404 });
    }

    return new NextResponse(result.stream, {
      status: 200,
      headers: {
        "Content-Type": result.blob.contentType || "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof FirestoreUnavailableError) {
      return new NextResponse(null, { status: 503 });
    }
    console.error("[GET /api/profile-photo/[uid]] Failed to read private avatar:", err instanceof Error ? err.message : err);
    return new NextResponse(null, { status: 502 });
  }
}
