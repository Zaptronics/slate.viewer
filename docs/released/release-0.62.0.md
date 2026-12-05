# Slate Viewer 0.62.0: documents can't run code or reach outside their folders

Prepared 2026-12-03 by Claude (thread "Fix the security audit findings"), from the source audit of
2026-12-03 (docs/security-audit-2026-12-03.md in the Company repository). Tier: Core (the public
Viewer). Carries Slate 0.28.2.

## F-01a (Critical): remote code execution through a document

A Slate bug (fixed in Slate 0.28.2) let image alt text in a table add attributes such as `onerror` to
the picture. The desktop app had no Content-Security-Policy, so the handler ran with the app's own
commands in reach: `write_document` would write any text to any path (a `.cmd` in the Startup
folder runs at the next sign-in) and `read_document` read any file. A synced or emailed `.md` was
enough. Three walls now, each enough on its own for that path:

- `public/slate/slate.js`: Slate 0.28.2, alt text stays inside its quotes.
- `src-tauri/tauri.conf.json`: a CSP (`csp`, and `devCsp` for `npm run tauri dev`). Scripts only from
  the app (Tauri adds its own hashes), plus the exact YouTube and Vimeo player scripts embedded videos
  load; `style-src 'unsafe-inline'` (Svelte, Mermaid, Tabulator); pictures and media from the app, the
  asset protocol, https, data: and blob:; connections only to the app, IPC and the asset protocol;
  frames only the app (change notes) and the two video players; no objects, `base-uri 'none'`,
  `form-action 'none'`. The two inline scripts moved to files: `public/theme-boot.js` (index.html) and
  `public/notes.js` (notes.html).
- `src-tauri/src/guard.rs` (new), called by every command that takes a path from the page:
  `read_document`, `write_document`, `save_attachment` (its folder must stay beside the document),
  `upload_file`, `delete_conflict_copy`, `list_folder`, `search_folder`, `rank_folder`,
  `folder_descriptions`, `create_note`, `create_folder`, `rename_path`, `duplicate_file`,
  `trash_path`, `watch_document`, `watch_folder` and `mtsync_add`.
  - Reads refuse credential folders: `~/.ssh`, `.gnupg`, `.aws`, `.azure`, `.kube`, `.docker`,
    `.netrc`, `.git-credentials`, `.npmrc`, `.pypirc`, and the config folder's `metatrash` (mtsync's
    sign-in) and `gh`.
  - Writes also refuse AppData, Library, `.config`, `.local`, `%APPDATA%`, `%LOCALAPPDATA%`,
    ProgramData, Program Files, Windows, `/etc`, `/usr`, `/var`, `/opt`, `/System`, `/Library`,
    `/Applications` and the rest, except the temporary folder; a dot-file or dot-folder directly in the
    home folder; and program, script and shortcut types (list `RUNNABLE`). Moving such a file to the
    bin, or renaming one to a safe name, still works.
  - Links and junctions are followed for the part of the path that exists, so a link inside a synced
    folder can't redirect a write.
  - `mtsync_add` refuses the home folder, a drive, and a space name starting with `-`.
- `lib.rs`: the asset protocol (pictures beside a document) never serves the credential folders,
  even inside a folder that was opened.

## F-03 (Medium): updates trusted a checksum from the same release

`updates.rs`: a download must be a GitHub release file (`release_url_ok`), and on Windows the saved
setup or mtsync must pass `Get-AuthenticodeSignature` as `Valid` with the certificate's CN
`ZAPTRONICS LIMITED` (`check_publisher`) before it runs; otherwise it is deleted and the update says
why. macOS and Linux files aren't signed yet: they keep the checksum check (and macOS/Linux Viewer
updates only open the download page).

## Tests

- `cargo test --lib` (Claude ran it on Linux: 33 passed): `guard::tests` (the audit's proof path,
  runnable types, home dot-files, system folders, the temporary folder, `..`, links, sync folders),
  `updates::tests::release_urls`, `updates::tests::publisher_answers`.
- The built page served with the new CSP in Chromium: no CSP violations, theme applied, Slate loaded,
  change notes page working (Claude).
- To check on Windows (Dave): open a space and a few documents with pictures, diagrams, a CSV, an
  embedded YouTube video and Edit/Save, paste a picture, rename and delete a file, Help > Check for
  Updates; then Help > Developer Tools > Console should show no "Content Security Policy" errors.

## Before releasing

Check the Windows files the updater will meet are signed, or the update is refused:

    Get-AuthenticodeSignature "$env:LOCALAPPDATA\Programs\mtsync\mtsync.exe" | Format-List Status,SignerCertificate

and the same for the current Slate Viewer setup on its GitHub release. Status must be Valid and the
subject `CN=ZAPTRONICS LIMITED, ...`. Core's release workflow needs its Azure federated credential
for `repo:Zaptronics/metatrash:environment:release` (see the code-signing notes) so new mtsync
builds are signed again.
