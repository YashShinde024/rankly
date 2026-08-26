import "server-only";
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTO_BYTES_LABEL,
  MAX_PHOTO_DIMENSION,
} from "@/lib/photo/constants";

/**
 * Image upload validation (Phase 3 Step 2 §2).
 * The client's declared Content-Type is NEVER trusted — the actual bytes are
 * sniffed via magic numbers, dimensions are parsed from headers, and hard
 * caps are enforced before anything reaches storage.
 *
 * Accepted: JPEG, PNG, WebP. Rejected: SVG (XSS vector), GIF, executables,
 * anything unrecognizable, oversized files, oversized dimensions.
 */

export { MAX_PHOTO_BYTES, MAX_PHOTO_DIMENSION };
/** Human-readable size label kept in ONE place so messaging never drifts. */
export const MAX_PHOTO_BYTES_MB = MAX_PHOTO_BYTES_LABEL;

export interface DetectedImage {
  ext: "jpg" | "png" | "webp";
  mime: string;
  width: number;
  height: number;
}

function pngDimensions(b: Buffer): { width: number; height: number } | null {
  // IHDR starts at byte 16: width (4B BE), height (4B BE)
  if (b.length < 24) return null;
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

function webpDimensions(b: Buffer): { width: number; height: number } | null {
  // RIFF....WEBP then a chunk: VP8 / VP8L / VP8X have different layouts.
  if (b.length < 30) return null;
  const chunk = b.toString("ascii", 12, 16);
  if (chunk === "VP8 ") {
    // Lossy: frame tag at 20; dims at 26 (14-bit each)
    return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === "VP8L") {
    // Lossless: signature 0x2f at 21, packed bits
    const bits = b.readUInt32LE(22);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") {
    // Extended: 24-bit LE width-1 at 24, height-1 at 27
    const w = 1 + (b[24] | (b[25] << 8) | (b[26] << 16));
    const h = 1 + (b[27] | (b[28] << 8) | (b[29] << 16));
    return { width: w, height: h };
  }
  return null;
}

function jpegDimensions(b: Buffer): { width: number; height: number } | null {
  // Walk JPEG segments to find a Start-of-Frame marker (SOF0/SOF1/SOF2…).
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

/**
 * Detects the real image type from magic bytes and extracts dimensions.
 * Returns null for anything that is not a supported raster image.
 */
export function detectImage(buffer: Buffer): DetectedImage | null {
  if (buffer.length < 12) return null;

  let ext: "jpg" | "png" | "webp";
  let mime: string;
  let dims: { width: number; height: number } | null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    ext = "jpg";
    mime = "image/jpeg";
    dims = jpegDimensions(buffer);
  } else if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    ext = "png";
    mime = "image/png";
    dims = pngDimensions(buffer);
  } else if (
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    ext = "webp";
    mime = "image/webp";
    dims = webpDimensions(buffer);
  } else {
    return null; // SVG, GIF, executables, everything else
  }

  if (!dims || dims.width <= 0 || dims.height <= 0) return null;
  if (dims.width > MAX_PHOTO_DIMENSION || dims.height > MAX_PHOTO_DIMENSION) return null;
  return { ext, mime, ...dims };
}
