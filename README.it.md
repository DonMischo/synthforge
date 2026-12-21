# SynthForge

[English](README.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · [Svenska](README.sv.md)

[![CI](https://github.com/DonMischo/synthforge/actions/workflows/ci.yml/badge.svg)](https://github.com/DonMischo/synthforge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Suoni dal nulla. Strumenti, effetti per giochi e brani interi vengono calcolati dalla matematica: oscillatori, rumore, filtri, modelli fisici. **Nessun campione, nessuna registrazione, nessun file audio nel codice sorgente.**

| | |
|---|---|
| **Banca dei suoni** | 2114 patch con nome: lead, bassi, pad, arpeggi, tastiere e campane FM, corde pizzicate (Karplus-Strong), organi, lamelle e campane percosse, vocali e cori, sezioni di archi, ottoni e legni, oltre 240 suoni di batteria, texture di rumore, wobble dubstep, growl e bassi reese, toni sub, braam cinematografici, suoni industriali e di servomotori |
| **Wavetable** | 34 tabelle a ciclo singolo da **1024 campioni ciascuna**, una tabella a banda limitata per ottava (nessun aliasing); tabelle personalizzate come `h:1,0.5,0.25` e `mix:saw,square,0.3` |
| **Compositore** | stili synthwave, cyberpunk, techno, ambient, orchestrale, boss e dubstep (basso wobble agganciato al tempo, batteria in half-time); accordi, basso, batteria, arpeggi, melodie; mix bilanciato automaticamente; loop senza interruzioni |
| **Effetti per giochi** | 54 tipi di effetto (laser, esplosione, scudo, glitch, pioggia, trasformazioni di robot giganti, ruggiti di kaiju, braam, ronzio del reattore, camera di equilibrio, ping sonar …) generati da un seme; più un pacchetto di esempio completo per un gioco |
| **Server MCP** | permette a un assistente di progettare suoni, comporre, renderizzare e *misurare* il risultato |
| **Interfaccia web** | browser dei suoni con tastiera, vista delle wavetable, generatore di effetti, compositore con piano roll e mixer; lingue: inglese, tedesco, francese, spagnolo, italiano e svedese |

Tutto è deterministico: lo stesso JSON produce gli stessi campioni nella CLI, nel server MCP e nel browser (un unico nucleo DSP in TypeScript, `src/core`, senza API di Node o del browser).

## Installazione

**App desktop:** scarica l’installer o la versione portatile per Windows, macOS o Linux dall’[ultima release](https://github.com/DonMischo/synthforge/releases/latest). Le build non sono firmate, quindi Windows SmartScreen e macOS Gatekeeper chiedono conferma al primo avvio (macOS: clic destro sull’app, poi Apri).

**Dai sorgenti** (Node 20 o successivo):

```bash
npm install
npm run dev          # interfaccia web su http://127.0.0.1:5273
npm run electron     # compila l’interfaccia e la apre nel guscio desktop
npm test             # 29 test, compreso un vero scambio MCP
npx tsx src/cli.ts compose synthwave --bars 16 --seed 7 --json synth.json
npm run dist         # installer per il tuo sistema in release/
```

CLI (`npm run cli -- <comando>`): `note`, `sfx`, `tone`, `compose`, `song`, `convert`, `analyze`, `list`, `game`. L’output va in `out/`. `--format wav|aiff|flac|mp3|ogg` (o un nome `--out` con quell’estensione) sceglie il formato del file; `--bits`, `--quality`, `--bitrate` e `--mono` lo regolano, e `convert boom.wav boom.ogg` ricodifica un WAV.

## Server MCP

```json
{
  "mcpServers": {
    "synthforge": { "command": "npx", "args": ["tsx", "/path/to/synthforge/src/mcp/server.ts"], "env": { "SYNTHFORGE_OUT": "/path/to/synthforge/out" } }
  }
}
```

Con Claude Code: `claude mcp add synthforge --scope user --env SYNTHFORGE_OUT=/path/to/synthforge/out -- npx tsx /path/to/synthforge/src/mcp/server.ts`.
Su Windows usa `cmd /c npx tsx C:/percorso/di/synthforge/src/mcp/server.ts` come comando (Git Bash riscrive un `/c` isolato; lì imposta `MSYS_NO_PATHCONV=1`).

Strumenti: `describe_format`, `list_patches`, `get_patch`, `render_note`, `make_sfx`, `make_tone`, `render_sfx`, `compose_song`,
`render_song`, `mix_report`, `analyze_audio`, `convert_audio`, `render_nexus_pack`.

I file vengono scritti in `out/` (modificabile con `SYNTHFORGE_OUT`); i percorsi esterni vengono rifiutati a meno che non sia impostato `SYNTHFORGE_ALLOW_ABS=1`. Un assistente non può ascoltare, perciò ogni rendering restituisce misure: picco, RMS, altezza rilevata, centroide spettrale, energia per banda e, in `mix_report`, il volume per traccia.

## Pacchetto sonoro per giochi (esempio)

`npm run game` renderizza in `out/game/` il pacchetto sonoro del gioco NexusCrawler dell’autore: 33 effetti (mono, 16 bit, 44,1 kHz) e 5 loop musicali con i nomi di file che quel gioco carica, regolati sul livello RMS degli originali. Serve anche come esempio di come associare gli ID del gioco a tipi di effetto e semi in [src/game/nexus.ts](src/game/nexus.ts); copia quel file per creare un pacchetto per il tuo gioco.

## Formati

Patch, effetti, effetti sonori e brani sono semplice JSON: vedi [docs/FORMAT.md](docs/FORMAT.md) (in inglese).

L’audio si esporta come WAV (PCM a 8/16/24 bit o virgola mobile a 32 bit), AIFF, FLAC (senza perdita, circa metà di un WAV
per un suono sintetizzato), OGG Vorbis o MP3. OGG non lascia vuoti e si carica in Godot, Unity e nel browser, quindi è la
scelta abituale per i loop dei giochi. MP3 aggiunge qualche millisecondo di riempimento dell’encoder, perciò un loop esportato
in MP3 non si ripete senza stacchi. Tutti i formati sono deterministici: stesso ingresso, stessi byte.

```text
src/core      DSP: wavetable, voci, effetti, sfx, banca, sequencer, compositore, analisi
src/mcp       server MCP
src/cli.ts    riga di comando
src/game      pacchetto di gioco di esempio
web/          interfaccia (Vite, TS puro, la sintesi gira in un worker)
electron/     guscio desktop (serve dist/ tramite uno schema privato app://)
```

## Limiti onesti

* La sintesi è eccellente per sintetizzatori, basso, batteria, campane, suoni pizzicati ed effetti. Archi, ottoni e voci sono approssimazioni sintetiche (buone per pad e strati, non sostituiscono un’orchestra registrata).
* La qualità è stata verificata con misure (altezza, livello, spettro, aliasing, determinismo, bilanciamento del mix) e guardando l’interfaccia, non ad orecchio. Ascolta prima di pubblicare.

## Contribuire, licenza, supporto

Issue e pull request sono benvenute, vedi [CONTRIBUTING.md](CONTRIBUTING.md) e [SECURITY.md](SECURITY.md). SynthForge è rilasciato con [licenza MIT](LICENSE). Tutto ciò che genera è tuo, anche per uso commerciale; non contiene campioni né audio di terze parti. Se ti fa risparmiare tempo, è possibile sostenerlo con il pulsante Sponsor del repository, non appena il maintainer lo attiverà. Il nome «SynthForge» è usato anche da un sintetizzatore Linux inattivo del 2009 su SourceForge, estraneo a questo progetto; i due non condividono codice.
| **Generatore di toni** | frequenze esatte: `tone 40`, accordi, glissando, battimenti, saturazione per sentire un sub a 40 Hz su altoparlanti piccoli, loop senza interruzioni |
| **Esportazione** | WAV (8/16/24 bit, 32 bit in virgola mobile), AIFF e FLAC scritti dal nucleo stesso; MP3 e OGG Vorbis tramite gli encoder di riferimento LAME e libvorbis compilati in WebAssembly. Nella CLI (`--format ogg`), nel server MCP e nell’interfaccia (formato di esportazione nella barra a sinistra) | Gli encoder MP3 e OGG sono LAME (LGPL) e libvorbis (BSD), compilati in WebAssembly dal pacchetto [wasm-media-encoders](https://github.com/arseneyr/wasm-media-encoders) con licenza MIT; l’app desktop li distribuisce come file `.wasm` separati.
