# Slate Viewer 0.63.0: the Data sources settings page and SQL cards

Prepared 2026-12-04 by Claude (thread "Plan Collumii data sources architecture", slice 3 of the data sources architecture). Tier: Core (public Viewer). Needs Metatrash Core 0.112.0 (site API `databases` and `table-lock`); with an older server the page says it can't load.

- New `src/lib/DataSourcesPanel.svelte`: an owned space's **Data sources** page (Settings → Spaces → a space → Data sources, `#settings/spaces/<space>/data`). Lists `main` and any other databases with their tables (who made each, locked or not, size); Release / Lock per table (`POST .../table-lock`); add a database (`POST .../databases {"name"}`); remove one with an inline confirmation (`{"name", "remove": true}`).
- `src/lib/siteAccount.ts`: `databases.list/add/remove/lock`; `Usage.databases`.
- `src/lib/SettingsDialog.svelte`: the page in the space's tabs; the Storage line names databases when there are any.
- Checks: `svelte-check` (0 errors, 0 warnings) and `npm run build:web` in a cloud copy.

- SQL dashboard cards (Slate 0.29.0, vendored in `public/slate/`: `slate.js`, `slate-editor.d.ts`, `CHANGELOG.md`;
  its other files didn't change): `backend/web.ts` sends a card's `sql` to `POST .../sql` with `"read": true` and
  hands Slate the rows; `backend/desktop.ts` says SQL cards show on the website (mtsync has no SQL yet).
