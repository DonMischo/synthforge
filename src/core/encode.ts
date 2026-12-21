// Lossless file formats written by the core itself: WAV, AIFF and FLAC. No dependencies, no Node or browser APIs,
// and deterministic, like everything else in src/core. The lossy formats (MP3, OGG Vorbis) need a codec and live in
// src/codecs.ts, which also has the one entry point (encodeAudio) for every format.

import type { Stereo } from './types';
import { clamp } from './util';
import { encodeWav, type WavFormat } from './wav';

export const AUDIO_FORMATS = ['wav', 'aiff', 'flac', 'mp3', 'ogg'] as const;
export type AudioFormat = (typeof AUDIO_FORMATS)[number];
export const LOSSY_FORMATS: readonly AudioFormat[] = ['mp3', 'ogg'];

export const FORMAT_INFO: Record<AudioFormat, { ext: string; mime: string; bits: readonly number[]; label: string }> = {
  wav: { ext: 'wav', mime: 'audio/wav', bits: [8, 16, 24, 32], label: 'WAV (PCM; 32 bit = float)' },
  aiff: { ext: 'aiff', mime: 'audio/aiff', bits: [8, 16, 24], label: 'AIFF (PCM, big-endian)' },
  flac: { ext: 'flac', mime: 'audio/flac', bits: [16, 24], label: 'FLAC (lossless, compressed)' },
  mp3: { ext: 'mp3', mime: 'audio/mpeg', bits: [], label: 'MP3 (LAME)' },
  ogg: { ext: 'ogg', mime: 'audio/ogg', bits: [], label: 'OGG Vorbis' },
};

export interface EncodeOpts {
  /** wav, aiff, flac, mp3 or ogg (default wav) */
  format?: AudioFormat;
  /** downmix to one channel */
  mono?: boolean;
  /** bits per sample for the lossless formats; wav 32 is IEEE float. Default 16. */
  bits?: number;
  /** lossy only: VBR quality, 0 (smallest) .. 10 (best). Default 7 (MP3 about 190 kbps, OGG about 224 kbps). */
  quality?: number;
  /** MP3 only: constant bitrate in kbps (8..320) instead of VBR */
  bitrate?: number;
}

export interface Encoded {
  bytes: Uint8Array<ArrayBuffer>;
  format: AudioFormat;
  ext: string;
  mime: string;
}

/** The format a file name asks for (`.wav`, `.aif`, `.aiff`, `.flac`, `.mp3`, `.ogg`, `.oga`), or null. */
export function formatFromName(name: string): AudioFormat | null {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
  if (!ext) return null;
  if (ext === 'aif' || ext === 'aiff' || ext === 'aifc') return 'aiff';
  if (ext === 'oga') return 'ogg';
  return (AUDIO_FORMATS as readonly string[]).includes(ext) ? (ext as AudioFormat) : null;
}

export function parseFormat(s: string): AudioFormat {
  const f = formatFromName(`x.${s}`);
  if (!f) throw new Error(`unknown audio format "${s}": use one of ${AUDIO_FORMATS.join(', ')}`);
  return f;
}

/** `name` with its extension replaced by the one for `format` (or added when it has none). */
export function withExt(name: string, format: AudioFormat): string {
  return formatFromName(name) || /\.wav$/i.test(name) ? name.replace(/\.[a-z0-9]+$/i, `.${FORMAT_INFO[format].ext}`) : `${name}.${FORMAT_INFO[format].ext}`;
}

/** Channels to write: [l, r] or, with `mono`, the average of both. A mono input (l === r) stays one channel too. */
export function channelsOf(st: Stereo, mono = false): Float32Array[] {
  if (!mono) return [st.l, st.r];
  if (st.l === st.r) return [st.l];
  const m = new Float32Array(st.l.length);
  for (let i = 0; i < m.length; i++) m[i] = (st.l[i] + st.r[i]) * 0.5;
  return [m];
}

function checkBits(format: AudioFormat, bits: number): void {
  if (!FORMAT_INFO[format].bits.includes(bits)) throw new Error(`${format} supports ${FORMAT_INFO[format].bits.join(', ')} bits, not ${bits}`);
}

