import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  ALIASES, BANK, FAMILIES, SFX_KINDS, STYLES, TABLE_SIZE, WAVE_NAMES, analyze, applyFx, composeSong, decodeWav, detectPitch,
  encodeWav, fingerprint, getPatch, getWave, makeSfx, mixReport, mtof, parseSteps, peakOf, renderNote, renderPatch, renderSfx,
  lintAudio, renderSong, renderSpectrogram, renderTone, singleCycle,
} from '../src/core';
import type { Patch } from '../src/core';
import { NEXUS_MUSIC, NEXUS_SFX, nexusSfxDef } from '../src/game/nexus';

const finite = (a: Float32Array) => a.every((x) => Number.isFinite(x));

test('every wavetable is 1024 samples and band-limited per octave', () => {
  assert.equal(TABLE_SIZE, 1024);
  assert.ok(WAVE_NAMES.length >= 34);
  for (const name of WAVE_NAMES) {
    const ws = getWave(name, 44100);
    assert.ok(ws.levels.length >= 9, `${name} has mip levels`);
    for (const t of ws.levels) assert.equal(t.length, TABLE_SIZE + 1);
    assert.equal(singleCycle(name).length, TABLE_SIZE);
    assert.ok(peakOf(ws.levels[0]) <= 1.0001, `${name} normalized`);
  }
});

test('the tone bank has at least 1024 distinct, audible patches', () => {
  assert.ok(BANK.length >= 1024, `bank has ${BANK.length}`);
  const ids = new Set(BANK.map((p) => p.id));
  assert.equal(ids.size, BANK.length, 'unique ids');
  assert.ok(FAMILIES.length >= 10);
  for (const [alias] of Object.entries(ALIASES)) assert.doesNotThrow(() => getPatch(alias), alias);

  const prints = new Map<string, string>();
  for (const p of BANK) {
    const st = renderPatch(p, { note: p.family === 'drums' ? 'C4' : 'A3', dur: 0.3, sr: 22050 });
    assert.ok(finite(st.l) && finite(st.r), `${p.id} finite`);
    const peak = Math.max(peakOf(st.l), peakOf(st.r));
    assert.ok(peak <= 1.0001, `${p.id} peak ${peak}`);
    assert.ok(peak > 0.01, `${p.id} audible (peak ${peak})`);
    const a = analyze(st.l, st.r, st.sr);
    assert.ok(a.rms > 1e-4, `${p.id} rms ${a.rms}`);
    assert.ok(Math.abs(a.dcOffset) < 0.06, `${p.id} dc ${a.dcOffset}`);
    const fp = fingerprint(st.l);
    assert.ok(!prints.has(fp), `${p.id} sounds identical to ${prints.get(fp)}`);
    prints.set(fp, p.id as string);
  }
  assert.equal(prints.size, BANK.length);
});

test('oscillators play the pitch that was asked for (A4 = 440 Hz)', () => {
  const cases: [string, Patch][] = [
    ['saw', { engine: 'sub', osc: [{ wave: 'saw' }] }],
    ['square', { engine: 'sub', osc: [{ wave: 'square' }] }],
    ['pulse', { engine: 'sub', osc: [{ wave: 'pulse', pw: 0.3 }] }],
    ['sine', { engine: 'sub', osc: [{ wave: 'sine' }] }],
    ['super', { engine: 'sub', osc: [{ wave: 'saw', unison: 5, spread: 12 }] }],
    ['fm', { engine: 'fm', fm: { ratio: 2, index: 2, indexDecay: 0.4 } }],
    ['pluck', { engine: 'pluck', pluck: { decay: 2, damp: 0.4 } }],
    ['voice', { engine: 'formant', formant: { vowel: 'a' } }],
  ];
  for (const [name, p] of cases) {
    const buf = renderNote(p, { freq: 440, dur: 1, sr: 44100 });
    const f = detectPitch(buf, 44100);
    assert.ok(Math.abs(f - 440) < 4.4, `${name}: detected ${f} Hz`);
  }
  for (const midi of [36, 48, 60, 72, 84]) {
    const f0 = mtof(midi);
    const f = detectPitch(renderNote({ engine: 'sub', osc: [{ wave: 'saw' }] }, { freq: f0, dur: 1 }), 44100);
    assert.ok(Math.abs(f / f0 - 1) < 0.01, `midi ${midi}: ${f} vs ${f0}`);
  }
});

