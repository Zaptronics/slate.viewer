// Everything the UI asks of the world outside the webview, in one interface. The desktop app
// answers it with Tauri (desktop.ts); the metatrash.com build will answer it with fetch calls to
// the site (web.ts). Nothing outside this folder imports @tauri-apps.

import type { MenuEntry } from '../menu';
import type { SearchMatch } from '../types';
import type { FolderDescription, MtsyncInfo, MtsyncOutput, Registration, SpaceRow, VirtualFile } from '../space';
import type { ActivityResult, ConvertStatus } from '../activity';
import type { HistoryPage } from '../history';
import type { AccountReceipt, AccountTodo, Receipt, SubmitResult } from '../forms';
import type { Policies, ReaderReport } from '../policies';
import type { UpdateCheck } from '../UpdateDialog.svelte';
import type { CardQuery, CardQueryResult, NoticeStatus } from '../cards';

export interface LoadedDocument { path: string; text: string; hasBom: boolean }
export interface FolderListing { files: string[]; emptyFolders: string[]; truncated: boolean }

/** A narrower file list: see Backend.files.list. */
export interface ListOnly { prefix?: string; limit?: number }

/** What this build can do. The same components read it to show or hide what only one build has. */
export interface Capabilities {
  /** 'desktop' for Slate Viewer, 'web' for metatrash.com. */
  kind: 'desktop' | 'web';
  /** More than one window, and the window's own controls (minimise, close, title). */
  windows: boolean;
  /** The File/Edit/View/… menu bar. */
  menuBar: boolean;
  /** Help > Check for Updates and the update offer. */
  updates: boolean;
  /** mtsync on this computer: setting it up, Sync menu, its log. */
  syncService: boolean;
  /** Show in Explorer, open other files with their own apps, the log folder, default apps. */
  fileManager: boolean;
}

export interface FileFilter { name: string; extensions: string[] }

/** A question or notice. With `buttons`, the result is the label of the button pressed. */
export interface MessageOptions {
  title?: string;
  kind?: 'info' | 'warning' | 'error';
  buttons?: { ok: string; cancel?: string } | { yes: string; no: string; other?: string; cancel?: string };
}

/** Events the other side sends: a watched file or folder changed, sync state, an update, a sign-in link. */
export interface BackendEvents {
  'document-changed': void;
  'folder-changed': void;
  'sync-state-changed': void;
  'update-available': UpdateCheck;
  'mtsync-login-url': string;
}

export type Unlisten = () => void;

/**
 * A file the person is editing on the website, kept by the server between keystrokes and Git
 * (Metatrash 0.119.0, working files): `autosave` rows are committed as the person after 10 seconds
 * of quiet; `draft` rows (autosave off) wait until they save. `path` is the full path.
 */
export interface WorkingFile {
  path: string;
  mode: 'autosave' | 'draft';
  pending: boolean;
  /** Autosave stopped: the file changed underneath, or the save was refused (`note` says why). */
  conflict?: boolean;
  note?: string;
  updatedAt: string;
  /** The space can't be opened now (deleted, access removed); it can still be discarded. */
  unavailable?: boolean;
  /** With get(): what the changes are based on, and the changed text. */
  baseText?: string;
  text?: string;
}

/** Live editing (Metatrash 0.123.0): one change in CodeMirror's collab form. */
export interface LiveUpdate { version?: number; clientID: string; changes: unknown }
/** Someone editing the file live, and where their cursor is (offsets at `version`). */
export interface LivePerson { clientID: string; name: string; version: number; anchor: number; head: number }
/** A live document as the server sees it. */
export interface LiveState {
  version: number;
  text?: string;
  updates?: LiveUpdate[];
  people: LivePerson[];
  /** Changes when people come, go or move, or the status changes: the next fetch waits for something newer. */
  seen: string;
  baseState: string;
  /** Changes not yet committed. */
  pending: boolean;
  /** Commits stopped: the file changed outside where it was changed here (`note`). */
  conflict?: boolean;
  note?: string;
  /** The document ended: 'moved:<path>', 'deleted', 'idle'. */
  closed?: string;
}

