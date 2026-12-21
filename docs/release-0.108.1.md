# Slate Viewer 0.108.1: dependency security fixes (npm audit clean)

Prepared 2026-12-21 by Claude (thread "Let people change data without editing the page"), on Dave's ask to review the
13 npm audit warnings. On top of 0.108.0; no code changes. Tier: Core.

## What changes

`npm audit` went from 13 vulnerabilities (1 critical, 9 high, 1 moderate, 2 low) to 0.

- **vite 7.3.7 -> 7.3.8** (critical, GHSA-p4f5-76q4-ffq7). Only the `npm run dev` server was exposed; the built
  site never runs vite. Plain lockfile bump.
- The rest all came in through Excalidraw's Mermaid-to-Excalidraw converter (Excalidraw 0.18.1 is the newest and
  still pins old versions; `npm audit fix --force` wanted to downgrade it to 0.17.6, which we don't want). Fixed with
  `overrides` in package.json instead:
  - **katex 0.16.47 -> 0.18.11** (prototype pollution, GHSA-238p-pmpm-9mq7), used by mermaid for maths in diagrams.
  - **lodash-es 4.17.21 -> 4.18.1** (code injection in `_.template`, prototype pollution in `_.unset`/`_.omit`),
    used by mermaid's parser (langium/chevrotain) and dagre.
  - **nanoid**: Excalidraw's own copy 3.3.3 -> 3.3.20, the converter's 4.0.2 -> 5.1.16 (same `nanoid()` call).

Remove an override once Excalidraw ships versions that no longer need it.

## Checked

- `npm audit`: found 0 vulnerabilities.
- `npm run build`, `npm run check` (0 errors, 0 warnings), every `test:*` script (all pass).
- Worth a quick look in the browser next release: paste a Mermaid diagram into Excalidraw (Insert > Mermaid) and a
  diagram with maths, since those use the overridden packages.
