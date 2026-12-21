import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  decodeWav, encodeAiff, encodeFlac, encodeLossless, formatFromName, makeSfx, md5, renderSfx, renderTone, withExt,
  type Stereo,
} from '../src/core';
import { encodeAudio } from '../src/codecs';
import { nodeWasm } from '../src/node/io';

const sfx = renderSfx(makeSfx('explosion', 3), { seed: 3 });
const ints = (x: Float32Array, bits: number) => Array.from(x, (v) => Math.round(Math.max(-1, Math.min(1, v)) * (2 ** (bits - 1) - 1)) + 0); // + 0: no -0

// ---------------------------------------------------------------- a minimal FLAC reader for the subframe types the encoder writes
class BitReader {
  pos = 0; // bit position
  constructor(private b: Uint8Array) {}
  bit(): number { const v = (this.b[this.pos >> 3] >> (7 - (this.pos & 7))) & 1; this.pos++; return v; }
  bits(n: number): number { let v = 0; for (let i = 0; i < n; i++) v = v * 2 + this.bit(); return v; }
  signed(n: number): number { const v = this.bits(n); return v >= 2 ** (n - 1) ? v - 2 ** n : v; }
  unary(): number { let q = 0; while (this.bit() === 0) q++; return q; }
  align(): void { this.pos = (this.pos + 7) & ~7; }
}

function decodeFlac(data: Uint8Array): { sr: number; bits: number; channels: Int32Array[]; md5: string } {
  assert.equal(String.fromCharCode(...data.subarray(0, 4)), 'fLaC');
  const r = new BitReader(data);
  r.pos = 32;
  let last = 0, sr = 0, bits = 0, nc = 0, total = 0, sig = '';
  while (!last) {
    last = r.bit();
    const type = r.bits(7), len = r.bits(24);
    const start = r.pos;
    if (type === 0) {
      r.bits(16); r.bits(16); r.bits(24); r.bits(24);
      sr = r.bits(20); nc = r.bits(3) + 1; bits = r.bits(5) + 1; total = r.bits(36);
      sig = Buffer.from(data.subarray((r.pos >> 3), (r.pos >> 3) + 16)).toString('hex');
    }
    r.pos = start + len * 8;
  }
  const out = Array.from({ length: nc }, () => new Int32Array(total));
  let done = 0;
  while (done < total) {
    assert.equal(r.bits(14), 0x3ffe, 'frame sync');
    r.bits(2);
    const bsCode = r.bits(4); r.bits(4);
    const assign = r.bits(4); r.bits(3); r.bits(1);
    let first = r.bits(8);
    while ((first & 0xc0) === 0xc0) { r.bits(8); first = (first << 1) & 0xff; }
    const n = bsCode === 0b1100 ? 4096 : r.bits(16) + 1;
    r.bits(8); // crc-8
    const sub: Int32Array[] = [];
    for (let c = 0; c < nc; c++) {
      const sbits = bits + ((assign === 8 && c === 1) || (assign === 9 && c === 0) || (assign === 10 && c === 1) ? 1 : 0);
      r.bits(1);
      const type = r.bits(6);
      r.bits(1);
      const x = new Int32Array(n);
      if (type === 0) x.fill(r.signed(sbits));
      else if (type === 1) for (let i = 0; i < n; i++) x[i] = r.signed(sbits);
      else {
        const order = type & 7;
        assert.ok(type >= 8 && type <= 12, `fixed subframe, got type ${type}`);
        for (let i = 0; i < order; i++) x[i] = r.signed(sbits);
        assert.equal(r.bits(2), 0);
        const p = r.bits(4);
        let i = order;
        for (let part = 0; part < 1 << p; part++) {
          const k = r.bits(4);
          const cnt = (n >> p) - (part === 0 ? order : 0);
          for (let j = 0; j < cnt; j++, i++) {
            const u = r.unary() * 2 ** k + r.bits(k);
            const res = u % 2 ? -(u + 1) / 2 : u / 2;
            const pr = order === 0 ? 0 : order === 1 ? x[i - 1] : order === 2 ? 2 * x[i - 1] - x[i - 2]
              : order === 3 ? 3 * x[i - 1] - 3 * x[i - 2] + x[i - 3] : 4 * x[i - 1] - 6 * x[i - 2] + 4 * x[i - 3] - x[i - 4];
            x[i] = pr + res;
          }
        }
      }
      sub.push(x);
    }
    r.align();
    r.bits(16); // crc-16
    for (let i = 0; i < n; i++) {
      let [a, b] = [sub[0][i], sub[1]?.[i]];
      if (assign === 8) b = a - b;
      else if (assign === 9) a = a + b;
      else if (assign === 10) { const m = a * 2 + (b & 1); a = (m + b) >> 1; b = (m - b) >> 1; }
      out[0][done + i] = a;
      if (nc > 1) out[1][done + i] = b;
    }
    done += n;
  }
  return { sr, bits, channels: out, md5: sig };
}

