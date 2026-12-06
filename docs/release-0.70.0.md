# Slate Viewer 0.70.0: Share on the web window shows what is shared; per-table levels; History hidden for visitors

Prepared 2026-12-06 by Claude (thread "Adversary data-exfiltration sweep"). Tier: Core (public Viewer).
Fixes S-02 and S-03 of Company notes/security-sweep-2026-12-06.md. Built on Viewer 0.69.1 (rebased for Company 0.96.111). Needs Core 0.121.0
(`publishing` site resource, `history` in the file list). Ships in Company 0.96.111. Website only.

- `src/lib/SharePanel.svelte` (new): counts (files, uploads, saved versions), History checkbox, table list with
  Hidden / Read only / Read and write. `preview` mode inside the Share on the web warning; `save()` posts the choice.
- `src/lib/SettingsDialog.svelte`: shows the panel when the space is shared, and in the warning before sharing; the
  confirm button saves the panel first, then sets visibility to web.
- `src/lib/siteAccount.ts`: `publishing.get(space)` / `publishing.set(space, ifInState, history, tables)`.
- `src/lib/publicView.ts` (new) `historyHidden` store, set by `askList` in `src/lib/backend/web.ts` from
  `history: false` in the list answer. `src/App.svelte` and `src/lib/ActivityBar.svelte` then hide History (section,
  activity bar item, Version History menu item, Ctrl+Shift+H, Show Changes).

**Tested**: svelte-check (0 errors, 0 warnings).
