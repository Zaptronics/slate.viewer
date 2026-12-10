# Slate Viewer 0.86.0: one finder for Go to File and `[[`, Links and Tags panels, hover previews, search operators

Prepared 2026-12-09 by Claude (thread "Build Obsidian release B links and finding"). Tier: Core (public Viewer: anyone
keeping linked notes needs to find them, see what links where and list their tags, on their own server or the desktop).
Obsidian parity release B, the Slate Viewer part; goes with Slate 0.34.0 and Core 0.129.0 in Company 0.96.118. Built on
Viewer 0.84.0 (f2e0d4f) plus the narrow-window Search fix (6dc36b8, branch `narrow-search`), branch `obsidian-b`.
0.85.0 is kept for the folder rename's second release (R2), which waits for collumii.com to have R1.

## What changes

- **Slate 0.34.0** in `public/slate/` (`slate.js`, `slate.css`, `slate-editor.d.ts`, `CHANGELOG.md`): typing `[[`
  asks `wikiHost.suggest(query, {embed})` and shows the answer as a completion list (small bug 42).
- **The finder** (`src/lib/QuickOpen.svelte`, Go > Go to File, Ctrl+T). Client-side fuzzy name matches show at once;
  120 ms after the last key the backend's `find` answers names, `aliases:` and an **In the text** group (with the
  line). The last row creates the note (`createFromFinder`; not offered in a read-only space). Picking a text row
  opens the note at that line. `backend.find(root, query, near, hidden)`: website `GET …/find?query=&path=` (Metatrash
  0.129.0; a 404 from an older server falls back to names only), desktop `find_in_folder`.
- **`[[` suggestions** (`suggestNotes` in `App.svelte`, Slate's `wikiHost.suggest`): the finder's names and
  aliases, written as the shortest name that still resolves to that note from here (`wikiNameFor` in `wiki.ts`),
  then an "as typed" row.
- **Links panel** (`src/lib/LinksSection.svelte`, View > Lin&ks, Ctrl+Shift+L, off by default): Linked from (file,
  count, the lines), Links out (missing notes marked, embeds marked), and an Unlinked mentions toggle (whole-word
  mentions of the note's name or aliases outside links and tags). It reloads after a save (`linksStamp`) and
  with its ↻ button. `backend.links(root, path, unlinked)`: website `GET …/links?path=&unlinked=true`, desktop
  `links_of_file`.
- **Tags panel** (`src/lib/TagsSection.svelte`, View > Ta&gs, Ctrl+Shift+G, off by default): every tag with its
  count, nested by `/`, with a filter box; a click searches `tag:#name` (`findTag`, which `slate:tag` now uses too).
  `backend.tags(root, hidden)`: website `GET …/tags`, desktop `tags_in_folder`.
- **Hover previews** (`src/lib/HoverPreview.svelte`, `src/lib/hover.ts`): resting 450 ms on a wiki link or a note
  link in the document shows the start of that note as plain text (`previewLines`, `plainInline`: no HTML, nothing
  runs); clicking the card opens the note.
- **Search operators** (`SearchSection.svelte`): `path:`, `file:`, `tag:` and `"phrases"` go to the server's ranked
  search (Metatrash 0.129.0) or the desktop's `rank_folder`; highlighting ignores the operators and prefers a quoted
  phrase.
- **Aliases** in `followWikiLink`: a `[[name]]` that no file matches tries the notes' `aliases:` (`findByAlias`;
  `resolveWikiLink` takes an optional alias map).
- **Desktop twin** (`src-tauri/src/notes.rs`, new): note facts (links, wiki links, tags, aliases), the wiki-link
  resolver, fuzzy names, `find`, `links_of`, `tags` and the search operators, mirroring Metatrash's
  `note_facts.go`/`finder.go`. Commands `find_in_folder`, `links_of_file`, `tags_in_folder`; `rank_folder` filters
  by the operators (with operators alone it lists every note that passes, with its phrase lines). Known difference:
  the desktop's legacy slug doesn't fold accents. Renaming a note on the desktop still does not rewrite links to it.
- **Shared fixture** `tests/fixtures/wikilinks.json` = Metatrash's `internal/service/testdata/wikilinks.json`
  (same bytes): `tests/wiki.test.mjs` and `notes.rs`'s tests run it.
- `src/lib/slug.ts` (new): `legacySpaceSlug` moved out of `space.ts` (re-exported) so `wiki.ts` tests in Node.
- README: Search operators, finder, Links, Tags, hover, `[[` suggestions.

## Tested (cloud)

- `npm run check` (svelte-check): 0 errors, 0 warnings. All `tests/*.test.mjs` pass, `wiki` and `hover` new.
- `cargo check` and `cargo test --lib` in `src-tauri` (37 tests, 4 new in `notes.rs`), with the webkit/GTK dev
  packages installed in the cloud.
- `vite build --mode web` and `vite build`.
- Browser checks against a scratch Metatrash 0.129.0: see Company `docs/release-0.96.118.md`.

## Release

Tag `v0.86.0` on the `obsidian-b` head, as in Company 0.96.118's guide (`release-laptop.ps1` pins it).
