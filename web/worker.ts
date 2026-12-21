// All synthesis runs here, off the UI thread. It is the same core the CLI and the MCP server use,
// so what you hear in the browser is byte-for-byte what they write to disk.
/// <reference types="vite/client" />

import mp3Wasm from 'wasm-media-encoders/wasm/mp3?url';
import oggWasm from 'wasm-media-encoders/wasm/ogg?url';
import { encodeAudio, type WasmSource } from '../src/codecs';
import {
  autoBalance, composeSong, detectPitch, getPatch, makeSfx, mixReport, renderPatch, renderSfx, renderSong, renderTone,
  type ComposeOpts, type Patch, type SfxDef, type SfxKind, type Song, type Stereo,
} from '../src/core';

type Req = { id: number; type: string; p: any };

const ctx = self as unknown as { postMessage: (m: unknown, t?: Transferable[]) => void; onmessage: ((e: MessageEvent<Req>) => void) | null };

function reply(id: number, result: Record<string, unknown>, st?: Stereo): void {
  ctx.postMessage({ id, result: st ? { ...result, l: st.l, r: st.r, sr: st.sr } : result }, st ? [st.l.buffer, st.r.buffer] : []);
}

// the MP3 and OGG encoders are separate files in the build, fetched the first time someone exports to them
const webWasm: WasmSource = async (format) => {
  const res = await fetch(format === 'mp3' ? mp3Wasm : oggWasm);
  if (!res.ok) throw new Error(`could not load the ${format} encoder (${res.status})`);
  return res.arrayBuffer();
};

ctx.onmessage = async (e) => {
  const { id, type, p } = e.data;
  try {
    switch (type) {
      case 'encode': {
        const enc = await encodeAudio({ l: p.l, r: p.r, sr: p.sr }, p.opts, webWasm);
        ctx.postMessage({ id, result: enc }, [enc.bytes.buffer]);
        break;
      }
      case 'note': {
        const patch: Patch = typeof p.patch === 'string' ? getPatch(p.patch) : p.patch;
        reply(id, {}, renderPatch(patch, { note: p.note, dur: p.dur, vel: p.vel, sr: p.sr }));
        break;
      }
      case 'sfx': {
        const def: SfxDef = p.def ?? makeSfx(p.kind as SfxKind, p.seed, { pitch: p.pitch, length: p.length });
        reply(id, { def }, renderSfx(def, { seed: p.seed, sr: p.sr }));
        break;
      }
      case 'tone': {
        const st = renderTone(p.def, { sr: p.sr });
        const one = p.def.tones.length === 1 && !p.def.tones[0].hz2 && !p.def.tones[0].beat;
        reply(id, { measured: one ? detectPitch(st.l.subarray(0, 16384), st.sr, 10, 4000) : 0 }, st);
        break;
      }
      case 'compose': {
        const song = composeSong(p.opts as ComposeOpts);
        const st = renderSong(song, { sr: p.sr, onProgress: (f, label) => ctx.postMessage({ id, progress: f, label }) });
        reply(id, { song }, st);
        break;
      }
      case 'song': {
        const song = p.song as Song;
        const st = renderSong(song, { sr: p.sr, onProgress: (f, label) => ctx.postMessage({ id, progress: f, label }) });
        reply(id, {}, st);
        break;
      }
      case 'report':
        reply(id, { report: mixReport(p.song as Song, 22050) });
        break;
      case 'balance':
        reply(id, { song: autoBalance(p.song as Song) });
        break;
      default:
        throw new Error(`unknown request ${type}`);
    }
  } catch (err) {
    ctx.postMessage({ id, error: (err as Error).message });
  }
};
