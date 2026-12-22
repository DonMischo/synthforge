// A picture of a sound, so an assistant that cannot listen can look at it instead.
// Top: waveform (outer bar = peak, inner bar = RMS, full scale = the band edge).
// Below: spectrogram, time left to right, frequency on a log axis (30 Hz to 16 kHz), loudest = bright.
// Pure pixel code: the PNG encoding lives in src/node/io.ts.

import { fft } from './analyze';
import { TAU } from './util';

export interface SpectrogramOpts {
  /** image width in pixels, default 1100 */ width?: number;
  /** seconds, default 0 */ start?: number;
  /** seconds, default end of file */ end?: number;
  /** dynamic range shown, default 80 dB */ range?: number;
}

export interface SpectrogramImage {
  width: number;
  height: number;
  rgba: Uint8Array;
  startSec: number;
  endSec: number;
  fminHz: number;
  fmaxHz: number;
  rangeDb: number;
  /** level of the brightest pixel in dBFS (per bin magnitude), for orientation */ refDb: number;
  /** where the time axis ticks are, in seconds */ ticks: number[];
}

const GLYPHS: Record<string, string> = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001',
  '5': '111100111001111', '6': '111100111101111', '7': '111001001001001', '8': '111101111101111', '9': '111101111001111',
  ':': '000010000010000', '.': '000000000000010', k: '101101110101101',
};

const STOPS: [number, number, number, number][] = [
  [0, 4, 3, 12], [0.22, 52, 14, 98], [0.45, 140, 36, 100], [0.68, 228, 92, 36], [0.85, 250, 170, 40], [1, 252, 250, 190],
];
const PALETTE = (() => {
  const p = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const v = i / 255;
    let k = 1;
    while (k < STOPS.length - 1 && STOPS[k][0] < v) k++;
    const a = STOPS[k - 1], b = STOPS[k];
    const t = (v - a[0]) / (b[0] - a[0]);
    for (let c = 0; c < 3; c++) p[i * 3 + c] = Math.round(a[c + 1] + (b[c + 1] - a[c + 1]) * t);
  }
  return p;
})();

const NICE = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200];

