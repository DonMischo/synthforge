// One entry point for every export format. WAV, AIFF and FLAC come from the core (pure TypeScript); MP3 and
// OGG Vorbis use the reference LAME and libvorbis encoders compiled to WebAssembly (package wasm-media-encoders).
// The caller says where the .wasm binaries come from (a file in Node, a URL in the browser), so this module has
// no Node or browser APIs either and the web build only ships the binaries as separate files, fetched on first use.

import { createEncoder, type WasmMediaEncoder } from 'wasm-media-encoders';
import { FORMAT_INFO, LOSSY_FORMATS, channelsOf, encodeLossless, type EncodeOpts, type Encoded } from './core/encode';
import type { Stereo } from './core/types';

export type LossyFormat = 'mp3' | 'ogg';
/** Returns the encoder binary for a lossy format (bytes or a compiled module). Called once per format. */
export type WasmSource = (format: LossyFormat) => Promise<ArrayBuffer | Uint8Array | WebAssembly.Module>;

/** Default VBR quality on the 0..10 scale: MP3 about 165 kbps (LAME V4), OGG Vorbis about 192 kbps (q6). */
export const DEFAULT_QUALITY = 6;
const MP3_BITRATES = [8, 16, 24, 32, 40, 48, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] as const;
// a fixed stream serial number keeps OGG output deterministic (the library picks a random one otherwise)
const OGG_SERIAL = 0x53594e46;

const encoders = new Map<LossyFormat, Promise<WasmMediaEncoder<'audio/mpeg'> | WasmMediaEncoder<'audio/ogg'>>>();

function encoder(format: LossyFormat, wasm: WasmSource) {
  let e = encoders.get(format);
  if (!e) {
    e = wasm(format).then((bin) => createEncoder(format === 'mp3' ? 'audio/mpeg' : 'audio/ogg', bin as ArrayBuffer));
    e.catch(() => encoders.delete(format));
    encoders.set(format, e);
  }
  return e;
}

/** Encodes to any format. Lossless formats need no `wasm`; MP3 and OGG do. */
export async function encodeAudio(st: Stereo, opts: EncodeOpts = {}, wasm?: WasmSource): Promise<Encoded> {
  const format = opts.format ?? 'wav';
  if (!LOSSY_FORMATS.includes(format)) return encodeLossless(st, opts);
  if (!wasm) throw new Error(`${format} export needs the encoder binary (WasmSource)`);
  const ch = channelsOf(st, opts.mono);
  const q = Math.min(10, Math.max(0, opts.quality ?? DEFAULT_QUALITY));
  const enc = await encoder(format as LossyFormat, wasm);
  const base = { sampleRate: st.sr, channels: ch.length as 1 | 2 };
  if (format === 'mp3') {
    let params: object;
    if (opts.bitrate !== undefined) {
      // nearest bitrate LAME offers
      const b = MP3_BITRATES.reduce((a, x) => (Math.abs(x - opts.bitrate!) < Math.abs(a - opts.bitrate!) ? x : a));
      params = { bitrate: b };
    } else params = { vbrQuality: Math.min(9.99, (10 - q) * 0.999) }; // LAME: 0 best .. 9.999 smallest
    (enc as WasmMediaEncoder<'audio/mpeg'>).configure({ ...base, ...params });
  } else {
    (enc as WasmMediaEncoder<'audio/ogg'>).configure({ ...base, vbrQuality: q, oggSerialNo: OGG_SERIAL });
  }
  // encode in slices; the encoder owns its output buffer, so every piece is copied
  const parts: Uint8Array[] = [];
  let total = 0;
  const step = 1 << 16;
  const keep = (piece: Uint8Array) => { parts.push(piece.slice()); total += piece.length; };
  for (let i = 0; i < ch[0].length; i += step) keep(enc.encode(ch.map((c) => c.subarray(i, i + step))));
  keep(enc.finalize());
  const bytes = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { bytes.set(p, o); o += p.length; }
  return { bytes, format, ext: FORMAT_INFO[format].ext, mime: FORMAT_INFO[format].mime };
}