test('band-limited oscillators do not alias at high pitch', () => {
  const buf = renderNote({ engine: 'sub', osc: [{ wave: 'saw' }], amp: { a: 0.001, d: 0.1, s: 1, r: 0.05 } }, { freq: 3951, dur: 1 });
  const a = analyze(buf, null, 44100);
  // a 3.95 kHz saw has only 5 harmonics under Nyquist; nothing should sit below the fundamental
  assert.ok(a.bands.sub + a.bands.low < 0.005, `alias energy ${a.bands.sub + a.bands.low}`);
});

test('rendering is deterministic', () => {
  const p = getPatch('lead.super.open.wide.vib');
  const a = renderNote(p, { freq: 440, dur: 0.5, seed: 3 });
  const b = renderNote(p, { freq: 440, dur: 0.5, seed: 3 });
  assert.equal(fingerprint(a), fingerprint(b));
  const c = renderNote(p, { freq: 440, dur: 0.5, seed: 4 });
  assert.notEqual(fingerprint(a), fingerprint(c), 'different seed, different unison phases');
  const s1 = renderSfx(makeSfx('explosion', 5));
  const s2 = renderSfx(makeSfx('explosion', 5));
  assert.equal(fingerprint(s1.l), fingerprint(s2.l));
});

test('wav files round-trip and the header is valid', () => {
  const l = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i * 0.1) * 0.5);
  const r = Float32Array.from({ length: 1000 }, (_, i) => Math.cos(i * 0.1) * 0.5);
  for (const fmt of ['pcm16', 'pcm24', 'float32'] as const) {
    const bytes = encodeWav(l, r, 44100, fmt);
    assert.equal(String.fromCharCode(...bytes.slice(0, 4)), 'RIFF');
    assert.equal(String.fromCharCode(...bytes.slice(8, 12)), 'WAVE');
    const back = decodeWav(bytes);
    assert.equal(back.sr, 44100);
    assert.equal(back.channels, 2);
    assert.equal(back.l.length, 1000);
    assert.ok(Math.abs(back.l[100] - l[100]) < 1e-3);
    assert.ok(Math.abs(back.r![100] - r[100]) < 1e-3);
  }
});

test('every sfx kind renders finite, audible, normalized audio', () => {
  for (const kind of SFX_KINDS) {
    const st = renderSfx(makeSfx(kind, 3));
    assert.ok(finite(st.l) && finite(st.r), kind);
    const a = analyze(st.l, st.r, st.sr);
    assert.ok(a.peak > 0.5 && a.peak <= 0.86, `${kind} peak ${a.peak}`);
    assert.ok(a.rms > 0.005, `${kind} rms ${a.rms}`);
    assert.ok(a.durationSec > 0.01 && a.durationSec < 12, `${kind} duration ${a.durationSec}`);
  }
  const a = makeSfx('laser', 1), b = makeSfx('laser', 2);
  assert.notDeepEqual(a.layers, b.layers, 'seeds vary the sound');
});

test('the rain loop is seamless', () => {
  const st = renderSfx(makeSfx('rain', 1));
  const n = st.l.length;
  // a loop is seamless when the jump from the last to the first sample is no bigger than ordinary sample-to-sample noise
  let step = 0;
  for (let i = 1; i < 2000; i++) step += Math.abs(st.l[i] - st.l[i - 1]);
  step /= 1999;
  assert.ok(Math.abs(st.l[0] - st.l[n - 1]) < step * 8, `seam ${Math.abs(st.l[0] - st.l[n - 1])} vs ${step}`);
});

test('song loops are seamless too', () => {
  const song = composeSong({ style: 'synthwave', bars: 4, seed: 2, loop: true, intro: false });
  const st = renderSong(song, { sr: 22050 });
  const n = st.l.length;
  let step = 0;
  for (let i = 1; i < 4000; i++) step += Math.abs(st.l[i] - st.l[i - 1]);
  step /= 3999;
  assert.ok(Math.abs(st.l[0] - st.l[n - 1]) < Math.max(step * 12, 0.02), `seam ${Math.abs(st.l[0] - st.l[n - 1])} vs ${step}`);
});

