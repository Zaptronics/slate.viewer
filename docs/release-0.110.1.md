# Slate Viewer 0.110.1: lenses, not bases

Prepared 2026-12-22 by Claude (thread "Rename bases to lenses in Collumii"). On top of 0.110.0. Takes Slate 0.43.1.
Ships in the next Collumii release with Metatrash 0.152.1. Tier: Core (wording everyone running Collumii sees).

## What changes

Dave 2026-12-22: Collumii calls every view of notes a lens, and says "base" only about Obsidian.

- **Wording** (`App.svelte`, `lib/cards.ts`, `lib/vaultReport.ts`): a `.base` file's bar says "A lens, kept in
  Obsidian's .base format so it opens there too", and "Turn editing on to change this lens", "There is no lens ...",
  "Open the lens from its space to add notes". The Obsidian vault report says Obsidian bases open as lenses and that
  Collumii's boards are a lens's Kanban view.
- **Slate 0.43.1** (`public/slate/slate.js`, `CHANGELOG.md`): the editor's own words say lens too (Edit the lens,
  This lens can't be read, the Filter panel's note, errors).
- Unchanged on purpose: `.base` files, ```` ```base ```` blocks and `![[name.base]]` (Obsidian's format), and code
  names. "New Lens on This Folder" was already a lens.

## Checked

- `npm run check`, every `test:*` script, `npm run build` and `npm run build:web`.
- After release: open a `.base` file (its bar says lens), its ✎ tooltip says "Edit the lens".
