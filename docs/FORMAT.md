# SynthForge data formats

Everything is JSON. The same data renders to the same audio in the CLI, the MCP server and the web UI.
No recorded audio is involved anywhere: every sound is computed from numbers.

## Patch (one instrument)

```jsonc
{
  "engine": "sub",            // sub | fm | pluck | additive | formant | modal | noise | drum
  "osc": [{ "wave": "saw", "unison": 5, "spread": 22, "octave": 0, "detune": 0, "level": 1 }],
  "filter": { "type": "lp", "cutoff": 2400, "q": 1.2, "env": 1.0, "keytrack": 0.5 },
  "fenv": { "a": 0.005, "d": 0.3, "s": 0.4, "r": 0.2 },     // filter envelope (octaves = filter.env)
  "amp":  { "a": 0.01, "d": 0.2, "s": 0.8, "r": 0.3 },      // seconds, sustain 0..1
  "lfo": [{ "target": "cutoff", "rate": 0.2, "depth": 0.8, "shape": "tri" }],   // pitch|cutoff|amp|pwm
  "vibrato": { "rate": 5.5, "depth": 18, "delay": 0.25 },   // cents
  "fx": [{ "type": "chorus", "mix": 0.4 }]                  // applied to the whole track / one-shot
}
```

* **Wavetables.** `wave` is one of the named tables (`sine saw square tri bright soft_saw organ bell glass vox_a
  reed brass strings flute clarinet digital metallic ...`), `pulse` (use `pw`), `h:1,0.5,0.25` for your own
  harmonic amplitudes, or `mix:saw,square,0.3` to blend two. Every table is 1024 samples per cycle, built
  per octave so nothing aliases.
* **sub** subtractive: stacked oscillators + unison, filter, envelopes, LFOs, `noise` level.
* **fm** `{"fm": {"ratio": 3.5, "index": 2, "indexDecay": 0.8, "sustain": 0.1, "feedback": 0, "ratio2": 1, "index2": 0}}`
* **pluck** Karplus-Strong string `{"pluck": {"decay": 2, "damp": 0.4, "pos": 0.2, "excite": "noise|saw|pulse"}}`
* **additive** `{"additive": {"drawbars": [8,8,8,0,0,0,0,0,0]}}` or `{"count": 12, "rolloff": 1, "odd": true, "inharm": 0}`
  or explicit `"partials": [{"r": 1, "a": 1, "d": 0}]`
* **formant** vocal vowels `{"formant": {"vowel": "a", "shift": 1, "morph": {"to": "o", "time": 1}, "unison": 3}}`
* **modal** struck bars and bells `{"modal": {"modes": [{"r": 1, "t": 3, "g": 1}], "strike": 0.3, "decayScale": 1}}`
  (`t` = seconds to -60 dB)
* **noise** `{"noiseGen": {"color": "pink", "type": "bp", "f0": 400, "f1": 900, "sweep": 4, "q": 2}}`
* **drum** `{"drum": {"kind": "kick|snare|clap|hat|openhat|tom|rim|cowbell|crash|shaker|snap", "pitch": 50, "decay": 0.45, "tone": 0.5, "click": 0.2, "drive": 0, "punch": 3.5}}`

Patches are loudness-matched automatically, so a bank id can be swapped for another without re-mixing.
`patch` fields in songs may be a **bank id** (1500+ built in, see `list_patches`), an **alias** such as `bass.synthwave`,
or an inline patch object.

## Effects

`{ "type": "...", ... }`: `reverb {size, damp, mix, predelay, width}`, `delay {time | beats, feedback, mix, tone, pingpong}`,
`chorus {rate, depth, delay, voices, mix}`, `phaser {rate, depth, stages, feedback, mix}`, `drive {amount, mode: tanh|fold|hard, mix, tone, level}`,
`crush {bits, down, mix}`, `filter {mode: lp|hp|bp|notch, cutoff, q, rate, depth}`, `comp {threshold, ratio, attack, release, makeup}`,
`limiter {ceiling, release}`, `tremolo {rate, depth}`, `autopan {rate, depth}`, `widen {width}`, `eq {low, mid, high, lowFreq, midFreq, midQ, highFreq}`,
`ringmod {freq, mix}`, `gain {db}`.

LFO targets on a patch: `pitch` (cents), `cutoff` (octaves), `amp`, `pwm` and `fm` (fraction of the FM index). LFO shapes: `sine`, `tri`, `saw`, `rsaw` (falling saw), `square`, `sh` (a new random value every cycle). The rate is in Hz; the `dubstep` composer style sets it to a multiple of the beat so a wobble stays in time.

## Sound effect (SfxDef)

```jsonc
{
  "layers": [
    { "type": "osc", "wave": "saw", "dur": 0.2, "f0": 3000, "f1": 150, "curve": 0.6,
      "env": { "a": 0.001, "decay": 0.2 }, "filter": { "type": "lp", "f0": 6000, "f1": 1200, "q": 1.5 } },
    { "type": "noise", "color": "white", "at": 0, "dur": 0.03, "level": 0.4, "filter": { "type": "hp", "f0": 4000 } }
  ],
  "fx": [{ "type": "reverb", "mix": 0.15 }],
  "loop": false
}
```

