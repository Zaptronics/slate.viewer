# Slate Viewer 0.90.0: new pictures go to .mt.assets/, settings file is .mt.json (rename, release 2 of 2)

Prepared 2026-12-07 by Claude (thread "Rename to hidden .mt system files"). Tier: Core (public Viewer). Rebuilt 2026-12-11 on
Viewer 0.89.0 (branch `mtnames-r2`). Goes with Core 0.133.0, in Company 0.96.122, which renames every folder's
`.metatrash.json` to `.mt.json` when a space opens. **Viewer 0.76.0 / Core 0.124.0 (Company 0.96.112) must be live first.**

- `src/App.svelte`: `ATTACHMENT_FOLDER` is `.mt.assets`: pictures and files pasted, dropped or inserted into a
  document (`save_attachment`) and Convert to Markdown originals go there. Existing `assets/` folders stay; an
  original already in one stays and its note links to it.
- `src/lib/folderSettings.ts`: `SETTINGS_FILE` is `.mt.json` (Properties, Open .mt.json as Text, messages). A folder
  that still has `.metatrash.json` is reached through it: the server answers either name with the folder's one file,
  and on the computer `read_document` / `write_document` do the same (0.76.0), so the desktop app also works with a
  server older than 0.133.0.
- README: `.mt.json` and `.mt.assets/`.

**Tested**: svelte-check (0 errors, 0 warnings); `npm run test:*` (all pass); `cargo test --lib` (33 pass).