/** Encodes to a lossless format synchronously. For mp3/ogg use encodeAudio from src/codecs. */
export function encodeLossless(st: Stereo, opts: EncodeOpts = {}): Encoded {
  const format = opts.format ?? 'wav';
  const bits = opts.bits ?? 16;
  if (LOSSY_FORMATS.includes(format)) throw new Error(`${format} needs a codec: use encodeAudio (src/codecs)`);
  checkBits(format, bits);
  const ch = channelsOf(st, opts.mono);
  let bytes: Uint8Array<ArrayBuffer>;
  if (format === 'wav') bytes = encodeWav(ch[0], ch[1] ?? null, st.sr, (bits === 32 ? 'float32' : `pcm${bits}`) as WavFormat);
  else if (format === 'aiff') bytes = encodeAiff(ch, st.sr, bits);
  else bytes = encodeFlac(ch, st.sr, bits);
  return { bytes, format, ext: FORMAT_INFO[format].ext, mime: FORMAT_INFO[format].mime };
}

/** Float samples to signed integers, rounded the same way encodeWav does it. */
function toInt(x: Float32Array, bits: number): Int32Array {
  const max = 2 ** (bits - 1) - 1;
  const out = new Int32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = Math.round(clamp(x[i], -1, 1) * max);
  return out;
}

// ---------------------------------------------------------------- AIFF

/** AIFF: big-endian PCM, 8/16/24 bit. */
export function encodeAiff(ch: Float32Array[], sr: number, bits = 16): Uint8Array<ArrayBuffer> {
  const n = ch[0].length, nc = ch.length, bps = bits / 8;
  const dataLen = n * nc * bps;
  const pad = dataLen & 1;
  const buf = new ArrayBuffer(54 + dataLen + pad);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'FORM');
  v.setUint32(4, 46 + dataLen + pad);
  str(8, 'AIFF');
  str(12, 'COMM');
  v.setUint32(16, 18);
  v.setUint16(20, nc);
  v.setUint32(22, n);
  v.setUint16(26, bits);
  // sample rate as an 80-bit IEEE extended float
  const r = Math.round(sr);
  const e = Math.floor(Math.log2(r));
  v.setUint16(28, 16383 + e);
  v.setUint32(30, r * 2 ** (31 - e));
  v.setUint32(34, 0);
  str(38, 'SSND');
  v.setUint32(42, 8 + dataLen);
  v.setUint32(46, 0);
  v.setUint32(50, 0);
  const ints = ch.map((c) => toInt(c, bits));
  let o = 54;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < nc; c++) {
      const s = ints[c][i];
      if (bits === 8) v.setInt8(o, s);
      else if (bits === 16) v.setInt16(o, s);
      else { v.setUint8(o, (s >> 16) & 255); v.setUint8(o + 1, (s >> 8) & 255); v.setUint8(o + 2, s & 255); }
      o += bps;
    }
  }
  return new Uint8Array(buf);
}

// ---------------------------------------------------------------- FLAC

class BitWriter {
  buf = new Uint8Array(1 << 16);
  pos = 0; // bytes written
  private acc = 0;
  private n = 0; // bits in acc (< 8 between calls)

  private grow(extra: number): void {
    if (this.pos + extra <= this.buf.length) return;
    let len = this.buf.length * 2;
    while (len < this.pos + extra) len *= 2;
    const b = new Uint8Array(len);
    b.set(this.buf.subarray(0, this.pos));
    this.buf = b;
  }

  /** writes the low `bits` bits of value (bits <= 24 per call; use write32 for more) */
  bits(value: number, bits: number): void {
    if (bits === 0) return;
    this.grow(4);
    this.acc = (this.acc << bits) | (value & ((1 << bits) - 1));
    this.n += bits;
    while (this.n >= 8) {
      this.n -= 8;
      this.buf[this.pos++] = (this.acc >>> this.n) & 255;
    }
    this.acc &= (1 << this.n) - 1;
  }

  write32(value: number, bits: number): void {
    if (bits > 24) { this.bits(Math.floor(value / 2 ** 24), bits - 24); this.bits(value % 2 ** 24, 24); }
    else this.bits(value, bits);
  }

  signed(value: number, bits: number): void {
    this.write32(value < 0 ? value + 2 ** bits : value, bits);
  }

  unary(q: number): void {
    while (q >= 24) { this.bits(0, 24); q -= 24; }
    this.bits(1, q + 1);
  }

  /** one Rice-coded value: quotient in unary, then k low bits */
  rice(u: number, k: number): void {
    const q = u >>> k;
    if (q + 1 + k <= 24) this.bits((1 << k) | (u & ((1 << k) - 1)), q + 1 + k);
    else { this.unary(q); if (k) this.bits(u & ((1 << k) - 1), k); }
  }

  align(): void {
    if (this.n > 0) this.bits(0, 8 - this.n);
  }

  bytes(b: Uint8Array): void {
    this.grow(b.length);
    this.buf.set(b, this.pos);
    this.pos += b.length;
  }
}

