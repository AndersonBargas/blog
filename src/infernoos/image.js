// Flash images for the InfernoOS web flasher, built from the release parts.
//
// The release (inferno-sticky, scripts/mkrelease.py) ships boot.bin,
// kernel.bin and rootfs.img with their offsets. Both modes lay them on a
// buffer of 0xFF and write it from 0x0, exactly like the repository scripts:
//
//   install  the whole flash (16 MB): the bytes of ./scripts/flash.sh,
//            so /data starts erased
//   update   0x0 up to the data partition: the bytes of
//            KEEPDATA=1 ./scripts/flash.sh, so /data is left alone
//
// mkrelease.py checks the same assembly against flash.bin and records the
// SHA-256 of both buffers in the manifest; the flasher checks it again here.

export const MODES = ["install", "update"];

export function imageLength(manifest, mode) {
  if (mode === "install") return manifest.install.length;
  if (mode === "update") return manifest.data.offset;
  throw new Error("unknown mode " + mode);
}

export function assemble(manifest, parts, mode) {
  const length = imageLength(manifest, mode);
  if (mode === "update" && manifest.update && manifest.update.length !== length) {
    throw new Error("manifest: update length does not stop at the data partition");
  }
  const image = new Uint8Array(length).fill(0xff);
  for (const part of manifest.parts) {
    const data = parts[part.name];
    if (!data) throw new Error("missing part " + part.name);
    if (data.length !== part.size) throw new Error(part.name + ": " + data.length + " bytes, manifest says " + part.size);
    const end = part.offset + data.length;
    if (end > length || (mode === "update" && end > manifest.data.offset)) {
      throw new Error(part.name + " would reach past 0x" + length.toString(16));
    }
    image.set(data, part.offset);
  }
  return image;
}

export function hex(buffer) {
  return Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256(data) {
  return hex(await crypto.subtle.digest("SHA-256", data));
}

// MD5 for esptool's post-write check (the stub returns the MD5 of what it
// wrote). Web Crypto has no MD5, so it is here: RFC 1321, one pass.
const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);

export function md5(data) {
  const n = data.length;
  const total = ((n + 8) >>> 6 << 6) + 64;
  const tail = new Uint8Array(total - (n & ~63));
  tail.set(data.subarray(n & ~63));
  tail[n & 63] = 0x80;
  const view = new DataView(tail.buffer);
  view.setUint32(tail.length - 8, (n * 8) >>> 0, true);
  view.setUint32(tail.length - 4, Math.floor(n / 0x20000000), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const m = new Uint32Array(16);
  const body = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const blocks = total >>> 6;
  const full = n >>> 6;
  for (let blk = 0; blk < blocks; blk++) {
    if (blk < full) for (let j = 0; j < 16; j++) m[j] = body.getUint32(blk * 64 + j * 4, true);
    else for (let j = 0; j < 16; j++) m[j] = view.getUint32((blk - full) * 64 + j * 4, true);
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) { f = (b & c) | (~b & d); g = i; }
      else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) & 15; }
      else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) & 15; }
      else { f = c ^ (b | ~d); g = (7 * i) & 15; }
      const t = d;
      d = c;
      c = b;
      const x = (a + f + K[i] + m[g]) | 0;
      const s = S[(i >>> 4) * 4 + (i & 3)];
      b = (b + ((x << s) | (x >>> (32 - s)))) | 0;
      a = t;
    }
    a0 = (a0 + a) | 0; b0 = (b0 + b) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
  }
  const out = new DataView(new ArrayBuffer(16));
  [a0, b0, c0, d0].forEach((v, i) => out.setUint32(i * 4, v, true));
  return hex(out.buffer);
}