export function renderSpectrogram(l: Float32Array, r: Float32Array | null, sr: number, o: SpectrogramOpts = {}): SpectrogramImage {
  const W = Math.max(300, Math.min(2400, Math.round(o.width ?? 1100)));
  const total = l.length / sr;
  const start = Math.max(0, Math.min(o.start ?? 0, total - 0.01));
  const end = Math.max(start + 0.01, Math.min(o.end ?? total, total));
  const a0 = Math.floor(start * sr), a1 = Math.min(l.length, Math.ceil(end * sr));
  const len = Math.max(2, a1 - a0);
  const mono = new Float32Array(len);
  for (let i = 0; i < len; i++) mono[i] = r ? (l[a0 + i] + r[a0 + i]) * 0.5 : l[a0 + i];

  const LM = 34, RM = 4, WAVE_H = 64, GAP = 4, SPEC_H = 300, AXIS_H = 16;
  const H = WAVE_H + GAP + SPEC_H + AXIS_H;
  const PW = W - LM - RM;
  const img = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { img[i * 4] = 10; img[i * 4 + 1] = 10; img[i * 4 + 2] = 16; img[i * 4 + 3] = 255; }
  const px = (x: number, y: number, c: [number, number, number], a = 1): void => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const k = (y * W + x) * 4;
    img[k] = img[k] * (1 - a) + c[0] * a; img[k + 1] = img[k + 1] * (1 - a) + c[1] * a; img[k + 2] = img[k + 2] * (1 - a) + c[2] * a;
  };

  // ---- waveform band
  const wy0 = 0, wmid = wy0 + WAVE_H / 2;
  const spc = len / PW;
  for (let x = 0; x < PW; x++) {
    const s0 = Math.floor(x * spc), s1 = Math.max(s0 + 1, Math.floor((x + 1) * spc));
    const stride = Math.max(1, Math.floor((s1 - s0) / 256));
    let mn = 0, mx = 0, e = 0, c = 0;
    for (let i = s0; i < s1 && i < len; i += stride) { const v = mono[i]; if (v < mn) mn = v; if (v > mx) mx = v; e += v * v; c++; }
    const rms = Math.sqrt(e / Math.max(1, c));
    const half = WAVE_H / 2 - 1;
    const yTop = Math.round(wmid - Math.min(1, mx) * half), yBot = Math.round(wmid - Math.max(-1, mn) * half);
    for (let y = yTop; y <= yBot; y++) px(LM + x, y, [60, 130, 185]);
    const rTop = Math.round(wmid - Math.min(1, rms) * half), rBot = Math.round(wmid + Math.min(1, rms) * half);
    for (let y = rTop; y <= rBot; y++) px(LM + x, y, [150, 225, 245]);
  }
  for (let x = 0; x < PW; x++) px(LM + x, Math.round(wmid), [90, 90, 110], 0.5);

  // ---- spectrogram
  const fmin = 30, fmax = Math.min(16000, sr / 2 * 0.98);
  const dur = len / sr;
  let N = 2048;
  while (N < 2 * spc && N < 8192) N *= 2;
  if (dur > 1.5) N = Math.max(N, 4096);
  const hann = new Float64Array(N);
  for (let i = 0; i < N; i++) hann[i] = 0.5 - 0.5 * Math.cos((TAU * i) / (N - 1));
  const rowLo = new Float64Array(SPEC_H), rowHi = new Float64Array(SPEC_H);
  const ratio = Math.log(fmax / fmin);
  for (let y = 0; y < SPEC_H; y++) {
    const fTop = fmin * Math.exp((ratio * (SPEC_H - y)) / SPEC_H);
    const fBot = fmin * Math.exp((ratio * (SPEC_H - y - 1)) / SPEC_H);
    rowLo[y] = (fBot * N) / sr; rowHi[y] = (fTop * N) / sr;
  }
  const grid = new Float32Array(PW * SPEC_H);
  const re = new Float64Array(N), im = new Float64Array(N), mag = new Float64Array(N / 2);
  let maxMag = 1e-9;
  const reps = 3;
  for (let x = 0; x < PW; x++) {
    mag.fill(0);
    for (let k = 0; k < reps; k++) {
      const centre = Math.floor((x + (k + 0.5) / reps) * spc);
      const s = centre - N / 2;
      for (let i = 0; i < N; i++) { const j = s + i; re[i] = j >= 0 && j < len ? mono[j] * hann[i] : 0; im[i] = 0; }
      fft(re, im);
      for (let i = 0; i < N / 2; i++) { const m = Math.hypot(re[i], im[i]) / N; if (m > mag[i]) mag[i] = m; }
    }
    for (let y = 0; y < SPEC_H; y++) {
      const lo = rowLo[y], hi = rowHi[y];
      let v: number;
      if (hi - lo < 1) {
        const p = (lo + hi) / 2, i0 = Math.floor(p), f = p - i0;
        v = mag[i0] * (1 - f) + (mag[i0 + 1] ?? 0) * f;
      } else {
        v = 0;
        for (let i = Math.floor(lo); i <= Math.min(N / 2 - 1, Math.ceil(hi)); i++) if (mag[i] > v) v = mag[i];
      }
      grid[y * PW + x] = v;
      if (v > maxMag) maxMag = v;
    }
  }
  const range = o.range ?? 80;
  const refDb = 20 * Math.log10(maxMag);
  const sy0 = WAVE_H + GAP;
  for (let y = 0; y < SPEC_H; y++) {
    for (let x = 0; x < PW; x++) {
      const d = 20 * Math.log10(grid[y * PW + x] + 1e-12) - (refDb - range);
      const t = Math.max(0, Math.min(1, d / range));
      const pi = Math.round(Math.pow(t, 1.15) * 255) * 3;
      const k = ((sy0 + y) * W + LM + x) * 4;
      img[k] = PALETTE[pi]; img[k + 1] = PALETTE[pi + 1]; img[k + 2] = PALETTE[pi + 2];
    }
  }

  // ---- grid and labels
  const glyph = (ch: string, x: number, y: number, sc = 2): number => {
    const g = GLYPHS[ch];
    if (!g) return 4 * sc;
    for (let i = 0; i < 15; i++) if (g[i] === '1') for (let a = 0; a < sc; a++) for (let b = 0; b < sc; b++) px(x + (i % 3) * sc + a, y + Math.floor(i / 3) * sc + b, [205, 205, 220]);
    return 4 * sc;
  };
  const text = (s: string, x: number, y: number): void => { for (const ch of s) x += glyph(ch, x, y); };
  const textW = (s: string): number => s.length * 8;
  for (const [f, label] of [[50, '50'], [100, '100'], [200, '200'], [500, '500'], [1000, '1k'], [2000, '2k'], [5000, '5k'], [10000, '10k']] as [number, string][]) {
    if (f < fmin || f > fmax) continue;
    const y = sy0 + Math.round(SPEC_H - (Math.log(f / fmin) / ratio) * SPEC_H);
    for (let x = 0; x < PW; x++) px(LM + x, y, [255, 255, 255], 0.16);
    text(label, LM - 4 - textW(label), Math.max(sy0, y - 5));
  }
  let step = NICE[NICE.length - 1];
  for (const s of NICE) if (dur / s <= 11) { step = s; break; }
  const ticks: number[] = [];
  const ay = sy0 + SPEC_H;
  for (let t = Math.ceil(start / step) * step; t <= end + 1e-9; t += step) {
    const tt = +t.toFixed(4);
    ticks.push(tt);
    const x = LM + Math.round(((tt - start) / (end - start)) * (PW - 1));
    for (let y = 0; y < ay; y++) px(x, y, [255, 255, 255], 0.1);
    for (let y = ay; y < ay + 4; y++) px(x, y, [205, 205, 220]);
    const label = end >= 60 ? `${Math.floor(tt / 60)}:${String(Math.floor(tt % 60)).padStart(2, '0')}` : `${+tt.toFixed(2)}`;
    text(label, Math.min(W - textW(label), Math.max(0, x - Math.floor(textW(label) / 2))), ay + 5);
  }

  return { width: W, height: H, rgba: img, startSec: +start.toFixed(3), endSec: +end.toFixed(3), fminHz: fmin, fmaxHz: Math.round(fmax), rangeDb: range, refDb: +refDb.toFixed(1), ticks };
}
