# Slate Viewer 0.88.0: import an Obsidian vault, check a vault folder

Prepared 2026-12-11 by Claude (thread "Build Obsidian release D importer"). Tier: Core (public Viewer: bringing your
own notes into your own space is a personal need). Obsidian parity release D, the Slate Viewer part; goes with Core
0.131.0 in Company 0.96.120. Built on 0.87.0 (57ef660), branch `obsidian-d`. 0.85.0 is still kept for the folder
rename's second release (R2). Slate is unchanged (0.35.0).

## What changes

- **Import Obsidian Vault (.zip)…** (File; website only, `importObsidian`, `src/lib/ImportVault.svelte`): pick a zip;
  it goes into the top of the open space through `backend.files.importVault` → Metatrash 0.131.0
  `POST …/import?folder=`. `src/lib/vaultZip.ts` reads the zip's directory in the browser (no unpacking), leaves out
  what the server would (`vaultSkip`: `.obsidian/`, `.trash/`, hidden names, zip litter; same fixture as Go), refuses
  Zip64 and split zips with a message, puts loose files in a folder named after the zip (`vaultPrefix`), and sends
  parts of up to 48 MB of whole files (`planParts`, `buildPartZip`: new local headers and directory around each
  file's packed bytes, sliced from the File, so nothing big is held in memory). Progress per part. A failed part says
  to send the zip again: what came in stays and is skipped. The desktop says a vault is a folder there.
- **Check Folder as Obsidian Vault** (File, `checkVault`): the open note's folder (else the top) through
  `backend.files.vaultReport`: website Metatrash `GET …/vault-report`, desktop Tauri `vault_report`
  (`src-tauri/src/vault.rs`, the twin of Core's `vault_report.go`, walking the folder with `.obsidian/` and `.trash/`
  named but not read).
- **The report note** (`src/lib/vaultReport.ts`, `reportText`): `Obsidian import report.md` in the vault's folder,
  written over each time and opened: what came in (and in how many parts), Left out by reason, links that find no
  file (linked notes), Shown differently from Obsidian (canvas, bases, Excalidraw, Kanban, Dataview, Tasks, query,
  Templater, Obsidian template words, with what to use instead), and for a check, Obsidian's own folders.
- `tests/vault.test.mjs` (new, `npm run test:vault`): the skip fixture, name cleaning, prefixes, parts that unpack to
  the same bytes (CRC checked) from a zip with data descriptors, a vault in three parts, the report text.
  `tests/fixtures/obsidian-vault.json` is Metatrash's `internal/service/testdata/` file (same bytes).
- Rust: `vault.rs` (new, with the fixture test), `workspace.rs` `vault_files` + `vault_report` command, `lib.rs`.
- README, change note.
- **History click shows what that save changed** (small bugs item 39, Dave 2026-12-06; `src/App.svelte` `pickVersion`,
  `src/lib/HistoryPanel.svelte`). A click showed the changes from that version up to the text on screen, so the
  newest entry (the text on screen) showed nothing and a change appeared under the entry before it. Now a click shows
  that save against the version below it (`previousOf`; an empty file for the first version; when the one below
  isn't loaded yet it falls back to "since then"); a second click on it hides them. Shift+click or right-click shows
  what changed since then (the old click); Ctrl+click still compares two. The panel's line reads "Changes from A to
  B" (or "from an empty file"), and the hint and tooltips say so.

## Tested (cloud)

- `npm run check` (svelte-check): 0 errors, 0 warnings. All `tests/*.test.mjs` pass (`vault` new).
- `cargo test --lib`: all pass (2 new).
- `vite build --mode web` and `vite build`.
- Browser check against a scratch Metatrash 0.131.0 with this build: 16/16 (import with the report, files in place
  and Obsidian's folders left out, the same zip again, a 60 MB loose zip in 2 parts into a folder named after it,
  Check Folder as Obsidian Vault on a synced vault, no page errors). See Company `docs/release-0.96.120.md`.

## Release

Tag `v0.88.0` on the `obsidian-d` head, as in Company 0.96.120's guide (`release-laptop.ps1` pins it).
