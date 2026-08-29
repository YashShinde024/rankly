import { NextRequest, NextResponse } from "next/server";
import { readJsonBody } from "@/lib/api/validate";
import { UX_PREFERENCES_COOKIE, uxPreferencesCookieOptions, type ResourceViewPreference } from "@/lib/ux-preferences";

export const dynamic = "force-dynamic";

const RESOURCE_VIEWS = new Set<ResourceViewPreference>(["all", "seo", "aeo", "geo"]);

/** Writes the one non-sensitive, client-readable UX preference cookie. */
export async function POST(req: NextRequest) {
  const body = await readJsonBody<{ resourceView?: unknown }>(req, { maxBytes: 512 });
  if (!body.ok || !RESOURCE_VIEWS.has(body.data.resourceView as ResourceViewPreference)) {
    return NextResponse.json({ success: false, error: "INVALID_PREFERENCE" }, { status: 400 });
  }
  const response = NextResponse.json({ success: true });
  response.cookies.set(
    UX_PREFERENCES_COOKIE,
    encodeURIComponent(JSON.stringify({ resourceView: body.data.resourceView })),
    uxPreferencesCookieOptions()
  );
  return response;
}
