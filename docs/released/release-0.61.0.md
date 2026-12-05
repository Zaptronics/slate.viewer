# Slate Viewer 0.61.0: workflow stages, acknowledgements and agents

Prepared 2026-12-01 by Claude (thread "Build forms and workflows slices 4
and 5"). Tier: Core (public Viewer); the workflows themselves are Company
(Enterprise). Company 0.96.93 carries it, with Core 0.110.0 reused and
Slate 0.28.1.

- `src/lib/workflows.ts`: the record view's new fields from Company 0.96.93
  (`current`, `yourStep`, `kind`, `approval`, `returnTo`; step `kind`,
  `parallel`, `approval`, `agent`; event `via`; task `title`), the
  `acknowledge` and `handover` actions, `at` on a step request, the status
  naming every step of the current stage, and history words for
  acknowledge, handover and kept.
- `src/lib/RecordBar.svelte`: "Your turn" from `yourStep` (an
  acknowledgement says to read it through), an Acknowledge button, steps
  running at once joined with "&", Send Back choices from `returnTo`, and
  "through an app" in the history.
- `src/App.svelte`: Acknowledge calls the step route; every action sends
  `at` (the step shown) for someone with two steps open at once.

Checked: svelte-check and `npm run build` in a cloud copy.