const CRC8 = new Uint8Array(256);
const CRC16 = new Uint16Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 0x80 ? ((c << 1) ^ 0x07) & 255 : (c << 1) & 255;
  CRC8[i] = c;
  let d = i << 8;
  for (let k = 0; k < 8; k++) d = d & 0x8000 ? ((d << 1) ^ 0x8005) & 0xffff : (d << 1) & 0xffff;
  CRC16[i] = d;
}
const crc8 = (b: Uint8Array, a: number, z: number) => { let c = 0; for (let i = a; i < z; i++) c = CRC8[c ^ b[i]]; return c; };
const crc16 = (b: Uint8Array, a: number, z: number) => { let c = 0; for (let i = a; i < z; i++) c = ((c << 8) & 0xffff) ^ CRC16[(c >> 8) ^ b[i]]; return c; };

const BLOCK = 4096;
const SR_CODES: Record<number, number> = { 88200: 1, 176400: 2, 192000: 3, 8000: 4, 16000: 5, 22050: 6, 24000: 7, 32000: 8, 44100: 9, 48000: 10, 96000: 11 };

/**
 * Rice-codes the residual of one subframe. Without a writer it only returns the size in bits (estimated the way
 * libFLAC does it, from partition sums); with one it writes the partitioned residual.
 */
function residualBits(res: Int32Array, order: number, w: BitWriter | null): number {
  const n = res.length + order; // block size
  const u = new Uint32Array(res.length); // zigzag
  for (let i = 0; i < res.length; i++) u[i] = (res[i] << 1) ^ (res[i] >> 31);
  let maxP = 0;
  while (maxP < 8 && (n >> (maxP + 1)) << (maxP + 1) === n && n >> (maxP + 1) > order) maxP++;
  // sums of the finest partitions, merged pairwise for the coarser orders
  let sums = new Float64Array(1 << maxP);
  const fineLen = n >> maxP;
  for (let part = 0, i = 0; part < sums.length; part++) {
    const cnt = part === 0 ? fineLen - order : fineLen;
    let s = 0;
    for (let j = 0; j < cnt; j++) s += u[i++];
    sums[part] = s;
  }
  let best = Infinity, bestP = 0, bestK: number[] = [];
  for (let p = maxP; p >= 0; p--) {
    if (p < maxP) {
      const next = new Float64Array(1 << p);
      for (let i = 0; i < next.length; i++) next[i] = sums[2 * i] + sums[2 * i + 1];
      sums = next;
    }
    const len = n >> p;
    let total = 0;
    const ks: number[] = [];
    for (let part = 0; part < sums.length; part++) {
      const cnt = part === 0 ? len - order : len;
      let bk = 0, bb = Infinity;
      for (let k = 0, d = 1; k <= 14; k++, d *= 2) {
        const b = cnt * (k + 1) + Math.floor(sums[part] / d);
        if (b < bb) { bb = b; bk = k; }
      }
      ks.push(bk);
      total += 4 + bb;
    }
    if (total < best) { best = total; bestP = p; bestK = ks; }
  }
  if (w) {
    w.bits(0, 2); // Rice, 4-bit parameters
    w.bits(bestP, 4);
    const len = n >> bestP;
    let i = 0;
    for (let part = 0; part < bestK.length; part++) {
      const k = bestK[part], cnt = part === 0 ? len - order : len;
      w.bits(k, 4);
      for (let j = 0; j < cnt; j++, i++) w.rice(u[i], k);
    }
  }
  return 6 + best;
}

function fixedResidual(x: Int32Array, order: number): Int32Array {
  const n = x.length, r = new Int32Array(n - order);
  for (let i = order; i < n; i++) {
    let p = 0;
    if (order === 1) p = x[i - 1];
    else if (order === 2) p = 2 * x[i - 1] - x[i - 2];
    else if (order === 3) p = 3 * x[i - 1] - 3 * x[i - 2] + x[i - 3];
    else if (order === 4) p = 4 * x[i - 1] - 6 * x[i - 2] + 4 * x[i - 3] - x[i - 4];
    r[i - order] = x[i] - p;
  }
  return r;
}

