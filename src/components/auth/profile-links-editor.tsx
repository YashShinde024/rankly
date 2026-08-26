"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, Loader2, X } from "lucide-react";
import { authenticatedFetch } from "@/lib/firebase/api";
import { GitHubIcon, InstagramIcon, LinkedInIcon, XIcon, YouTubeIcon } from "@/components/ui/social-icons";

type LinkKey = "linkedin" | "x" | "instagram" | "github" | "youtube" | "website" | "custom";
type LinkMap = Record<string, string>;

const PLATFORMS: Array<{ key: LinkKey; name: string; descriptor: string; placeholder: string }> = [
  { key: "linkedin", name: "LinkedIn", descriptor: "Professional profile", placeholder: "https://linkedin.com/in/..." },
  { key: "x", name: "X", descriptor: "Public profile", placeholder: "https://x.com/..." },
  { key: "instagram", name: "Instagram", descriptor: "Visual profile", placeholder: "https://instagram.com/..." },
  { key: "github", name: "GitHub", descriptor: "Code and projects", placeholder: "https://github.com/..." },
  { key: "youtube", name: "YouTube", descriptor: "Channel or videos", placeholder: "https://youtube.com/..." },
  { key: "website", name: "Website", descriptor: "Your primary site", placeholder: "https://example.com" },
  { key: "custom", name: "Custom", descriptor: "Another public HTTPS link", placeholder: "https://example.com/..." },
];

function PlatformIcon({ platform }: { platform: LinkKey }) {
  switch (platform) {
    case "linkedin": return <LinkedInIcon />;
    case "x": return <XIcon />;
    case "instagram": return <InstagramIcon />;
    case "github": return <GitHubIcon />;
    case "youtube": return <YouTubeIcon />;
    default: return <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#D4D4D0] text-[10px]">↗</span>;
  }
}

function compactUrl(value: string) {
  try {
    const url = new URL(value);
    return `${url.hostname.replace(/^www\./, "")}${url.pathname === "/" ? "" : url.pathname}${url.search}`;
  } catch {
    return value;
  }
}

function platformFor(key: string) {
  return PLATFORMS.find((platform) => platform.key === key) ?? PLATFORMS[6];
}

