# Slate Viewer 0.102.0: changing data without editing the page (Slate 0.43.0)

Prepared 2026-12-20 by Claude (thread "Let people change data without editing the page"). On top of 0.101.2.
Ships in Collumii 0.96.139 with Metatrash 0.148.0 (the data route and the read_data level). Previous guide:
[release-0.101.2.md](released/release-0.101.2.md). Tier: Core (Dave's decision of 2026-12-19, design doc
https://claude.ai/artifact/KdzQBbtaLGy7GNsDEkqNxK).

## What changes

- **Data apart from the page** (`App.svelte` canChangeData, `lib/cards.ts`): on the website a base, Kanban board,
  calendar, timeline, Gantt or task list changes notes' properties while reading, for editors and for members who
  change data only; readers change nothing. Saving the base itself (views, columns, filters, card order) still
  needs Editing (`canEditPage`, Slate 0.43.0). On the desktop nothing changes: both follow the note.
- **The data route** (`lib/backend/web.ts` sync.changeData): a cell, a status, a moved card and a new note from a
  base go to Metatrash 0.148.0's `POST .../data`, which changes only those keys on the note as it is now (so it never
  overwrites an editor's typing). An older server (404/405) gets the old read-change-write.
- **Members choose a level** (`lib/SettingsDialog.svelte`): Settings, a space's Members and Invitations offer Can
  read, Can change data and Can edit (`agentPermission` read_only, read_data, read_write), shown also where the server
  has no apps. The old labels said "Apps: ..." though the choice already decided the person's own writing too.
- **Spaces list** (`lib/space.ts`, `web.ts`): a space the session lists as `read_data` stays `access: 'read only'`
  (so every editing feature stays off) with `data: true`; the title says "(change data)" and a note's lock says what
  can still be done.
- Slate 0.43.0 vendored in `public/slate/`.

## Tested

svelte-check (0 errors), every `test:*` script, `npm run build:web`. The data route itself is tested in Metatrash
0.148.0 (`internal/service/data_changes_test.go`).