/**
 * Live editing (the website only, Metatrash 0.123.0): people with autosave on share one copy of a
 * file. Every call throws `LiveUnavailable` when the server has none.
 */
export interface LiveFiles {
  /** Joins the file's live document: its text and version. `NotLive` for a file that can't be. */
  join(path: string): Promise<LiveState>;
  /** The changes after `version`, waiting up to 25 s for some (or for `seen` to change). `Resync` when too far behind. */
  pull(path: string, client: string, version: number, seen: string, signal?: AbortSignal): Promise<LiveState>;
  /** Sends changes made on `version`; `VersionMismatch` when others came first. */
  push(path: string, client: string, version: number, changes: unknown[], cursor?: { version: number; anchor: number; head: number }): Promise<LiveState>;
  /** Where this editor's cursor is. */
  cursor(path: string, client: string, cursor: { version: number; anchor: number; head: number }): Promise<void>;
  /** Commits now (Ctrl+S). */
  commit(path: string): Promise<LiveState>;
  /** Ends a clash: 'ours' keeps the live text over the file, 'theirs' takes the file's. */
  resolve(path: string, choice: 'ours' | 'theirs'): Promise<LiveState>;
  /** Stops editing it here. */
  leave(path: string, client: string): Promise<void>;
}

/** Working files (the website only). Every call throws `WorkingUnavailable` when the server has none. */
export interface WorkingFiles {
  /** The person's unsaved files in all their spaces, newest first. */
  list(): Promise<WorkingFile[]>;
  /** The kept changes to this file, or null when there are none. Reading its base makes the next save compare against it. */
  get(path: string): Promise<WorkingFile | null>;
  /** Keeps `text` as the file's unsaved text; `fresh` after the file was (re)read. */
  put(path: string, text: string, mode: 'autosave' | 'draft', fresh: boolean): Promise<WorkingFile>;
  /** Commits the kept text now (Ctrl+S); a file changed underneath is refused as 'SaveConflict'. */
  commit(path: string): Promise<void>;
  /** Drops the kept text (after a save, or Discard). */
  discard(path: string): Promise<void>;
}

/** One file the finder found (0.86.0, Metatrash 0.129.0): by its name, an alias, or a line of its text. Paths are relative to the space or folder. */
export interface FoundFile { path: string; kind: 'name' | 'alias' | 'text'; alias?: string; line?: number; text?: string }
/** The finder's answer: names (and aliases) best first, then files whose text holds the query. */
export interface FindResult { names: FoundFile[]; text: FoundFile[] }
export interface LinkLine { line: number; text: string }
/** A file linking to (or mentioning) the one asked about: how many links, and up to three of their lines. */
export interface LinkingFile { path: string; links: number; lines?: LinkLine[] }
/** Where a note links to: a file, or (a wiki link that finds nothing yet) the name as written. */
export type { GraphInfo, GraphNode, GraphEdge } from '../graph';
import type { GraphInfo } from '../graph';
export interface OutgoingLink { path?: string; name?: string; missing?: boolean; embed?: boolean; links: number }
export interface LinksInfo { linkedFrom: LinkingFile[]; outgoing: OutgoingLink[]; unlinked?: LinkingFile[] }
export interface TagCount { tag: string; count: number }

export interface Backend {
  readonly capabilities: Capabilities;

