import { clamp } from './util';

export type WavFormat = 'pcm8' | 'pcm16' | 'pcm24' | 'float32';

/** Encode mono (r omitted) or stereo audio as a RIFF/WAVE file. */
export function encodeWav(l: Float32Array, r: Float32Array | null, sr: number, format: WavFormat = 'pcm16'): Uint8Array<ArrayBuffer> {
  const ch = r ? 2 : 1;
  const bytes = format === 'pcm8' ? 1 : format === 'pcm16' ? 2 : format === 'pcm24' ? 3 : 4;
  const dataLen = l.length * ch * bytes;
  const buf = new ArrayBuffer(44 + dataLen);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + dataLen, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, format === 'float32' ? 3 : 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * ch * bytes, true);
  v.setUint16(32, ch * bytes, true);
  v.setUint16(34, bytes * 8, true);
  str(36, 'data');
  v.setUint32(40, dataLen, true);
  let o = 44;
  for (let i = 0; i < l.length; i++) {
    for (let c = 0; c < ch; c++) {
      const x = clamp(c === 0 ? l[i] : r![i], -1, 1);
      if (format === 'pcm8') {
        v.setUint8(o, Math.round(x * 127) + 128);
      } else if (format === 'pcm16') {
        v.setInt16(o, Math.round(x * 32767), true);
      } else if (format === 'pcm24') {
        const s = Math.round(x * 8388607);
        v.setUint8(o, s & 255);
        v.setUint8(o + 1, (s >> 8) & 255);
        v.setUint8(o + 2, (s >> 16) & 255);
      } else v.setFloat32(o, x, true);
      o += bytes;
    }
  }
  return new Uint8Array(buf);
}

export interface DecodedWav {
  sr: number;
  channels: number;
  l: Float32Array;
  r: Float32Array | null;
  bits: number;
}

export function decodeWav(data: Uint8Array): DecodedWav {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('not a RIFF/WAVE file');
  let o = 12;
  let fmt = 1, ch = 1, sr = 44100, bits = 16, dataOff = -1, dataLen = 0;
  while (o + 8 <= data.byteLength) {
    const id = tag(o);
    const size = v.getUint32(o + 4, true);
    if (id === 'fmt ') {
      fmt = v.getUint16(o + 8, true);
      ch = v.getUint16(o + 10, true);
      sr = v.getUint32(o + 12, true);
      bits = v.getUint16(o + 22, true);
    } else if (id === 'data') {
      dataOff = o + 8;
      dataLen = Math.min(size, data.byteLength - dataOff);
      break;
    }
    o += 8 + size + (size & 1);
  }
  if (dataOff < 0) throw new Error('no data chunk');
  const bytes = bits / 8;
  const frames = Math.floor(dataLen / (bytes * ch));
  const l = new Float32Array(frames);
  const r = ch > 1 ? new Float32Array(frames) : null;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < Math.min(ch, 2); c++) {
      const p = dataOff + (i * ch + c) * bytes;
      let x: number;
      if (fmt === 3) x = v.getFloat32(p, true);
      else if (bits === 16) x = v.getInt16(p, true) / 32768;
      else if (bits === 24) x = (((v.getUint8(p) | (v.getUint8(p + 1) << 8) | (v.getUint8(p + 2) << 16)) << 8) >> 8) / 8388608;
      else if (bits === 8) x = (v.getUint8(p) - 128) / 128;
      else x = v.getInt32(p, true) / 2147483648;
      if (c === 0) l[i] = x;
      else r![i] = x;
    }
  }
  return { sr, channels: ch, l, r, bits };
}
