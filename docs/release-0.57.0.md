# Slate Viewer 0.57.0: converting again, and a busy file from drop to done

Prepared 2026-11-30 by Claude (thread "Build small bugs items 9 to 17",
Dave's small bugs batch). Tier: Core (public Viewer). Needs Metatrash
0.109.0 for the fresh conversion and the failure reasons; with an older
server Convert to Markdown keeps the text it has, as before. Company 0.96.88
carries it.

- Convert to Markdown (App `convertToMarkdown`, new `convertAfresh`; item
  12): every virtual file has the menu item (FilesSection); one Docling
  can't read says so. On the website a PDF, Word, PowerPoint or Excel file
  is converted afresh first: `POST .../convert?path=`, then `GET` every 2 s
  (up to 30 minutes) while the file shows "converting…"; only on
  `converted` is the Markdown read and written. `docling_unavailable` (or a
  404/405 from an older server) falls back to the text the space has.
- The same file dropped again (item 11): when `assets/<name>` exists the
  question names both files ("Replace both"), says when the assets copy is
  the same file, and Replace deletes the old copy before the move, so it no
  longer fails with "Destination exists".
- Failed conversions (item 13): a pop-up in plain words with what to try
  (`activity.ts` `conversionFailure`, by the server's `reason`): for a
  conversion this page asked for, and once for a file this page uploaded
  when the activity lists it as failed.
- Busy from drop to done (item 15): an uploaded PDF, Word, PowerPoint or
  Excel file keeps its row as "converting…" (`handing`) once stored, until
  the activity lists its conversion or 20 s pass; busy chips (storing,
  queued, converting) carry a spinner.
- The activity poll (item 14): `refreshSpaceState` assigns `openedSpace`
  only when the sync state changed, and the activity effect depends on a
  derived `spaceIsOpen`, so the poll no longer restarts (and asks at once)
  every 3 s; idle it asks every 45 s as designed.

Checked: svelte-check 0 errors, `test:activity` (new cases), `test:polling`
and `test:listing` pass (Linux copy). `npm run build` and `build:web` run in
the release helper on the laptop.
