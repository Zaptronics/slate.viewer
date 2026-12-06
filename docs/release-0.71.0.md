# Slate Viewer 0.71.0: app permissions in Settings → Services

Prepared 2026-12-07 by Claude (thread "Adversary data-exfiltration sweep"). Tier: Core (public Viewer). Built on
Viewer 0.70.0 (branch security-sweep). Needs Core 0.122.0 (`permissions`, `allowed` and `appPermissions` in the
services answer; `POST services/apps/{id}/permissions`). Ships in Company 0.96.111 (folded in 2026-12-07).

- `src/lib/siteAccount.ts`: `AppPermission`, `APP_PERMISSIONS` (labels and hints, privileged marked), `AppSpace`
  with `permissions` / `allowed`, `Services.appPermissions`.
- `src/lib/ServicesPanel.svelte`: a Permissions button on each connected app with spaces; page
  `#settings/services/apps/<id>/permissions` lists each space with its nine switches (ones the app's access can't
  have are disabled) and a Save per space. Widening asks Confirm it's you (`step_up_needed`), as Change spaces does.
  On a server without the database step the switches show but are disabled, with a note.

**Tested**: svelte-check (0 errors, 0 warnings).
