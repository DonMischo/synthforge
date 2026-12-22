// Automatic checks after a render. The assistant cannot listen, so instead of hoping, the render tools return
// a short list of findings: what is wrong, where, and how bad. Pure functions, no I/O.

import { analyze } from './analyze';
import { gainToDb } from './util';

export interface LintFinding {
  level: 'error' | 'warn' | 'info';
  code: string;
  message: string;
  /** seconds from the start, when the finding has a place in time */ at?: number;
}

export interface LintOpts {
  /** the file is meant to repeat: check the seam */ loop?: boolean;
  /** 'tone' skips the "all energy is bass" check (a 40 Hz tone is allowed to be all bass) */ kind?: 'sfx' | 'music' | 'tone';
}

const mmss = (s: number): string => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : `${s.toFixed(1)} s`);

export function lintAudio(l: Float32Array, r: Float32Array | null, sr: number, o: LintOpts = {}): LintFinding[] {
  const out: LintFinding[] = [];
  const n = l.length;
  const dur = n / sr;
  if (n < 16) return [{ level: 'error', code: 'empty', message: 'The render is empty.' }];
  const rr = r ?? l;

  const st = analyze(l, r, sr);
  if (st.hasNaN) out.push({ level: 'error', code: 'nan', message: 'The audio contains NaN or infinite values.' });
  if (st.peak < 1e-4) return [...out, { level: 'error', code: 'silent', message: 'The render is silent.' }];

  if (st.clipped > 0) {
    let first = 0;
    for (let i = 0; i < n; i++) if (Math.max(Math.abs(l[i]), Math.abs(rr[i])) >= 0.999) { first = i; break; }
    out.push({ level: 'warn', code: 'clipping', at: first / sr, message: `${st.clipped} samples at full scale (first at ${mmss(first / sr)}). Lower the gain or add a limiter.` });
  }
  if (st.peakDb < -24) out.push({ level: 'warn', code: 'quiet', message: `Very quiet: the peak is ${st.peakDb} dB. Raise the level or normalize.` });
  if (Math.abs(st.dcOffset) > 0.02) out.push({ level: 'warn', code: 'dc', message: `DC offset ${st.dcOffset}: the waveform is off-center, which wastes headroom and can click.` });

  // level over time in 100 ms windows
  const win = Math.max(1, Math.round(sr * 0.1));
  const nw = Math.floor(n / win);
  const db: number[] = new Array(nw);
  for (let w = 0; w < nw; w++) {
    let e = 0;
    const a = w * win;
    for (let i = a; i < a + win; i += 2) e += l[i] * l[i] + rr[i] * rr[i];
    db[w] = 10 * Math.log10(e / (win / 2) / 2 + 1e-12);
  }

  // long silent gaps inside the file (ignore the first and last second, tails fade out on purpose)
  if (dur > 6) {
    let run = 0;
    for (let w = 10; w < nw - 10; w++) {
      if (db[w] < -70) run++;
      else {
        if (run >= 15) out.push({ level: 'warn', code: 'gap', at: (w - run) * 0.1, message: `Silence of ${(run * 0.1).toFixed(1)} s at ${mmss((w - run) * 0.1)}.` });
        run = 0;
      }
    }
  }

  // abrupt level changes (music only, longer files): compare 0.5 s averages
  if (o.kind !== 'sfx' && o.kind !== 'tone' && dur > 12) {
    const blk = 5;
    const avg: number[] = [];
    for (let w = 0; w + blk <= nw; w += blk) {
      let e = 0;
      for (let k = 0; k < blk; k++) e += Math.pow(10, db[w + k] / 10);
      avg.push(10 * Math.log10(e / blk + 1e-12));
    }
    let reported = 0;
    // the last few seconds are the tail of the reverb dying away, not a jump
    const last = avg.length - 8;
    for (let i = 1; i < last && reported < 4; i++) {
      if (avg[i - 1] > -60 && avg[i] > -60 && Math.abs(avg[i] - avg[i - 1]) > 14) {
        out.push({ level: 'warn', code: 'jump', at: i * 0.5, message: `Level jumps by ${Math.abs(avg[i] - avg[i - 1]).toFixed(0)} dB within half a second at ${mmss(i * 0.5)}.` });
        reported++;
      }
    }
    // overall dynamic range, ignoring the first 8 and the last 30 seconds (fades)
    const a = Math.round(8 / 0.5), b = avg.length - Math.round(30 / 0.5);
    if (b - a > 20) {
      let lo = a, hi = -200;
      for (let i = a; i < b; i++) {
        if (avg[i] > hi) hi = avg[i];
        if (avg[i] < avg[lo]) lo = i;
      }
      const spread = hi - avg[lo];
      if (spread > 30) out.push({ level: 'warn', code: 'dynamics', at: lo * 0.5, message: `Very wide dynamics: ${spread.toFixed(0)} dB between the loudest and the quietest half second (quietest at ${mmss(lo * 0.5)}).` });
    }
  }

  // spectrum
  if (o.kind !== 'tone' && dur > 1) {
    if (st.bands.sub > 0.92) out.push({ level: o.kind === 'sfx' ? 'info' : 'warn', code: 'bass-only', message: `${Math.round(st.bands.sub * 100)}% of the energy is below 120 Hz. Small speakers will play almost nothing.` });
    if (dur > 4 && st.bands.high + st.bands.air < 0.0005 && st.bands.mid < 0.01) out.push({ level: 'info', code: 'dark', message: 'Almost nothing above 500 Hz: the mix will sound very dark.' });
  }

  // stereo
  if (r) {
    let sl = 0, sr2 = 0, slr = 0;
    const step = Math.max(1, Math.floor(n / 400000));
    for (let i = 0; i < n; i += step) { sl += l[i] * l[i]; sr2 += r[i] * r[i]; slr += l[i] * r[i]; }
    const corr = slr / Math.sqrt(sl * sr2 + 1e-18);
    if (corr < -0.2) out.push({ level: 'warn', code: 'phase', message: `Left and right are out of phase (correlation ${corr.toFixed(2)}); the sound will thin out or vanish in mono.` });
  }

  // ends and seams
  const stepAvg = (() => { let s = 0, c = 0; for (let i = 1; i < Math.min(n, 4000); i++) { s += Math.abs(l[i] - l[i - 1]); c++; } return s / Math.max(1, c); })();
  if (o.loop) {
    const jump = Math.max(Math.abs(l[0] - l[n - 1]), Math.abs(rr[0] - rr[n - 1]));
    if (jump > Math.max(0.01, stepAvg * 8)) out.push({ level: 'warn', code: 'seam', message: `Loop seam: the last sample differs from the first by ${jump.toFixed(3)}, so the repeat will click.` });
  } else {
    const endPk = Math.max(Math.abs(l[n - 1]), Math.abs(rr[n - 1])), startPk = Math.max(Math.abs(l[0]), Math.abs(rr[0]));
    if (endPk > 0.02) out.push({ level: 'warn', code: 'cut-end', at: dur, message: `The file stops while still sounding (last sample ${gainToDb(endPk).toFixed(0)} dB): expect a click. Add a fade or a longer tail.` });
    if (startPk > 0.05 && o.kind !== 'tone') out.push({ level: 'info', code: 'hard-start', message: `The first sample is already at ${gainToDb(startPk).toFixed(0)} dB: fine for a hit, a click for anything soft.` });
  }

  if (!out.length) out.push({ level: 'info', code: 'ok', message: 'No problems found.' });
  return out;
}

/** True when nothing worse than info was found. */
export const lintClean = (f: LintFinding[]): boolean => f.every((x) => x.level === 'info');
