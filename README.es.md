# SynthForge

[English](README.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · [Svenska](README.sv.md)

[![CI](https://github.com/DonMischo/synthforge/actions/workflows/ci.yml/badge.svg)](https://github.com/DonMischo/synthforge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Sonidos desde la nada. Instrumentos, efectos de juego y temas completos se calculan a partir de matemáticas: osciladores, ruido, filtros, modelos físicos. **Sin muestras, sin grabaciones, sin archivos de audio en el código fuente.**

| | |
|---|---|
| **Banco de sonidos** | 2114 patches con nombre: leads, bajos, pads, arpegios, teclas y campanas FM, cuerdas pulsadas (Karplus-Strong), órganos, láminas y campanas percutidas, vocales y coros, secciones de cuerda, metal y madera, más de 240 sonidos de batería, texturas de ruido, wobbles de dubstep, growls y bajos reese, tonos sub, braams cinematográficos, sonidos industriales y de servos |
| **Tablas de ondas** | 34 tablas de ciclo único de **1024 muestras cada una**, una tabla de banda limitada por octava (sin aliasing); tablas propias como `h:1,0.5,0.25` y `mix:saw,square,0.3` |
| **Compositor** | estilos synthwave, cyberpunk, techno, ambient, orquestal, jefe final y dubstep (bajo wobble sincronizado con el tempo, batería a medio tiempo); acordes, bajo, batería, arpegios, melodías; mezcla equilibrada automáticamente; bucles continuos |
| **Efectos de juego** | 54 tipos de efectos (láser, explosión, escudo, glitch, lluvia, transformaciones de robots gigantes, rugidos de kaiju, braams, zumbido de reactor, esclusa, pings de sónar …) generados a partir de una semilla; además un pack de ejemplo completo para un juego |
| **Servidor MCP** | permite a un asistente diseñar sonidos, componer, renderizar y *medir* el resultado |
| **Interfaz web** | navegador de sonidos con teclado, vista de tablas de ondas, generador de efectos, compositor con piano roll y mezclador; idiomas: inglés, alemán, francés, español, italiano y sueco |

Todo es determinista: el mismo JSON produce las mismas muestras en la CLI, el servidor MCP y el navegador (un único núcleo DSP en TypeScript, `src/core`, sin APIs de Node ni del navegador).

## Instalación

**Aplicación de escritorio:** descarga el instalador o la versión portátil para Windows, macOS o Linux desde la [última versión](https://github.com/DonMischo/synthforge/releases/latest). Las compilaciones no están firmadas, así que Windows SmartScreen y macOS Gatekeeper piden confirmación al primer inicio (macOS: clic derecho en la app y luego Abrir).

**Desde el código fuente** (Node 20 o superior):

```bash
npm install
npm run dev          # interfaz web en http://127.0.0.1:5273
npm run electron     # compila la interfaz y la abre en el contenedor de escritorio
npm test             # 31 pruebas, incluido un intercambio MCP real
npx tsx src/cli.ts compose synthwave --bars 16 --seed 7 --json synth.json
npm run dist         # instaladores para tu sistema en release/
```

CLI (`npm run cli -- <comando>`): `note`, `sfx`, `tone`, `compose`, `song`, `convert`, `analyze`, `list`, `game`. La salida va a `out/`. `--format wav|aiff|flac|mp3|ogg` (o un nombre `--out` con esa extensión) elige el formato del archivo; `--bits`, `--quality`, `--bitrate` y `--mono` lo ajustan, y `convert boom.wav boom.ogg` recodifica un WAV.

## Servidor MCP

```json
{
  "mcpServers": {
    "synthforge": { "command": "npx", "args": ["tsx", "/path/to/synthforge/src/mcp/server.ts"], "env": { "SYNTHFORGE_OUT": "/path/to/synthforge/out" } }
  }
}
```

Con Claude Code: `claude mcp add synthforge --scope user --env SYNTHFORGE_OUT=/path/to/synthforge/out -- npx tsx /path/to/synthforge/src/mcp/server.ts`.
En Windows usa `cmd /c npx tsx C:/ruta/a/synthforge/src/mcp/server.ts` como comando (Git Bash reescribe un `/c` suelto; allí define `MSYS_NO_PATHCONV=1`).

Herramientas: `describe_format`, `list_patches`, `get_patch`, `render_note`, `make_sfx`, `make_tone`, `render_sfx`, `compose_song`,
`render_song`, `mix_report`, `analyze_audio`, `convert_audio`, `render_nexus_pack`.

Los archivos se escriben en `out/` (se cambia con `SYNTHFORGE_OUT`); las rutas fuera de esa carpeta se rechazan salvo con `SYNTHFORGE_ALLOW_ABS=1`. Un asistente no puede escuchar, por eso cada renderizado devuelve mediciones: pico, RMS, tono detectado, centroide espectral, energía por banda y, en `mix_report`, el volumen por pista.

## Pack de sonido de juego (ejemplo)

`npm run game` renderiza en `out/game/` el pack de sonido del juego NexusCrawler del autor: 33 efectos (mono, 16 bits, 44,1 kHz) y 5 bucles de música con los nombres de archivo que ese juego carga, ajustados al nivel RMS de los originales. También sirve de ejemplo de cómo asignar identificadores de juego a tipos de efecto y semillas en [src/game/nexus.ts](src/game/nexus.ts); copia ese archivo para crear un pack para tu propio juego.

## Formatos

Los patches, efectos, efectos de sonido y temas son JSON simple: consulta [docs/FORMAT.md](docs/FORMAT.md) (en inglés).

El audio se exporta como WAV (PCM de 8/16/24 bits o coma flotante de 32 bits), AIFF, FLAC (sin pérdida, aproximadamente la
mitad de un WAV con sonido sintetizado), OGG Vorbis o MP3. OGG no deja huecos y se carga en Godot, Unity y el navegador, así
que es la opción habitual para bucles de juego. MP3 añade unos milisegundos de relleno del codificador, por lo que un bucle
exportado como MP3 no enlaza sin cortes. Todos los formatos son deterministas: la misma entrada da los mismos bytes.

```text
src/core      DSP: tablas de ondas, voces, efectos, sfx, banco, secuenciador, compositor, análisis
src/mcp       servidor MCP
src/cli.ts    línea de comandos
src/game      pack de juego de ejemplo
web/          interfaz (Vite, TS puro, la síntesis corre en un worker)
electron/     contenedor de escritorio (sirve dist/ con un esquema privado app://)
```

## Límites honestos

* La síntesis es excelente para sintetizadores, bajo, batería, campanas, sonidos pulsados y efectos. Las cuerdas, metales y voces son aproximaciones sintéticas (buenas para pads y capas, no sustituyen a una orquesta grabada).
* La calidad se comprobó con mediciones (tono, nivel, espectro, aliasing, determinismo, equilibrio de la mezcla) y mirando la interfaz, no de oído. Escucha antes de publicar.

## Contribuir, licencia, apoyo

Las issues y los pull requests son bienvenidos, consulta [CONTRIBUTING.md](CONTRIBUTING.md) y [SECURITY.md](SECURITY.md). SynthForge se publica bajo la [licencia MIT](LICENSE). Todo lo que genera es tuyo, también para uso comercial; no contiene muestras ni audio de terceros. Si te ahorra tiempo, puedes patrocinarlo con el botón Sponsor del repositorio en cuanto el mantenedor lo active. El nombre «SynthForge» también lo usa un sintetizador de Linux inactivo de 2009 en SourceForge, sin relación con este; no comparten código.
| **Generador de tonos** | frecuencias exactas: `tone 40`, acordes, glissandos, pulsaciones, saturación para oír un sub de 40 Hz en altavoces pequeños, bucles continuos |
| **Exportación** | WAV (8/16/24 bits, 32 bits en coma flotante), AIFF y FLAC escritos por el propio núcleo; MP3 y OGG Vorbis mediante los codificadores de referencia LAME y libvorbis compilados a WebAssembly. En la CLI (`--format ogg`), el servidor MCP y la interfaz (formato de exportación en la barra izquierda) | Los codificadores MP3 y OGG son LAME (LGPL) y libvorbis (BSD), compilados a WebAssembly por el paquete [wasm-media-encoders](https://github.com/arseneyr/wasm-media-encoders) con licencia MIT; la aplicación de escritorio los incluye como archivos `.wasm` separados.
