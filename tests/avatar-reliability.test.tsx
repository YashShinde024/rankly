import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor, cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

/**
 * Avatar reliability: custom-or-initials only, hard initials fallback for
 * every failure mode. Provider (Google) imagery must never render.
 */

vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({
    getIdToken: () =>
      "__token" in globalThis ? (globalThis as { __token?: string | null }).__token ?? null : "tok",
  }),
}));

import { getDisplayPhotoUrl, initialsFor } from "@/lib/photo/display-photo";
import { PrivateAvatar } from "@/components/auth/private-avatar";

afterEach(() => {
  cleanup();
  delete (globalThis as { __token?: string | null }).__token;
  vi.unstubAllGlobals();
});

describe("getDisplayPhotoUrl: custom avatar or nothing", () => {
  it("returns the custom photo when present", () => {
    expect(
      getDisplayPhotoUrl({ profilePhotoURL: "/api/profile-photo/x", profilePhotoSource: "custom", providerPhotoURL: "https://lh3.googleusercontent.com/a" })
    ).toBe("/api/profile-photo/x");
  });

  it("never returns the provider avatar — initials path instead", () => {
    expect(
      getDisplayPhotoUrl({ profilePhotoURL: null, profilePhotoSource: null, providerPhotoURL: "https://lh3.googleusercontent.com/a" })
    ).toBeNull();
    // Even a legacy stored provider URL is rejected at the display boundary.
    expect(
      getDisplayPhotoUrl({ profilePhotoURL: "https://lh3.googleusercontent.com/a", profilePhotoSource: "provider", providerPhotoURL: "https://lh3.googleusercontent.com/a" })
    ).toBeNull();
  });

  it("a confirmed removal stays removed", () => {
    expect(
      getDisplayPhotoUrl({ profilePhotoURL: "https://lh3.googleusercontent.com/a", profilePhotoSource: "removed", providerPhotoURL: "https://lh3.googleusercontent.com/a" })
    ).toBeNull();
  });
});

describe("initialsFor: deterministic, network-free", () => {
  it("derives initials from names and emails", () => {
    expect(initialsFor("Ada Lovelace", null)).toBe("AL");
    expect(initialsFor("plato", null)).toBe("P");
    expect(initialsFor(null, "grace@example.com")).toBe("G");
    expect(initialsFor(null, null)).toBe("?");
    expect(initialsFor("   ", "")).toBe("?");
  });

  it("is deterministic", () => {
    expect(initialsFor("Ada Lovelace", "a@x.com")).toBe(initialsFor("Ada Lovelace", "a@x.com"));
  });
});

const PRIV = "/api/profile-photo/abc123";

function stubObjectUrl() {
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:mock"),
    revokeObjectURL: vi.fn(),
  });
}

describe("PrivateAvatar hard fallback", () => {
  beforeEach(() => {
    stubObjectUrl();
  });

  it("renders the fetched private image on success", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, blob: async () => new Blob(["x"]) })));
    const { container } = render(<PrivateAvatar src={PRIV} alt="" fallback={<span>FB</span>} />);
    await waitFor(() => expect(container.querySelector("img")).not.toBeNull());
    expect(container.querySelector("span")).toBeNull();
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:mock");
  });

  it("falls back on non-200 responses (never a broken icon)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404 })));
    const { container } = render(<PrivateAvatar src={PRIV} alt="" fallback={<span>FB</span>} />);
    await waitFor(() => expect(container.textContent).toContain("FB"));
    expect(container.querySelector("img")).toBeNull();
  });

  it("falls back when the token is unavailable", async () => {
    (globalThis as { __token?: string | null }).__token = null;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<PrivateAvatar src={PRIV} alt="" fallback={<span>FB</span>} />);
    await waitFor(() => expect(container.textContent).toContain("FB"));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.querySelector("img")).toBeNull();
  });

  it("falls back when the fetch itself rejects", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("down");
    }));
    const { container } = render(<PrivateAvatar src={PRIV} alt="" fallback={<span>FB</span>} />);
    await waitFor(() => expect(container.textContent).toContain("FB"));
    expect(container.querySelector("img")).toBeNull();
  });

  it("shows fallback (not stale photo, not blank) while a replacement loads", async () => {
    let resolveFirst!: (v: { ok: boolean; blob: () => Promise<Blob> }) => void;
    const first = new Promise<{ ok: boolean; blob: () => Promise<Blob> }>((r) => {
      resolveFirst = r;
    });
    vi.stubGlobal("fetch", vi.fn(() => first));
    const { container, rerender } = render(<PrivateAvatar src={PRIV} alt="" fallback={<span>FB</span>} />);
    expect(container.textContent).toContain("FB");
    rerender(<PrivateAvatar src="/api/profile-photo/zzz999" alt="" fallback={<span>FB</span>} />);
    // Still fallback during the swap — the old photo must not linger.
    expect(container.textContent).toContain("FB");
    expect(container.querySelector("img")).toBeNull();
    resolveFirst({ ok: true, blob: async () => new Blob(["x"]) });
    await waitFor(() => expect(container.querySelector("img")).not.toBeNull());
  });

  it("non-private URLs render fallback without any network request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(
      <PrivateAvatar src="https://lh3.googleusercontent.com/a" alt="" fallback={<span>FB</span>} />
    );
    await waitFor(() => expect(container.textContent).toContain("FB"));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.querySelector("img")).toBeNull();
  });
});
