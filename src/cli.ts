// SynthForge command line. Run with `npm run cli -- <command>` or `npx tsx src/cli.ts <command>`.

import { analyze } from './core/analyze';
import { lintAudio, type LintOpts } from './core/lint';
import { renderSpectrogram } from './core/spectrogram';
import { BANK, FAMILIES, getPatch, listPatches } from './core/bank';
import { STYLES, composeSong, type Style } from './core/compose';
import { SFX_KINDS, makeSfx, renderSfx, toMono, type SfxKind } from './core/sfx';
import { renderPatch, renderSong } from './core/song';
import { TONE_WAVES, parseToneList, renderTone } from './core/tone';
import type { Patch, SfxDef, Song, Stereo } from './core/types';
import { AUDIO_FORMATS, FORMAT_INFO, formatFromName, parseFormat, withExt, type EncodeOpts } from './core/encode';
import { NEXUS_MUSIC, NEXUS_SFX, nexusSfxDef, nexusSong } from './game/nexus';
import { encodePng, readJsonFile, readWavFile, resolveOut, writeAudioFile, writeJsonFile } from './node/io';
import { existsSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const HELP = `SynthForge - sounds from nothing

  note <patch-id|file.json> [--note A4] [--dur 1] [--vel 0.8] [--out name.wav]
  sfx <kind|file.json> [--seed 1] [--pitch 1] [--length 1] [--out name.wav]
  tone <hz[+hz...]> [--wave sine] [--dur 5] [--sat 0.4] [--beat 0.8] [--glide 30] [--loop] [--out name.wav]   exact frequencies, e.g. tone 40 or tone 40+80+120
  compose <style> [--key A] [--scale minor] [--bpm 110] [--bars 16] [--seed 1] [--loop] [--out song.wav] [--json song.json]
  song <file.json> [--out name.wav]
  convert <file.wav> [out.ogg]   re-encode a WAV (path relative to the current folder) into another format
  analyze <file.wav>         measurements and lint findings
  view <file.wav> [--start 0] [--end 10] [--width 1100] [--out name.png]   waveform + spectrogram picture
  list [words...] [--family lead] [--limit 40]
  game [dir]                 render the whole NexusCrawler sound pack (default out/game)

Export options for every command that writes audio:
  --format wav|aiff|flac|mp3|ogg   (default: the extension of --out, else wav)
  --bits 8|16|24|32                wav/aiff/flac sample size, wav 32 = float (default 16)
  --quality 0..10                  mp3/ogg VBR quality (default 6: mp3 ~165 kbps, ogg ~192 kbps)
  --bitrate 128                    mp3 constant bitrate in kbps instead of VBR
  --mono                           downmix to one channel

styles: ${STYLES.join(', ')}
sfx kinds: ${SFX_KINDS.join(', ')}
formats: ${AUDIO_FORMATS.map((f) => `${f} (${FORMAT_INFO[f].label})`).join(', ')}
Output paths are relative to out/.`;

function parse(argv: string[]): { pos: string[]; flags: Record<string, string> } {
  const pos: string[] = [];
  const flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) flags[a.slice(2)] = 'true';
      else { flags[a.slice(2)] = next; i++; }
    } else pos.push(a);
  }
  return { pos, flags };
}

function report(path: string, st: Stereo, lint: LintOpts = {}): void {
  const s = analyze(st.l, st.r, st.sr);
  console.log(`wrote ${path}`);
  console.log(`  ${s.durationSec}s  peak ${s.peakDb} dB  rms ${s.rmsDb} dB  pitch ${s.pitchNote ?? '-'} (${s.pitchHz} Hz)  centroid ${s.centroidHz} Hz`);
  for (const f of lintAudio(st.l, st.r, st.sr, lint)) console.log(`  ${f.level.padEnd(5)} ${f.code}: ${f.message}`);
}

