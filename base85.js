import { deflateRawSync, inflateRawSync } from "node:zlib";

const SAFE_ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%()*+-./:;=?@^_{|}~";

// Precomputed ASCII byte tables for zero-allocation encoding/decoding
const ENCODE_LUT = new Uint8Array(85);
const DECODE_LUT = new Int8Array(128).fill(-1);

for (let i = 0; i < 85; i++) {
  const code = SAFE_ALPHABET.charCodeAt(i);
  ENCODE_LUT[i] = code;
  DECODE_LUT[code] = i;
}

const DECODER = new TextDecoder();

function bytesToBase85Safe(bytes: Uint8Array): string {
  const len = bytes.length;
  if (len === 0) return "";

  const fullBlocks = len >>> 2;
  const rem = len & 3;
  const outLen = fullBlocks * 5 + (rem > 0 ? rem + 1 : 0);
  const out = new Uint8Array(outLen);

  let inIdx = 0;
  let outIdx = 0;

  // Fast path: full 4-byte blocks with no boundary checks
  for (let b = 0; b < fullBlocks; b++) {
    let num =
      ((bytes[inIdx] << 24) |
        (bytes[inIdx + 1] << 16) |
        (bytes[inIdx + 2] << 8) |
        bytes[inIdx + 3]) >>>
      0;

    out[outIdx + 4] = ENCODE_LUT[num % 85];
    num = (num / 85) >>> 0;
    out[outIdx + 3] = ENCODE_LUT[num % 85];
    num = (num / 85) >>> 0;
    out[outIdx + 2] = ENCODE_LUT[num % 85];
    num = (num / 85) >>> 0;
    out[outIdx + 1] = ENCODE_LUT[num % 85];
    num = (num / 85) >>> 0;
    out[outIdx] = ENCODE_LUT[num];

    inIdx += 4;
    outIdx += 5;
  }

  // Tail block (1 to 3 remaining bytes)
  if (rem > 0) {
    let num =
      (((rem > 0 ? bytes[inIdx] : 0) << 24) |
        ((rem > 1 ? bytes[inIdx + 1] : 0) << 16) |
        ((rem > 2 ? bytes[inIdx + 2] : 0) << 8)) >>>
      0;

    const d4 = ENCODE_LUT[num % 85];
    num = (num / 85) >>> 0;
    const d3 = ENCODE_LUT[num % 85];
    num = (num / 85) >>> 0;
    const d2 = ENCODE_LUT[num % 85];
    num = (num / 85) >>> 0;
    const d1 = ENCODE_LUT[num % 85];
    num = (num / 85) >>> 0;
    const d0 = ENCODE_LUT[num];

    out[outIdx] = d0;
    out[outIdx + 1] = d1;
    if (rem > 1) out[outIdx + 2] = d2;
    if (rem > 2) out[outIdx + 3] = d3;
    // Note: d4 is never needed because rem <= 3 emits at most 4 chars
    void d4;
  }

  return DECODER.decode(out);
}

function base85SafeToBytes(encoded: string): Uint8Array {
  const len = encoded.length;
  if (len === 0) return new Uint8Array(0);

  const rem = len % 5;
  if (rem === 1) {
    throw new Error("Invalid encoded length.");
  }

  const fullBlocks = (len / 5) | 0;
  const outLen = fullBlocks * 4 + (rem > 0 ? rem - 1 : 0);
  const out = new Uint8Array(outLen);

  let inIdx = 0;
  let outIdx = 0;

  // Fast path: full 5-char blocks
  for (let b = 0; b < fullBlocks; b++) {
    const c0 = encoded.charCodeAt(inIdx);
    const c1 = encoded.charCodeAt(inIdx + 1);
    const c2 = encoded.charCodeAt(inIdx + 2);
    const c3 = encoded.charCodeAt(inIdx + 3);
    const c4 = encoded.charCodeAt(inIdx + 4);

    const v0 = c0 < 128 ? DECODE_LUT[c0] : -1;
    const v1 = c1 < 128 ? DECODE_LUT[c1] : -1;
    const v2 = c2 < 128 ? DECODE_LUT[c2] : -1;
    const v3 = c3 < 128 ? DECODE_LUT[c3] : -1;
    const v4 = c4 < 128 ? DECODE_LUT[c4] : -1;

    if ((v0 | v1 | v2 | v3 | v4) < 0) {
      throw new Error("Invalid character in payload.");
    }

    const num = (((v0 * 85 + v1) * 85 + v2) * 85 + v3) * 85 + v4;

    out[outIdx] = (num >>> 24) & 0xff;
    out[outIdx + 1] = (num >>> 16) & 0xff;
    out[outIdx + 2] = (num >>> 8) & 0xff;
    out[outIdx + 3] = num & 0xff;

    inIdx += 5;
    outIdx += 4;
  }

  // Tail block (2 to 4 remaining chars)
  if (rem > 0) {
    let num = 0;
    for (let j = 0; j < 5; j++) {
      let val = 0;
      if (j < rem) {
        const code = encoded.charCodeAt(inIdx + j);
        val = code < 128 ? DECODE_LUT[code] : -1;
        if (val < 0) {
          throw new Error("Invalid character in payload.");
        }
      }
      num = num * 85 + val;
    }

    const byteCount = rem - 1;
    if (byteCount >= 1) out[outIdx] = (num >>> 24) & 0xff;
    if (byteCount >= 2) out[outIdx + 1] = (num >>> 16) & 0xff;
    if (byteCount >= 3) out[outIdx + 2] = (num >>> 8) & 0xff;
  }

  return out;
}

// Level 6 is the default zlib sweet spot (~3-5x faster than level 9 with almost identical ratio)
export function encodeCompactAscii(input: string, level = 6): string {
  const rawBytes = Buffer.from(input, "utf8");
  const compressed = deflateRawSync(rawBytes, { level });
  return bytesToBase85Safe(compressed);
}

export function decodeCompactAscii(encoded: string): string {
  const compressed = base85SafeToBytes(encoded);
  const rawBytes = inflateRawSync(compressed);
  return rawBytes.toString("utf8");
}