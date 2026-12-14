# Slate Viewer 0.98.0: graph, canvas boards and slides (Obsidian release H)

Prepared 2026-12-13 by Claude (thread "Build Obsidian release H graph canvas slides"). Tier: Core (how one person
sees, arranges and presents their own notes). On top of 0.97.1, with Slate 0.39.0 and Core 0.141.0 in Company
0.96.130. Previous guide: [release-0.97.1.md](released/release-0.97.1.md).

## What changes

- **Graph View** (`GraphView.svelte`, `GraphCanvas.svelte`, `graph.ts`; View › Graph View, Ctrl+G): every note of the
  folder as a dot, links as lines, drawn on a canvas with a force layout (links pull, dots push apart; nearby dots
  only, so thousands stay quick). Bigger dots have more links; the open note is ringed. Drag the background to move,
  the wheel to zoom, drag a dot to place it. Hovering a dot lights it and its neighbours and names them; a click
  opens the note (Ctrl+click: new window on the desktop), and a dot for a note not made yet makes it. Search lights
  matching dots and Enter opens the best one; filters: one folder, one #tag, Files (pictures and other files notes
  link to), Not made yet, No links. Escape closes.
- **Local Graph** (`GraphSection.svelte`; a new tool, `graph` in the tool layout, View › Local Graph): the open
  note and the notes it links to or from, one step out or two (the 2 button), with a button for Graph View.
- **Where the graph comes from**: the website asks Metatrash 0.141.0 (`GET .../graph`); the desktop app reads the
  folder (`src-tauri/src/notes.rs graph`, command `graph_of_folder`, the twin of Core's graph.go; shared fixture
  `tests/fixtures/graph.json`). An older server answers 404 and the graph says it isn't available.
- **Canvas boards** (`CanvasView.svelte`, `canvas.ts`): a `.canvas` file (JSON Canvas 1.0, the format Obsidian writes)
  now opens as a board over the document area, like the CSV grid: text cards drawn as Markdown (Slate's
  `renderInto`), note cards showing the note (from its `#heading` when the card names one), picture cards, web link
  cards (a name and an Open button; nothing loads from the site), groups with names, lines with labels, arrows and
  colours. Preview shows it; Edit lets you move cards (snapped to 20, a group takes its cards), size them,
  double-click the board for a new card, double-click a text card to write in it, drag a card's edge dot to another
  card to join them, double-click a line to label it, pick (Shift+click for several, Ctrl+A for all) and colour
  or remove (Delete), and add notes, pictures, links and groups from the board's bar. Ctrl+Z / Ctrl+Y undo and redo
  on the board. Every change becomes the file's text and saves like any other edit; the file is written as Obsidian
  writes it (tabs, a card a row), keeping anything Collumii doesn't draw. Source shows the JSON; a broken file says
  what is wrong. `.canvas` files are listed in Files like notes (`LISTED_DATA_EXTENSIONS`, Rust `LISTED_DATA`), and
  the Obsidian import report now says boards open as boards.
- **Properties in reading mode** (Slate 0.39.0, Dave 2026-12-13): Preview shows the note's front matter as a
  read-only Properties box at the top; `show-properties: open | collapsed | hidden` per note, open by default.
- **Boards in notes** (`BoardEmbed.svelte`, `boards.ts`; Slate 0.39.0 `![[x.canvas]]`, Dave 2026-12-14): Insert
  Canvas (Insert menu, `/canvas`) makes `<Note> board N.canvas` (empty JSON Canvas) in the note's `.mt.assets/`, or,
  in a folder synced with an Obsidian vault (a folder above with `.obsidian/`), where the vault's
  `attachmentFolderPath` puts attachments, and puts `![[<name>]]` at the cursor. The board is drawn in the note
  (Edit and Preview), editable where the note is, saved 0.6 s after each change; ↗ opens it full size; the wheel
  scrolls the note (Ctrl+wheel zooms the board).
- **Obsidian bases**: a `.base` file opens as Slate's grid cards, one per view (View › Source edits the YAML);
  `![[x.base]]` and ```` ```base ```` blocks draw the same in notes. Folders in a base start at the vault's folder
  (`baseRoot`, from `.obsidian/`). `.base` files are listed in Files; the vault report says bases now show.
- **Present as Slides** (View menu, Ctrl+Alt+P; Slate 0.39.0 `present()`): the open note over the whole window, a
  slide at a time, split at `---` lines with a blank line before them.

**Not in this release**: dragging files out of the desktop app onto Explorer (G leftover). It needs a native drag
plugin that can't be tried in the cloud and would change how Files drags work on the desktop; Show in Explorer
covers it meanwhile.

**Tested**: svelte-check 0 errors; every `npm run test:*` (new `test:graph`, `test:canvas` with an Obsidian board
fixture); the Rust `notes` tests incl. `graph_fixture` (scratch crate: the tauri crate doesn't build in the cloud);
both builds; browser check `h-check.mjs` (35 checks) against a scratch server with Core 0.141.0: graph route,
Ctrl+G, hover names a dot, Enter opens, folder filter, Escape; Local Graph; slides keys and Escape; the board
draws cards, note sections, labels; a [[link]] in a card opens the note; double-click adds a card and saves it;
drag moves (snapped); joining two cards; colour and undo; Delete takes the card's lines; + Note; Source shows the
JSON; Preview has no editing tools; a broken board says why; Files lists boards.