test('the Nexus pack covers every sound the game loads', () => {
  const want = ['bolt','charge','click','dash','die','execute','explosion','fall','glitch','hack_fail','hack_ok','hack_open','heal','hit','hurt','levelup','parry','perfect','pickup','rail','rain','shield','shot','shot_enemy','song','splash','step','swing','talk','tick','vent'];
  for (const id of want) assert.ok(NEXUS_SFX[id], `sfx ${id}`);
  for (const id of ['music_boss', 'music_calm', 'music_choir', 'music_spire', 'music_sumps']) assert.ok(NEXUS_MUSIC[id], id);
  assert.ok(NEXUS_SFX.alarm && NEXUS_SFX.shot_player, 'ids the game plays that had no file');
  for (const id of Object.keys(NEXUS_SFX)) {
    const e = NEXUS_SFX[id];
    const st = renderSfx(nexusSfxDef(id), { seed: e.seed });
    const a = analyze(st.l, st.r, st.sr);
    assert.ok(a.rms > 0.005 && a.peakDb <= -0.9, id);
    if (e.maxDur) assert.ok(a.durationSec <= e.maxDur + 0.01, `${id} ${a.durationSec}s`);
    // matches the original asset level unless the 1 dB peak ceiling stops a very peaky sound
    assert.ok(a.rmsDb <= e.rms + 0.6 && (a.rmsDb >= e.rms - 0.6 || a.peakDb > -1.3 || id === 'glitch'), `${id} rms ${a.rmsDb} want ${e.rms}`);
  }
});

test('step notation parses notes, chords, ties, hits and velocity', () => {
  const r = parseSteps('C3 - - . E3+G3@0.5 x X o');
  assert.equal(r.length, 8);
  assert.deepEqual(r.steps[0], { step: 0, len: 3, midi: [48], vel: 0.8 });
  assert.deepEqual(r.steps[1].midi, [52, 55]);
  assert.equal(r.steps[1].vel, 0.5);
  assert.deepEqual(r.steps.slice(2).map((s) => s.vel), [0.8, 1, 0.45]);
});

test('effects keep audio finite and the limiter holds its ceiling', () => {
  const n = 44100;
  const l = Float32Array.from({ length: n }, (_, i) => Math.sin(i * 0.05) * (i > 10000 ? 2 : 0.2));
  const out = applyFx({ l, r: l.slice(), sr: 44100 }, [{ type: 'limiter', ceiling: -1 }]);
  assert.ok(peakOf(out.l) <= Math.pow(10, -1 / 20) + 1e-4);
  for (const type of ['reverb', 'delay', 'chorus', 'phaser', 'drive', 'crush', 'filter', 'comp', 'tremolo', 'autopan', 'widen', 'eq', 'ringmod', 'gain']) {
    const o = applyFx({ l: l.slice(), r: l.slice(), sr: 44100 }, [{ type }], { bpm: 120 });
    assert.ok(finite(o.l) && finite(o.r), type);
  }
  assert.throws(() => applyFx({ l, r: l, sr: 44100 }, [{ type: 'nope' }]), /unknown effect/);
});

test('every style composes, renders cleanly and is reproducible', () => {
  for (const style of STYLES) {
    const song = composeSong({ style, bars: 8, seed: 2 });
    assert.equal(song.bars, 8);
    assert.ok(song.tracks.length >= 2, style);
    const st = renderSong(song, { sr: 22050 });
    const a = analyze(st.l, st.r, st.sr);
    assert.ok(!a.hasNaN, style);
    assert.ok(a.peakDb <= -1.4 && a.peakDb >= -1.6, `${style} peak ${a.peakDb}`);
    assert.ok(a.rmsDb > -32, `${style} not too quiet: ${a.rmsDb}`);
    assert.ok(a.silentFraction < 0.2, `${style} silence ${a.silentFraction}`);
    assert.ok(a.durationSec >= (8 * 4 * 60) / song.bpm - 0.1, style);
    const again = composeSong({ style, bars: 8, seed: 2 });
    assert.deepEqual(again, song, `${style} reproducible`);
    assert.notDeepEqual(composeSong({ style, bars: 8, seed: 3 }).tracks, song.tracks, `${style} seed varies`);
  }
});

test('the mix report shows every track near the same loudness, in every style', () => {
  for (const style of STYLES) {
    const song = composeSong({ style, bars: 8, seed: 5, intro: false });
    const rep = mixReport(song, 22050);
    assert.equal(rep.tracks.length, song.tracks.length);
    const loud = rep.tracks.map((t) => t.loudnessDb);
    // gains are trims around an even loudness, so the spread is only the designed trims (drive no longer hides them)
    assert.ok(Math.max(...loud) - Math.min(...loud) < 16, `${style} spread ${loud}`);
    for (const tr of song.tracks) assert.ok((tr.gain ?? 1) > 0.04 && (tr.gain ?? 1) <= 4, `${style}/${tr.name} gain ${tr.gain}`);
  }
});

