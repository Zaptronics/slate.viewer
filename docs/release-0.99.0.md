# Slate Viewer 0.99.0: own theme, export, small fixes (Obsidian release I)

Prepared 2026-12-16 by Claude (thread "Continue small fixes and Obsidian release I"). Tier: Core (how one person
sees and shares their own notes). On top of 0.98.0 + c1c33c9 (graph steady), with Slate 0.40.0 and Core 0.143.0 in
Company 0.96.131. Previous guide: [release-0.98.0.md](released/release-0.98.0.md).

## What changes

- **Your own theme** (`ThemeEditor.svelte`, `theme.ts`; View › Theme › Your Own / Edit Your Own Theme…, theme menu
  "Make/Edit your own theme…", app links `theme/edit`, `theme/custom`): base light or dark, accent, page, text and
  sidebar colours, body / heading / code fonts (seven safe stacks or a named installed font), text size 13-22 px and
  line length (full, 640-1100 px). Live preview; Save keeps it in `slate-viewer.custom-theme` and, signed in on the
  website, in the account settings (`customTheme`, Core 0.139.0 settings), so it follows the account (a browser that never picked a theme starts on it). Copy / Paste
  Theme as JSON (every value checked: `#rrggbb`, font keys or names of letters, digits, spaces, hyphens). Applied as
  a constructable stylesheet (`adoptedStyleSheets`, so the website CSP needs no change) under
  `html[data-custom-theme]`, setting the app's `--side-*` and Slate's `--accent`, `--panel`, `--text`,
  `--font-body`, `--font-heading`, `--font-editor`, `--text-size`, `--reading-width`. Boot scripts start on the
  custom theme's base (`public/theme-boot.js`; Core web boot in 0.143.0).
- **Export As** (`pandoc.ts`; File › Export As › Word / PDF / HTML, top bar export menu, hidden on phones like
  Print): the note as shown is turned into plain Markdown (front matter and `%%comments%%` out, `![[pic|300]]` to a
  picture with a width, other embeds and wiki links to their words, callouts to a quote with a bold title) and sent
  to Core 0.143.0 `POST .../export-note` (website; download) or the desktop command `export_note`
  (`src-tauri/src/export.rs`: Save dialog, then pandoc and typst found on PATH or their usual install folders,
  same parse / clean / write steps as Core, pictures only from inside the folder, 120 s cap). Missing Pandoc or
  Typst, or an older server, gives a plain message with where to get it.
- **Small fixes** (Dave 2026-12-14, small-bugs list 1-8):
  1. Hover preview (`HoverPreview.svelte`, App): closes on any pointer down, Escape, scroll or wheel, and 80 ms after
     leaving the link; the card ignores the pointer, so links under it stay usable.
  2. Phone formatting bar (Slate 0.40.0): Edit / Source pinned at the right as icons; only the tools scroll.
  3. Space picker (`SpacePicker.svelte`) doesn't focus Find a space on touch screens (`pointer: coarse`).
  4. Top bar menus (`keepInView.ts`): file, theme, account, export, sync and conflicts menus are moved back on
     screen and get a scroll bar when taller than the window.
  5. Find (`FindBar.svelte`): a strip at the very top of the document pane, opaque, nothing above it.
  6. The top bar Find button toggles find (pressed while open).
  7. Phones: opening a tool closes find; opening find closes the tool drawer.
  8. Graph View steady (c1c33c9, built in thread "Build Obsidian release H").

**Tested**: svelte-check 0 errors 0 warnings; `npm run test:release-i` (theme parsing, Markdown for Pandoc,
keepInView) and every other `npm run test:*`; `npm run build:web`; the export Rust code in a scratch crate (unit
tests, and docx / html / pdf made with pandoc 3.14 and typst 0.15.1); Core's `TestExportNoteWithPandoc` for the
website path; browser check `i-check.mjs` (28 checks) against a scratch server with Core 0.143.0: export route
and the top bar Export menu download Word, PDF and HTML (callout kept, comments and front matter out); Find toggles,
sits flush and stays put; hover preview lets links under it through and closes on Escape, leaving and scrolling;
theme editor previews, saves to the account and a fresh browser picks it up; phone: Spaces doesn't focus search,
menus on screen, tool closes find and find closes the tool, Edit/Source pinned as icons. The tauri crate doesn't build in the cloud: Dave's desktop build is the first full compile.
