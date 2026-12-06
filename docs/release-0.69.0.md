# Slate Viewer 0.69.0: drafts ask at Save when a newer version was saved (autosave step 2)

Prepared 2026-12-06 by Claude (thread "Build Collumii autosave and live editing"). Tier: Core (public Viewer).
Step 2 of Company docs/collumii-autosave-live-editing.md (section 2a item 5). Built on Viewer 0.68.2. Ships in
Company 0.96.110; website only (drafts exist only there). No Core change.

- `src/App.svelte` (`newer`, `noteNewer`, `askNewer`, `draftMode`): with Autosave off, a change saved underneath an
  open draft no longer asks at once ("changed in Metatrash while you were editing"); it is noted, with who and when
  from History. Save then asks: Review Changes (Compare), Merge and Save, Save Over It, or Cancel. A save refused
  as a conflict asks the same.
- `src/lib/merge.ts` (new, `merge3`): three-way merge of whole lines from the draft's base. Changes on one side are
  taken, identical changes once; changes on both sides that overlap or touch are clashes, which keep the draft's
  lines and open Compare with the line numbers named. Texts too long to compare (over 4 million line pairs in the
  changed middle) go to Compare. Tests: `tests/merge.test.mjs` (`npm run test:merge`).
- `src/lib/TitleBar.svelte`: a "newer version" mark beside the title (tooltip: who, when, what Save will do); the
  Unsaved files list says "draft · newer version saved" for the open file.
- `src/lib/backend/types.ts`, `web.ts`: a message can have a fourth button (`other`), on the website only.
- Autosave on is unchanged: a change underneath stops autosave with a red dot, and Ctrl+S compares.

**Tested**: svelte-check (web and desktop backends, 0 errors), `npm run test:merge` (8 pass).
