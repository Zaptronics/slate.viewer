# Slate Viewer 0.108.0: Private notes autosave, Skip that skips, the trial step reads right and brings you back

Prepared 2026-12-21 by Claude (thread "Let people change data without editing the page"), from Dave's notes on testing
Collumii 0.96.143. On top of 0.107.0; ships in Collumii 0.96.144 with Metatrash 0.150.0 (unchanged). Tier: Core.

## What changes

- **A Private page works like a page of any space** (`App.svelte` placeOf; Dave: "private spaces should work the
  same as any other space unless there's a good reason"). A Private page only shows beside another space, and every
  check of "is this file in the open space" left it out. One function now answers which space a file is in (the
  open space or the Private space beside it; more when several spaces can be open), and these use it:
  - autosave and live editing (the tour's note never saved, so Change Space asked "Leave site?" and the tour's end
    asked to save it);
  - the History panel (no saved versions showed for a Private page);
  - the save checks (file size), the "in Metatrash" wording of the newer-version questions;
  - printing: the folder's print picture, page footer and absolute links;
  - sending a form on a Private page;
  - opening a Private page from the Unsaved files list (beside the space, not by leaving it).
  Left as it is, for a reason: publishing a workflow and reviewing sent-back copies (a Private space can't be shared,
  so nobody else sends anything to it).
- **Skip skips what follows from the step** (`lib/demo/runner.svelte.ts` skip, tour step `skip-to`): skipping New file
  (or its name box) goes on to New folder, past the name box and "your note is open"; skipping New folder goes on to
  Change Space.
- **Skip on "switch on Editing" switches it on** (TourHost `perform`): the rest of the tour needs it.
- **Finish on the getting started tour's last step ends it** (`runner.next`; Dave): a tour without characters, a next
  tour or links skips the closing card, which only repeated the last step, and opens Getting started.
- **The wizard's second step without a plan reads as the trial offer** (`GettingStarted.svelte`; Dave): its heading is
  the offer's ("Make spaces of your own"), not "Create your first space" over a page with nowhere to make one, and it
  says they come straight back to name their first space.
- **Back from starting the trial, where you were** (`App.svelte` leavingForTrial / backFromTrial): the wizard notes the
  page and the Private page beside it; the site's return (Settings > Billing) goes back there and opens the wizard at
  its space step, with the guide box as it was. Kept for a day, used once.

## Tests

svelte-check, every `test:*` (tours: skip-to on the guide's steps), `build:web`. In a browser on testserver with
Collumii 0.96.144 (its check step 26).
