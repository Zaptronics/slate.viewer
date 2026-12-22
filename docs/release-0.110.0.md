# Slate Viewer 0.110.0: Convert Again from Files, the converting spinner on the note, failed agent runs under your account

Prepared 2026-12-22 by Claude (thread "Let people change data without editing the page") from Dave's checks of
Collumii 0.96.145 on collumii.com. On top of 0.109.1 (Ctrl+click on a PDF page link, never released on its own: see
release-0.109.1.md). Ships in Collumii 0.96.146 with Metatrash 0.152.0. Tier: Core.

## What changes

- **Convert Again on a converted note's right-click in Files** (`FilesSection.svelte`, `App.svelte`
  `convertPageAgain`), with Editing on: it opens the note and converts its original again, as the button on the
  note's bar does (same question first when the note was changed since it was converted). Before, only the bar had
  it, or Convert to Markdown on the hidden original in `.mt.assets/`.
- **The converting spinner shows on the converted note** in Files as well as on its hidden original
  (`activityByPath`), so whoever pressed Convert Again sees it where they look.
- **Failed agent runs under your account** (`forms.ts` `todoWords`, `App.svelte` `todoSpaces`): the red number on
  the account icon counts folder action runs that failed and haven't worked since (Metatrash 0.152.0 `todo`
  `failedRuns`, the last 7 days, for people who can change the space), and the account menu's Waiting for you says
  "dave-zap/metatrash: 3 failed agent runs (see the activity line in Files)". Before, a failed run showed only on the
  activity line in Files, for 15 minutes.
- Includes 0.109.1: Ctrl+click on a PDF page link opens the PDF view at that page in a new tab.

## Checked

- `npm run check`, every `test:*` script, `npm run build:web`.
- Browser on the release: right-click a converted note > Convert Again; the spinner on the note; an action whose
  agent fails shows in the account menu.
