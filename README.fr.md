# SynthForge

[English](README.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Italiano](README.it.md) · [Svenska](README.sv.md)

[![CI](https://github.com/DonMischo/synthforge/actions/workflows/ci.yml/badge.svg)](https://github.com/DonMischo/synthforge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Des sons à partir de rien. Instruments, effets de jeu et morceaux entiers sont calculés à partir des mathématiques : oscillateurs, bruit, filtres, modèles physiques. **Pas d’échantillons, pas d’enregistrements, pas de fichiers audio dans le code source.**

| | |
|---|---|
| **Banque de sons** | 2114 patchs nommés : leads, basses, pads, arpèges, claviers et cloches FM, cordes pincées (Karplus-Strong), orgues, lames et cloches frappées, voyelles et chœurs, sections de cordes, cuivres et bois, plus de 240 sons de batterie, textures de bruit, wobbles dubstep, growls et basses reese, tons graves, braams cinématiques, sons industriels et de servomoteurs |
| **Tables d’ondes** | 34 tables à cycle unique de **1024 échantillons chacune**, une table à bande limitée par octave (pas d’aliasing) ; tables personnalisées comme `h:1,0.5,0.25` et `mix:saw,square,0.3` |
| **Compositeur** | styles synthwave, cyberpunk, techno, ambient, orchestral, boss et dubstep (basse wobble calée sur le tempo, batterie en demi-temps) ; accords, basse, batterie, arpèges, mélodies ; mixage équilibré automatiquement ; boucles sans coupure |
| **Effets de jeu** | 54 types d’effets (laser, explosion, bouclier, glitch, pluie, transformations de robots géants, rugissements de kaiju, braams, ronronnement de réacteur, sas, pings de sonar …) générés à partir d’une graine ; plus un pack d’exemple complet pour un jeu |
| **Serveur MCP** | permet à un assistant de concevoir des sons, de composer, de rendre et de *mesurer* le résultat |
| **Interface web** | navigateur de sons avec clavier, vue des tables d’ondes, générateur d’effets, compositeur avec piano roll et mixeur ; langues : anglais, allemand, français, espagnol, italien et suédois |

Tout est déterministe : le même JSON produit les mêmes échantillons dans la CLI, le serveur MCP et le navigateur (un seul cœur DSP en TypeScript, `src/core`, sans API Node ni navigateur).

## Installation

**Application de bureau :** téléchargez l’installateur ou la version portable pour Windows, macOS ou Linux depuis la [dernière version](https://github.com/DonMischo/synthforge/releases/latest). Les builds ne sont pas signés : Windows SmartScreen et macOS Gatekeeper demandent une confirmation au premier lancement (macOS : clic droit sur l’app, puis Ouvrir).

**Depuis les sources** (Node 20 ou plus récent) :

```bash
npm install
npm run dev          # interface web sur http://127.0.0.1:5273
npm run electron     # construit l’interface et l’ouvre dans la coque de bureau
npm test             # 31 tests, dont un vrai échange MCP
npx tsx src/cli.ts compose synthwave --bars 16 --seed 7 --json synth.json
npm run dist         # installateurs pour votre système dans release/
```

CLI (`npm run cli -- <commande>`) : `note`, `sfx`, `tone`, `compose`, `song`, `convert`, `analyze`, `list`, `game`. La sortie va dans `out/`. `--format wav|aiff|flac|mp3|ogg` (ou un nom `--out` avec cette extension) choisit le format du fichier ; `--bits`, `--quality`, `--bitrate` et `--mono` le règlent, et `convert boom.wav boom.ogg` réencode un WAV.

## Serveur MCP

```json
{
  "mcpServers": {
    "synthforge": { "command": "npx", "args": ["tsx", "/path/to/synthforge/src/mcp/server.ts"], "env": { "SYNTHFORGE_OUT": "/path/to/synthforge/out" } }
  }
}
```

Avec Claude Code : `claude mcp add synthforge --scope user --env SYNTHFORGE_OUT=/path/to/synthforge/out -- npx tsx /path/to/synthforge/src/mcp/server.ts`.
Sous Windows, utilisez `cmd /c npx tsx C:/chemin/vers/synthforge/src/mcp/server.ts` comme commande (Git Bash réécrit un `/c` isolé ; définissez-y `MSYS_NO_PATHCONV=1`).

Outils : `describe_format`, `list_patches`, `get_patch`, `render_note`, `make_sfx`, `make_tone`, `render_sfx`, `compose_song`,
`render_song`, `mix_report`, `analyze_audio`, `convert_audio`, `render_nexus_pack`.

Les fichiers sont écrits dans `out/` (modifiable avec `SYNTHFORGE_OUT`) ; les chemins extérieurs sont refusés sauf si `SYNTHFORGE_ALLOW_ABS=1`. Un assistant ne peut pas écouter, c’est pourquoi chaque rendu renvoie des mesures : crête, RMS, hauteur détectée, centroïde spectral, énergie par bande, et le volume par piste dans `mix_report`.

## Pack sonore de jeu (exemple)

`npm run game` génère dans `out/game/` le pack sonore du jeu NexusCrawler de l’auteur : 33 effets (mono, 16 bits, 44,1 kHz) et 5 boucles musicales sous les noms de fichiers que ce jeu charge, réglés sur le niveau RMS des originaux. C’est aussi un exemple concret de correspondance entre identifiants de jeu, types d’effets et graines dans [src/game/nexus.ts](src/game/nexus.ts) ; copiez ce fichier pour créer un pack pour votre propre jeu.

## Formats

Les patchs, effets, effets sonores et morceaux sont du JSON simple : voir [docs/FORMAT.md](docs/FORMAT.md) (en anglais).

L’audio s’exporte en WAV (PCM 8/16/24 bits ou flottant 32 bits), AIFF, FLAC (sans perte, environ moitié moins lourd qu’un
WAV pour un son synthétisé), OGG Vorbis ou MP3. L’OGG est sans blanc et se charge dans Godot, Unity et le navigateur : c’est
le choix habituel pour les boucles de jeu. Le MP3 ajoute quelques millisecondes de remplissage de l’encodeur, donc une boucle
exportée en MP3 ne s’enchaîne pas sans couture. Tous les formats sont déterministes : même entrée, mêmes octets.

```text
src/core      DSP : tables d’ondes, voix, effets, sfx, banque, séquenceur, compositeur, analyse
src/mcp       serveur MCP
src/cli.ts    ligne de commande
src/game      pack de jeu d’exemple
web/          interface (Vite, TS natif, la synthèse tourne dans un worker)
electron/     coque de bureau (sert dist/ via un schéma privé app://)
```

## Limites honnêtes

* La synthèse est excellente pour les synthés, la basse, la batterie, les cloches, les sons pincés et les effets. Les cordes, cuivres et voix sont des approximations synthétiques (bonnes pour des nappes et des couches, pas un remplacement d’un orchestre enregistré).
* La qualité a été vérifiée par des mesures (hauteur, niveau, spectre, aliasing, déterminisme, équilibre du mixage) et en regardant l’interface, pas à l’oreille. Écoutez avant de publier.

## Contribuer, licence, soutien

Les issues et pull requests sont bienvenues, voir [CONTRIBUTING.md](CONTRIBUTING.md) et [SECURITY.md](SECURITY.md). SynthForge est publié sous [licence MIT](LICENSE). Tout ce qu’il génère est à vous, y compris pour un usage commercial ; il ne contient ni échantillons ni audio tiers. Si cela vous fait gagner du temps, le parrainage est possible via le bouton Sponsor du dépôt dès que le mainteneur l’aura activé. Le nom « SynthForge » est aussi porté par un synthétiseur Linux inactif de 2009 sur SourceForge, sans lien avec ce projet ; les deux ne partagent aucun code.
| **Générateur de tons** | fréquences exactes : `tone 40`, accords, glissandos, battements, saturation pour entendre un sub de 40 Hz sur de petits haut-parleurs, boucles sans coupure |
| **Export** | WAV (8/16/24 bits, 32 bits flottant), AIFF et FLAC écrits par le noyau lui-même ; MP3 et OGG Vorbis via les encodeurs de référence LAME et libvorbis compilés en WebAssembly. Dans la CLI (`--format ogg`), le serveur MCP et l’interface (format d’export dans la barre de gauche) | Les encodeurs MP3 et OGG sont LAME (LGPL) et libvorbis (BSD), compilés en WebAssembly par le paquet [wasm-media-encoders](https://github.com/arseneyr/wasm-media-encoders) sous licence MIT ; l’application de bureau les livre comme fichiers `.wasm` séparés.
