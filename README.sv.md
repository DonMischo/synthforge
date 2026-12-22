# SynthForge

[English](README.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · [Svenska](README.sv.md)

[![CI](https://github.com/DonMischo/synthforge/actions/workflows/ci.yml/badge.svg)](https://github.com/DonMischo/synthforge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Ljud från ingenting. Instrument, spelljud och hela låtar beräknas av matematik: oscillatorer, brus, filter, fysikaliska modeller. **Inga samplingar, inga inspelningar, inga ljudfiler i källkoden.**

| | |
|---|---|
| **Ljudbank** | 2114 namngivna patchar: ledstämmor, basar, pads, arpeggion, FM-klaviatur och klockor, knäppta strängar (Karplus-Strong), orglar, slagna stavar och klockor, vokaler och körer, stråk-, bleck- och träblåssektioner, över 240 trumljud, brustexturer, dubstep-wobbles, growls och reese-basar, subtoner, filmiska braams, industri- och servoljud |
| **Vågtabeller** | 34 enkelcykeltabeller med **1024 samplingar vardera**, en bandbegränsad tabell per oktav (ingen aliasing); egna tabeller som `h:1,0.5,0.25` och `mix:saw,square,0.3` |
| **Kompositör** | stilarna synthwave, cyberpunk, techno, ambient, orkestral, bossfight och dubstep (tempolåst wobble-bas, halvtidstrummor); ackord, bas, trummor, arpeggion, melodier; automatiskt balanserad mix; sömlösa loopar |
| **Spelljud** | 54 effekttyper (laser, explosion, sköld, glitch, regn, jätterobotars förvandlingar, kaijiskrän, braams, reaktorbrus, sluss, ekolodspingar …) skapade utifrån ett frö; plus ett komplett exempelpaket för ett spel |
| **Tongenerator** | exakta frekvenser: `tone 40`, ackord, glissandon, svävningar, distorsion så att en 40 Hz-sub hörs i små högtalare, sömlösa loopar |
| **Export** | WAV (8/16/24 bitar, 32 bitar flyttal), AIFF och FLAC skrivs av kärnan själv; MP3 och OGG Vorbis via referenskodarna LAME och libvorbis kompilerade till WebAssembly. I CLI:t (`--format ogg`), MCP-servern och gränssnittet (exportformat i vänsterfältet) |
| **MCP-server** | låter en assistent designa ljud, komponera, rendera och *mäta* resultatet |
| **Webbgränssnitt** | ljudbläddrare med klaviatur, vågtabellvy, effektgenerator, kompositör med pianorulle och mixer; språk: engelska, tyska, franska, spanska, italienska och svenska |

Allt är deterministiskt: samma JSON ger samma samplingar i CLI:t, MCP-servern och webbläsaren (en enda TypeScript-DSP-kärna, `src/core`, utan Node- eller webbläsar-API:er).

## Installation

**Skrivbordsapp:** ladda ner installationsprogrammet eller den portabla versionen för Windows, macOS eller Linux från [senaste utgåvan](https://github.com/DonMischo/synthforge/releases/latest). Byggena är inte signerade, så Windows SmartScreen och macOS Gatekeeper ber om bekräftelse vid första start (macOS: högerklicka på appen och välj Öppna).

**Från källkoden** (Node 20 eller senare):

```bash
npm install
npm run dev          # webbgränssnitt på http://127.0.0.1:5273
npm run electron     # bygger gränssnittet och öppnar det i skrivbordsskalet
npm test             # 31 tester, bland annat ett riktigt MCP-utbyte
npx tsx src/cli.ts compose synthwave --bars 16 --seed 7 --json synth.json
npm run dist         # installationsprogram för ditt system i release/
```

CLI (`npm run cli -- <kommando>`): `note`, `sfx`, `tone`, `compose`, `song`, `convert`, `analyze`, `list`, `game`. Utdata hamnar i `out/`. `--format wav|aiff|flac|mp3|ogg` (eller ett `--out`-namn med den filändelsen) väljer filformat; `--bits`, `--quality`, `--bitrate` och `--mono` justerar det, och `convert boom.wav boom.ogg` kodar om en WAV.

## MCP-server

```json
{
  "mcpServers": {
    "synthforge": { "command": "npx", "args": ["tsx", "/path/to/synthforge/src/mcp/server.ts"], "env": { "SYNTHFORGE_OUT": "/path/to/synthforge/out" } }
  }
}
```

Med Claude Code: `claude mcp add synthforge --scope user --env SYNTHFORGE_OUT=/path/to/synthforge/out -- npx tsx /path/to/synthforge/src/mcp/server.ts`.
På Windows används `cmd /c npx tsx C:/sökväg/till/synthforge/src/mcp/server.ts` som kommando (Git Bash skriver om ett fristående `/c`; sätt `MSYS_NO_PATHCONV=1` där).

Verktyg: `describe_format`, `list_patches`, `get_patch`, `render_note`, `make_sfx`, `make_tone`, `render_sfx`, `compose_song`,
`render_song`, `mix_report`, `analyze_audio`, `convert_audio`, `render_nexus_pack`.

Filer skrivs till `out/` (ändras med `SYNTHFORGE_OUT`); sökvägar utanför nekas om inte `SYNTHFORGE_ALLOW_ABS=1` är satt. En assistent kan inte lyssna, så varje rendering returnerar mätvärden: topp, RMS, uppmätt tonhöjd, spektral tyngdpunkt, bandenergi och, i `mix_report`, ljudstyrka per spår.

## Ljudpaket för spel (exempel)

`npm run game` renderar ljudpaketet till upphovspersonens spel NexusCrawler till `out/game/`: 33 effekter (mono, 16 bit, 44,1 kHz) och 5 musikloopar med de filnamn som spelet läser in, inställda på originalens RMS-nivå. Det fungerar också som exempel på hur spel-ID:n kopplas till effekttyper och frön i [src/game/nexus.ts](src/game/nexus.ts); kopiera filen för att göra ett paket till ditt eget spel.

## Format

Patchar, effekter, ljudeffekter och låtar är vanlig JSON: se [docs/FORMAT.md](docs/FORMAT.md) (på engelska).

Ljud exporteras som WAV (8/16/24 bitars PCM eller 32 bitars flyttal), AIFF, FLAC (förlustfritt, ungefär hälften så stort som
en WAV för syntetiskt ljud), OGG Vorbis eller MP3. OGG är glappfritt och laddas i Godot, Unity och webbläsaren, så det är
det vanliga valet för loopar i spel. MP3 lägger till några millisekunders utfyllnad från kodaren, så loopar exporterade som
MP3 går inte runt sömlöst. Alla format är deterministiska: samma indata ger samma byte.

```text
src/core      DSP: vågtabeller, röster, effekter, sfx, bank, sekvenserare, kompositör, analys
src/mcp       MCP-server
src/cli.ts    kommandorad
src/game      exempelpaket för spel
web/          gränssnitt (Vite, ren TS, syntesen körs i en worker)
electron/     skrivbordsskal (serverar dist/ via ett privat app://-schema)
```

## Ärliga begränsningar

* Syntesen är utmärkt för synthar, bas, trummor, klockor, knäppta ljud och effekter. Stråkar, bleckblås och röster är syntetiska approximationer (bra för mattor och lager, ingen ersättning för en inspelad orkester).
* Kvaliteten har kontrollerats med mätningar (tonhöjd, nivå, spektrum, aliasing, determinism, mixbalans) och genom att titta på gränssnittet, inte på gehör. Lyssna innan du publicerar.

## Bidra, licens, stöd

Ärenden (issues) och pull requests är välkomna, se [CONTRIBUTING.md](CONTRIBUTING.md) och [SECURITY.md](SECURITY.md). SynthForge släpps under [MIT-licensen](LICENSE). Allt det renderar får du använda fritt, även kommersiellt; det innehåller inga samplingar eller tredjepartsljud. Om det sparar tid åt dig går det att sponsra via Sponsor-knappen i repot så snart underhållaren aktiverat den. Namnet ”SynthForge” används också av en orelaterad, inaktiv Linux-synt från 2009 på SourceForge; de delar ingen kod. MP3- och OGG-kodarna är LAME (LGPL) och libvorbis (BSD), kompilerade till WebAssembly av det MIT-licensierade paketet [wasm-media-encoders](https://github.com/arseneyr/wasm-media-encoders); skrivbordsappen levererar dem som separata `.wasm`-filer.
