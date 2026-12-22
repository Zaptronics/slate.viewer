# Slate Viewer 0.110.2: files sync couldn't download, on the sync chip

Prepared 2026-12-23 by Claude (thread "Fix desktop sync error"). On top of 0.110.1. Ships in the next Collumii release
with Metatrash 0.152.2 (mtsync). Tier: Core (anyone syncing a folder with their own instance can meet a file whose
content is gone).

## What changes

Dave 2026-12-23: skip the files that fail, don't stop the entire run, flag them, and let the person dismiss them or
choose how to resolve them.

- **mtsync list** (`src-tauri/src/mtsync.rs`): each registration gets `skipped` from mtsync 0.152.2's
  `  skipped <path>: <reason> (since <time>)` lines (older mtsync: none).
- **Sync chip** (`App.svelte`): "Synced · 07:41 · 12 not downloaded" in the warning colour while any are shown.
- **Sync menu** (`lib/SyncMenu.svelte`): a "Not downloaded" list (name, path), a line on what happened and how to fix
  it, and per file **Open on Website** (its page in the space, to upload it again or delete it) and **Dismiss**.
- **Dismiss** (`lib/space.ts`): kept on this computer by folder, path and version (`since`), so a notice comes back
  only if a new version can't be downloaded either. The website shows nothing (it has no sync).

## Checked

- `npm run check` (0 errors), `npm run test:spaces`; the new Rust test `parses_skipped_files` and `parses_list` run
  on their own (the parser copied into a test crate). Run `cargo test` in `src-tauri` with the release build.
- After release, with mtsync 0.152.2 on Dave's laptop: dave-zap/metatrash's chip shows "12 not downloaded"; the menu
  lists the 12; Open on Website opens a file's page; Dismiss hides one and the count drops.