test('FLAC is lossless: every sample, both bit depths, mono, odd lengths, silence', () => {
  const cases: [string, Stereo][] = [
    ['sfx', sfx],
    ['odd length 22.05 kHz', { l: sfx.l.subarray(0, 4096 * 2 + 77), r: sfx.r.subarray(0, 4096 * 2 + 77), sr: 22050 }],
    ['tiny', { l: sfx.l.subarray(0, 5), r: sfx.r.subarray(0, 5), sr: 48000 }],
    ['silence', { l: new Float32Array(9000), r: new Float32Array(9000), sr: 44100 }],
    ['full-scale square', renderTone({ tones: [{ hz: 100, wave: 'square', level: 2 }], dur: 0.3, sat: 1 })],
  ];
  for (const [name, st] of cases) {
    for (const bits of [16, 24]) {
      for (const mono of [false, true]) {
        const ch = mono ? [st.l] : [st.l, st.r];
        const bytes = encodeFlac(ch, st.sr, bits);
        const d = decodeFlac(bytes);
        assert.equal(d.sr, st.sr, `${name} sr`);
        assert.equal(d.bits, bits);
        assert.equal(d.channels.length, ch.length);
        ch.forEach((c, i) => assert.deepEqual(Array.from(d.channels[i]), ints(c, bits), `${name} ${bits} bit ch${i}`));
        // the STREAMINFO signature is the MD5 of the interleaved little-endian samples
        const pcm = Buffer.alloc(ch[0].length * ch.length * (bits / 8));
        let o = 0;
        for (let i = 0; i < ch[0].length; i++) for (const c of ch) { pcm.writeIntLE(ints(c.subarray(i, i + 1), bits)[0], o, bits / 8); o += bits / 8; }
        assert.equal(d.md5, createHash('md5').update(pcm).digest('hex'), `${name} md5`);
      }
    }
  }
  // synthesized sound compresses well
  const flac = encodeLossless(sfx, { format: 'flac' }).bytes.length, wav = encodeLossless(sfx).bytes.length;
  assert.ok(flac < wav * 0.7, `flac ${flac} vs wav ${wav}`);
});

