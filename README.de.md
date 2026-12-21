# SynthForge

[English](README.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · [Svenska](README.sv.md)

[![CI](https://github.com/DonMischo/synthforge/actions/workflows/ci.yml/badge.svg)](https://github.com/DonMischo/synthforge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Klänge aus dem Nichts. Instrumente, Spieleffekte und ganze Stücke werden aus Mathematik berechnet: Oszillatoren, Rauschen, Filter, physikalische Modelle. **Keine Samples, keine Aufnahmen, keine Audiodateien im Quellcode.**

| | |
|---|---|
| **Klangbank** | 2114 benannte Patches: Leads, Bässe, Pads, Arpeggios, FM-Keys und Glocken, gezupfte Saiten (Karplus-Strong), Orgeln, Schlagstäbe und Glocken, Vokale und Chöre, Streicher-/Blech-/Holzbläsersätze, über 240 Drumsounds, Rauschtexturen, Dubstep-Wobbles, Growls und Reese-Bässe, Sub-Töne, filmische Braams, Industrie- und Servo-Sounds |
| **Wavetables** | 34 Single-Cycle-Tabellen mit **je 1024 Samples**, pro Oktave eine bandbegrenzte Tabelle (kein Aliasing); eigene Tabellen wie `h:1,0.5,0.25` und `mix:saw,square,0.3` |
| **Komponist** | Stile Synthwave, Cyberpunk, Techno, Ambient, Orchester, Endgegner und Dubstep (tempogekoppelter Wobble-Bass, Half-Time-Drums); Akkorde, Bass, Drums, Arpeggios, Melodien; automatisch ausbalancierter Mix; nahtlose Loops |
| **Spieleffekte** | 54 Effektarten (Laser, Explosion, Schild, Glitch, Regen, Roboter-Verwandlungen, Kaiju-Gebrüll, Braams, Reaktorbrummen, Schleuse, Sonar-Pings …), aus einem Seed erzeugt; dazu ein vollständiges Beispielpaket für ein Spiel |
| **Tongenerator** | exakte Frequenzen: `tone 40`, Akkorde, Gleiten, Schwebungen, Sättigung, damit ein 40-Hz-Sub auch auf kleinen Lautsprechern hörbar wird, nahtlose Loops |
| **Export** | WAV (8/16/24 Bit, 32 Bit Float), AIFF und FLAC schreibt der Kern selbst; MP3 und OGG Vorbis über die Referenz-Encoder LAME und libvorbis als WebAssembly. In der CLI (`--format ogg`), im MCP-Server und in der Oberfläche (Exportformat in der linken Leiste) |
| **MCP-Server** | lässt einen Assistenten Klänge entwerfen, komponieren, rendern und das Ergebnis *messen* |
| **Web-Oberfläche** | Klangbrowser mit Klaviatur, Wavetable-Ansicht, Effekt-Generator, Komponist mit Piano-Roll und Mixer; Sprachwahl für Englisch, Deutsch, Französisch, Spanisch, Italienisch und Schwedisch |

Alles ist deterministisch: Dasselbe JSON ergibt im CLI, im MCP-Server und im Browser dieselben Samples (ein TypeScript-DSP-Kern, `src/core`, ganz ohne Node- oder Browser-APIs).

## Installation

**Desktop-App:** Installer oder portable Version für Windows, macOS oder Linux im [neuesten Release](https://github.com/DonMischo/synthforge/releases/latest) herunterladen. Die Builds sind nicht signiert, daher fragen Windows SmartScreen und macOS Gatekeeper beim ersten Start nach (macOS: Rechtsklick auf die App, dann Öffnen).

**Aus dem Quellcode** (Node 20 oder neuer):

```bash
npm install
npm run dev          # Web-Oberfläche unter http://127.0.0.1:5273
npm run electron     # UI bauen und in der Desktop-Hülle öffnen
npm test             # 29 Tests, darunter ein echter MCP-Durchlauf
npx tsx src/cli.ts compose synthwave --bars 16 --seed 7 --json synth.json
npm run dist         # Installer für dein Betriebssystem nach release/
```

CLI (`npm run cli -- <Befehl>`): `note`, `sfx`, `tone`, `compose`, `song`, `convert`, `analyze`, `list`, `game`. Die Ausgabe landet in `out/`. `--format wav|aiff|flac|mp3|ogg` (oder ein `--out`-Name mit dieser Endung) wählt das Dateiformat; `--bits`, `--quality`, `--bitrate` und `--mono` stellen es ein, und `convert boom.wav boom.ogg` kodiert ein WAV um.

## MCP-Server

```json
{
  "mcpServers": {
    "synthforge": { "command": "npx", "args": ["tsx", "/path/to/synthforge/src/mcp/server.ts"], "env": { "SYNTHFORGE_OUT": "/path/to/synthforge/out" } }
  }
}
```

Mit Claude Code: `claude mcp add synthforge --scope user --env SYNTHFORGE_OUT=/path/to/synthforge/out -- npx tsx /path/to/synthforge/src/mcp/server.ts`.
Unter Windows als Befehl `cmd /c npx tsx C:/Pfad/zu/synthforge/src/mcp/server.ts` verwenden (Git Bash schreibt ein nacktes `/c` um; dort `MSYS_NO_PATHCONV=1` setzen).

Werkzeuge: `describe_format`, `list_patches`, `get_patch`, `render_note`, `make_sfx`, `make_tone`, `render_sfx`, `compose_song`,
`render_song`, `mix_report`, `analyze_audio`, `convert_audio`, `render_nexus_pack`.

Dateien landen in `out/` (änderbar mit `SYNTHFORGE_OUT`); Pfade außerhalb werden abgelehnt, außer `SYNTHFORGE_ALLOW_ABS=1` ist gesetzt. Ein Assistent kann nicht hören, deshalb liefert jedes Rendern Messwerte: Spitze, RMS, erkannte Tonhöhe, Spektralschwerpunkt, Bandenergie und im `mix_report` die Lautheit pro Spur.

## Spiel-Soundpaket (Beispiel)

`npm run game` rendert das Soundpaket des Spiels NexusCrawler des Autors nach `out/game/`: 33 Effekte (mono, 16 Bit, 44,1 kHz) und 5 Musikloops unter den Dateinamen, die das Spiel lädt, angepasst an den RMS-Pegel der Originale. Es dient zugleich als Beispiel, wie Spiel-IDs auf Effektarten und Seeds abgebildet werden, siehe [src/game/nexus.ts](src/game/nexus.ts); kopiere die Datei, um ein Paket für dein eigenes Spiel zu bauen.

## Formate

Patches, Effekte, Soundeffekte und Stücke sind einfaches JSON, siehe [docs/FORMAT.md](docs/FORMAT.md) (englisch).

Audio wird als WAV (8/16/24 Bit PCM oder 32 Bit Float), AIFF, FLAC (verlustfrei, bei synthetischem Klang etwa halb so groß
wie WAV), OGG Vorbis oder MP3 exportiert. OGG ist lückenlos und lädt in Godot, Unity und im Browser, daher die übliche Wahl
für Loops in Spielen. MP3 fügt einige Millisekunden Encoder-Polster ein, als MP3 exportierte Loops laufen also nicht nahtlos
durch. Alle Formate sind deterministisch: gleiche Eingabe, gleiche Bytes.

```text
src/core      DSP: Wavetables, Stimmen, Effekte, SFX, Bank, Sequencer, Komponist, Analyse
src/mcp       MCP-Server
src/cli.ts    Kommandozeile
src/game      Beispielpaket für ein Spiel
web/          Oberfläche (Vite, Vanilla-TS, die Synthese läuft in einem Worker)
electron/     Desktop-Hülle (liefert dist/ über ein privates app://-Schema aus)
```

## Ehrliche Grenzen

* Die Synthese ist hervorragend für Synths, Bass, Drums, Glocken, gezupfte Klänge und Effekte. Streicher, Blech und Stimmen sind synthetische Annäherungen (gut für Flächen und Schichten, kein Ersatz für ein aufgenommenes Orchester).
* Die Qualität wurde mit Messungen geprüft (Tonhöhe, Pegel, Spektrum, Aliasing, Determinismus, Mix-Balance) und durch einen Blick auf die Oberfläche, nicht nach Gehör. Vor der Veröffentlichung selbst anhören.

## Mitmachen, Lizenz, Unterstützung

Issues und Pull Requests sind willkommen, siehe [CONTRIBUTING.md](CONTRIBUTING.md) und [SECURITY.md](SECURITY.md). SynthForge steht unter der [MIT-Lizenz](LICENSE). Alles, was es rendert, darfst du frei nutzen, auch kommerziell; es sind keine Samples oder fremde Audiodaten enthalten. Wenn es dir Zeit spart, ist Sponsoring über den Sponsor-Button des Repositorys möglich, sobald die Betreuerin oder der Betreuer ihn aktiviert. Den Namen „SynthForge“ trägt auch ein unabhängiger, inaktiver Linux-Synthesizer von 2009 auf SourceForge; beide teilen keinen Code. Die MP3- und OGG-Encoder sind LAME (LGPL) und libvorbis (BSD), als WebAssembly kompiliert vom MIT-lizenzierten Paket [wasm-media-encoders](https://github.com/arseneyr/wasm-media-encoders); die Desktop-App liefert sie als eigene `.wasm`-Dateien aus.
