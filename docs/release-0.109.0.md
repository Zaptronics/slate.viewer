# Slate Viewer 0.109.0: replace your authenticator app, and dependency security fixes

Prepared 2026-12-21 by Claude (thread "Let people change data without editing the page"). On top of 0.108.1 (the npm
audit fixes, never released on its own: see release-0.108.1.md); ships in Collumii 0.96.145 with Metatrash 0.151.0,
which it needs for Replace. Tier: Core.

## What changes

- **Settings > Security > Authenticator app > Replace…** (`SecurityPanel.svelte`). Shows a new QR code and setup key
  while the current app keeps working; a code from the new app replaces it (Metatrash 0.151.0
  `security/totp/replace`, `.../replace/enable`, `.../replace/cancel`). Cancel keeps the current app. Like adding a
  method, it asks you to confirm it's you first when you haven't recently.
- Includes 0.108.1: `npm audit` clean (vite 7.3.8; katex, lodash-es and nanoid overrides under Excalidraw's Mermaid
  converter).

## Checked

- `npm run check` (0 errors), every `test:*` script, `npm run build`.
- Browser on the release: Replace…, scan, enter the code, notice "Authenticator app replaced ..."; Cancel; and paste
  a Mermaid diagram into Excalidraw (Insert > Mermaid).
