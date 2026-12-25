# Third-party notices

This repo ships no third-party code copied from elsewhere, apart from the fonts below.
Runtime dependencies come from npm through `pnpm-lock.yaml`; they are installed, not copied
in. [`docs/dependency-licences.md`](docs/dependency-licences.md) lists their licences.

## Fonts (`design/fonts/`, `docs/design/fonts/`)

The design mockups (`design/`) load these WOFF2 files, and the server puts Hanken Grotesk and
Newsreader into the chat card it serves. Each file is a Latin subset of its family.

- Hanken Grotesk: Copyright 2021 The Hanken Grotesk Project Authors (https://github.com/marcologous/hanken-grotesk). SIL Open Font License 1.1.
- JetBrains Mono: Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono). SIL Open Font License 1.1.
- Newsreader: Copyright 2020 The Newsreader Project Authors (http://github.com/productiontype/Newsreader). SIL Open Font License 1.1.

The full licence text, with the copyright notices, is in [`design/fonts/OFL.txt`](design/fonts/OFL.txt).

## Not shipped in this repo

- Built output (`dist/`) is not committed. A published build bundles npm dependencies, such as
  `solid-js` and `lucide-solid`; a release that ships a build must add their licence texts here.
