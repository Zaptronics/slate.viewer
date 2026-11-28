# Slate Viewer 0.52.0: small bugs batch, slice 2

Prepared 2026-11-28 by Claude (thread "Fix the small bugs batch"), released
with Company 0.96.82 and Core 0.106.0. Tier: Core (public Viewer). Slate is
unchanged (0.26.2).

Bug 1 follow-up (Dave: "consider some type of lazy loading"; opening the
space and making files and folders lag in dave-zap/metatrash, about 2,787
files and 500 MB). The website listed the whole space 100 files a request,
one request after another (28 requests, 3.1 s), and did it again after every
change, because `folder-changed` refreshes the list in full.

1. **Pages of 1,000**: a full listing asks `files?limit=1000` (Core 0.106.0
   allows it; 3 requests for 2,787 files). A server that refuses (400 naming
   the limit, Core before 0.106.0) is asked 100 a page again, for the rest of
   the page's life.
2. **Changes only after that**: the listing is kept in memory per open space
   (`listing.ts`: `fullListing`, `changedListing`, `keptListing`), and each
   later `files.list` asks `files?since=<kept state>` (one request, only the
   added, changed and removed files) and applies it. A refused `since=` (not
   an earlier state, say after a restore) or a list that stopped early
   (100 pages) lists in full. Only the open space's list is kept. Nothing is
   written to browser storage, so private file names don't outlive the tab.
3. The watch's `since=` baseline (`watchedState`) is unchanged: a refresh
   still only sets the first baseline, never advances it.

Why not per-folder loading: search, Quick Open, links, templates and the
conflicts panel all use the whole file list, so loading folders on demand
would change all of them; fewer, larger pages plus change-only refreshes fix
the lag where Dave saw it, with no change to what the list holds.

`web.ts` (`files.list`, `listedFiles`), `listing.ts` (new),
`tests/listing.test.mjs` (`npm run test:listing`; `test:activity` and
`test:listing` are in package.json).

`svelte-check` passes (0 errors, 0 warnings, cloud copy); `npm run
test:listing`, `test:activity`, `test:templates` and `test:polling` pass;
`npm run build:web` builds. `npm run check` and the builds run in
release-laptop.ps1.