  /** Files and folders, by full path. */
  files: {
    read(path: string): Promise<LoadedDocument>;
    write(path: string, text: string, hasBom: boolean): Promise<void>;
    /** `only` narrows the list: files under `prefix` ("notes/" style, relative to root), at most
     *  `limit` of them (`truncated` when there were more). The website then asks the server for
     *  just those; the desktop app filters its local list. */
    list(root: string, hidden: boolean, only?: ListOnly): Promise<FolderListing>;
    /** `rank`: best matching notes by word, best first, each with its best lines (a note found
     *  by name alone has one match at line 0); otherwise every line holding the text. */
    search(root: string, query: string, hidden: boolean, rank?: boolean): Promise<{ matches: SearchMatch[]; truncated: boolean }>;
    /** When each file and folder directly in `folder` (relative, "" or ending in /) last changed, in
     *  milliseconds, keyed like the list ("notes/a.md", "notes/sub/"): Files newest first (0.94.0;
     *  Metatrash 0.138.0 on the website, the files' own times on the desktop). */
    times?(root: string, folder: string): Promise<Record<string, number>>;
    /** Makes `name` in `folder` with a `# title` heading; returns its full path. */
    createNote(folder: string, name: string, title: string): Promise<string>;
    /**
     * The website only (Metatrash 0.103.0): Metatrash makes a new file in `folder` (full path) from
     * `template` (full path; null for the folder's default template), named `name` or, when "",
     * by the template's newName. Returns its full path. The desktop app fills templates itself.
     */
    createFromTemplate?(folder: string, template: string | null, name: string, clock: { today: string; now: string }): Promise<string>;
    /**
     * The website only (Metatrash 0.130.0): today's daily note in `folder` ("Daily/", "" for the top)
     * of the space at `spaceRoot`, made when missing (POST .../today); its full path, whether this made
     * it, and how many to-dos it carried over. The desktop app makes it itself (daily.ts).
     */
    openToday?(spaceRoot: string, folder: string, clock: { today: string; now: string }): Promise<{ path: string; created: boolean; carried: number }>;
    /**
     * The website only (Metatrash 0.131.0): adds the files of a vault's zip (one part, at most
     * 100 MB) to `folder` ("Notes/", "" for the top) of the space at `spaceRoot` (POST .../import).
     * Nothing there is replaced. The desktop app has nothing to import: a vault is a folder there.
     */
    importVault?(spaceRoot: string, folder: string, zip: Blob, progress?: (sent: number, total: number) => void): Promise<import('../vaultZip').VaultImportPart>;
    /** What to look at in `folder` (relative, "" or ending in /) of `root` holding an Obsidian vault
     *  (0.88.0): the website asks Metatrash (0.131.0 vault-report), the desktop reads the folder. */
    vaultReport?(root: string, folder: string): Promise<import('../vaultReport').VaultReport>;
    /** Returns the new folder's full path. */
    createFolder(parent: string, name: string): Promise<string>;
    /** `updateLinks` (website, Metatrash 0.116.0): Markdown links the move would break are rewritten in the same change. */
    rename(from: string, to: string, updateLinks?: boolean): Promise<void>;
    /** The files of the space whose Markdown links reach `path` (a file, or a folder and what is in it), on the
     *  website (Metatrash 0.116.0). null when the server can't say. */
    linkedFrom?(path: string): Promise<string[] | null>;
    /**
     * The file finder (0.86.0) behind Go to File, [[ suggestions and the palette: names first (fuzzy,
     * nearest `near` first; aliases too), then files whose text holds `query`. The website asks
     * Metatrash (0.129.0); the desktop app reads the folder. null when the server is too old.
     */
    find?(root: string, query: string, near: string | null, hidden: boolean): Promise<FindResult | null>;
    /** Links of the file at `path` (full path): what links to it (Markdown and wiki links), where it
     *  links, and with `unlinked` the notes that mention its name without a link. null when the server can't say. */
    links?(root: string, path: string, unlinked: boolean): Promise<LinksInfo | null>;
    /** Every #tag (and front matter tags:) in the folder's notes, with how many notes carry it. */
    tags?(root: string, hidden: boolean): Promise<TagCount[] | null>;
    /** The graph (0.98.0): every note as a dot and every link as a line, inside `prefix` (a folder
     *  relative to `root`, "" for all). The website asks Metatrash 0.141.0; the desktop reads the folder.
     *  null when the server is too old. */
    graph?(root: string, prefix: string, hidden: boolean): Promise<GraphInfo | null>;
    /**
     * Export as Word, PDF or HTML (0.99.0, lib/pandoc.ts): `markdown` (already made plain) from the
     * note at `path`, in the folder `root`. The website's server runs Pandoc (Metatrash 0.143.0) and
     * the browser downloads the file; the desktop app asks where to save it and runs Pandoc on this
     * computer. 'cancelled' when the person closed the Save dialog. Throws the server's or Pandoc's
     * reason; on the desktop 'PANDOC_MISSING' or 'TYPST_MISSING' when a program isn't installed.
     */
    exportNote?(root: string | null, path: string, format: import('../pandoc').ExportFormat, markdown: string): Promise<'saved' | 'cancelled'>;
    /** Desktop only (0.99.2): the converters an export as `format` needs that aren't on this
     *  computer ('pandoc', 'typst'). */
    exportToolsMissing?(format: import('../pandoc').ExportFormat): Promise<string[]>;
    /** Desktop only (0.99.2): downloads the pinned Pandoc/Typst release files from GitHub, checks
     *  them and sets them up in the app's own folder, reporting progress. */
    installExportTools?(names: string[], onProgress: (p: { name: string; done: number; total: number; unpacking?: boolean }) => void): Promise<void>;
    /** `spaceNames`: keep the copy's name to what Metatrash accepts. Returns the copy's full path. */
    duplicate(path: string, spaceNames: boolean): Promise<string>;
    /** To the recycle bin. */
    trash(path: string): Promise<void>;
    deleteConflictCopy(path: string): Promise<void>;
    /** Stores `bytes` as `folder/name` beside `documentPath`; returns the path relative to the document. */
    saveAttachment(documentPath: string, folder: string, name: string, bytes: number[]): Promise<string>;
    /** Stores a file the person dropped on the Files list or picked with Upload Files at `path` (a full path,
     *  not taken yet). On the website a space keeps it (as a virtual file unless it is a small text file);
     *  on the desktop it is written into the folder, and mtsync sends it to the space. */
    upload(path: string, file: File, progress?: (sent: number, total: number) => void): Promise<void>;
    folderDescriptions(root: string): Promise<FolderDescription[]>;
    /** Sends 'document-changed' when this file changes (null stops). */
    watchDocument(path: string | null): Promise<void>;
    /** Sends 'folder-changed' when anything under this folder changes (null stops). */
    watchFolder(root: string | null): Promise<void>;
    /** A URL the webview can load the file from (pictures in notes). */
    url(path: string): string;
    homeDir(): Promise<string>;
  };