test('looping songs wrap their tail into the start', () => {
  const song = composeSong({ style: 'ambient', bars: 4, seed: 1, loop: true, intro: false });
  const st = renderSong(song, { sr: 22050 });
  assert.ok(Math.abs(st.l.length / st.sr - (4 * 4 * 60) / song.bpm) < 0.05);
});

test('no recorded audio ships with the source', () => {
  const bad: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(wav|mp3|ogg|flac|aif|aiff|m4a)$/i.test(f)) bad.push(p);
    }
  };
  for (const d of ['src', 'web', 'test']) walk(join(import.meta.dirname, '..', d));
  assert.deepEqual(bad, []);
});

test('the tone generator plays exactly the frequency asked for, down to 25 Hz', () => {
  for (const hz of [25, 40, 55, 110, 440, 3000]) {
    const st = renderTone({ tones: [{ hz }], dur: 3 }, { sr: 44100 });
    const f = detectPitch(st.l, st.sr, 20, 4000);
    assert.ok(Math.abs(f - hz) / hz < 0.012, `${hz} Hz came out as ${f}`);
    const a = analyze(st.l, st.r, st.sr);
    assert.equal(a.hasNaN, false);
    assert.ok(a.peak > 0.8 && a.peak <= 0.86);
  }
});

test('tone options: saturation adds harmonics, beating pulses, loops are seamless, bad input is refused', () => {
  const pure = analyze(...(() => { const s = renderTone({ tones: [{ hz: 40 }], dur: 2 }); return [s.l, s.r, s.sr] as const; })());
  const sat = analyze(...(() => { const s = renderTone({ tones: [{ hz: 40 }], dur: 2, sat: 0.7 }); return [s.l, s.r, s.sr] as const; })());
  assert.ok(pure.bands.low < 0.001 && sat.bands.low > 0.02, `harmonics above 120 Hz: ${pure.bands.low} -> ${sat.bands.low}`);

  const beat = renderTone({ tones: [{ hz: 40, beat: 2 }], dur: 2 }, { sr: 8000 });
  // two tones 2 Hz apart swell and fade twice a second: the loudest and quietest 100 ms windows differ a lot
  let hi = 0, lo = 1;
  const w = 800;
  for (let i = 0; i + w <= beat.l.length; i += w) {
    let e = 0;
    for (let k = 0; k < w; k++) e += beat.l[i + k] ** 2;
    e = Math.sqrt(e / w);
    hi = Math.max(hi, e); lo = Math.min(lo, e);
  }
  assert.ok(hi > lo * 4, `beating depth ${hi}/${lo}`);

  const loop = renderTone({ tones: [{ hz: 40 }], dur: 2.01, loop: true }, { sr: 44100 });
  const step = Math.abs(loop.l[1] - loop.l[0]);
  assert.ok(Math.abs(loop.l[0] - loop.l[loop.l.length - 1]) <= step * 1.5 + 1e-3, 'loop seam');
  assert.throws(() => renderTone({ tones: [{ hz: 0 }] }), /outside/);
  assert.throws(() => renderTone({ tones: [] }), /at least one/);
});

test('the reactor effect hums at 40 Hz and loops, the wobble bass follows its LFO', () => {
  const r = renderSfx(makeSfx('reactor', 1), { sr: 44100 });
  const f = detectPitch(r.l.subarray(0, 32768), r.sr, 20, 600);
  assert.ok(Math.abs(f - 40) < 2, `reactor hum ${f} Hz`);
  const a = analyze(r.l, r.r, r.sr);
  assert.ok(a.bands.sub > 0.9, 'almost all energy below 120 Hz');
  assert.ok(Math.abs(r.l[0] - r.l[r.l.length - 1]) < 0.1, 'reactor loop seam');

  // measure how fast the filter opens and closes: the brightness (energy of the sample-to-sample difference) rises and falls once per LFO cycle
  const wobbleHz = (id: string): number => {
    const st = renderPatch(getPatch(id), { note: 'A2', dur: 3, sr: 11025 });
    const x = st.l, win = 275, env: number[] = [];
    for (let i = 1; i + win <= x.length; i += win) { let e = 0; for (let k = 0; k < win; k++) { const d = x[i + k] - x[i + k - 1]; e += d * d; } env.push(Math.sqrt(e / win)); }
    const sm = env.map((_, i) => { let t = 0, n = 0; for (let k = -1; k <= 1; k++) if (env[i + k] !== undefined) { t += env[i + k]; n++; } return t / n; });
    const mean = sm.reduce((p, q) => p + q, 0) / sm.length;
    let c = 0; for (let i = 1; i < sm.length; i++) if ((sm[i - 1] - mean) * (sm[i] - mean) < 0) c++;
    return c / 2 / 3;
  };
  for (const [id, hz] of [['wobble.saw.r1.deep.sine', 1], ['wobble.saw.r2.deep.sine', 2], ['wobble.saw.r4.deep.sine', 4]] as const) {
    const m = wobbleHz(id);
    assert.ok(Math.abs(m - hz) < 0.35 * hz + 0.1, `${id} wobbles at ${m} Hz, expected ${hz}`);
  }
});

