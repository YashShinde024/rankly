import { describe, it, expect } from "vitest";
import { randomBytes } from "crypto";
import { detectImage, MAX_PHOTO_BYTES, MAX_PHOTO_DIMENSION } from "../src/lib/api/image-validate";

/**
 * Photo upload validation regression tests:
 *   TEST 9   small JPG / PNG / WebP are accepted
 *   TEST 10  invalid binary masquerading as an image is rejected
 *   plus: HEIC stays rejected, oversized dimensions stay rejected,
 *         client-declared MIME types are irrelevant (magic bytes only).
 */

function jpegBuffer(w = 16, h = 16): Buffer {
  // SOF0 segment at offset 3 with big-endian dims.
  const b = Buffer.alloc(32, 0);
  b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; // SOI
  b[3] = 0xc0; // SOF0
  b.writeUInt16BE(11, 4); // segment length
  b[6] = 0x08; // precision
  b.writeUInt16BE(h, 7); // height
  b.writeUInt16BE(w, 9); // width
  b[11] = 0x03;
  return b;
}

function pngBuffer(w = 32, h = 32): Buffer {
  const b = Buffer.alloc(26, 0);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8); // IHDR length
  Buffer.from("IHDR", "ascii").copy(b, 12);
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}

function webpVp8xBuffer(w = 32, h = 32): Buffer {
  const b = Buffer.alloc(40, 0);
  Buffer.from("RIFF", "ascii").copy(b, 0);
  b.writeUInt32LE(30, 4);
  Buffer.from("WEBP", "ascii").copy(b, 8);
  Buffer.from("VP8X", "ascii").copy(b, 12);
  b.writeUInt32LE(10, 16); // chunk size
  b[24] = (w - 1) & 0xff;
  b[25] = ((w - 1) >> 8) & 0xff;
  b[26] = ((w - 1) >> 16) & 0xff;
  b[27] = (h - 1) & 0xff;
  b[28] = ((h - 1) >> 8) & 0xff;
  b[29] = ((h - 1) >> 16) & 0xff;
  return b;
}

describe("detectImage — magic-byte validation (TEST 9/10)", () => {
  it("TEST 9a: small JPEG is accepted", () => {
    const d = detectImage(jpegBuffer(64, 48));
    expect(d).not.toBeNull();
    expect(d!.ext).toBe("jpg");
    expect(d!.mime).toBe("image/jpeg");
    expect(d!.width).toBe(64);
    expect(d!.height).toBe(48);
  });

  it("TEST 9b: small PNG is accepted", () => {
    const d = detectImage(pngBuffer());
    expect(d).not.toBeNull();
    expect(d!.ext).toBe("png");
    expect(d!.width).toBe(32);
  });

  it("TEST 9c: small WebP is accepted", () => {
    const d = detectImage(webpVp8xBuffer());
    expect(d).not.toBeNull();
    expect(d!.ext).toBe("webp");
    expect(d!.width).toBe(32);
  });

  it("TEST 10: invalid binary masquerading as an image is rejected", () => {
    const fake = Buffer.concat([Buffer.from("GIF89a"), randomBytes(64)]);
    expect(detectImage(fake)).toBeNull();
    expect(detectImage(randomBytes(128))).toBeNull();
    expect(detectImage(Buffer.from("<svg onload=alert(1)></svg>"))).toBeNull(); // XSS vector
    expect(detectImage(Buffer.from("MZ"))).toBeNull(); // PE header stub
  });

  it("HEIC remains rejected", () => {
    const heic = Buffer.alloc(32, 0);
    heic.writeUInt32BE(24, 0);
    Buffer.from("ftyp", "ascii").copy(heic, 4);
    Buffer.from("heic", "ascii").copy(heic, 8);
    expect(detectImage(heic)).toBeNull();
  });

  it("truncated / dimension-less payloads are rejected", () => {
    expect(detectImage(Buffer.from([0xff, 0xd8]))).toBeNull(); // too short
    const zeroDims = jpegBuffer(0, 0);
    expect(detectImage(zeroDims)).toBeNull();
  });

  it("oversized dimensions are rejected before storage", () => {
    expect(MAX_PHOTO_DIMENSION).toBeLessThanOrEqual(4096);
    const d = detectImage(pngBuffer(MAX_PHOTO_DIMENSION + 1, 10));
    expect(d).toBeNull();
  });

  it("the hard byte ceiling stays at 10MB", () => {
    expect(MAX_PHOTO_BYTES).toBe(10 * 1024 * 1024);
  });
});
