import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const asText = (r: any): string => (r.content as { text: string }[])[0].text;

test('MCP server speaks the protocol and renders audio', async () => {
  const out = mkdtempSync(join(tmpdir(), 'synthforge-'));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', 'src/mcp/server.ts'],
    env: { ...(process.env as Record<string, string>), SYNTHFORGE_OUT: out },
    cwd: join(import.meta.dirname, '..'),
    stderr: 'ignore',
  });
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(transport);
  try {
    const tools = (await client.listTools()).tools.map((t) => t.name);
    for (const t of ['describe_format', 'list_patches', 'get_patch', 'render_note', 'make_sfx', 'make_tone', 'view_audio', 'render_sfx', 'compose_song', 'render_song', 'mix_report', 'analyze_audio', 'convert_audio', 'render_nexus_pack']) {
      assert.ok(tools.includes(t), `tool ${t}`);
    }

    const list = JSON.parse(asText(await client.callTool({ name: 'list_patches', arguments: { query: 'bass saw', limit: 5 } })));
    assert.ok(list.total > 5 && list.ids.length === 5);

    const note = JSON.parse(asText(await client.callTool({ name: 'render_note', arguments: { patch: { engine: 'sub', osc: [{ wave: 'saw' }] }, note: 'A4', out: 'a4.wav' } })));
    assert.ok(existsSync(note.file));
    assert.ok(Math.abs(Number(/\(([\d.]+) Hz\)/.exec(note.pitch)![1]) - 440) < 4.4, note.pitch);

    const sfx = JSON.parse(asText(await client.callTool({ name: 'make_sfx', arguments: { kind: 'laser', seed: 2, mono: true } })));
    assert.ok(existsSync(sfx.file) && sfx.definition.layers.length >= 2);

    const ogg = JSON.parse(asText(await client.callTool({ name: 'make_sfx', arguments: { kind: 'laser', seed: 2, mono: true, format: 'ogg' } })));
    assert.ok(ogg.file.endsWith('.ogg') && existsSync(ogg.file) && ogg.format === 'ogg' && ogg.bytes < sfx.bytes / 3, `${ogg.file} ${ogg.bytes}`);
    const byName = JSON.parse(asText(await client.callTool({ name: 'render_note', arguments: { patch: 'kick', out: 'drums/kick.flac', bits: 24 } })));
    assert.ok(byName.file.endsWith('kick.flac') && byName.format === 'flac' && existsSync(byName.file));
    const conv = JSON.parse(asText(await client.callTool({ name: 'convert_audio', arguments: { file: sfx.file, format: 'mp3', bitrate: 96 } })));
    assert.ok(conv.file.endsWith('.mp3') && existsSync(conv.file) && conv.from.channels === 1, JSON.stringify(conv));
    assert.equal((await client.callTool({ name: 'convert_audio', arguments: { file: ogg.file, format: 'wav' } })).isError, true, 'only WAV input');

    const tone = JSON.parse(asText(await client.callTool({ name: 'make_tone', arguments: { tones: [{ hz: 40 }], duration: 2, out: 'sub40.wav' } })));
    assert.ok(existsSync(tone.file) && Math.abs(Number(/\(([\d.]+) Hz\)/.exec(tone.pitch)![1]) - 40) < 0.8, tone.pitch);

    const viewed = await client.callTool({ name: 'view_audio', arguments: { file: 'sub40.wav', width: 600 } }) as { content: { type: string; data?: string; mimeType?: string; text?: string }[] };
    const img = viewed.content.find((c) => c.type === 'image')!;
    assert.equal(img.mimeType, 'image/png');
    assert.equal(Buffer.from(img.data!, 'base64').subarray(1, 4).toString(), 'PNG');
    const viewInfo = JSON.parse(viewed.content.find((c) => c.type === 'text')!.text!);
    assert.ok(Array.isArray(viewInfo.lint) && viewInfo.guide.includes('log axis'));

    const withPic = await client.callTool({ name: 'make_sfx', arguments: { kind: 'ping', seed: 1, view: true } }) as { content: { type: string }[] };
    assert.ok(withPic.content.some((c) => c.type === 'image'), 'view: true attaches a picture');
    assert.ok(JSON.parse(asText(await client.callTool({ name: 'make_sfx', arguments: { kind: 'ping', seed: 1 } }))).lint.length >= 1);

    const song = JSON.parse(asText(await client.callTool({ name: 'compose_song', arguments: { style: 'synthwave', bars: 4, seed: 1, intro: false, sample_rate: 22050 } })));
    assert.ok(existsSync(song.audio.file) && existsSync(song.songJson));
    assert.ok(song.audio.peakDb < -1 && song.tracks.length >= 3);

    const again = JSON.parse(asText(await client.callTool({ name: 'render_song', arguments: { file: song.songJson, sample_rate: 22050 } })));
    assert.equal(again.seconds, song.audio.seconds);

    const rep = JSON.parse(asText(await client.callTool({ name: 'mix_report', arguments: { file: song.songJson } })));
    assert.ok(rep.tracks.length >= 3 && rep.master.durationSec > 3);

    const an = JSON.parse(asText(await client.callTool({ name: 'analyze_audio', arguments: { file: 'a4.wav' } })));
    assert.equal(an.hasNaN, false);

    const bad = await client.callTool({ name: 'get_patch', arguments: { id: 'does.not.exist' } });
    assert.equal(bad.isError, true);
    const escape = await client.callTool({ name: 'analyze_audio', arguments: { file: '../../../etc/passwd' } });
    assert.equal(escape.isError, true, 'paths outside out/ are refused');
  } finally {
    await client.close();
  }
});
