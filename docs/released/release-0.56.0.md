# Slate Viewer 0.56.0: working in the Private space (slice 3c)

Prepared 2026-11-29 by Claude (thread "Build collaborative forms and
workflows", Dave after testing 0.96.85). Tier: Core (public Viewer). No
Core, Slate or Company code change; Company 0.96.86 carries it.

- Private space section: the full Files set (privateCreate with templates,
  privateCreateFolder, privateRename/Relocate, privateDuplicate,
  privateDelete with the deleteLock check first, privateUpload, Folder
  Properties on the Private space with its own descriptions). Task files
  and a folder's own files are locked. Editable only in edit mode, as Files.
- Drag across: FilesSection shares the dragged item between lists (module
  state `draggedAcross`); `onDropAcross(from, toFolder, copy)`. A plain
  drop from another list moves, Ctrl (Cmd) copies; Ctrl within one list
  copies there. App `dropAcross` copies through the existing routes: list
  both spaces, folders made top down, text files read and written, virtual
  files (pictures, PDFs) downloaded and uploaded again, settings files
  last (a refused one is kept as the destination's own). Names that are
  taken get " (2)". Limits: 500 files, 200 MB. A move checks Protect from
  deleting first and refuses folders holding workflow tasks; it deletes
  the original only after every copy is in. Task files are never copied.
  Every step is checked by the server against its own space.
- Space picker: no Private space group. An address of the Private space
  goes to the last other space (sessionStorage `metatrash.openBeside`
  carries the file), with the section on and the file open beside.

Checked: svelte-check 0 errors, `npm run build:web` OK (Linux copy).
