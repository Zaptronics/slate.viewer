# Slate Viewer 0.99.2: desktop editing look, export set-up, PDF export that finishes

Prepared 2026-12-17 by Claude (thread "Fix desktop Slate Viewer export and editing bugs"). Tier: Core (one person
reading, writing and exporting their own notes on their own computer). On top of 0.99.1 (Slate 0.40.1 unchanged),
in Company 0.96.133 (with Slate Viewer 0.100.0; no separate release). Previous guide: [release-0.99.1.md](released/release-0.99.1.md).

## What changes

- **Edit and Source lost their styling; black box round the editor** (Dave 2026-12-17, desktop only). Tauri puts a
  nonce on index.html's own `<style>` and adds it to `style-src`; with a nonce present the browser ignores
  `'unsafe-inline'`, so every `<style>` element CodeMirror adds was refused. Edit lost headings, fonts and spacing
  (tables and Reading come from slate.css, so they still looked right) and both editors showed the browser's own
  focus outline. Fix: `tauri.conf.json` `app.security.dangerousDisableAssetCspModification: ["style-src"]`, so
  `style-src` stays `'self' 'unsafe-inline'` as written; `script-src` keeps Tauri's nonces and hashes. Rust test
  `csp_tests::style_src_is_left_alone`. Reproduced and checked in Chrome with the production build served under
  the same CSP (with the nonce: unstyled + black box; without: as Reading).
- **Pandoc/Typst missing** (Dave had to install Pandoc by hand). Before the Save dialog the app now asks which
  converters are missing (`export_tools_missing`) and offers **Set Up**: `install_export_tools` downloads the
  official GitHub release file for this computer (Pandoc 3.14, Typst 0.15.1, the same versions as Metatrash's
  deploy/pandoc/install.sh), checks it against a pinned SHA-256 (Windows x64/Arm, macOS Intel/Apple, Linux
  x64/Arm; checked 2026-12-17), unpacks only the program with the system's own tar (Windows 10+, macOS, Linux),
  checks it runs, and keeps it in the app's data folder (`%LOCALAPPDATA%\davezap.slateviewer\tools`). No
  installer, no administrator, no PATH change. Those copies are used before any on the PATH. Progress shows at the
  bottom of the window. About 66 MB on Windows for both.
- **PDF export hung, then "took longer than two minutes"**. `run()` only read the converter's output after it
  exited; Pandoc's first step writes the note as JSON to its output (about 400 KB for an ordinary long note), the
  pipe filled (4 KB on Windows), Pandoc waited, we waited. Output and errors are now read on their own threads.
  Rust test `big_output_does_not_hang` (4 MB through `cat`).
- **PDF no longer depends on drive letters.** Pandoc now writes Typst source into a temporary folder of our own,
  the checked pictures are copied in beside it as `picture-N.ext`, and Typst runs with that folder as `--root`
  (before: the temp drive's top, which broke pictures on another drive). Rust test `long_note_exports` (a
  400-section note with a picture to PDF, Word and HTML, needs pandoc + typst on PATH; skipped otherwise).
- "Exporting as PDF..." status with a spinner while it works (was only a busy cursor).

## Files

`src-tauri/src/export.rs`, `src-tauri/src/lib.rs` (2 commands + CSP test), `src-tauri/src/updates.rs` (`client`,
`sha256_matches` now `pub(crate)`), `src-tauri/tauri.conf.json`, `src/App.svelte` (export block, status),
`src/lib/backend/desktop.ts`, `src/lib/backend/types.ts`.

**Tested** (Linux): `cargo test` (all), svelte-check, `npm run build`, the node test suites, and the Chrome check
above. Not tested on Windows itself: Dave's build is the first. To check after installing: open a note, turn Read
Only off (Ctrl+Shift+R): headings and fonts as in Reading, no black box, in Edit and Source. Export as PDF on a
long note: if Pandoc/Typst were installed by hand they are used; otherwise Set Up appears.
