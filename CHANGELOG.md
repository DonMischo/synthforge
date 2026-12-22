# Changelog

## 0.3.1 (2026-12-22)

* Every render tool now returns lint findings (clipping, DC offset, silent gaps, level jumps, phase problems, cut-off ends, loop seams).
* New MCP tool `view_audio`, CLI command `view` and a `view` option on the render tools: a PNG with waveform and spectrogram, so an assistant can see what it cannot hear.

## 0.3.0 (2026-12-21)

* Five shared themes (Weave, Classic, Cyberpunk, Fantasy, light EGE) and a theme picker; the default look now matches the other tools.
* Desktop window hardening: only `https://` links open outside, navigation is limited to the app, a content security policy is set.
* Export to more formats: WAV 8/16/24-bit and 32-bit float, AIFF, FLAC (lossless, written by the core in pure TypeScript), MP3 and OGG Vorbis (LAME and libvorbis compiled to WebAssembly, package `wasm-media-encoders`). All output is deterministic.
* CLI: `--format`, `--bits`, `--quality`, `--bitrate` and `--mono` on every command that writes audio (the `--out` extension also picks the format), and a new `convert` command that re-encodes a WAV. `game --format ogg` renders the example pack as OGG.
* MCP: the same export options on every render tool, the result reports `format` and `bytes`, and a new tool `convert_audio`.
* UI: an export format picker (with a mono switch) in the left rail; the export buttons use it. Encoding runs in the worker.
* Desktop app: the Content-Security-Policy allows WebAssembly (`'wasm-unsafe-eval'`), and the smoke test now also exports an OGG.

## 0.2.0

* Tone generator for exact frequencies (CLI `tone`, MCP `make_tone`, a card in the UI): chords, glides, beating pairs, saturation and seamless loops. The pitch detector now finds tones down to 20 Hz.
* 567 new patches (2114 in total): dubstep wobble, growl, talking and reese basses, screech leads, sub tones and sub drops, cinematic braams, industrial and servo sounds.
* 4 new wavetables (34): growl, scream, hoover, wub. New LFO shapes `rsaw` and `sh` and the LFO target `fm`; effect layer filters can wobble.
* 21 new effect kinds (54): transform, servo, braam, roar, stomp, cannon, clang, scrape, horn, reactor (40 Hz hum), drone, riser, impact, beam, airlock, creak, ping, comm, wobble, sub_drop, siren.
* New composer style `dubstep`: half-time drums and a wobble bass whose LFO is locked to the tempo.
* `npm run derelict` renders a 20 minute synthwave piece, "Derelict", from the core alone.
* The UI and the README are available in German, French, Spanish, Italian and Swedish. The UI picks the browser language and has a language selector.

## 0.1.0

First public version.

* Pure TypeScript DSP core: eight synthesis engines, 30 band-limited wavetables of 1024 samples, 15 effects.
* Tone bank with 1547 named patches.
* Composer for synthwave, cyberpunk, techno, ambient, orchestral and boss music, with auto-balanced mixes and seamless loops.
* 33 game sound effect kinds generated from a seed.
* CLI, MCP server with 11 tools, web UI and desktop app (Windows, macOS, Linux).
