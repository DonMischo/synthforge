import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { encodeWav, decodeWav, type WavFormat } from '../core/wav';
import { formatFromName, type EncodeOpts } from '../core/encode';
import type { Stereo } from '../core/types';
import { encodeAudio, type WasmSource } from '../codecs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const OUT_DIR = process.env.SYNTHFORGE_OUT ? resolve(process.env.SYNTHFORGE_OUT) : join(ROOT, 'out');

/**
 * Output paths are relative to out/. An absolute path is accepted only inside out/,
 * unless SYNTHFORGE_ALLOW_ABS=1 is set (the MCP server never writes elsewhere by default).
 */
export function resolveOut(p: string | undefined, fallback: string): string {
  const name = p && p.trim() ? p : fallback;
  const full = isAbsolute(name) ? resolve(name) : resolve(OUT_DIR, name);
  const rel = relative(OUT_DIR, full);
  if ((rel.startsWith('..') || isAbsolute(rel)) && process.env.SYNTHFORGE_ALLOW_ABS !== '1') {
    throw new Error(`refusing to write outside ${OUT_DIR} (set SYNTHFORGE_ALLOW_ABS=1 to allow): ${full}`);
  }
  return full;
}

export function writeWavFile(path: string, st: Stereo, opts: { mono?: boolean; format?: WavFormat } = {}): string {
  mkdirSync(dirname(path), { recursive: true });
  let bytes: Uint8Array<ArrayBuffer>;
  if (opts.mono) {
    const m = new Float32Array(st.l.length);
    for (let i = 0; i < m.length; i++) m[i] = (st.l[i] + st.r[i]) * 0.5;
    bytes = encodeWav(m, null, st.sr, opts.format);
  } else bytes = encodeWav(st.l, st.r, st.sr, opts.format);
  writeFileSync(path, bytes);
  return path;
}

/** The MP3 and OGG encoder binaries, read from the wasm-media-encoders package. */
export const nodeWasm: WasmSource = async (format) => {
  const require = createRequire(import.meta.url);
  return readFileSync(require.resolve(`wasm-media-encoders/wasm/${format}`));
};

/**
 * Writes audio in any supported format. The format is `opts.format`, else the file extension, else WAV;
 * the file gets that format's extension.
 */
export async function writeAudioFile(path: string, st: Stereo, opts: EncodeOpts = {}): Promise<string> {
  const format = opts.format ?? formatFromName(path) ?? 'wav';
  const enc = await encodeAudio(st, { ...opts, format }, nodeWasm);
  const file = formatFromName(path) === format ? path : `${path.replace(/\.(wav|aiff?|flac|mp3|ogg|oga)$/i, '')}.${enc.ext}`;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, enc.bytes);
  return file;
}

export function readWavFile(path: string): ReturnType<typeof decodeWav> {
  return decodeWav(new Uint8Array(readFileSync(path)));
}

export function writeJsonFile(path: string, data: unknown): string {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 1));
  return path;
}

export function readJsonFile<T = unknown>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}
