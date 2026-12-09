# Slate Viewer 0.84.0: Obsidian's Markdown (Slate 0.33.0), embeds and links; panel dividers let go

Prepared 2026-12-09 by Claude (thread "Build Obsidian parity releases"). Tier: Core (public Viewer: anyone reading
notes written in Obsidian needs them to show and their links and embeds to work). Obsidian parity release A, the Slate
Viewer part; goes with Slate 0.33.0 and Core 0.127.0 in Company 0.96.117. Built on Viewer 0.83.0 (57b948e) plus
small bug 44 (1a6684f, from the thread "Build Collumii autosave and live editing"), branch `obsidian-a`.

## What changes

- **Slate 0.33.0** (to ca7238a, the player bridge waiting for the player's frame) in `public/slate/` (`slate.js`,
  `slate.css`, `slate-editor.d.ts`, `CHANGELOG.md`) and its new
  `maths/` (KaTeX 0.16.47, fonts inside), which the desktop build copies to `dist/slate/maths/` and Slate loads from
  beside `slate.js` the first time a page has maths. On the website Core serves them (`/assets/maths/`).
- **Slate's `wikiHost`** (`src/App.svelte`, `wikiHost`, `embeddedFile`). `resolve(name)` finds the file an
  `![[embed]]` names the way a `[[link]]` finds a note (`resolveWikiLink`, nearest first, over `sidebarFiles`, so the
  space's virtual files count; a listing cut short also tries beside the document) and answers
  `backend.files.url()`: the site's `path?raw`, the desktop's asset address. `read(name)` answers a note's text,
  Markdown files only, null when it can't be read. Slate shows "Can't show …" for a file that isn't there.
- **Links to headings and blocks.** `[[note#heading]]`, `[[note#a#b]]` and `[[note#^id]]` carry their place in
  `data-anchor` (Slate 0.33.0): `linkFromEvent` passes it to `followWikiLink`, which opens the note and then calls
  `revealAnchor` (now Slate's `revealAnchor` for `^id` and `a#b`, and as a fallback when no heading slug matches).
  The address keeps the anchor. Copy Link Address copies `[[note#place]]`.
- **File embeds shown as links** (`.slate-file-embed`, a PDF say) open the file itself (`followFileEmbed`: the
  PDF view, a picture, or a new tab for other files on the website; the system's app on the desktop), not a note of
  that name. Their context menu has no Open in New Window.
- **A PDF kept in Git shows in the PDF view** (`openFromFolder`, `showPdf`). On the website its text read "worked",
  so a PDF that came from Git (a GitHub-mirrored folder, the demo space) opened as a page of unreadable characters,
  from Files and now from `![[report.pdf]]`. A PDF now goes to the PDF view before that read; one that isn't a
  virtual file is read from `path?download`, since `?raw` sends only pictures and clips. Virtual PDFs and the
  desktop app are as before.
- **#tags**: Slate's `slate:tag` event searches the open folder or space for the tag (`findInFolder`), or the
  document alone (Find) when no folder is open.
- **Desktop policy** (`src-tauri/tauri.conf.json`, `csp` and `devCsp`): `script-src 'self'` only, since Slate
  0.33.0 no longer loads YouTube's IFrame API or Vimeo's player.js; `frame-src 'self'
  https://www.youtube-nocookie.com/embed/ https://player.vimeo.com/video/`, the only player frames Slate makes.
  Maths needs nothing new (`'self'` scripts, `data:` fonts, inline styles already allowed).
- **Public pages ask nothing signed out** (`src/lib/backend/web.ts`, `working.list`): with nobody signed in the
  working-files list answers the same 401 without asking the server, so a public page no longer shows a 401 for
  `/api/v1/site/working` in the console. The session is the one the page already fetched.
- **Small bug 44, panel dividers let go** (1a6684f, `src/lib/drag.ts` `trackDrag`, used by the sidebar, pinned
  Document Nav and side panel dividers): a drag also ends on `pointercancel`, lost pointer capture, window blur,
  any `pointerup` in the window and a mouse move with no button held, so letting go outside the window no longer
  leaves the divider following the mouse.
- README: **Obsidian's Markdown** under wiki links; the desktop policy paragraph.

## Tested (cloud)

- `npm run check` (svelte-check): 0 errors, 0 warnings. `npm run test:polling`, `templates`, `activity`, `listing`,
  `csv`, `dropped`, `spaces`, `merge`, `tours`: all pass. `vite build --mode web` and the desktop `vite build`
  (which carries `slate/maths/`).
- A browser check of the website build, 20 of 20 pass: a scratch Core 0.127.0 (accounts on a scratch MariaDB) with
  this build and Slate 0.33.0 inside, the public space seeded with a note using every kind of embed and link, and
  headless Chrome. `![[clip.webm]]` from another folder plays and seeks (206 ranges), `![[song.mp3]]` loads,
  `![[pic.png]]` shows, `![[Other note#Second heading]]` shows just that section, maths draws from `/assets/maths/`,
  the YouTube and Vimeo frames load under the page's policy (stand-ins answer for them), `![[report.pdf]]` opens the
  PDF view, `[[Other note#Second heading]]` and `[[Other note#^keep]]` open the note with that place in view and in
  the address, a `#tag` click searches the space and finds the other note, no policy refusals, no player messages
  before a player loads, no 401 and no `/api/v1/site/working` request signed out, and signed in the working list is
  asked for and answers 200. (Script: `/mnt/project-files/obsidian-a/browser-check/`.)

**Not tested here**: the desktop app (Tauri), and the real YouTube and Vimeo players (the cloud can't reach them).

## Release

Company 0.96.117's guide carries every step: `release-laptop.ps1` pins and tags `v0.84.0` on this branch's head.

**After the release** (Claude, through the Collumii connector; Dave doesn't need to do it): publish
`docs/change-notes/changenotes_0.84.0.md` to the `dave-zap/metatrash-com` space as
`tools/slate-viewer/change-logs/changenotes_0.84.0.md` (read that folder's AGENTS.md first, write the file, then read
it back and compare it with the local file). The desktop app shows the newest note there, so publish it only once
the 0.84.0 desktop release is available.