/** Picks the cheapest subframe (constant, fixed predictor 0..4 or verbatim) and returns its size in bits; writes it when `w` is given. */
function subframe(x: Int32Array, bits: number, w: BitWriter | null): number {
  const n = x.length;
  let constant = true;
  for (let i = 1; i < n && constant; i++) constant = x[i] === x[0];
  if (constant) {
    if (w) { w.bits(0, 8); w.signed(x[0], bits); }
    return 8 + bits;
  }
  let bestOrder = -1, bestBits = 8 + n * bits; // verbatim
  for (let order = 0; order <= Math.min(4, n - 1); order++) {
    const b = 8 + order * bits + residualBits(fixedResidual(x, order), order, null);
    if (b < bestBits) { bestBits = b; bestOrder = order; }
  }
  if (w) {
    if (bestOrder < 0) {
      w.bits(0b00000010, 8);
      for (let i = 0; i < n; i++) w.signed(x[i], bits);
    } else {
      w.bits(0b00010000 | (bestOrder << 1), 8);
      for (let i = 0; i < bestOrder; i++) w.signed(x[i], bits);
      residualBits(fixedResidual(x, bestOrder), bestOrder, w);
    }
  }
  return bestBits;
}

function utf8Number(w: BitWriter, v: number): void {
  if (v < 0x80) { w.bits(v, 8); return; }
  let cont = 1;
  while (v >= 2 ** (6 * cont + 6 - cont)) cont++;
  w.bits(((0xff << (7 - cont)) & 0xff) | Math.floor(v / 2 ** (6 * cont)), 8);
  for (let i = cont - 1; i >= 0; i--) w.bits(0x80 | (Math.floor(v / 2 ** (6 * i)) & 63), 8);
}

/** FLAC: lossless, typically 40-70% of the WAV size for synthesized sound. 16 or 24 bit. */
export function encodeFlac(ch: Float32Array[], sr: number, bits = 16): Uint8Array<ArrayBuffer> {
  if (bits !== 16 && bits !== 24) throw new Error('flac supports 16 or 24 bits');
  const nc = ch.length, n = ch[0].length;
  const ints = ch.map((c) => toInt(c, bits));
  const w = new BitWriter();
  w.bytes(new Uint8Array([0x66, 0x4c, 0x61, 0x43])); // fLaC
  // STREAMINFO (last metadata block)
  w.bits(0x80, 8);
  w.bits(34, 24);
  w.bits(Math.min(BLOCK, Math.max(16, n)), 16);
  w.bits(Math.min(BLOCK, Math.max(16, n)), 16);
  const frameSizesAt = w.pos;
  w.bits(0, 24); // min frame size, filled in below
  w.bits(0, 24); // max frame size
  w.bits(Math.round(sr), 20);
  w.bits(nc - 1, 3);
  w.bits(bits - 1, 5);
  w.write32(Math.floor(n / 2 ** 32), 4);
  w.write32(n % 2 ** 32, 32);
  w.bytes(pcmMd5(ints, bits));

  let minFrame = Infinity, maxFrame = 0;
  for (let start = 0, frame = 0; start < n; start += BLOCK, frame++) {
    const len = Math.min(BLOCK, n - start);
    const blocks = ints.map((c) => c.subarray(start, start + len));
    // stereo decorrelation: independent, left/side, right/side or mid/side, whichever is smallest
    let assign = nc - 1;
    let subs: { x: Int32Array; bits: number }[] = blocks.map((x) => ({ x, bits }));
    if (nc === 2) {
      const [l, r] = blocks;
      const side = new Int32Array(len), mid = new Int32Array(len);
      for (let i = 0; i < len; i++) { side[i] = l[i] - r[i]; mid[i] = (l[i] + r[i]) >> 1; }
      const cost = [subframe(l, bits, null), subframe(r, bits, null), subframe(side, bits + 1, null), subframe(mid, bits, null)];
      const options = [
        { a: 1, c: cost[0] + cost[1], s: [{ x: l, bits }, { x: r, bits }] },
        { a: 8, c: cost[0] + cost[2], s: [{ x: l, bits }, { x: side, bits: bits + 1 }] },
        { a: 9, c: cost[2] + cost[1], s: [{ x: side, bits: bits + 1 }, { x: r, bits }] },
        { a: 10, c: cost[3] + cost[2], s: [{ x: mid, bits }, { x: side, bits: bits + 1 }] },
      ];
      const best = options.reduce((a, b) => (b.c < a.c ? b : a));
      assign = best.a;
      subs = best.s;
    }
    const frameStart = w.pos;
    w.bits(0xfff8 >> 2, 14); // sync code + reserved
    w.bits(0, 2); // reserved, fixed block size
    w.bits(len === BLOCK ? 0b1100 : 0b0111, 4);
    w.bits(SR_CODES[sr] ?? 0, 4);
    w.bits(assign, 4);
    w.bits(bits === 16 ? 0b100 : 0b110, 3);
    w.bits(0, 1);
    utf8Number(w, frame);
    if (len !== BLOCK) w.bits(len - 1, 16);
    w.bits(crc8(w.buf, frameStart, w.pos), 8);
    for (const s of subs) subframe(s.x, s.bits, w);
    w.align();
    w.bits(crc16(w.buf, frameStart, w.pos), 16);
    const size = w.pos - frameStart;
    minFrame = Math.min(minFrame, size);
    maxFrame = Math.max(maxFrame, size);
  }
  const out = w.buf.slice(0, w.pos);
  if (maxFrame > 0) {
    for (let i = 0; i < 3; i++) {
      out[frameSizesAt + i] = (minFrame >> (16 - 8 * i)) & 255;
      out[frameSizesAt + 3 + i] = (maxFrame >> (16 - 8 * i)) & 255;
    }
  }
  return out;
}

