# Slate Viewer 0.74.0: forms slice 6 (task hand-overs, Away, workflow email, view only)

Prepared 2026-12-07 by Claude (built in the thread "Forms slice 6", numbered 0.74.0 for Company 0.96.112 after
live editing 0.72.0 and guided tours 0.73.0). The workflow engine is Company (`internal/workflows`); these are the
Viewer's screens for it, shown only where the site has workflows. Needs no Metatrash change.

- `src/lib/RecordBar.svelte`: a step for a group shows **Take It** (the rest of the group then leave it to you) and
  **Give Back**; your own step has **Hand Over** (to another person of the organisation, with a note), a waiting step
  **Reassign** for whoever may; steps show the group, who it is done for and escalations; a view-only record says it
  can be read in Collumii only.
- `src/lib/WorkflowSettings.svelte` (new), in Settings (`SettingsDialog.svelte`): **Email me about workflow tasks**
  and **Away** per organisation (until a date, new tasks go to a named person).
- `src/lib/workflows.ts`: the claim, release, handover, reassign, settings and Away calls.
- `src/App.svelte`: `#task/...` links open the task's record; the copy guard for view-only records (no copy, print or
  app reads).

**Tested**: svelte-check (0 errors, 0 warnings) on the combined branch. The engine's tests are in Company
(`internal/workflows/slice6_test.go`).
