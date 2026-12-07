# Slate Viewer 0.76.0: reads .mt.json and .mt.assets/ (rename, release 1 of 2)

Prepared 2026-12-07 by Claude (thread "Rename to hidden .mt system files"). Tier: Core (public Viewer). Built on
Viewer 0.71.0 (branch `mtnames` in `C:\Claude\zt\wt\Slate_Viewer-mtnames`). Numbered 0.76.0 for Company 0.96.112 (after 0.72.0 to 0.75.0). Goes with Core 0.124.0, which reads both
settings file names; works with older servers too (they only ever hold `.metatrash.json`).

- `src/lib/types.ts`: `SETTINGS_NAMES` (`.mt.json`, `.metatrash.json`), `isSettingsFile`, `settingsFolder`,
  `ASSETS_FOLDER_NAMES`, `isAssetsFolderName`; `isSpaceFolderFile` takes either settings name.
- Either settings name in `space.ts` (a settings file is never locked for everyone), `folderActions.ts` (never starts a
  job), `backend/web.ts` (folder sort orders), `FolderProperties.svelte`, `FilesSection.svelte` (typing `.mt.json` as
  a new file's name opens the folder's Properties, as `.metatrash.json` does), `App.svelte` (copying a space, delete
  locks, messages).
- Desktop (`src-tauri/src/documents.rs`): `read_document` and `write_document` send a settings file path under either
  name to the one the folder has (`.mt.json` first), as the server does, so Properties keeps working when mtsync
  brings down renamed files. `allow_document_folder` also lets the webview show pictures in the document's
  `.mt.assets` folder (the asset scope doesn't reach hidden folders on macOS and Linux otherwise).
- `src-tauri/src/workspace.rs`: folder descriptions from either name; in a space, Show Hidden Files lists the
  `.mt.assets` folders (other hidden folders stay unlisted).
- `App.svelte` Convert to Markdown: an original already in `assets/` or `.mt.assets/` stays and its Markdown links
  into that folder by name. New originals and pictures still go to `assets/` (`ATTACHMENT_FOLDER`) in this release.
- `src/lib/forms.ts`: a form's photo answer may point into `.mt.assets/` as well as `assets/`.

**Tested**: svelte-check (0 errors, 0 warnings); `npm run test:*` (all pass); `cargo check --tests` (Linux).