/** MD5 of the interleaved little-endian signed samples: FLAC's signature of the unencoded audio */
function pcmMd5(ints: Int32Array[], bits: number): Uint8Array {
  const bps = bits / 8, n = ints[0].length, nc = ints.length;
  const h = new Md5();
  const chunk = new Uint8Array(BLOCK * nc * bps);
  for (let start = 0; start < n; start += BLOCK) {
    const len = Math.min(BLOCK, n - start);
    let o = 0;
    for (let i = start; i < start + len; i++) for (let c = 0; c < nc; c++) { const s = ints[c][i]; for (let b = 0; b < bps; b++) chunk[o++] = (s >> (8 * b)) & 255; }
    h.update(chunk.subarray(0, o));
  }
  return h.digest();
}

const MD5_S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const MD5_K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);

/** Incremental MD5 (RFC 1321). */
export class Md5 {
  private h = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476];
  private buf = new Uint8Array(64);
  private fill = 0;
  private len = 0;
  private m = new Uint32Array(16);

  update(data: Uint8Array): this {
    this.len += data.length;
    let i = 0;
    if (this.fill) {
      const take = Math.min(64 - this.fill, data.length);
      this.buf.set(data.subarray(0, take), this.fill);
      this.fill += take;
      i = take;
      if (this.fill < 64) return this;
      this.block(this.buf, 0);
      this.fill = 0;
    }
    for (; i + 64 <= data.length; i += 64) this.block(data, i);
    this.buf.set(data.subarray(i), 0);
    this.fill = data.length - i;
    return this;
  }

  digest(): Uint8Array {
    const bitsLo = (this.len * 8) >>> 0, bitsHi = Math.floor(this.len / 2 ** 29);
    const tail = new Uint8Array(this.fill < 56 ? 64 : 128);
    tail.set(this.buf.subarray(0, this.fill));
    tail[this.fill] = 0x80;
    const tv = new DataView(tail.buffer);
    tv.setUint32(tail.length - 8, bitsLo, true);
    tv.setUint32(tail.length - 4, bitsHi, true);
    for (let o = 0; o < tail.length; o += 64) this.block(tail, o);
    const out = new Uint8Array(16);
    const ov = new DataView(out.buffer);
    this.h.forEach((v, i) => ov.setUint32(i * 4, v >>> 0, true));
    return out;
  }

  private block(d: Uint8Array, off: number): void {
    const m = this.m;
    for (let i = 0; i < 16; i++) { const p = off + i * 4; m[i] = d[p] | (d[p + 1] << 8) | (d[p + 2] << 16) | (d[p + 3] << 24); }
    let [a, b, c, dd] = this.h;
    for (let i = 0; i < 64; i++) {
      let f: number, g: number;
      if (i < 16) { f = (b & c) | (~b & dd); g = i; }
      else if (i < 32) { f = (dd & b) | (~dd & c); g = (5 * i + 1) & 15; }
      else if (i < 48) { f = b ^ c ^ dd; g = (3 * i + 5) & 15; }
      else { f = c ^ (b | ~dd); g = (7 * i) & 15; }
      const tmp = dd;
      dd = c;
      c = b;
      const x = (a + f + MD5_K[i] + m[g]) | 0;
      const s = MD5_S[(i >> 4) * 4 + (i & 3)];
      b = (b + ((x << s) | (x >>> (32 - s)))) | 0;
      a = tmp;
    }
    this.h = [(this.h[0] + a) | 0, (this.h[1] + b) | 0, (this.h[2] + c) | 0, (this.h[3] + dd) | 0];
  }
}

export const md5 = (data: Uint8Array): Uint8Array => new Md5().update(data).digest();
