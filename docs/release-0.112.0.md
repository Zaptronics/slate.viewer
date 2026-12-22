# Slate Viewer 0.112.0: the desktop's activity line, and lost files

Prepared 2026-12-23 by Claude (thread "Help users resolve errors themselves"). On top of 0.111.0. Needs Metatrash
0.154.0 (mtsync `activity`, kind `file`). Tier: **Core**.

## What changes

- **The desktop app shows the activity line** (`backend/desktop.ts` `activity`, Rust `mtsync_activity`, which runs
  `mtsync -json activity FOLDER` with mtsync 0.154.0; an older mtsync answers null and the app stops asking, as
  before). Conversions, agent jobs, failed runs with their hints and missing files show in Files as on the website.
  Try Again and Dismiss need the website: on the desktop the list has **Try Again or Dismiss on the Website**, which
  opens `/spaces/<space>/#failed-runs` in the browser.
- **Files whose stored copy is missing** (Metatrash 0.154.0 kind `file`): chip "copy missing", the activity line says
  "N files are missing their stored copies", and the list says to upload it again or delete it.
- Still website only: the account menu's "waiting for you" lines (the desktop has no account-wide answer).

## Checked

`npm run check` (0 errors), `test:activity`, `npm run build:web`. Rust: `rustfmt --check` parses the changed files
(the desktop build wasn't run here; Dave builds it). After release, on the desktop with mtsync 0.154.0: open a space
with a failed run; the line at the top of Files lists it.