  /** Metatrash spaces, through mtsync on the desktop. `file` and `folder` are full paths in a synced folder. */
  sync: {
    info(): Promise<MtsyncInfo>;
    /** Downloads mtsync from the latest Metatrash release (checksum checked), installs it and starts its service. */
    setup(): Promise<string>;
    /** `server` is null for metatrash.com. */
    spaces(server: string | null): Promise<SpaceRow[]>;
    list(): Promise<Registration[]>;
    /** mtsync -json whoami as text, or null when it can't say. */
    whoami(server: string | null): Promise<string | null>;
    add(space: string, folder: string, server: string | null): Promise<MtsyncOutput>;
    start(): Promise<void>;
    log(lines: number): Promise<string>;
    syncNow(folder: string): Promise<void>;
    virtual(folder: string): Promise<VirtualFile[]>;
    /** The record pointers (workflow task and record files) the last listing of `folder` found, path -> record
     *  ID (Collumii workflows, Viewer 0.54.0). Only the website has them. */
    records?(folder: string): Record<string, string>;
    /** What is happening in the space at `folder` (Metatrash 0.95.9): conversions, agent jobs and who else
     *  has it open, with `viewing` the open file (relative) or ''. Null where it isn't available yet
     *  (the desktop, until mtsync can ask). */
    activity(folder: string, viewing: string): Promise<ActivityResult | null>;
    /** The space's text for a synced file (a PDF's Markdown). */
    text(file: string): Promise<string>;
    /** Asks the space to convert a virtual file again with Docling, ignoring the Markdown it keeps
     *  (Metatrash 0.109.0); `convertStatus` says how it goes. Absent where it can't be asked (the
     *  desktop app). */
    convertAgain?(file: string): Promise<ConvertStatus>;
    convertStatus?(file: string): Promise<ConvertStatus>;
    /** Writes a converted page again from its original's newest conversion (Metatrash 0.134.0). A page
     *  edited since it was converted is refused with an error whose `code` is 'page_edited' unless
     *  `replace`. Absent on the desktop app. */
    reconvert?(page: string, replace: boolean): Promise<void>;
    /** Files deleted from the space at `root` (or from `folder`, relative, ending in /) that are not back
     *  (Metatrash 0.134.0). Website only. */
    deleted?(root: string, folder: string): Promise<DeletedList>;
    /** Puts a deleted file back as it was before `revision` deleted it (Metatrash 0.134.0). */
    restore?(root: string, relative: string, revision: string): Promise<void>;
    login(server: string | null): Promise<void>;
    cancelLogin(): Promise<void>;
    history(file: string, limit: number, offset: number): Promise<HistoryPage>;
    /** The file's text at a revision, as stored in the space. */
    show(file: string, revision: string): Promise<string>;
    /** `resends`: the person's needs-info copy these answers replace (Metatrash 0.95.10). */
    submit(file: string, answers: unknown, version: number | null, resends: string | null): Promise<SubmitResult>;
    review(file: string, review: unknown): Promise<SubmitResult>;
    submissions(folder: string): Promise<Receipt[]>;
    submission(folder: string, id: string): Promise<Receipt>;
    /** Every form the person sent, from all their spaces (Metatrash 0.95.22); null where that
     *  can't be asked (the desktop app, an older server, signed out). */
    accountSubmissions(): Promise<AccountReceipt[] | null>;
    accountSubmission(id: string): Promise<AccountReceipt | null>;
    /** What waits for the person in each of their spaces (Metatrash 0.95.22), or null. */
    todo(): Promise<AccountTodo | null>;
    policies(folder: string): Promise<Policies>;
    acknowledge(file: string, version: number): Promise<void>;
    readers(folder: string): Promise<ReaderReport>;
    /** The email address of `folder` ("" or "notes/" style) in the space at `root`, for the space's
     *  owner (Metatrash 0.97.0). Absent where it can't be asked yet (the desktop app). */
    /** A folder's email address: its service called `name` ("" for the unnamed one; Metatrash 0.97.2). */
    emailAddress?(root: string, folder: string, name?: string): Promise<string>;
    /** A dashboard card's data (Metatrash 0.99.0): `dashboard` is the dashboard's full path, which
     *  the card's source is relative to; row files come back relative to the space (or synced folder). */
    query?(dashboard: string, query: CardQuery): Promise<CardQueryResult>;
    /** Property types for `folder` (a full path) from its templates, and the property names the
     *  space's notes use (Metatrash 0.132.0; mtsync properties on the desktop). Template paths come
     *  back relative to the space (or synced folder). */
    properties?(folder: string): Promise<import('../../../public/slate/slate-editor').SlatePropertyInfo>;
    /** Changes a note's properties, or adds a note holding only properties, through the space's data
     *  route (Metatrash 0.148.0): the server makes the change on the note as it is now, for editors and
     *  for members who change data only. `note` and `folder` are full paths. Throws DataRouteMissing
     *  (error.name) on an older server. */
    changeData?(change: { note: string; set: Record<string, unknown>; remove: string[] } | { folder: string; name: string; properties: Record<string, unknown> }): Promise<{ path: string; changed: boolean; created?: boolean }>;
    /** Whether the person has done each notice or form (full paths), in the same order. */
    notices?(files: string[]): Promise<NoticeStatus[]>;
    /** Acknowledges a notice as its text is now (`blob` from notices). */
    notice?(file: string, blob: string): Promise<void>;
  };

