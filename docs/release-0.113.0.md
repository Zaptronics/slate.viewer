# Slate Viewer 0.113.0: files the space refused

Prepared 2026-12-23 by Claude (thread "Help users resolve errors themselves"). On top of 0.112.0. Needs Metatrash
0.155.0 (mtsync `not uploaded` lines); with an older mtsync nothing changes. Tier: **Core**.

## What changes

- **The sync chip counts files the space refused**: "N not uploaded" (warning tone). Rust `parse_list` reads
  mtsync's `  not uploaded <path>: <reason> (since <time>)` lines into `notUploaded`, beside 0.110.2's `skipped`.
- **The sync menu lists them** under "Not uploaded", with the reason, **Show in Folder** and **Dismiss** (kept on this
  computer by folder, path and version, like the skipped files). When the reason is the space's own storage limit
  ("This space is limited to ..."), the menu says so and **Open Space Settings on the Website** opens
  `/spaces/#settings/spaces/<owner>/<space>`, where the owner raises or removes the limit. Sync now tries them again.

## Checked

`npm run check` (0 errors), `npm run build:web`. Rust: the list parser and its tests (`parses_list`,
`parses_skipped_files`, new `parses_not_uploaded_files`) built and passed on their own with `rustc --test`; the full
desktop build wasn't run here (Dave builds it). After release, on the desktop with mtsync 0.155.0: set a test space's
limit just above what it holds, copy a file into its folder, and the chip says "1 not uploaded" within a few seconds.
