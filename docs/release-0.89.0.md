# Slate Viewer 0.89.0: typed properties and lenses

Prepared 2026-12-11 by Claude (thread "Build Obsidian release F Lenses and properties"). Tier: Core (public Viewer:
seeing and editing your own notes' properties is a personal need). Obsidian parity release F, the Slate Viewer part;
goes with Core 0.132.0 and Slate 0.36.0 in Company 0.96.121. Built on 0.88.0 (d511b39), branch `obsidian-f`.

## What changes

- Slate 0.36.0 in `public/slate/` (`slate.js`, `slate.css`, `slate-editor.d.ts`, CHANGELOG): the property panel in
  Edit and editable grids.
- **Card host** (`src/lib/cards.ts`): `properties(source)` (Metatrash `GET …/properties?folder=` through
  `backend.sync.properties`; desktop `mtsync -json properties FOLDER` through the new Tauri `mtsync_properties`, needing
  mtsync 0.132.0) and `setProperties(file, set, remove)`: the row's note (inside the open folder, `.md` only; the open
  note itself is refused, its own panel changes it) is read, changed with `SlateMarkdownEditor.properties.set`, and
  written back (`changeNoteProperties` in `src/lib/lens.ts`; the website's write carries the state it read, the
  desktop reads again before writing). The folder listing refreshes after.
- **New Lens on This Folder** (File; the palette on the website): `src/lib/lens.ts` `lensPlace`/`lensColumns`/
  `lensText`. "<Folder> lens.md" beside the open note's folder ("Lens.md" at the top), a `show: grid` card with
  `edit: yes`, `search: name` and columns name + declared + most used (at most 7). An existing lens is opened.
- `templates.ts`: `properties` is a template-only key (left out of new files, like `newName`).
- `tests/lens.test.mjs` (new, `npm run test:lens`) with `tests/fixtures/properties.json` (Metatrash's
  `internal/service/testdata/properties.json`, same bytes).
- README; change note 0.89.0; change note 0.88.0's wording fixed (the website has no File menu: Ctrl+Shift+P).

## Tested (cloud)

- `npm run check` (svelte-check): 0 errors, 0 warnings. All `tests/*.test.mjs` pass (`lens` new).
- `cargo test --lib`: all pass.
- `vite build --mode web` and `vite build`.
- Browser check on a scratch Core 0.132.0 (see the Company 0.96.121 guide).

## Release

Tag `v0.89.0` on the `obsidian-f` head, as in Company 0.96.121's guide (`release-laptop.ps1` pins it).