Layer types: `osc`, `fm` (`fm: {ratio, index, indexEnd}`), `noise`, `metal`. Extras per layer: `steps` + `rate`
(arpeggio in semitones), `jitter` (random pitch jumps), `vibrato`, `tremolo`, `crush {bits, down}`, `drive`, `pan`, `at`, `level`.
A layer filter can wobble: `"filter": {"type": "lp", "f0": 150, "q": 6, "lfo": {"rate": 3, "depth": 3, "shape": "sine"}}` swings the cutoff by `depth` octaves at `rate` Hz.
`make_sfx` invents effects from a kind + seed: laser, shot, explosion, hit, hurt, pickup, jump, powerup, zap, whoosh, charge,
shield, heal, glitch, vent, step, click, tick, death, fall, splash, parry, sparkle, hack_ok, hack_fail, hack_open, blip,
alarm, rain, rail, thump, execute, jingle; giant machines: transform, servo, braam, roar, stomp, cannon, clang, scrape, horn, reactor (a 40 Hz hum with a slow beat, loops), drone (loops), riser, impact, beam; derelict ship: airlock, creak, ping, comm; dubstep: wobble, sub_drop, siren.

## Tone (ToneDef)

A fixed frequency, no notes: `make_tone` / `npm run cli -- tone 40` / the Tone generator card in the UI.

```jsonc
{
  "tones": [{ "hz": 40, "wave": "sine" }, { "hz": 55, "beat": 0.8 }],
  "dur": 8, "sat": 0.4, "loop": true, "am": { "rate": 0.2, "depth": 0.4 }
}
```

`hz` is 1 to 20000. `wave` is any wavetable name or `noise`. `hz2` glides to a second frequency over the whole tone, `beat` adds a copy that many Hz higher so the two pulse against each other, `sat` (0 to 1) adds harmonics so that a 40 Hz tone can be heard on small speakers, `loop` rounds the length to whole cycles so the file repeats without a click. A single sine is computed directly, so the frequency is exact: the tests measure 25, 40, 55, 110, 440 and 3000 Hz.

## Song

```jsonc
{
  "title": "Night drive", "bpm": 104, "bars": 8, "swing": 0.05, "loop": false,
  "tracks": [
    { "name": "kick", "patch": "kick", "pitch": "C4", "gain": 1,
      "clips": [{ "bar": 0, "steps": "X . . . X . . . X . . . X . . .", "repeat": 8 }] },
    { "name": "bass", "patch": "bass.synthwave", "duck": { "by": "kick", "amount": 0.5, "release": 0.25 },
      "clips": [{ "bar": 0, "steps": "F#2 . F#2 F#2 F#2 . F#2 F#2 F#2 . F#2 F#2 F#2 . F#3 F#2" }] },
    { "name": "pad", "patch": "pad.synthwave", "sends": { "reverb": 0.3 },
      "clips": [{ "bar": 0, "steps": "F#3+A3+C#4 - - - - - - - - - - - - - - -" }] }
  ],
  "buses": { "reverb": { "size": 0.8 }, "delay": { "beats": 0.75, "feedback": 0.4 } },
  "master": { "fx": [{ "type": "comp", "threshold": -14 }], "normalize": -1.5 }
}
```

**Step notation** (`steps`): one token per 16th note, whitespace separated, `|` is ignored. `.` rest, `-` hold the
previous note one more step, `x` `X` `o` drum hit (normal, accent, ghost), `C3` note, `C3+E3+G3` chord, `C3@0.6` with
velocity. A clip starts at `bar` and is as long as its token count (16 tokens = one bar); `repeat` tiles it.
Alternatively give `notes: [{ "t": 0, "d": 1, "n": "C4", "v": 0.8 }]` with times in beats.

Track options: `gain`, `pan` (-1..1), `fx`, `sends {reverb, delay}`, `duck {by, amount, release}` (sidechain pumping),
`transpose`, `gate`, `mute`, `solo`. `compose_song` writes this format for you; edit the JSON, render again.
`mix_report` measures every track's loudness and tone so you can judge a mix without listening.

## Audio files

Every render can be written as `wav` (default), `aiff`, `flac`, `mp3` or `ogg`: the `format` option of the MCP tools,
`--format` in the CLI, or the extension of the output name.

| format | options | notes |
|---|---|---|
| `wav` | `bits` 8, 16 (default), 24, 32 (32 = IEEE float) | uncompressed |
| `aiff` | `bits` 8, 16, 24 | uncompressed, big-endian |
| `flac` | `bits` 16, 24 | lossless; synthesized sound typically shrinks to 30-60 % of the WAV |
| `ogg` | `quality` 0..10 (default 6, about 192 kbps) | Vorbis; gapless, so loops stay seamless; loads in Godot, Unity and browsers |
| `mp3` | `quality` 0..10 (default 6, about 165 kbps VBR) or `bitrate` in kbps (CBR) | adds encoder padding of a few ms, so do not use it for seamless loops |

`mono` downmixes to one channel. The same input always gives the same bytes, in every format.
`convert_audio` (MCP) and `convert` (CLI) re-encode an existing WAV.