  /** The app itself. */
  app: {
    version(): Promise<string>;
    /** Adds a line to the fault log (Help > Open Log Folder). */
    logFault(kind: string, message: string): Promise<void>;
    /** A new window on `path` (or empty), in `folder` mode when given. */
    openWindow(path: string | null, folder: string | null): Promise<void>;
    openDefaultAppsSettings(): Promise<void>;
    openLogFolder(): Promise<void>;
    toggleDevtools(): Promise<void>;
    /** Puts `count` on the taskbar button, or clears it at 0. */
    setAttentionBadge(count: number): Promise<void>;
    changeNotes(): Promise<string[]>;
    changeNote(version: string): Promise<string>;
    checkForUpdates(): Promise<UpdateCheck>;
    skipUpdate(version: string): Promise<void>;
    installUpdate(): Promise<void>;
  };

  /** This window. */
  window: {
    setTitle(title: string): Promise<void>;
    /** null follows the system. */
    setTheme(theme: 'light' | 'dark' | null): Promise<void>;
    /** Shows it in front. */
    show(): Promise<void>;
    close(): Promise<void>;
    /** Closes without asking onCloseRequested again. */
    destroy(): Promise<void>;
    minimize(): Promise<void>;
    toggleMaximize(): Promise<void>;
    isMaximized(): Promise<boolean>;
    onResized(handler: () => void): Promise<Unlisten>;
    /** `handler` calls preventDefault() to keep the window open. */
    onCloseRequested(handler: (event: { preventDefault(): void }) => void | Promise<void>): Promise<Unlisten>;
    setZoom(zoom: number): Promise<void>;
    /** The native menu (macOS, where the app doesn't draw its own menu bar). */
    setMenu(entries: MenuEntry[]): Promise<void>;
  };

