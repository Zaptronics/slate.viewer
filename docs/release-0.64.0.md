# Slate Viewer 0.64.0: grid cards and organisation database rules

Prepared 2026-12-05 by Claude (thread "Plan Collumii data sources architecture": the grid card). Tier: Core (public Viewer). Needs Metatrash Core 0.114.0 for a `sql:` grid's pages (execute_sql's `page`) and for SQL cards signed out.

- Slate 0.30.0 vendored in `public/slate/` (`slate.js`, `slate.css`, `slate-editor.d.ts`, `CHANGELOG.md`): grid cards.
- `src/lib/backend/web.ts`: a sql card's `page` goes to `POST .../sql` with `"read": true`, and its `total` comes back to Slate.
- Desktop: a `source:` grid works (mtsync's query); a `sql:` grid says it shows on the website, as SQL cards do.
- `src/lib/DataSourcesPanel.svelte`, `siteAccount.ts`: the Data sources page shows the owner's database rules (Core 0.114.0 `off`, `maxBytes`, `agentNoSchema`, `agentReadOnly`), and hides Add when databases are off.
- Checks: `svelte-check` and `npm run build:web` in a cloud copy.
