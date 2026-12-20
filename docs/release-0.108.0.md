# Slate Viewer 0.108.0: Private notes autosave, Skip that skips, the trial step reads right and brings you back

Prepared 2026-12-21 by Claude (thread "Let people change data without editing the page"), from Dave's notes on testing
Collumii 0.96.143. On top of 0.107.0; ships in Collumii 0.96.144 with Metatrash 0.150.0 (unchanged). Tier: Core.

## What changes

- **A Private page open beside a space autosaves** (`App.svelte` keepsWorking; Dave: the note made in the tour never
  saved, so Change Space asked "Leave site?" and the tour's end asked to save it). Only pages of the open space kept
  their changes on the server; a Private page beside it now does too. It doesn't join live editing: only its owner
  has it.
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