  dialogs: {
    message(text: string, options?: MessageOptions): Promise<string>;
    /** Full paths, or none when cancelled. */
    openFiles(filters: FileFilter[]): Promise<string[]>;
    openFolder(defaultPath?: string): Promise<string | null>;
    saveFile(options: { title?: string; defaultPath?: string; filters?: FileFilter[] }): Promise<string | null>;
  };

  /** Handing things to other apps. */
  opener: {
    url(url: string): Promise<void>;
    /** Opens a file with its own app. */
    path(path: string): Promise<void>;
    /** Shows it in Explorer (Finder). */
    reveal(path: string): Promise<void>;
  };

  on<K extends keyof BackendEvents>(event: K, handler: (payload: BackendEvents[K]) => void): Promise<Unlisten>;

  /** The website only: unsaved changes kept on the server (autosave and drafts). */
  working?: WorkingFiles;

  /** The website only: live editing with others (Metatrash 0.123.0). */
  live?: LiveFiles;

  /**
   * The website only: small settings kept with the signed-in account (Metatrash 0.139.0), so every
   * browser has them. get answers null where the server doesn't keep them (older, or not set up).
   */
  accountSettings?: {
    get(): Promise<Record<string, unknown> | null>;
    put(name: string, value: unknown): Promise<void>;
  };
}

/** A deleted file that can come back (Metatrash 0.134.0). */
export interface DeletedFile {
  path: string;
  id: string;
  revision: string;
  /** RFC 3339. */
  deleted: string;
  by?: { name?: string; kind?: string; app?: string };
  bytes?: number;
  virtual?: boolean;
}
export interface DeletedList { state: string; files: DeletedFile[]; truncated?: boolean }
