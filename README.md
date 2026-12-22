# SynthForge

[English](README.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · [Svenska](README.sv.md)

[![CI](https://github.com/DonMischo/synthforge/actions/workflows/ci.yml/badge.svg)](https://github.com/DonMischo/synthforge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Sounds from nothing. Instruments, game effects and whole tracks are computed from math:
oscillators, noise, filters, physical models. **No samples, no recordings, no audio files in the source.**

| | |
|---|---|
| **Tone bank** | 2114 named patches: leads, basses, pads, arps, FM keys and bells, plucked strings (Karplus-Strong), organs, struck mallets and bells, vowels and choirs, strings/brass/woodwind sections, 240+ drum sounds, noise textures, dubstep wobbles, growls and reese basses, sub tones, cinematic braams, industrial and servo sounds |
| **Wavetables** | 34 single-cycle tables, **1024 samples each**, one band-limited table per octave (no aliasing); custom `h:1,0.5,0.25` and `mix:saw,square,0.3` tables |
| **Composer** | synthwave, cyberpunk, techno, ambient, orchestral, boss and dubstep styles (tempo-locked wobble bass, half-time drums); chords, bass, drums, arpeggios, melodies; auto-balanced mix; seamless loops |
| **Game effects** | 54 effect kinds (laser, explosion, shield, glitch, rain, giant-robot transformations, kaiju roars, braams, reactor hum, airlock, sonar pings ...) generated from a seed; a complete example pack for a game |
| **Tone generator** | exact frequencies: `tone 40`, chords, glides, beating pairs, saturation so that a 40 Hz sub can be heard on small speakers, seamless loops |
| **Export** | WAV (8/16/24 bit, 32 bit float), AIFF and FLAC written by the core itself; MP3 and OGG Vorbis through the reference LAME and libvorbis encoders compiled to WebAssembly. In the CLI (`--format ogg`), the MCP server and the UI (export picker in the left rail) |
| **MCP server** | lets an assistant design sounds, compose, render and *measure* the result |
| **Web UI** | tone browser with keyboard, wavetable view, effect generator, tone generator, composer with piano roll and mixer; available in English, German, French, Spanish, Italian and Swedish |

Everything is deterministic: the same JSON renders to the same samples in the CLI, the MCP server and the browser
(one TypeScript DSP core, `src/core`, with no Node or browser APIs).

## Install

**Desktop app:** download the installer or portable build for Windows, macOS or Linux from the
[latest release](https://github.com/DonMischo/synthforge/releases/latest). The builds are not code-signed, so Windows
SmartScreen and macOS Gatekeeper ask for confirmation on first start (macOS: right-click the app, then Open).

**From source** (Node 20 or newer):

```bash
npm install
npm run dev          # web UI at http://127.0.0.1:5273
npm run electron     # build the UI and open it in the desktop shell
npm test             # 31 tests, including a real MCP round trip
npx tsx src/cli.ts compose synthwave --bars 16 --seed 7 --json synth.json
npm run dist         # installers for your OS into release/
```

CLI (`npm run cli -- <command>`): `note`, `sfx`, `tone`, `compose`, `song`, `convert`, `analyze`, `list`, `game`. Output goes to `out/`. `--format wav|aiff|flac|mp3|ogg` (or an `--out` name with that extension) picks the file format; `--bits`, `--quality`, `--bitrate` and `--mono` tune it, and `convert boom.wav boom.ogg` re-encodes a WAV.

## MCP server

```json
{
  "mcpServers": {
    "synthforge": { "command": "npx", "args": ["tsx", "/path/to/synthforge/src/mcp/server.ts"], "env": { "SYNTHFORGE_OUT": "/path/to/synthforge/out" } }
  }
}
```

With Claude Code: `claude mcp add synthforge --scope user --env SYNTHFORGE_OUT=/path/to/synthforge/out -- npx tsx /path/to/synthforge/src/mcp/server.ts`.
On Windows use `cmd /c npx tsx C:/path/to/synthforge/src/mcp/server.ts` as the command (Git Bash rewrites a bare `/c`; set `MSYS_NO_PATHCONV=1` there).

Tools: `describe_format`, `list_patches`, `get_patch`, `render_note`, `make_sfx`, `make_tone`, `render_sfx`, `compose_song`,
`render_song`, `mix_report`, `analyze_audio`, `convert_audio`, `render_nexus_pack`.

Files are written to `out/` (override with `SYNTHFORGE_OUT`); paths outside it are refused unless
`SYNTHFORGE_ALLOW_ABS=1`. An assistant cannot listen, so every render returns measurements: peak, RMS, detected
pitch, spectral centroid, band energy, per-track loudness in `mix_report`, and a **lint** list (clipping, DC offset,
silent gaps, level jumps, phase problems, a click at the end or at the loop seam). Add `view: true` to a render, or call
`view_audio` on any WAV, to get a **picture**: waveform on top, spectrogram below (log frequency axis), so the assistant
can see sweeps, wobble speed and gaps. CLI: `npm run cli -- view file.wav`.

## Game sound pack (example)

`npm run game` renders the sound pack of the author's game NexusCrawler into `out/game/`: 33 effects (mono, 16 bit, 44.1 kHz)
and 5 music loops under the file names that game loads, set to the RMS level of its original assets. It doubles as a worked
example of mapping game ids to effect kinds and seeds in [src/game/nexus.ts](src/game/nexus.ts); copy that file to make a pack for your own game.

## Formats

Patches, effects, sound effects and songs are plain JSON: see [docs/FORMAT.md](docs/FORMAT.md).

Audio is exported as WAV (8/16/24-bit PCM or 32-bit float), AIFF, FLAC (lossless, about half the size of a WAV for
synthesized sound), OGG Vorbis or MP3. OGG is gapless and loads in Godot, Unity and the browser, so it is the usual pick
for game loops. MP3 adds a few ms of encoder padding, so loops exported as MP3 do not wrap seamlessly. All formats are
deterministic: the same input gives the same bytes.

```text
src/core      DSP: wavetables, voices, effects, sfx, bank, sequencer, composer, analysis
src/mcp       MCP server        src/cli.ts   command line        src/game   example game pack
web/          UI (Vite, vanilla TS, synthesis runs in a worker)
electron/     desktop shell (serves dist/ over a private app:// scheme)
```

## Honest limits

* Synthesis is excellent for synths, bass, drums, bells, plucks and effects. Strings, brass and voices are
  synthetic approximations (good for pads and layers, not a replacement for a recorded orchestra).
* Quality has been checked with measurements (pitch, level, spectrum, aliasing, determinism, mix balance) and by looking
  at the UI, not by ear. Listen before shipping.

## Contributing, license, support

Issues and pull requests are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).
SynthForge is released under the [MIT license](LICENSE). Everything it renders is yours to use, commercially too; there
are no samples or third-party audio in it. If it saves you time, sponsorship is possible through the Sponsor button on the
repository once the maintainer enables it. The name "SynthForge" is also used by an unrelated, inactive 2009 Linux
synthesizer on SourceForge; the two share no code. The MP3 and OGG encoders are LAME (LGPL) and libvorbis (BSD), compiled to WebAssembly by the MIT-licensed [wasm-media-encoders](https://github.com/arseneyr/wasm-media-encoders) package; the desktop app ships them as separate `.wasm` files.
