# Slate Viewer 0.60.1: the website's zoom is the browser's

Prepared 2026-12-01 by Claude (thread "Plan the next small Company release",
small bugs batch item 20). Tier: Core (public Viewer). Company 0.96.92 carries
it, with Core 0.110.0 reused and Slate 0.28.1.

- **Website zoom** (`src/App.svelte`): on the website Ctrl+wheel is left to
  the browser (`onZoomWheel` returns when `web`), as Ctrl+=, Ctrl+− and
  Ctrl+0 already were (`webKeepsKey`). The View menu has no zoom items on the
  website. A CSS zoom saved by an older version (localStorage, per site) is
  dropped at start (`zoom = 1`, `setZoomPref(1)`), so a site left at 80% opens
  at 100%. Before this the site set CSS `zoom` on `<html>` that the browser's
  keys couldn't undo, and the right-click menu only opened on a link or a
  selection, so there was no way back.
- **Desktop app**: the right-click menu also opens with nothing selected
  when the window is zoomed, to offer Reset Zoom.
- **Slate 0.28.1** vendored in `public/slate/` (the version it reports; no
  behaviour change). `public/slate/CHANGELOG.md` brought up to date with
  Slate's (it had stopped at 0.26.2).
- `docs/change-notes/changenotes_0.57.0.md`: the front matter line for
  Slate 0.28.0 that 0.57.0 shipped without.

Checked: svelte-check clean for the zoom change (when it was built). Written,
not run (yours): on testserver, Ctrl+wheel zooms like the browser (Chrome
shows its zoom icon in the address bar), Ctrl+0 resets it, and a page that
was at 80% opens at 100%.

## Release

```powershell
Set-Location 'C:\Claude\zt\metatrash.com'
.\scripts\release-laptop.ps1 -Version 0.96.92
```
