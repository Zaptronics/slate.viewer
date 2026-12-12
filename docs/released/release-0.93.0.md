# Slate Viewer 0.93.0: template field designer and lens fixes

Prepared 2026-12-12 by Claude (thread "Build Obsidian releases F and E", release G fixes from Dave's testing of F).
Tier: Core (public Slate Viewer: designing your own templates and lenses). Branch `obsidian-g` from 0.92.1 (f974e1c).
Goes with Slate 0.37.0 in Company 0.96.125; the security thread's Viewer 0.93.1 sits on top in the same release.

## What changes

- `public/slate/`: Slate 0.37.0 (template field designer, `cardHost.useTemplate`, optimistic grid cell saves, grid search keeps focus).
- `src/lib/lens.ts`: `oneAtATime(path, job)` queues property writes per note; `changeNoteProperties` re-reads and re-applies once
  on a conflict (web 409 or the desktop recheck); `lensText(folder, info, name?)`.
- `src/lib/cards.ts`: `setProperties` goes through the queue; the host passes `useTemplate`.
- `src/lib/FilesSection.svelte`: `startLens(folder, suggested, shows)`, the name box for a lens (`onCreateLens`).
- `src/App.svelte`: New Lens opens the existing lens or starts the name box beside the folder; `createLens`; Use for a Folder…
  (`pickTemplateFolder`, `useTemplateFor`: the folder's `.mt.json` gets `defaultTemplate` and `templates`).
- `src/lib/templates.ts`: `useTemplateIn(text, template, isRoot)`.
- Tests: `tests/lens.test.mjs` (retry, double conflict refused, queue order), `tests/templates.test.mjs` (`useTemplateIn`).
- `package.json` / `package-lock.json` 0.93.0, change notes `docs/change-notes/changenotes_0.93.0.md`.

## Tested (cloud)

svelte-check 0 errors; every `npm run test:*`; `npm run build` and `build:web`; `cargo test --lib` 40 passed. Browser check
g-check.mjs 21/21 on a scratch Core with the website build (`/mnt/project-files/obsidian-g/browser-check/`): New Lens name box
(selected, Escape cancels, typed name, existing lens opens), search focus, two and three quick ticks, designer (types, add,
remove, saved block), Use for a Folder (Notes/.mt.json, its notes offer the fields).

## Release

Tag `v0.93.0` on the `obsidian-g` head, as in Company 0.96.125's guide. 0.92.1 (signing) must be tagged first.
