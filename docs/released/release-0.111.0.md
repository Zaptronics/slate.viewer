# Slate Viewer 0.111.0: failed agent runs you can find and fix

Prepared 2026-12-23 by Claude (thread "Help users resolve errors themselves"). On top of 0.110.2 (sync chip's skipped
files, thread "Fix desktop sync error"). Needs Metatrash 0.153.0 for the list and buttons. Tier: **Core**.

## What changes

Dave 2026-12-22: the account menu said "6 failed agent runs (see the activity line in Files)" and the activity line
showed nothing (it dropped failures after 15 minutes; Metatrash 0.153.0 keeps them until the action works again).

- **Account menu** (`App.svelte` `todoSpaces`, `lib/forms.ts` `failedRunsWords`): failed runs get a line of their own,
  "This space: 6 agent runs failed: see why and fix", a link to `#failed-runs` (another space:
  `/spaces/<space>/#failed-runs`). The old "(see the activity line in Files)" is gone.
- **`#failed-runs`** (`readFailedRunsHash`, `revealFailures`): opens Files and its list of what failed once the
  space's activity answers; if nothing fails any more it says so. Also an app link a document can use.
- **The list of what failed** (`lib/FilesSection.svelte`): each failed agent run shows its error, then a hint (what to
  do), and **Try Again** (runs that file again with the action; not for scheduled runs) and **Dismiss** buttons; with
  more than one, **Try All Again** and **Dismiss All** on top. What the server couldn't do comes back in one message
  (e.g. "only the owner can try it again", "was moved or deleted"). The activity line and account count refresh at
  once. The line now says "N agent runs failed" (was "N folder actions failed"), the same words as the menu.
- `lib/siteAccount.ts` `actOnFailedRuns`; `lib/activity.ts` `ActivityItem.job`, `.hint`.
- Website only: the desktop app has no activity line yet (see the sweep report, item 2).

## Checked

`npm run check` (0 errors), `test:activity`. After release, as in Metatrash 0.153.0's check list.