/** export options from the flags; the format comes from --format, else from the --out extension */
function exportOpts(flags: Record<string, string>, mono = false): EncodeOpts {
  const opt = (k: string) => (flags[k] !== undefined && flags[k] !== 'true' ? Number(flags[k]) : undefined);
  return {
    format: flags.format ? parseFormat(flags.format) : (flags.out && formatFromName(flags.out)) || undefined,
    bits: opt('bits'),
    quality: opt('quality'),
    bitrate: opt('bitrate'),
    mono: flags.mono === 'true' || mono,
  };
}

/** writes `st` to `out` (a name ending in .wav is given the chosen format's extension), prints the measurements and lint findings */
async function save(out: string, st: Stereo, opts: EncodeOpts, lint: LintOpts = {}): Promise<void> {
  const path = await writeAudioFile(opts.format ? withExt(out, opts.format) : out, st, opts);
  report(path, st, lint);
}

async function main(): Promise<void> {
  const { pos, flags } = parse(process.argv.slice(2));
  const cmd = pos.shift();
  const num = (k: string, d: number) => (flags[k] !== undefined ? Number(flags[k]) : d);
  const ex = exportOpts(flags);
  switch (cmd) {
    case 'note': {
      const ref = pos[0];
      if (!ref) throw new Error('note: patch id or json file required');
      const patch: Patch = ref.endsWith('.json') ? readJsonFile<Patch>(ref) : getPatch(ref);
      const st = renderPatch(patch, { note: flags.note ?? 'A4', dur: num('dur', 1), vel: num('vel', 0.8) });
      const out = resolveOut(flags.out, `note_${(patch.id ?? 'patch').replace(/[^\w.-]/g, '_')}.wav`);
      await save(out, st, ex, { kind: 'sfx' });
      break;
    }
    case 'sfx': {
      const ref = pos[0];
      if (!ref) throw new Error('sfx: kind or json file required');
      const def: SfxDef = ref.endsWith('.json') ? readJsonFile<SfxDef>(ref) : makeSfx(ref as SfxKind, num('seed', 1), { pitch: num('pitch', 1), length: num('length', 1) });
      const st = renderSfx(def, { seed: num('seed', 1) });
      const out = resolveOut(flags.out, `sfx_${def.id ?? 'custom'}.wav`);
      await save(out, st, ex, { kind: 'sfx', loop: def.loop });
      if (flags.json) writeJsonFile(resolveOut(flags.json, 'sfx.json'), def);
      break;
    }
    case 'tone': {
      const ref = pos[0];
      if (!ref) throw new Error('tone: frequency in Hz required, e.g. tone 40');
      const tones = parseToneList(ref).map((x) => ({ ...x, wave: x.wave === 'sine' && flags.wave ? flags.wave : x.wave, beat: flags.beat ? num('beat', 0) : undefined, hz2: flags.glide ? num('glide', x.hz) : undefined }));
      const st = renderTone({ tones, dur: num('dur', 5), sat: num('sat', 0), loop: flags.loop === 'true' });
      const out = resolveOut(flags.out, `tone_${ref.replace(/[^\w.]+/g, '_')}hz.wav`);
      await save(out, st, ex, { kind: 'tone', loop: flags.loop === 'true' });
      break;
    }
    case 'compose': {
      const style = pos[0] as Style;
      if (!STYLES.includes(style)) throw new Error(`compose: style must be one of ${STYLES.join(', ')}`);
      const song = composeSong({
        style, key: flags.key, scale: flags.scale, bpm: flags.bpm ? Number(flags.bpm) : undefined,
        bars: num('bars', 16), seed: num('seed', 1), loop: flags.loop === 'true', intro: flags.nointro ? false : undefined,
      });
      const base = `${style}_${song.meta?.key}_${song.bpm}bpm_s${song.seed}`;
      if (flags.json) writeJsonFile(resolveOut(flags.json, `${base}.json`), song);
      const t0 = Date.now();
      const st = renderSong(song);
      await save(resolveOut(flags.out, `${base}.wav`), st, ex, { kind: 'music', loop: flags.loop === 'true' });
      console.log(`  ${song.title}  ${song.bars} bars @ ${song.bpm} bpm, ${song.tracks.length} tracks, rendered in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
      break;
    }
    case 'song': {
      const song = readJsonFile<Song>(pos[0]);
      const st = renderSong(song);
      await save(resolveOut(flags.out, 'song.wav'), st, ex, { kind: 'music', loop: song.loop });
      break;
    }
    case 'convert': {
      const src = pos[0];
      if (!src) throw new Error('convert: a .wav file is required');
      const w = readWavFile(src);
      const st: Stereo = { l: w.l, r: w.r ?? w.l, sr: w.sr };
      const target = pos[1] ?? flags.out;
      const opts = { ...ex, format: flags.format ? ex.format : (target && formatFromName(target)) || ex.format };
      if (!opts.format) throw new Error('convert: give --format or an output name with an extension, e.g. convert boom.wav boom.ogg');
      await save(resolveOut(target, withExt(basename(src), opts.format)), st, { ...opts, mono: opts.mono || !w.r });
      break;
    }
    case 'analyze': {
      const w = readWavFile(existsSync(pos[0]) ? pos[0] : resolveOut(pos[0], pos[0]));
      console.log(JSON.stringify({ ...analyze(w.l, w.r, w.sr), lint: lintAudio(w.l, w.r, w.sr, {}) }, null, 2));
      break;
    }
    case 'view': {
      if (!pos[0]) throw new Error('view: wav file required');
      const w = readWavFile(existsSync(pos[0]) ? pos[0] : resolveOut(pos[0], pos[0]));
      const im = renderSpectrogram(w.l, w.r, w.sr, { start: flags.start ? num('start', 0) : undefined, end: flags.end ? num('end', 0) : undefined, width: flags.width ? num('width', 1100) : undefined });
      const out = resolveOut(flags.out, pos[0].replace(/^.*[\\/]/, '').replace(/\.wav$/i, '') + '.png');
      writeFileSync(out, encodePng(im.rgba, im.width, im.height));
      console.log(`wrote ${out}  (${im.startSec}-${im.endSec} s, ${im.fminHz}-${im.fmaxHz} Hz log axis, brightest ${im.refDb} dB)`);
      break;
    }
    case 'list': {
      const r = listPatches({ query: pos.join(' '), family: flags.family, limit: num('limit', 40) });
      console.log(`${r.total} of ${BANK.length} patches (families: ${FAMILIES.join(', ')})`);
      for (const p of r.items) console.log(' ', p.id);
      break;
    }
    case 'game': {
      const dir = pos[0] ?? 'game';
      const ext = FORMAT_INFO[ex.format ?? 'wav'].ext;
      for (const id of Object.keys(NEXUS_SFX)) {
        const st = renderSfx(nexusSfxDef(id), { seed: NEXUS_SFX[id].seed });
        await writeAudioFile(resolveOut(join(dir, `${id}.${ext}`), ''), st, { ...ex, mono: true });
        console.log(`sfx   ${id.padEnd(12)} ${(st.l.length / st.sr).toFixed(2)}s`);
      }
      for (const id of Object.keys(NEXUS_MUSIC)) {
        const song = nexusSong(id);
        const st = renderSong(song);
        await writeAudioFile(resolveOut(join(dir, `${id}.${ext}`), ''), st, ex);
        writeJsonFile(resolveOut(join(dir, `${id}.song.json`), ''), song);
        console.log(`music ${id.padEnd(12)} ${(st.l.length / st.sr).toFixed(1)}s  ${song.bpm} bpm`);
      }
      console.log(`done: ${Object.keys(NEXUS_SFX).length} effects, ${Object.keys(NEXUS_MUSIC).length} loops -> out/${dir}`);
      break;
    }
    default:
      console.log(HELP);
  }
}

main().catch((e) => {
  console.error('error:', (e as Error).message);
  process.exit(1);
});
void toMono;
