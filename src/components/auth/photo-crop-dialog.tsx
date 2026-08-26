"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { MAX_PHOTO_BYTES, MAX_PHOTO_BYTES_LABEL } from "@/lib/photo/constants";

type Props = {
  file: File | null;
  onCancel: () => void;
  onSave: (file: File) => Promise<void> | void;
};

/** A small dependency-free square cropper. The source file is never uploaded. */
export function PhotoCropDialog({ file, onCancel, onSave }: Props) {
  const imageRef = useRef<HTMLImageElement>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragStart, setDragStart] = useState<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  useEffect(() => {
    if (!file) return;
    // Deferring the UI reset avoids a synchronous effect update while still
    // resetting each newly selected source image before it is edited.
    const timer = window.setTimeout(() => {
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setError(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [file]);

  if (!file || !previewUrl) return null;

  const cropAndSave = async () => {
    const image = imageRef.current;
    if (!image || !image.naturalWidth || !image.naturalHeight) {
      setError("The image preview is still loading. Please try again.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const frame = 288;
      const scale = Math.max(frame / image.naturalWidth, frame / image.naturalHeight) * zoom;
      const drawWidth = image.naturalWidth * scale;
      const drawHeight = image.naturalHeight * scale;
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, 512, 512);
      const multiplier = 512 / frame;
      context.drawImage(
        image,
        ((frame - drawWidth) / 2 + offset.x) * multiplier,
        ((frame - drawHeight) / 2 + offset.y) * multiplier,
        drawWidth * multiplier,
        drawHeight * multiplier
      );
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
      if (!blob) throw new Error("Could not create the cropped image");
      const cropped = new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "profile"}.jpg`, { type: "image/jpeg" });
      if (cropped.size > MAX_PHOTO_BYTES) throw new Error(`The cropped photo exceeds ${MAX_PHOTO_BYTES_LABEL}.`);
      await onSave(cropped);
      onCancel();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't prepare that photo. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="photo-crop-title">
      <div className="w-full max-w-md bg-white p-5 shadow-xl sm:border sm:border-[#E7E7E2] sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="photo-crop-title" className="text-lg font-light text-[#121214]">Crop your photo</h2>
            <p className="mt-1 text-xs text-[#66666E]">Drag to reposition, then zoom before saving.</p>
          </div>
          <button type="button" onClick={onCancel} disabled={saving} className="min-h-[36px] min-w-[36px] text-[#66666E] hover:text-[#121214]" aria-label="Cancel photo crop"><X className="mx-auto h-4 w-4" /></button>
        </div>
        <div
          className="relative mx-auto mt-5 h-72 w-72 max-w-full touch-none overflow-hidden bg-[#EFEFEA]"
          onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setDragStart({ x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y }); }}
          onPointerMove={(event) => { if (dragStart) setOffset({ x: dragStart.ox + event.clientX - dragStart.x, y: dragStart.oy + event.clientY - dragStart.y }); }}
          onPointerUp={() => setDragStart(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={imageRef} src={previewUrl} alt="Photo crop preview" draggable={false} className="absolute left-1/2 top-1/2 max-w-none select-none" style={{ width: "100%", height: "100%", objectFit: "cover", transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) scale(${zoom})` }} />
        </div>
        <label className="mt-5 block text-xs text-[#66666E]" htmlFor="photo-crop-zoom">Zoom <span className="float-right font-mono">{zoom.toFixed(1)}×</span></label>
        <input id="photo-crop-zoom" type="range" min="1" max="2.5" step="0.05" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} className="mt-2 w-full accent-[#121214]" />
        {error && <p role="alert" className="mt-3 text-xs text-rose-700">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={saving} className="min-h-[44px] px-4 text-xs text-[#66666E] hover:text-[#121214]">Cancel</button>
          <button type="button" onClick={() => void cropAndSave()} disabled={saving} className="inline-flex min-h-[44px] items-center gap-2 bg-[#121214] px-5 text-xs font-medium text-white disabled:opacity-60">{saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save photo</button>
        </div>
      </div>
    </div>
  );
}
