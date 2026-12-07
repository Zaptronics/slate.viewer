# Slate Viewer 0.75.0: the browser's Back and Forward on the website

Prepared 2026-12-07 by Claude (thread "Fix back button and make Collumii installable"). Tier: Core (public Viewer;
anyone running their own instance needs Back to work). Built on Viewer 0.71.0 (f8a8e3b, branch backnav); goes with
Core 0.125.0 (the installable app: manifest, service worker, icons). Numbered 0.75.0 for Company
0.96.112, after live editing (0.72.0), guided tours (0.73.0) and forms slice 6 (0.74.0).

Before: on the website each document replaced the browser's current entry (`history.replaceState`), so the browser's
Back, and a phone's back gesture, left the app; only the app's own Back/Forward buttons stepped through documents, and
they are hidden on phones.

- `src/App.svelte`, new section "The browser's Back and Forward": each document opened here (links, Files, Search,
  Quick Open) pushes a browser entry `{mtIndex, mtDoc}` (`pushDocumentEntry`, called in `loadHere` before
  `setDocument`). `popstate` (`onPopState`) opens the entry's document without a new entry, asks about unsaved
  changes as before (staying puts the entry back), and keeps the app's Back/Forward lists in step (`stepHistory`,
  also for jumps of several entries). On the site the app's Back/Forward buttons, Alt+Left/Right and the mouse's side
  buttons now use the browser's own history (`goBack`/`goForward` call `history.back()`/`forward()`; the key and mouse
  handlers leave them to the browser).
- Panels over the document (`overlay`: Folder Properties, picture, PDF, the phone's Files drawer) push an entry
  `{…, mtOverlay}`; Back closes them; closing them in the app goes back past their entry; a document picked in the
  drawer takes over the drawer's entry (no dead entry left behind).
- Settings: each `#settings/…` page opened in this visit is an entry stamped `mtSettings` (depth); Back steps through
  them, Close goes back past all of them (`history.go(-depth)`); opened from a pasted address it is replaced as before.
- Renames and new files update the entry's `mtDoc` in place (the address effect). A reload keeps the entry's place.
- `src/lib/site.ts`: `addressOf(path)` (the address `showAddress` shows) and `pathAtAddress()` (the file an entry
  without `mtDoc` names).
- `src/lib/TitleBar.svelte`: installed as an app on a phone (`display-mode: standalone`, max-width 800px) Back and
  Forward show in the bar, since iPhones have no back gesture there.
- The desktop app is unchanged (no `web`).

**Tested**: svelte-check (0 errors, 0 warnings), `vite build --mode web`, node tests (8 files). In Chrome (headless,
cloud) against Core 0.124.0 (now 0.125.0) with this build: A → link B → link C, then browser Back, Back, Forward, the app's Back and
Forward buttons all land on the right document and address; phone width: Files drawer + Back closes it and stays on
the document; a file picked in the drawer then Back returns to the previous document; drawer closed by its backdrop
leaves no entry; `#settings` + Close leaves no entry, `#settings` + Back closes it. Not tested: signed-in Settings pages
(depth > 1), Folder Properties, pictures and PDFs (same code path as the drawer), real phones and iOS.
