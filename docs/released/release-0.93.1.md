# Slate Viewer 0.93.1: security sweep leftovers

Prepared 2026-12-12 by Claude (thread "Sweep source and infrastructure for security issues"). Tier: Core (each protects
one person using their own copy). On top of 0.93.0 (Obsidian release G); with Slate 0.37.1 and Core 0.136.0, in
Company 0.96.125.

## What changes

- `public/slate/`: Slate 0.37.1 (outside pictures and videos load after a click, KaTeX 0.19.1, Mermaid 12.4.1,
  DOMPurify 3.5.1). `src/App.svelte` passes `trustedOrigins: [DEFAULT_SERVER]`.
- `src-tauri/src/mtsync.rs`: `normal_server`, `check_server`: `mtsync_add` and `mtsync_login` with a server other than
  collumii.com (or one already accepted, kept in `servers.json` in the app's config folder) ask "Use another server?"
  first (security audit A5).
- `src-tauri/src/guard.rs` (SW-11): more runnable types refused (msc, diagcab, cab, iso, img, vhd, vhdx, wsb, theme,
  themepack, ps2, psc2, webloc, inetloc, fileloc, terminal); browser profiles, key stores and cloud sign-ins never read
  or written (`SECRET_CONFIG_FOLDERS`, `.mozilla`, `.password-store`, macOS Keychains and Cookies).
- `src-tauri/src/updates.rs` (F-03): mtsync is installed only from an `mtsync.json` whose `mtsync.json.sig` checks out
  against `MANIFEST_KEYS` (Ed25519; `ed25519-dalek`, `base64`). **`MANIFEST_KEYS` must hold the public key from
  Metatrash's `scripts/manifest-sign new` before this is tagged**, and Core 0.136.0 (the first signed mtsync.json)
  must be released first.
- CI: actions pinned to commit SHAs.

**Tested** (Linux): `cargo test --lib` (43). Web checks as in 0.93.0.