export function ProfileLinksEditor({ links, onRefresh }: { links: LinkMap; onRefresh: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"platform" | "url">("platform");
  const [selected, setSelected] = useState<LinkKey>("website");
  const [url, setUrl] = useState("");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const close = () => {
    if (busy) return;
    setOpen(false); setError(null); setSuccess(null); setUrl(""); setEditingKey(null); setStep("platform");
  };

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => (step === "url" ? inputRef.current : dialogRef.current)?.focus(), 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) close();
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled])"));
      if (!focusable.length) return;
      const first = focusable[0], last = focusable.at(-1)!;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { window.clearTimeout(timer); document.removeEventListener("keydown", onKeyDown); };
  // close is intentionally recreated from current state; the dialog has no stale event handlers.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step, busy]);

  const choose = (key: LinkKey) => { setSelected(key); setStep("url"); setError(null); };
  const startAdd = () => { setSelected("website"); setEditingKey(null); setUrl(""); setStep("platform"); setError(null); setSuccess(null); setOpen(true); };
  const startEdit = (key: string, value: string) => { setSelected(platformFor(key).key); setEditingKey(key); setUrl(value); setStep("url"); setError(null); setSuccess(null); setOpen(true); };

  const persist = async (next: LinkMap, mode: "save" | "remove") => {
    setBusy(mode); setError(null);
    try {
      const response = await authenticatedFetch("/api/users/sync", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ links: next }),
      });
      const data = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(data?.message || (mode === "remove" ? "Couldn't remove this link." : "Couldn't save this link."));
      await onRefresh();
      setSuccess(mode === "remove" ? "Link removed" : editingKey ? "Link updated" : "Link added");
      if (mode === "save") { window.setTimeout(() => close(), 450); }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : mode === "remove" ? "Couldn't remove this link." : "Couldn't save this link.");
    } finally { setBusy(null); }
  };

  const save = async () => {
    const value = url.trim();
    if (!value.startsWith("https://")) { setError("Use a full HTTPS URL."); return; }
    const next = { ...links };
    if (editingKey && editingKey !== selected) delete next[editingKey];
    next[selected] = value;
    await persist(next, "save");
  };
  const remove = async (key: string) => { const next = { ...links }; delete next[key]; await persist(next, "remove"); };
  const entries = Object.entries(links).filter(([, value]) => Boolean(value));
  const selectedPlatform = platformFor(selected);

  return (
    <section aria-labelledby="profile-links-heading" className="mt-5 border-t border-[#EFEFEA] pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <div><h3 id="profile-links-heading" className="font-mono text-[10px] uppercase tracking-widest text-[#121214]">Your links</h3><p className="mt-1 text-[11px] text-[#8C8C94]">Build your public workspace identity.</p></div>
        <span className="font-mono text-[10px] text-[#8C8C94]">{entries.length ? `${entries.length} link${entries.length === 1 ? "" : "s"}` : "No links added yet"}</span>
      </div>
      {entries.length > 0 && <ul className="mt-3 divide-y divide-[#EFEFEA] border-y border-[#EFEFEA]">{entries.map(([key, value]) => { const platform = platformFor(key); return <li key={key} className="flex min-w-0 items-center gap-3 py-2.5"><span className="shrink-0 text-[#66666E]"><PlatformIcon platform={platform.key} /></span><span className="min-w-0 flex-1"><span className="block text-xs text-[#121214]">{platform.name}</span><span className="block truncate font-mono text-[10px] text-[#8C8C94]">{compactUrl(value)}</span></span><button type="button" onClick={() => startEdit(key, value)} disabled={busy !== null} className="min-h-[36px] px-1.5 text-[11px] text-[#66666E] hover:text-[#121214]">Edit</button><button type="button" onClick={() => void remove(key)} disabled={busy !== null} className="min-h-[36px] px-1.5 text-[11px] text-rose-700 hover:text-rose-900">{busy === "remove" ? "Removing…" : "Remove"}</button></li>; })}</ul>}
      <button type="button" onClick={startAdd} disabled={busy !== null} className="mt-3 inline-flex min-h-[44px] items-center border border-[#D4D4D0] bg-white px-4 text-xs font-medium text-[#121214] hover:border-[#121214]">{entries.length ? "+ Add another link" : "+ Add a link"}</button>
      {error && !open && <p role="alert" className="mt-2 text-xs text-rose-800">{error} <button type="button" onClick={() => setError(null)} className="underline">Dismiss</button></p>}
      {success && !open && <p role="status" className="mt-2 inline-flex items-center gap-1 text-xs text-emerald-800"><Check className="h-3.5 w-3.5" />{success}</p>}

      {open && <div className="fixed inset-0 z-50 flex items-end bg-black/45 sm:items-center sm:justify-center sm:p-6" role="presentation"><div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="link-dialog-title" tabIndex={-1} className="max-h-[92dvh] w-full overflow-y-auto bg-white p-5 shadow-xl sm:max-w-md sm:border sm:border-[#E7E7E2] sm:p-6">
        <div className="flex items-start justify-between gap-4"><div><h2 id="link-dialog-title" className="text-lg font-light text-[#121214]">{step === "platform" ? "Choose a platform" : `Add your ${selectedPlatform.name} link`}</h2><p className="mt-1 text-xs text-[#66666E]">{step === "platform" ? "Select where this link leads." : "Only secure public HTTPS URLs can be saved."}</p></div><button type="button" onClick={close} disabled={busy !== null} aria-label="Close link editor" className="min-h-[44px] min-w-[44px] text-[#66666E] hover:text-[#121214]"><X className="mx-auto h-4 w-4" /></button></div>
        {step === "platform" ? <div className="mt-5 divide-y divide-[#EFEFEA] border-y border-[#EFEFEA]">{PLATFORMS.map((platform) => <button key={platform.key} type="button" onClick={() => choose(platform.key)} className="flex min-h-[52px] w-full items-center gap-3 px-1 text-left hover:bg-[#FCFCFB]"><span className="text-[#66666E]"><PlatformIcon platform={platform.key} /></span><span className="flex-1"><span className="block text-xs text-[#121214]">{platform.name}</span><span className="block text-[10px] text-[#8C8C94]">{platform.descriptor}</span></span><span className="font-mono text-xs text-violet-700">+</span></button>)}</div> : <div className="mt-5 space-y-3"><label className="block font-mono text-[10px] uppercase tracking-wider text-[#66666E]" htmlFor="profile-link-url">URL<input ref={inputRef} id="profile-link-url" type="url" inputMode="url" autoComplete="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder={selectedPlatform.placeholder} className="mt-1.5 min-h-[48px] w-full border border-[#D4D4D0] px-3 text-sm text-[#121214] outline-none focus:border-[#121214]" /></label>{error && <p role="alert" className="text-xs text-rose-800">{error}</p>}<div className="flex flex-wrap justify-between gap-2 pt-2"><button type="button" onClick={() => setStep("platform")} disabled={busy !== null} className="inline-flex min-h-[44px] items-center gap-1 px-2 text-xs text-[#66666E]"><ChevronLeft className="h-3.5 w-3.5" />Back</button><div className="flex gap-2"><button type="button" onClick={close} disabled={busy !== null} className="min-h-[44px] px-3 text-xs text-[#66666E]">Cancel</button><button type="button" onClick={() => void save()} disabled={busy !== null} className="inline-flex min-h-[44px] items-center gap-2 bg-[#121214] px-4 text-xs font-medium text-white disabled:opacity-60">{busy === "save" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{editingKey ? "Save link" : "Add link"}</button></div></div></div>}
      </div></div>}
    </section>
  );
}
