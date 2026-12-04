# Slate Viewer 0.63.0: the Data sources settings page

Prepared 2026-12-04 by Claude (thread "Plan Collumii data sources architecture", slice 3 of the data sources architecture). Tier: Core (public Viewer). Needs Metatrash Core 0.112.0 (site API `databases` and `table-lock`); with an older server the page says it can't load.

- New `src/lib/DataSourcesPanel.svelte`: an owned space's **Data sources** page (Settings → Spaces → a space → Data sources, `#settings/spaces/<space>/data`). Lists `main` and any other databases with their tables (who made each, locked or not, size); Release / Lock per table (`POST .../table-lock`); add a database (`POST .../databases {"name"}`); remove one with an inline confirmation (`{"name", "remove": true}`).
- `src/lib/siteAccount.ts`: `databases.list/add/remove/lock`; `Usage.databases`.
- `src/lib/SettingsDialog.svelte`: the page in the space's tabs; the Storage line names databases when there are any.
- Checks: `svelte-check` (0 errors, 0 warnings) and `npm run build:web` in a cloud copy.

Not in this release: `sql:` dashboard cards, which need a Slate change (its card parser refuses keys it doesn't know).