test('dubstep is half-time with a tempo-synced wobble', () => {
  const song = composeSong({ style: 'dubstep', key: 'F', bars: 16, seed: 4 });
  assert.ok(song.bpm >= 136 && song.bpm <= 146);
  const bass = song.tracks.find((t) => t.name === 'bass')!;
  const lfo = (bass.patch as Patch).lfo as { rate: number };
  const k = lfo.rate / (song.bpm / 60);
  assert.ok([0.5, 1, 1.5, 2].some((x) => Math.abs(x - k) < 1e-9), `LFO rate ${lfo.rate} is not a clean multiple of the beat`);
  const snare = song.tracks.find((t) => t.name === 'snare')!;
  assert.ok(snare.clips.every((c) => /^\. \. \. \. \. \. \. \. X/.test(c.steps ?? '') || /^x \./.test(c.steps ?? '')), 'snare only on beat 3 (plus fills)');
});

test('lint finds the problems it promises to find and stays quiet on clean audio', () => {
  const sr = 22050;
  const codes = (l: Float32Array, o = {}) => lintAudio(l, l, sr, o).map((f) => f.code);
  const sine = (hz: number, sec: number, amp: number) => Float32Array.from({ length: Math.round(sec * sr) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / sr));

  // clean: a fading 440 Hz tone
  const clean = sine(440, 2, 0.5);
  for (let i = 0; i < 2000; i++) { clean[i] *= i / 2000; clean[clean.length - 1 - i] *= i / 2000; }
  assert.deepEqual(codes(clean), ['ok']);

  const loud = sine(440, 1, 1.4).map((x) => Math.max(-1, Math.min(1, x)));
  assert.ok(codes(loud).includes('clipping'));
  assert.ok(codes(sine(440, 1, 0.001)).includes('quiet'));
  assert.ok(codes(new Float32Array(sr)).includes('silent'));
  assert.ok(codes(sine(440, 1, 0.5).map((x) => x + 0.2)).includes('dc'));
  assert.ok(codes(sine(300, 1, 0.5)).includes('cut-end'), 'a sine cut mid-wave');
  assert.ok(codes(sine(300.7, 1, 0.5), { loop: true }).includes('seam'));

  const gap = new Float32Array(sr * 12);
  gap.set(sine(440, 3, 0.5), 0);
  gap.set(sine(440, 3, 0.5), sr * 9);
  assert.ok(codes(gap).includes('gap'));

  const l = sine(220, 1, 0.5);
  const inv = l.map((x) => -x);
  assert.ok(lintAudio(l, inv, sr, {}).some((f) => f.code === 'phase'));
});

test('the spectrogram puts a pure tone on the right row and the picture has the promised size', () => {
  const sr = 22050;
  const x = Float32Array.from({ length: sr * 3 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 1000 * i) / sr));
  const im = renderSpectrogram(x, null, sr, { width: 800 });
  assert.equal(im.width, 800);
  assert.equal(im.rgba.length, im.width * im.height * 4);
  // brightest spectrogram row should be the 1 kHz row: log axis 30 Hz .. fmax, 300 rows, 64 + 4 px of waveform band above
  let bestRow = 0, best = -1;
  const x0 = 34 + 400;
  for (let y = 68; y < 68 + 300; y++) { const k = (y * im.width + x0) * 4; const v = im.rgba[k] + im.rgba[k + 1] + im.rgba[k + 2]; if (v > best) { best = v; bestRow = y - 68; } }
  const hz = im.fminHz * Math.exp((Math.log(im.fmaxHz / im.fminHz) * (300 - bestRow)) / 300);
  assert.ok(Math.abs(hz - 1000) / 1000 < 0.05, `brightest row is ${hz.toFixed(0)} Hz`);
});
