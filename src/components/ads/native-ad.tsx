"use client";

import React from "react";
import type { AdSlotType } from "@/lib/ads/ad-config";
import { AdSlot } from "./ad-slot";

export interface NativeAdProps {
  slotType?: Extract<AdSlotType, "rectangle" | "compact-horizontal">;
  label?: string;
  className?: string;
}

/**
 * Editorial / In-Content ad unit designed to sit harmoniously
 * between paragraphs or sections without mimicking product recommendations.
 */
export function NativeAd({
  slotType = "rectangle",
  label = "SPONSORED",
  className = "",
}: NativeAdProps) {
  return (
    <div className={`my-8 flex justify-center ${className}`}>
      <AdSlot slotType={slotType} label={label} />
    </div>
  );
}