test('AIFF and WAV keep every sample at 8, 16 and 24 bits', () => {
  for (const bits of [8, 16, 24]) {
    const a = encodeAiff([sfx.l, sfx.r], 44100, bits);
    const v = new DataView(a.buffer);
    assert.equal(String.fromCharCode(...a.subarray(0, 4)), 'FORM');
    assert.equal(v.getUint16(20), 2);
    assert.equal(v.getUint32(22), sfx.l.length);
    assert.equal(v.getUint16(26), bits);
    assert.equal(v.getUint16(28), 16383 + 15); // 44100 = 1.346 * 2^15
    assert.equal(v.getUint32(30), 44100 * 2 ** 16);
    const bps = bits / 8, read = (o: number) => (bits === 8 ? v.getInt8(o) : bits === 16 ? v.getInt16(o) : (v.getInt16(o) * 256 + v.getUint8(o + 2)));
    const expL = ints(sfx.l, bits), expR = ints(sfx.r, bits);
    for (let i = 0; i < sfx.l.length; i += 97) {
      assert.equal(read(54 + i * 2 * bps), expL[i]);
      assert.equal(read(54 + (i * 2 + 1) * bps), expR[i]);
    }
    const w = decodeWav(encodeLossless(sfx, { format: 'wav', bits }).bytes);
    assert.equal(w.bits, bits);
    const scale = 2 ** (bits - 1);
    assert.deepEqual(Array.from(w.l.subarray(0, 500), (x) => Math.round(x * scale) + 0), expL.slice(0, 500));
  }
  assert.throws(() => encodeLossless(sfx, { format: 'flac', bits: 8 }), /flac supports/);
  assert.throws(() => encodeLossless(sfx, { format: 'mp3' }), /codec/);
});

test('MP3 and OGG Vorbis: valid streams, deterministic, nothing cut off', async () => {
  const wav = encodeLossless(sfx).bytes.length;
  for (const mono of [false, true]) {
    const ogg = await encodeAudio(sfx, { format: 'ogg', mono }, nodeWasm);
    assert.equal(String.fromCharCode(...ogg.bytes.subarray(0, 4)), 'OggS');
    assert.ok(Buffer.from(ogg.bytes.subarray(0, 64)).includes('vorbis'));
    assert.equal(ogg.bytes[28 + 11], mono ? 1 : 2, 'channels in the Vorbis id header');
    // the granule position of the last page is the number of samples: the whole sound is there
    const last = Buffer.from(ogg.bytes).lastIndexOf('OggS');
    assert.equal(Number(Buffer.from(ogg.bytes).readBigUInt64LE(last + 6)), sfx.l.length);
    assert.ok(ogg.bytes.length < wav / 3);
    const again = await encodeAudio(sfx, { format: 'ogg', mono }, nodeWasm);
    assert.deepEqual(again.bytes, ogg.bytes, 'deterministic');

    const mp3 = await encodeAudio(sfx, { format: 'mp3', mono }, nodeWasm);
    const b = mp3.bytes;
    const sync = b.findIndex((x, i) => x === 0xff && (b[i + 1] & 0xe0) === 0xe0);
    assert.ok(sync >= 0 && sync < 4096, 'MPEG frame sync');
    assert.equal(b[sync + 3] >> 6 === 3, mono, 'channel mode');
    assert.ok(b.length < wav / 3);
    assert.deepEqual((await encodeAudio(sfx, { format: 'mp3', mono }, nodeWasm)).bytes, b, 'deterministic');
  }
  const cbr = await encodeAudio(sfx, { format: 'mp3', bitrate: 64, mono: true }, nodeWasm);
  const vbr = await encodeAudio(sfx, { format: 'mp3', quality: 10 }, nodeWasm);
  assert.ok(cbr.bytes.length < vbr.bytes.length);
  await assert.rejects(encodeAudio(sfx, { format: 'ogg' }), /encoder binary/);
});

test('file names pick and carry the format', () => {
  assert.equal(formatFromName('boom.OGG'), 'ogg');
  assert.equal(formatFromName('a/b.aif'), 'aiff');
  assert.equal(formatFromName('x.flac'), 'flac');
  assert.equal(formatFromName('noext'), null);
  assert.equal(formatFromName('x.opus'), null);
  assert.equal(withExt('laser_1.wav', 'ogg'), 'laser_1.ogg');
  assert.equal(withExt('dir/song', 'mp3'), 'dir/song.mp3');
  assert.equal(Buffer.from(md5(new TextEncoder().encode('The quick brown fox jumps over the lazy dog'))).toString('hex'), '9e107d9d372bb6826bd81d3542a419d6');
  const big = new Uint8Array(200003).map((_, i) => (i * 31) & 255);
  assert.equal(Buffer.from(md5(big)).toString('hex'), createHash('md5').update(big).digest('hex'));
});
