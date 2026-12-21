// Export format picker (top bar) and the download path every export button uses.
// Encoding runs in the worker: FLAC, MP3 and OGG of a long track take a moment.
import type { EncodeOpts, Encoded, Stereo } from '../src/core';
import { downloadBlob } from './audio';
import { call } from './rpc';

// labels stay short: the picker sits in the crowded top bar. bits per sample; 32f = 32-bit float; k = kbps (MP3/OGG VBR averages)
export const PRESETS = [
  { id: 'wav16', label: 'WAV 16', short: 'WAV', opts: { format: 'wav', bits: 16 } },
  { id: 'wav24', label: 'WAV 24', short: 'WAV', opts: { format: 'wav', bits: 24 } },
  { id: 'wav32', label: 'WAV 32f', short: 'WAV', opts: { format: 'wav', bits: 32 } },
  { id: 'aiff16', label: 'AIFF 16', short: 'AIFF', opts: { format: 'aiff', bits: 16 } },
  { id: 'flac16', label: 'FLAC 16', short: 'FLAC', opts: { format: 'flac', bits: 16 } },
  { id: 'flac24', label: 'FLAC 24', short: 'FLAC', opts: { format: 'flac', bits: 24 } },
  { id: 'ogg', label: 'OGG 192k', short: 'OGG', opts: { format: 'ogg', quality: 6 } },
  { id: 'ogg_small', label: 'OGG 96k', short: 'OGG', opts: { format: 'ogg', quality: 2 } },
  { id: 'mp3', label: 'MP3 165k', short: 'MP3', opts: { format: 'mp3', quality: 6 } },
  { id: 'mp3_128', label: 'MP3 128k', short: 'MP3', opts: { format: 'mp3', bitrate: 128 } },
] as const satisfies readonly { id: string; label: string; short: string; opts: EncodeOpts }[];

type Preset = (typeof PRESETS)[number];
const KEY = 'synthforge.export';
const MONO_KEY = 'synthforge.export.mono';
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* only for this visit */ } },
};

let preset: Preset = PRESETS.find((p) => p.id === store.get(KEY)) ?? PRESETS[0];
let mono = store.get(MONO_KEY) === '1';
const buttons: HTMLElement[] = [];

function label(): void {
  for (const b of buttons) b.textContent = `⤓ ${preset.short}`;
}

/** Fills the format <select> and the mono box, and keeps the export buttons' labels in step. */
export function mountExport(select: HTMLSelectElement, monoBox: HTMLInputElement, exportButtons: HTMLElement[]): void {
  for (const p of PRESETS) select.add(new Option(p.label, p.id));
  select.value = preset.id;
  monoBox.checked = mono;
  buttons.push(...exportButtons);
  label();
  select.addEventListener('change', () => {
    preset = PRESETS.find((p) => p.id === select.value) ?? PRESETS[0];
    store.set(KEY, preset.id);
    label();
  });
  monoBox.addEventListener('change', () => {
    mono = monoBox.checked;
    store.set(MONO_KEY, mono ? '1' : '0');
  });
}

export const exportLabel = (): string => preset.label;

/** Encodes `st` in the chosen format and downloads it as `<base>.<ext>`. */
export async function exportAudio(st: Stereo, base: string): Promise<void> {
  // the arrays are copied to the worker, not transferred: the page keeps playing them
  const enc = await call<Encoded>('encode', { l: st.l, r: st.r, sr: st.sr, opts: { ...preset.opts, mono } });
  downloadBlob(`${base}.${enc.ext}`, enc.bytes, enc.mime);
}
