<script lang="ts">
  import { trackDrag } from './lib/drag';
  import { asDropped, readDrop, type UploadItem } from './lib/dropped';
  import { isRunning, uploadItem, conversionFailure, doclingName, DOCLING_TYPES, PICTURE_TYPES, type ActivityItem, type ConvertStatus, type UploadRow } from './lib/activity';
  import { mount, onMount, tick, unmount, untrack } from 'svelte';
  import { backend, capabilities, type FolderListing, type LoadedDocument, type WorkingFile } from './lib/backend';
  import { addressOf, pathAtAddress, rememberPlacesWhile, showAddress, siteLink, siteTitle } from './lib/site';
  import { lastOtherSpace, pickerSession, privateSpaceOf, rememberSpace, spaceAddress, spaceOfPath, type PickerSession } from './lib/siteSpaces';
  import SettingsDialog from './lib/SettingsDialog.svelte';
  import ThemeEditor from './lib/ThemeEditor.svelte';
  import { EXPORT_FORMATS, toPandocMarkdown, type ExportFormat } from './lib/pandoc';
  import { readTheme, showCustomTheme, isPlainTheme, type CustomTheme, type ThemeBase } from './lib/theme';
  import type { SlateChangesEndDetail, SlateCompareEndDetail, SlateEditorApi, SlateFillEndDetail, SlateForm, SlateFormAnswers, SlateFormSubmitDetail, SlateModeChangeDetail, SlateOutline, SlateOutlineHeading, SlateTagEventDetail, SlateUploadedAttachment, SlateWikiHost, SlateWikiSuggestion, SlateWorkspaceMode } from '../public/slate/slate-editor';
  import { basename, dirname, extname, joinPath, toLocalPath } from './lib/paths';
  import { storageNameProblem, storagePathProblem } from './lib/filenames';
  import { detectFormat, toFileText, NEW_FILE_FORMAT, type FileFormat } from './lib/document';
  import { recentFileList, recentFolderList, byDate, type RecentEntry } from './lib/recent';
  import {
    themePref, setThemePref, themeChosen, customThemePref, setCustomThemePref, zoomPref, setZoomPref, ZOOM_MIN, ZOOM_MAX, sidebarWidthPref, setSidebarWidthPref,
    sectionsPref, setSectionsPref, sectionWeightsPref, setSectionWeightsPref, activityLabelsPref, setActivityLabelsPref,
    outlinePinnedPref, setOutlinePinnedPref, firstVisit, useLandingLayout, pinnedOutlineWidthPref, setPinnedOutlineWidthPref, showHiddenPref, setShowHiddenPref,
    SECTION_IDS, type ThemePref, type SectionId, rememberPositionsPref, setRememberPositionsPref, autosavePref, setAutosavePref,
  } from './lib/prefs';
  import { resolveWikiLink, noteFileName, wikiNameFor } from './lib/wiki';
  import { displayName, firstNote, homeNote, isGridName, isHiddenFile, hasOwnExtension, isMarkdownName, isAssetsFolderName, isSettingsFile, isSpaceFolderFile, settingsFolder, withOwnExtension } from './lib/types';
  import type { OpenOptions, SearchMatch } from './lib/types';
  import type { FindResult, LinksInfo, TagCount, DeletedFile } from './lib/backend/types';
  import { fuzzyFilter } from './lib/fuzzy';
  import { cardHost, hasCards } from './lib/cards';
  import { lensPlace, lensText } from './lib/lens';
  import ActivityBar from './lib/ActivityBar.svelte';
  import { historyHidden } from './lib/publicView';
  import SidePanel from './lib/SidePanel.svelte';
  import ToolsMenu from './lib/ToolsMenu.svelte';
  import PinsSection from './lib/PinsSection.svelte';
  import { extractedText, mergedText, retargetLinks, suggestedNoteName } from './lib/compose';
  import { addPinsAt, dropPinned, isPinned as pinIsPinned, movePin, movePinned, readAccountPins, readPins, togglePin, withPlacePins, writePins, type AccountPins, type Pin } from './lib/pins';
  import { defaultLayout, moveTool, normaliseLayout, setToolHidden, setToolLayoutPref, toolLayoutPref, toolsOn, type Dock } from './lib/toolLayout';
  import FilesSection from './lib/FilesSection.svelte';
  import SearchSection from './lib/SearchSection.svelte';
  import OutlineSection from './lib/OutlineSection.svelte';
  import LinksSection from './lib/LinksSection.svelte';
  import TagsSection from './lib/TagsSection.svelte';
  import GraphSection from './lib/GraphSection.svelte';
  import GraphView from './lib/GraphView.svelte';
  import BoardEmbed from './lib/BoardEmbed.svelte';
  import { EMPTY_BOARD, boardName, obsidianAttachmentFolder } from './lib/boards';
  import type { GraphInfo } from './lib/graph';
  import HoverPreview from './lib/HoverPreview.svelte';
  import TitleBar from './lib/TitleBar.svelte';
  import { customTitleBar, type MenuEntry, type MenuItem } from './lib/menu';
  import ContextMenu from './lib/ContextMenu.svelte';
  import SyncMenu from './lib/SyncMenu.svelte';
  import ConflictsMenu, { type ConflictEntry } from './lib/ConflictsMenu.svelte';
  import FindBar from './lib/FindBar.svelte';
  import CsvGrid from './lib/CsvGrid.svelte';
  import PdfView from './lib/PdfView.svelte';
  import CanvasView from './lib/CanvasView.svelte';
  import { brand, businessTemplates } from '$edition';
  import type { BusinessTemplate } from './lib/editionTypes';
  import { templateFiles, templateFolderProblem, templateFolders } from './lib/businessTemplates';
  import DrawingView from './lib/DrawingView.svelte';
  import DrawingEmbed from './lib/DrawingEmbed.svelte';
  import { drawingName, isDrawingMarkdown, isDrawingPath, newDrawingText } from './lib/excalidraw';
  import ConvertedBar from './lib/ConvertedBar.svelte';
  import { readConvertedPage, convertedFrontMatter, convertedToday, pageEdited, pageForOriginal, pdfPageOf, pdfPageLink, type ConvertedPage } from './lib/converted';
  import OpenSpace from './lib/OpenSpace.svelte';
  import GettingStarted, { type GettingStartedResult } from './lib/GettingStarted.svelte';
  import { GUIDE_PAGE, gettingStartedFiles, spaceWelcomeFiles } from './lib/gettingStartedGuide';
  import UpdateDialog, { type UpdateCheck } from './lib/UpdateDialog.svelte';
  import FolderProperties from './lib/FolderProperties.svelte';
  import {
    mtsync, sameFolder, describeState, lastSyncTime, spacePathProblem, conflictOriginal, isSignedOut, SPACE_FILE_LIMIT, spaceLimitText,
    DEFAULT_SERVER, fileLock, deleteLockOf, canConvert, sizeLabel, type SpaceRef, type FolderDescription, type VirtualFile,
    shownSkipped, dismissSkipped, type SkippedFile } from './lib/space';
  import QuickOpen from './lib/QuickOpen.svelte';
  import CommandPalette from './lib/CommandPalette.svelte';
  import ImportVault from './lib/ImportVault.svelte';
  import { reportPath, reportText } from './lib/vaultReport';
  import type { VaultImportTotal } from './lib/vaultZip';
  import { eventKeys, hotkeysPref, menuCommands, noteRecentCommand, recentCommandsPref, setHotkeysPref, type Command } from './lib/commands';
  import { DEFAULT_DAILY_FOLDER, dailyFolder, dailyText, previousDailyNote, unfinishedTodos } from './lib/daily';
  import HistoryPanel from './lib/HistoryPanel.svelte';
  import { entryLabel, fileHistory, findPublishedEntry, formatWhen, revisionText, versionLabel, type HistoryEntry } from './lib/history';
  import { lastSession, saveSession, placeView, savePlaceView, documentView, saveDocumentView, forgetDocumentViews, type PlaceView } from './lib/session';
  import PolicyBanner from './lib/PolicyBanner.svelte';
  import { acknowledge, fetchPolicies, outstandingFiles, policyFor, quizFor, quizzesCovering, setAttentionBadge, thingsToDo, type Policies } from './lib/policies';
  import FormBanner from './lib/FormBanner.svelte';
  import SubmissionsDialog from './lib/SubmissionsDialog.svelte';
  import RecordBar from './lib/RecordBar.svelte';
  import { copyCheck, copyRefused, fetchRecord, fetchTasks, publishWorkflow, startWorkflow, stepRecord, type RecordView } from './lib/workflows';
  import type { AccountError } from './lib/siteAccount';
  import { actOnFailedRuns } from './lib/siteAccount';
  import {
    answerKeyName, answerKeyText, clearDraft, fetchAccountTodo, fetchReceipt, fetchReceipts, loadDraft, parseFiledCopy, reusableAnswers, reviewCopy,
    saveDraft, submitForm, todoWords, failedRunsWords, type AccountReceipt, type AccountTodo, type FiledCopy, type FormDraft, type Receipt, type Review, needsInfo } from './lib/forms';
  import ReviewBanner from './lib/ReviewBanner.svelte';
  import { fillTemplate, formatTemplateDate, isFormTemplate, localClock, newFileText, stripTemplateKeys, suggestedName, templateLabel, templatesOf, useTemplateIn } from './lib/templates';
  import { SETTINGS_FILE, effectiveSettings, folderChain, frozenKeys, pageFooter, parseObject, printImage, publishText, toSavedVersion } from './lib/folderSettings';
  import { renderFooter } from './lib/footer';
  import { fadeTheme } from './lib/themeFade';
  import { merge3 } from './lib/merge';
  import { LiveLink, type LiveStatus } from './lib/live';
  import { describeAuthor } from './lib/history';
  import TourBubble from './lib/demo/TourBubble.svelte';
  import { tourRunner, type TourHost } from './lib/demo/runner.svelte';
  import { demoSession, demoStagedOnly, onDemoChange, rememberTourPage, wasTourPage } from './lib/demo/overlay';
  import { repaintBases } from './lib/views/register';

  /** The open folder is a Metatrash space that mtsync keeps in sync. */
  /** data: may change notes' properties without Editing though access is read only (0.102.0, Metatrash 0.148.0). */
  interface OpenedSpace { space: string; server: string; access: string; folder: string; state: string; data?: boolean; skipped?: SkippedFile[]; notUploaded?: SkippedFile[] }
  const MARKDOWN_EXTENSIONS = ['md', 'markdown', 'mdown', 'mkd'];
  const MARKDOWN_FILTERS = [{ name: 'Markdown', extensions: MARKDOWN_EXTENSIONS }, { name: 'All files', extensions: ['*'] }];
  /** Where pictures and files added to a document go, beside it: the hidden .mt.assets/ from 0.90.0
   *  (was assets/; existing assets/ folders stay, and both are read as one, isAssetsFolderName). */
  const ATTACHMENT_FOLDER = '.mt.assets';

  const appWindow = backend.window;
  const { message } = backend.dialogs;
  const systemDark = matchMedia('(prefers-color-scheme: dark)');

  let host: HTMLDivElement;
  let editor: SlateEditorApi | null = null;

  let path = $state<string | null>(null);
  let format: FileFormat = { ...NEW_FILE_FORMAT };
  let baseline = '';
  let dirty = $state(false);
  let missingOnDisk = $state(false);
  let history = $state<string[]>([]);
  let forward = $state<string[]>([]);
  let findBar = $state<ReturnType<typeof FindBar>>();
  let findOpen = $state(false);
  // On a phone (0.99.0) a tool opens over the document, under the find strip, where it could not be
  // seen: opening any tool closes the strip. On a wide screen the tools sit beside it, so it stays.
  $effect(() => {
    if (narrow && drawer) untrack(() => findBar)?.close();
  });
  let titleBar = $state<ReturnType<typeof TitleBar>>();
  let recent = $state<RecentEntry[]>(recentFileList.list());
  let recentFolders = $state<RecentEntry[]>(recentFolderList.list());

  // Folder mode
  let root = $state<string | null>(null);
  let folderFiles = $state<string[]>([]);
  /** Bumped after a save: the Links and Tags sections ask again (0.86.0). */
  let linksStamp = $state(0);
  /** Folders with no files in them yet (relative), so they still show in Files. */
  let emptyFolders = $state<string[]>([]);
  let folderTruncated = $state(false);
  let searchQuery = $state('');

  // Metatrash spaces (through mtsync)
  let openedSpace = $state<OpenedSpace | null>(null);
  /** When this window last saved into the space: the status shows Syncing… until mtsync finishes a pass after it. */
  let syncPendingSince = $state<number | null>(null);
  let spaceDialog = $state(false);
  /** metatrash.com: the getting-started wizard (0.103.0), for an account with no username yet or from #getting-started. */
  let gettingStarted = $state(false);
  /** The signed-in account has no username yet (Metatrash 0.149.0): the getting-started wizard asks for one. */
  let needsUsername = $state(false);
  /** Import Obsidian Vault is open (0.88.0). */
  let importDialog = $state(false);
  /** Graph View (0.98.0, Ctrl+G) is open. */
  let graphView = $state(false);
  /** The sync menu is open under the status chip (its box). */
  let syncMenu = $state<DOMRect | null>(null);
  /** The sync conflicts panel, under the chip (0.51.0). */
  let conflictsMenu = $state<DOMRect | null>(null);
  /** The update dialog: `initial` is what the timer's check found, null while Help's check runs. */
  let updateDialog = $state<{ initial: UpdateCheck | null } | null>(null);
  let descriptions = $state<FolderDescription[]>([]);
  /** The space's virtual files (PDFs, pictures…; mtsync 0.61.0), by path relative to root. */
  let virtualFiles = $state<Record<string, VirtualFile>>({});
  /** The folder whose Properties are open (relative, "" for the top of the space), or null. */
  let propertiesFor = $state<string | null>(null);
  /** The Properties page a #properties link asked for (its guide's name), else General. */
  let propertiesPage = $state('general');
  /** Folder Properties is for the Private space section (0.56.0), not Files. */
  let propertiesInPrivate = $state(false);
  let revealFolder = $state<string | null>(null);
  let docBytes = $state(0);
  /** The file's text as it was on disk when loaded or last saved, to notice changes made elsewhere. */
  let diskText: string | null = null;
  let quickOpen = $state(false);

  // Opened from Explorer (a file or folder on the command line). A file opens read only.
  const launched = window.__SLATE_VIEWER_LAUNCHED__ === true;
  // The first window of a launch with nothing on the command line picks up where the last session left off.
  const resumeSession = window.__SLATE_VIEWER_RESUME__ === true;

  // A browser's first visit to the website opens like a landing page (0.38.0): sidebar sections
  // closed, Document Nav pinned. Must run before the sidebar reads its settings below.
  const landing = capabilities.kind === 'web' && firstVisit();
  if (landing) useLandingLayout();

  // Sidebar: an icon bar whose buttons switch sections on and off; the ones on stack in the panel.
  // Which are on (like the labels and the pinned Document Nav) is one setting for every window.
  let sections = $state(sectionsPref());
  let sectionWeights = $state(sectionWeightsPref());
  let activityLabels = $state(activityLabelsPref());
  let sidebarWidth = $state(sidebarWidthPref());
  let searchSection = $state<ReturnType<typeof SearchSection>>();
  let outline = $state<SlateOutline | null>(null);
  let activeHeading = $state<string | null>(null);
  // Document Nav can be pinned in its own column left of the document; sections.outline then
  // says whether that column is expanded or folded to a strip.
  let outlinePinned = $state(outlinePinnedPref());
  let pinnedOutlineWidth = $state(pinnedOutlineWidthPref());
  // A document with one heading or none has nothing to navigate: Document Nav folds away on its
  // own, pinned or not, and comes back on a document with headings (0.68.1). sections.outline
  // stays the person's own choice; navAnyway is their asking for it on this document all the same.
  const countHeadings = (list: SlateOutline['headings']): number => list.reduce((n, h) => n + 1 + countHeadings(h.children), 0);
  const navUseful = $derived(countHeadings(outline?.headings ?? []) > 1);
  let navAnyway = $state(false);
  const navShown = $derived(navUseful || navAnyway);
  // On a phone-sized screen the website shows one section at a time, over the document, as a
  // drawer that closes when a file opens (like the site's Files drawer, 0.69.1).
  let narrow = $state(false);
  let drawer = $state<SectionId | null>(null);
  const openSections = $derived(narrow
    ? (drawer ? [drawer] : [])
    : SECTION_IDS.filter(id => sections[id] && !(id === 'outline' && (outlinePinned || !navShown)) && (id !== 'private' || !!privateSpace) && (id !== 'history' || !$historyHidden)));
  const shownSections = $derived(narrow ? { ...Object.fromEntries(SECTION_IDS.map(id => [id, id === drawer])) } as typeof sections : sections);
  // Where the tools sit (0.94.0, Obsidian release G): left, right or bottom, in the person's order,
  // some icons only under More tools. A phone-sized window keeps them all in the one drawer.
  let toolLayout = $state(toolLayoutPref());
  let toolsMenu = $state<{ x: number; y: number } | null>(null);
  let draggingTool = $state<SectionId | null>(null);
  let rightWidth = $state(sidePrefNumber('slate-viewer.right-width', 280, 160, 600));
  let bottomHeight = $state(sidePrefNumber('slate-viewer.bottom-height', 220, 100, 700));
  const availableTools = $derived(SECTION_IDS.filter(id => (id !== 'private' || !!privateSpace) && (id !== 'history' || !$historyHidden)));
  const toolsLeft = $derived(narrow ? toolLayout.order.filter(id => availableTools.includes(id) && !toolLayout.hidden.includes(id)) : toolsOn(toolLayout, 'left', availableTools));
  const toolsRight = $derived(narrow ? [] : toolsOn(toolLayout, 'right', availableTools));
  const toolsBottom = $derived(narrow ? [] : toolsOn(toolLayout, 'bottom', availableTools));
  const inDock = (id: SectionId, dock: Dock) => toolLayout.dock[id] === dock;
  // Panels stack in the order of their icons.
  const byLayout = (list: SectionId[]) => [...list].sort((a, b) => toolLayout.order.indexOf(a) - toolLayout.order.indexOf(b));
  const openLeft = $derived(byLayout(narrow ? openSections : openSections.filter(id => inDock(id, 'left'))));
  const openRight = $derived(narrow ? [] : byLayout(openSections.filter(id => inDock(id, 'right'))));
  const openBottom = $derived(narrow ? [] : byLayout(openSections.filter(id => inDock(id, 'bottom'))));
  // Pins (0.94.0): kept for each open folder or space.
  let pins = $state<Pin[]>([]);
  $effect(() => { const r = root; void accountPinsStamp; untrack(() => { pins = r ? pinsFor(r) : []; }); });
  let theme = $state<ThemePref>(themePref());
  // Your own theme (0.99.0): kept in the browser, and with the account on the website.
  let customTheme = $state<CustomTheme | null>(readTheme(customThemePref()));
  // While the theme editor is open: what it shows, drawn instead of the saved one.
  let themeDraft = $state<CustomTheme | null>(null);
  let themeEditing = $state(false);
  let showHidden = $state(showHiddenPref());
  let readOnly = $state(false);
  let zoom = $state(zoomPref());

  // On metatrash.com a space opens for reading; editing is a switch the person turns on. The choice
  // is remembered in the browser (small bugs item 23b), so a new tab starts the way the last one was
  // left; before, it lasted only for the tab (sessionStorage), and every new tab started reading.
  const web = capabilities.kind === 'web';
  const EDITING_KEY = 'metatrash.editing';
  let editing = $state(web && (() => {
    try { return (localStorage.getItem(EDITING_KEY) ?? sessionStorage.getItem(EDITING_KEY)) === 'on'; } catch { return false; }
  })());

  /** On the website: whether someone is signed in (the account menu, or Sign In when not). */
  let signedIn = $state(true);
  /** The site's list of the person's spaces (the website, signed in): names the open space and the Private space. */
  let siteSession = $state<PickerSession | null>(null);
  const privateSpace = $derived(web ? privateSpaceOf(siteSession) : null);
  const openSpaceName = $derived(web ? siteSession?.spaces.find(s => s.space === spaceOfPath(root))?.name : undefined);

  /** On the website: the signed-in account's name, for the account menu. */
  let account = $state('');
  /** metatrash.com: the Settings dialog's address (#settings/<tab>…, without the #), or null. */
  let settings = $state<string | null>(null);
  function readSettingsHash() {
    const hash = decodeURIComponent(location.hash.slice(1));
    const was = settings;
    settings = web && (hash === 'settings' || hash.startsWith('settings/')) ? hash : null;
    if (was === null && settings !== null) tourRunner.event('settings-opened');
  }
  /** A guided tour closed Settings (0.107.0): going back past its pages doesn't fold the tour away. */
  let tourClosingSettings = false;
  // A tour step that isn't about Settings closes it (0.107.0, Dave): the tour's last step showed its
  // ring down the page with Settings still open over it.
  $effect(() => {
    void tourRunner.generation;
    if (!tourRunner.tour || tourRunner.folded) return;
    const point = tourRunner.finished ? '' : tourRunner.step?.point ?? '';
    if (point.split('|').some(name => name.trim() === 'settings-dialog')) return;
    untrack(() => {
      if (settings === null) return;
      tourClosingSettings = settingsDepth > 0;
      closeSettings();
    });
  });
  function closeSettings() {
    settings = null;
    // Opened in this visit (0.75.0): its pages are entries of the browser's history, so going back
    // past them closes it. They stay as Forward entries: Forward onto one goes back again (0.77.0).
    const depth = settingsDepth;
    settingsDepth = 0;
    if (depth > 0) {
      settingsClosed = true;
      window.history.go(-depth);
    }
    else window.history.replaceState(window.history.state, '', location.pathname + location.search);
  }

  function setEditing(on: boolean) {
    editing = on;
    try { localStorage.setItem(EDITING_KEY, on ? 'on' : 'off'); } catch { /* private window: this page only */ }
    if (on) tourRunner.event('editing-on');
  }

  const name = $derived(path ? basename(path) : 'Untitled');
  const folder = () => (path ? dirname(path) : null);

  /** `file` relative to the folder `dir` (with /), or null when it is outside it. */
  function relativeIn(dir: string, file: string): string | null {
    const base = dir.replace(/[\\/]+$/, '').replace(/\\/g, '/').toLowerCase() + '/';
    const doc = file.replace(/\\/g, '/');
    return doc.toLowerCase().startsWith(base) ? doc.slice(base.length) : null;
  }

  /** The open document relative to the folder root, or null when it is outside it. */
  const currentRelative = $derived(root && path ? relativeIn(root, path) : null);

  // ---- The Private space beside the open space (the website, 0.55.0) -----------------
  // The sidebar keeps the open space (Files, New, Rename, Search's first results); a file opened
  // from the Private space section opens beside it. The server checks each read and save against
  // the file's own space, so nothing of one space goes through the other.

  /** The Private space's root (/spaces/<username>/private), or null. */
  const privateRoot = $derived(privateSpace ? `/spaces/${privateSpace.space}` : null);
  /** The open space is the Private space itself: then its section shows the same as Files. */
  const inPrivateSpace = $derived(!!privateRoot && root === privateRoot);
  /** The open document relative to the Private space when it is open beside the space, or null. */
  const besideRelative = $derived(web && privateRoot && !inPrivateSpace && path ? relativeIn(privateRoot, path) : null);

  $effect(() => {
    const flags = `${dirty ? '• ' : ''}${name}${missingOnDisk ? ' (deleted on disk)' : ''}${readOnly && !web ? ' [read only]' : ''}${root ? ` - ${basename(root)}` : ''}`;
    // On the site, the page's own title until a document opens, and on the home page (0.43.0).
    const own = web && !dirty ? siteTitle(path) : null;
    if (own !== null) document.title = own;
    else void appWindow.setTitle(`${flags} - Slate Viewer`);
  });

  // ---- Guards ---------------------------------------------------------------

  // A dialog-opening action can be triggered twice by one key press (menu + key handler,
  // or Slate's own Ctrl+S plus ours), so each action ignores repeats while it runs.
  const running = new Set<string>();
  async function once(key: string, action: () => Promise<unknown>) {
    if (running.has(key)) return;
    running.add(key);
    try { await action(); } finally { running.delete(key); }
  }

  /** Adds a line to the fault log (Help > Open Log Folder). */
  function logFault(kind: string, text: string) {
    backend.app.logFault(kind, text).catch(() => {});
  }

  async function showError(error: unknown) {
    logFault('error', String(error));
    // The message alone (0.45.0): "SaveConflict: …" or "Error: …" told people nothing more.
    const text = error instanceof Error ? error.message : String(error);
    await message(text, { title: 'Slate Viewer', kind: error instanceof Error && error.name === 'FileExists' ? 'info' : 'error' });
  }

  // ---- Loading and saving -------------------------------------------------

  function watch(target: string | null) {
    backend.files.watchDocument(target).catch(console.error);
  }

  function setDocument(doc: LoadedDocument) {
    // The changes shown were for the text being replaced.
    if (editor?.isShowingChanges()) editor.hideChanges();
    // Another file: stop filling in the form (its answers stay as a draft). The same file
    // reloaded keeps the answers on screen.
    if (editor?.isFilling() && doc.path !== path) editor.endFill();
    if (doc.path !== path) sentForm = null;
    if (liveLink && liveLink.path !== doc.path) void stopLive();
    publishedView = null;
    path = doc.path;
    // Read from the space: the next kept change starts the server's row again from this text.
    workingFresh = true;
    workingStatus = '';
    newer = null;
    // A file that isn't Markdown (.txt, .csv, C…) shows as plain text, as in Source (0.44.1),
    // coloured by the language its name's extension names, in the editor even in Preview (0.46.0).
    void editor?.setPlainText(!isMarkdownName(doc.path), { fileName: doc.path });
    format = detectFormat(doc.text, doc.hasBom);
    diskText = doc.text;
    gridRevision++;
    missingOnDisk = false;
    headingPinned = false;
    watch(doc.path);
  }

  /** Loads a file into this window, replacing the current (clean) document. `quiet` skips the error message. */
  async function loadHere(target: string, { pushHistory = true, quiet = false, atTop = false } = {}) {
    if (!editor) return;
    // On the site, a panel open over the document (the drawer it was picked in) gives its entry in
    // the browser's history to the document (0.75.0).
    let panelEntry = takeOverlayEntry();
    // Leave the live copy of the file shown now (its changes are on the server).
    await stopLive();
    picture = null;
    pdf = null;
    try {
      const doc = await backend.files.read(target);
      rememberPlace();
      if (pushHistory && path && doc.path !== path) {
        history = [...history, path];
        forward = [];
        // Before setDocument: the address follows the new path as soon as it is set.
        if (web) pushDocumentEntry(doc.path, panelEntry);
        panelEntry = false;
      }
      setDocument(doc);
      await editor.setMarkdown(doc.text);
      cardsOpened(doc.text);
      baseline = editor.getMarkdown();
      dirty = false;
      // Changes kept on the server from before (another visit, a closed tab) come back.
      await restoreWorking(doc.path);
      // With autosave on, edit it live with anyone else who has it open (0.72.0).
      await startLive(doc.path);
      // A saved folder place (opening a folder, a new launch) puts its own view back after this.
      // A guided tour's page opens at its top (0.78.0), never at the place last left.
      if (!restoring) await showDocumentPlace(atTop);
      checkForm();
      recentFileList.remember(doc.path);
      recent = recentFileList.list();
      rememberSession();
      void offerConflictResolve();
      void syncPublishedView();
    } catch (error) {
      recentFileList.forget(target);
      recent = recentFileList.list();
      if (!quiet) await showError(error);
    } finally {
      // No new entry was needed (the same document, or it didn't open): a panel still open keeps
      // its entry, and one this closed (a picture) goes, as closing it does.
      if (panelEntry) {
        if (overlay) overlayEntry = overlay;
        else dropOverlayEntry();
      }
    }
  }

  /** Opens a new window, keeping this window's folder in its sidebar. */
  function openWindow(target: string | null) {
    return backend.app.openWindow(target, root);
  }

  /**
   * Opens a file here when this window has nothing unsaved. Otherwise, in folder mode
   * it asks to save first (the sidebar belongs to this window); outside it, a new window opens.
   */
  async function openDocument(target: string) {
    if (!dirty) await loadHere(target);
    else if (root) { if (await confirmDiscard(true)) await loadHere(target); }
    else await openWindow(target);
  }

  async function writeTo(target: string): Promise<boolean> {
    if (!editor) return false;
    const markdown = editor.getMarkdown();
    if (target === path && lockReason) {
      await message(`${lockReason} Your changes can't be saved here.`, { title: 'Slate Viewer', kind: 'info' });
      return false;
    }
    const text = toFileText(markdown, format);
    const inSpace = placeOf(target)?.rel ?? null;
    if (inSpace !== null && !(await spaceAllowsSave(target, inSpace, text))) return false;
    // Spaces store UTF-8 without a byte order mark.
    const hasBom = inSpace !== null ? false : format.hasBom;
    if (target === path) {
      const go = await diskUnchangedOrConfirmed();
      // A draft merged with a newer version: save the merged text instead.
      if (go === 'again') return writeTo(target);
      if (!go) return false;
    }
    // Saving the same text gives mtsync nothing to upload, so there's no pass to wait for.
    const sameAsDisk = target === path && diskText === text;
    // Kept changes on their way to the server land first, so none arrives after this save.
    const kept = target === path && keepsWorking();
    if (kept) await settleWorking();
    try {
      await backend.files.write(target, text, hasBom);
    } catch (error) {
      // The website refuses a save when the file changed on the server since it was read: ask
      // again, now with their version, as when the change is noticed before saving.
      if ((error as Error).name === 'SaveConflict' && target === path) {
        return (await diskUnchangedOrConfirmed()) ? writeTo(target) : false;
      }
      await showError(error);
      return false;
    }
    if (inSpace !== null && !sameAsDisk) syncPendingSince = Date.now();
    // Saved: the server's kept copy is done with.
    if (kept) await dropWorking(target);
    if (target !== path) watch(target);
    path = target;
    format = { ...format, hasBom };
    diskText = text;
    baseline = markdown;
    dirty = false;
    newer = null;
    missingOnDisk = false;
    historyStamp += 1;
    recentFileList.remember(target);
    recent = recentFileList.list();
    rememberSession();
    return true;
  }

  /**
   * At save time, makes sure nobody else changed the file since it was loaded (Metatrash, an agent,
   * another program). Resolves true to go ahead and overwrite.
   */
  async function diskUnchangedOrConfirmed(): Promise<boolean | 'again'> {
    if (!path || diskText === null) return true;
    let current: LoadedDocument;
    try {
      current = await backend.files.read(path);
    } catch {
      return true; // deleted: saving recreates it, so the user's edit wins
    }
    if (current.text === diskText) return true;
    if (draftMode()) return askNewer(current);
    const where = placeOf(path) ? 'in Metatrash' : 'on disk';
    const choice = await message(`${name} changed ${where} while you were editing.\n\nCompare the two versions, or keep yours and replace theirs?`, {
      title: 'Slate Viewer',
      kind: 'warning',
      buttons: { yes: 'Compare', no: 'Keep Mine', cancel: 'Cancel' },
    });
    if (choice === 'Keep Mine') return true;
    if (choice === 'Compare') await compareWithDisk(current);
    return false;
  }

  async function save(): Promise<boolean> {
    const saved = await saveNow();
    // The Links and Tags sections read again after a save (0.86.0).
    if (saved) linksStamp++;
    return saved;
  }

  async function saveNow(): Promise<boolean> {
    if (liveLink?.running && liveLink.path === path) return commitLive(liveLink);
    if (path && dirty && autosave && keepsWorking()) return commitWorking(path);
    return path ? writeTo(path) : saveAs();
  }

  /** A "view in Collumii only" workflow record is open (slice 6): no printing or saving a copy. */
  async function viewOnlyRefused(what: string): Promise<boolean> {
    if (!currentRecord || !recordView?.viewOnly) return false;
    await message(`This record can be read in Collumii only, so it can't be ${what}.`, { title: 'Slate Viewer', kind: 'info' });
    return true;
  }

  async function saveAs(): Promise<boolean> {
    if (await viewOnlyRefused('saved as a copy')) return false;
    const target = await backend.dialogs.saveFile({ defaultPath: path ?? 'Untitled.md', filters: MARKDOWN_FILTERS });
    return target ? writeTo(target) : false;
  }

  /**
   * Shows a dialog, ignoring repeats while one is open. Only the dialog is guarded, not the work
   * after it, so a slow open can never leave Open and Open Folder doing nothing.
   */
  async function pick<T>(show: () => Promise<T>): Promise<T | null> {
    let picked: T | null = null;
    await once('dialog', async () => { picked = await show(); });
    return picked;
  }

  async function chooseAndOpen() {
    const files = (await pick(() => backend.dialogs.openFiles(MARKDOWN_FILTERS))) ?? [];
    for (const [i, file] of files.entries()) {
      if (i === 0) await openDocument(file);
      else await openWindow(file);
    }
  }

  // ---- Where the user left off ----------------------------------------------------

  /** True while a saved place is being put back, so the half-restored state isn't saved over it. */
  let restoring = false;
  let placeTimer: ReturnType<typeof setTimeout> | undefined;

  /** Whether each document reopens where it was left (Go > Remember Position in Each Document). */
  let rememberPositions = $state(rememberPositionsPref());

  /** Saves where the open document is: the line at its top and the cursor. */
  function rememberDocument() {
    if (!editor || restoring || !path || !rememberPositions) return;
    saveDocumentView(path, { topLine: editor.getTopLine(), selection: editor.getSourceSelection() });
  }

  /**
   * Shows a document just loaded where it was left, or at its top the first time (0.34.1).
   * Before, the view kept the last document's scroll, the same for every document.
   */
  async function showDocumentPlace(atTop = false) {
    if (!editor || !path) return;
    const view = rememberPositions && !atTop ? documentView(path) : null;
    const length = editor.getMarkdown().length;
    const lines = editor.getMarkdown().split('\n').length;
    const selection = view?.selection && view.selection[1] <= length ? view.selection : ([0, 0] as [number, number]);
    await tick();
    const topLine = Math.min(view?.topLine ?? 0, Math.max(0, lines - 1));
    editor.restoreView({ topLine, selection, focus: false });
    if (topLine === 0) {
      // Again after the next frames (0.47.2): Slate can still be laying out and scrolling to the
      // restored view, which left a new document a little way down, its title out of sight.
      // Not once a link's #heading has been gone to meanwhile (anchorJumps).
      toVeryTop();
      const jumps = anchorJumps;
      const again = () => { if (anchorJumps === jumps && !pageAnchor()) toVeryTop(); };
      requestAnimationFrame(() => { again(); requestAnimationFrame(again); });
    }
  }

  /**
   * Slate puts line 0 at the top of the pane, which scrolls past the page's top padding; a document
   * opened at its start shows the padding too (0.38.0, now that no toolbar sits above a page read on
   * the website).
   */
  function toVeryTop() {
    const pane = host?.querySelector<HTMLElement>('#previewPane');
    // Line 0 is the document's start, so the very top is always right (0.47.2: it moved only
    // when less than 64 pixels down, and a page's top padding and title can be more).
    if (pane) pane.scrollTop = 0;
  }

  function toggleRememberPositions() {
    rememberPositions = !rememberPositions;
    setRememberPositionsPref(rememberPositions);
    if (rememberPositions) rememberDocument();
  }

  async function forgetPositions() {
    const count = forgetDocumentViews();
    await message(count
      ? `Forgot where you were in ${count} document${count === 1 ? '' : 's'}. Documents open at the top until you move in them again.`
      : 'No document positions were kept.', { title: 'Slate Viewer', kind: 'info' });
  }

  /** Saves how the open folder (or, without one, the open file) is left: its file, mode, scroll and cursor. */
  function rememberPlace() {
    clearTimeout(placeTimer);
    rememberDocument();
    const key = root ?? path;
    if (!editor || restoring || !key) return;
    savePlaceView(key, { file: path, mode: editor.getWorkspaceMode(), topLine: editor.getTopLine(), selection: editor.getSourceSelection() });
  }

  function schedulePlaceSave() {
    if (restoring) return;
    clearTimeout(placeTimer);
    placeTimer = setTimeout(rememberPlace, 500);
  }

  /** Records this window's folder and file as the session the next plain launch resumes. */
  function rememberSession() {
    if (!restoring) saveSession({ folder: root, file: path });
  }

  /** Runs `action` without saving the place it passes through on the way. */
  async function whileRestoring(action: () => Promise<unknown>) {
    restoring = true;
    try {
      await action();
    } finally {
      restoring = false;
      clearTimeout(placeTimer);
    }
  }

  /** Puts a saved mode, scroll position and cursor back on the open document. */
  async function restoreView(view: PlaceView) {
    if (!editor) return;
    if (view.mode !== editor.getWorkspaceMode()) await setMode(view.mode);
    await tick();
    editor.restoreView({ selection: view.selection, topLine: view.topLine, focus: editor.getWorkspaceMode() !== 'preview' });
    if (!view.topLine) toVeryTop();
  }

  /**
   * Picks up where the folder was left: its file, mode, scroll and cursor. The first time (or when
   * that file is gone) it opens the home page (the top folder's `home` setting, dashboard.md or
   * README.md, Metatrash 0.99.0), or the folder's only note, and shows Preview.
   */
  async function enterFolder(dir: string) {
    if (!editor) return;
    const saved = placeView(dir);
    const inFolder = (file: string | null | undefined) => {
      const rel = file ? relativeIn(dir, file) : null;
      return rel !== null ? folderFiles.find(f => f.toLowerCase() === rel.toLowerCase()) ?? null : null;
    };
    const savedFile = inFolder(saved?.file);
    const notes = folderFiles.filter(f => !isHiddenFile(f) && isMarkdownName(f));
    const target = savedFile ?? homeNote(notes, await homeSetting(dir)) ?? (notes.length === 1 ? notes[0] : null);
    await whileRestoring(async () => {
      if (target && !(path && sameFolder(path, joinPath(dir, target)))) {
        if (!(await confirmDiscard(true))) return;
        await loadHere(joinPath(dir, target));
      }
      if (saved && savedFile && path && sameFolder(path, joinPath(dir, savedFile))) await restoreView(saved);
      else {
        await setMode(saved?.mode ?? 'preview');
        await showDocumentPlace();
      }
    });
  }

  /**
   * A subfolder opened in Files shows its home page (0.44.3, Dave): its own `home` setting, else
   * its dashboard.md, else its README.md. A folder with none of them only unfolds, as before.
   */
  async function openFolderHome(folder: string) {
    if (!root) return;
    const prefix = folder.toLowerCase() + '/';
    const inside = folderFiles.filter(f => f.toLowerCase().startsWith(prefix)).map(f => f.slice(prefix.length));
    const note = homeNote(inside.filter(f => !isHiddenFile(f) && isMarkdownName(f)), await homeSetting(joinPath(root, folder)));
    if (!note) return;
    const target = `${folder}/${note}`;
    if (currentRelative?.toLowerCase() === target.toLowerCase()) return;
    await openFromFolder(target);
  }

  /** A folder's `home` setting (Metatrash 0.99.0), or '' (not a space, not set, unreadable). */
  async function homeSetting(dir: string): Promise<string> {
    try {
      const raw = parseObject((await backend.files.read(joinPath(dir, SETTINGS_FILE))).text);
      return typeof raw !== 'string' && typeof raw.home === 'string' ? raw.home : '';
    } catch {
      return '';
    }
  }

  /** A plain launch: reopens the last session's folder (where it was left) or file. */
  async function resumeLastSession() {
    const session = lastSession();
    if (session?.folder) {
      await openFolder(session.folder, { showFiles: false, quiet: true });
    } else if (session?.file) {
      const file = session.file;
      await whileRestoring(async () => {
        await loadHere(file, { pushHistory: false, quiet: true });
        const view = path ? placeView(path) : null;
        if (view) await restoreView(view);
      });
    }
  }

  // ---- Folder mode ------------------------------------------------------------

  /**
   * Shows `dir` in the sidebar. With `restore` it then picks up where the folder was left
   * (see enterFolder); `quiet` skips the message when it can't be opened.
   */
  async function openFolder(dir: string, { showFiles = true, restore = true, quiet = false } = {}) {
    // A later Open Folder (or Close Folder) wins over one still listing.
    const request = ++folderRequest;
    const started = performance.now();
    let listing: FolderListing;
    try {
      listing = await backend.files.list(dir, showHidden);
    } catch (error) {
      if (request !== folderRequest) return;
      recentFolderList.forget(dir);
      recentFolders = recentFolderList.list();
      if (!quiet) await showError(error);
      return;
    }
    const seconds = (performance.now() - started) / 1000;
    if (seconds > 3) logFault('slow', `Listing ${dir} took ${seconds.toFixed(1)} s (${listing.files.length} files${listing.truncated ? ', stopped early' : ''}).`);
    if (request !== folderRequest) return;
    const reopened = root !== null && sameFolder(root, dir);
    if (!reopened) { rememberPlace(); justMade.clear(); }
    listFailures = 0;
    root = dir;
    folderFiles = listing.files;
    recordFiles = backend.sync.records?.(dir) ?? {};
    emptyFolders = listing.emptyFolders;
    folderTruncated = listing.truncated;
    if (showFiles) setSection('files', true);
    recentFolderList.remember(dir);
    recentFolders = recentFolderList.list();
    backend.files.watchFolder(dir).catch(console.error);
    void detectSpace(dir);
    if (restore && !reopened) await enterFolder(dir);
    rememberSession();
  }

  let folderRequest = 0;

  async function chooseFolder() {
    const picked = await pick(() => backend.dialogs.openFolder());
    if (typeof picked === 'string') await openFolder(picked);
  }

  function closeFolder() {
    folderRequest += 1;
    justMade.clear();
    listFailures = 0;
    clearTimeout(listRetry);
    picture = null;
    pdf = null;
    rememberPlace();
    root = null;
    folderFiles = [];
    emptyFolders = [];
    openedSpace = null;
    descriptions = [];
    virtualFiles = {};
    uploads = [];
    policies = null;
    propertiesFor = null;
    quickOpen = false;
    backend.files.watchFolder(null).catch(console.error);
    rememberSession();
  }

  /** mtsync finished a pass (it saved its state): a file may have become a virtual file. */
  let syncStateTimer: ReturnType<typeof setTimeout> | undefined;
  function onSyncStateChange() {
    clearTimeout(syncStateTimer);
    syncStateTimer = setTimeout(() => { if (openedSpace) void loadVirtualFiles(); }, 500);
  }

  let folderRefreshTimer: ReturnType<typeof setTimeout> | undefined;
  function onFolderChange() {
    kickActivity();
    clearTimeout(folderRefreshTimer);
    folderRefreshTimer = setTimeout(() => void refreshFolder(), 300);
    refreshCardsSoon();
  }

  // ---- Dashboard cards (Slate 0.24.0, Metatrash 0.99.0) --------------------------------------
  // The server answers each card from the space as it is there, so after a change on this computer
  // the cards ask again once mtsync has had time to send it (Slate also asks every minute).

  let cardRefreshTimer: ReturnType<typeof setTimeout> | undefined;
  /** Who is looking, for @me and form defaults on cards. */
  let cardPerson = $state<{ name: string; email: string } | undefined>(undefined);

  let cardsRefreshedAt = 0;
  /**
   * After a change in the space, draws the cards again: soon after the first change, then at most
   * once every 15 seconds while changes keep coming (0.44.3), so a folder that many people or an
   * agent are writing to doesn't make each viewer ask for every card on every change.
   */
  function refreshCardsSoon() {
    if (!editor || !hasCards(editor.getMarkdown())) return;
    if (cardRefreshTimer !== undefined) return;
    const wait = Math.max(web ? 500 : 4000, cardsRefreshedAt + CARD_REFRESH_GAP_MS - Date.now());
    cardRefreshTimer = setTimeout(() => {
      cardRefreshTimer = undefined;
      cardsRefreshedAt = Date.now();
      editor?.refreshCards();
    }, wait);
  }
  const CARD_REFRESH_GAP_MS = 15000;

  /** Learns who is looking when a dashboard opens, then draws its cards again with @me. */
  function cardsOpened(text: string) {
    if (!hasCards(text) || cardPerson) return;
    void formPerson().then(person => {
      if (!person.name && !person.email) return;
      cardPerson = person;
      editor?.refreshCards();
    });
  }

  /** One listing at a time: changes that arrive meanwhile are picked up by one more listing after it. */
  let refreshing: Promise<void> | null = null;
  let refreshAgain = false;

  function refreshFolder(): Promise<void> {
    if (refreshing) {
      refreshAgain = true;
      return refreshing;
    }
    refreshing = (async () => {
      do {
        refreshAgain = false;
        await listFolderAgain();
      } while (refreshAgain);
    })().finally(() => { refreshing = null; });
    return refreshing;
  }

  /**
   * Files and folders just made here (relative to root), shown at once instead of after the next
   * listing; each stays until a listing has it, so a listing that started before it was made
   * doesn't take it away again (0.51.0).
   */
  const justMade = new Map<string, 'file' | 'folder'>();
  /** Counts moves shown or finished here (0.96.1): a listing that saw one go by is out of date. */
  let movesStamp = 0;

  /** Shows a new file or folder (relative to root) in Files straight away, then lists again behind it. */
  function showMade(relative: string, kind: 'file' | 'folder') {
    justMade.set(relative, kind);
    if (kind === 'file' && !folderFiles.includes(relative)) folderFiles = [...folderFiles, relative];
    if (kind === 'folder' && !emptyFolders.includes(relative) && !folderFiles.some(f => f.startsWith(relative + '/'))) emptyFolders = [...emptyFolders, relative];
    void refreshFolder();
  }

  /** Listings that failed in a row (0.51.0): the next try waits longer. */
  let listFailures = 0;
  let listRetry: ReturnType<typeof setTimeout> | undefined;

  async function listFolderAgain() {
    if (!root) return;
    const listed = root;
    const request = folderRequest;
    const moves = movesStamp;
    try {
      const listing = await backend.files.list(listed, showHidden);
      if (listed !== root || request !== folderRequest) return;
      // A listing taken before or during a move here would put the file back where it was for a moment (0.96.1:
      // Files showed it in the new folder, then the old one, then the new one again). Skip it: the move lists
      // again when the server has it, and one that finished meanwhile asks for a fresh listing.
      if (movesUnderWay.size) return;
      if (moves !== movesStamp) { refreshAgain = true; return; }
      listFailures = 0;
      let files = listing.files;
      let empty = listing.emptyFolders;
      for (const [made, kind] of justMade) {
        const listedNow = kind === 'file' ? files.includes(made) : empty.includes(made) || files.some(f => f.startsWith(made + '/'));
        if (listedNow) justMade.delete(made);
        else if (kind === 'file') files = [...files, made];
        else empty = [...empty, made];
      }
      folderFiles = files;
      recordFiles = backend.sync.records?.(listed) ?? {};
      emptyFolders = empty;
      folderTruncated = listing.truncated;
      // Settings can change with any sync (or a save from Properties).
      if (openedSpace) { void loadDescriptions(); void loadVirtualFiles(); schedulePolicies(); }
      void offerConflictResolve();
    } catch (error) {
      if (listed !== root || request !== folderRequest) return;
      // One failed listing is not a folder that went away (0.51.0): connecting Metatrash Sync on
      // the site renews the sign-in, and the listing asked meanwhile failed, which closed the space
      // in every other tab. Close only when the folder is gone twice in a row, a few seconds apart;
      // anything else keeps the space open and lists again later.
      listFailures += 1;
      if (fileIsGone(error) && listFailures >= 2) { closeFolder(); return; }
      clearTimeout(listRetry);
      listRetry = setTimeout(() => { if (listed === root && request === folderRequest) void refreshFolder(); },
        Math.min(60_000, 3000 * 2 ** (listFailures - 1)));
    }
  }

  /** Opens a file from the sidebar or Go to File; `find` highlights a search term once loaded.
   *  `external` (Ctrl+click, 0.67.0) hands it to the computer's own app instead. */
  async function openFromFolder(relative: string, { newWindow = false, find, line, external = false }: { newWindow?: boolean; find?: string; line?: number; external?: boolean } = {}, base: string | null = root) {
    if (!base) return;
    // Clicked at its new place while the server is still moving it (0.96.1): wait for the move (up to 15
    // seconds) instead of "file or revision not found".
    if (base === root) {
      const moving = () => [...movesUnderWay.values()].some(to => relative === to || relative.startsWith(to + '/'));
      for (let waited = 0; moving() && waited < 15_000; waited += 100) await new Promise(resolve => setTimeout(resolve, 100));
    }
    const target = joinPath(base, relative);
    // On the website a picture shows here (0.41.1); before, it opened as an empty note. Other
    // files the space keeps outside Git (a zip) open in a new tab, where they download. A PDF
    // shows here too, read only (0.67.0), in the desktop app as well.
    // (The open space's only: a Private space file beside it opens as a file, 0.55.0.)
    const virtual = web && base === root ? virtualFiles[relative] : undefined;
    if (external) { await openExternally(target, virtual).catch(showError); return; }
    const markdown = MARKDOWN_EXTENSIONS.includes(extname(target).toLowerCase());
    // Ctrl+click on a PDF on the website (0.110.0): a new tab of the site showing the PDF, at the
    // page the link named. Before, the tab opened it as a note: a converted PDF's text, as Markdown.
    if (web && newWindow && !markdown && isPdf(target, virtual?.type)) { openPdfTab(target); return; }
    if (virtual && !markdown) {
      if (!newWindow && SHOWN_PICTURES.has(virtual.type)) showPicture(relative, virtual);
      else if (!newWindow && isPdf(target, virtual.type)) showPdf(target, virtual.size);
      else await backend.opener.path(target).catch(showError);
      return;
    }
    // A PDF kept in Git shows read only too (0.84.0): its text read "worked", so on the website it
    // opened as a page of unreadable characters.
    if (!markdown && !newWindow && isPdf(target)) { showPdf(target, null, !web); return; }
    // A hidden file that isn't text (an image, a zip) opens in its own app, as a link to it does.
    if (!markdown && !(await backend.files.read(target).then(() => true, () => false))) {
      if (!newWindow && isPdf(target)) { showPdf(target, null); return; }
      await backend.opener.path(target).catch(() => backend.opener.reveal(target).catch(showError));
      return;
    }
    if (newWindow) { await openWindow(target); return; }
    if (target !== path) await openDocument(target);
    if (find && target === path) await findBar?.open(find, line ? line - 1 : undefined);
  }

  /** Ctrl+click (0.67.0): the desktop app hands the file to the computer's own app for its type; the
   *  website, which can't start an app, downloads it, so the browser offers to open it with one. */
  async function openExternally(target: string, virtual?: VirtualFile) {
    if (!web) { await backend.opener.path(target); return; }
    if (virtual || !(await backend.files.read(target).then(() => true, () => false))) { await backend.opener.path(target); return; }
    const doc = await backend.files.read(target);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([doc.text], { type: 'application/octet-stream' }));
    link.download = basename(target);
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }

  // ---- PDFs (0.67.0) ----------------------------------------------------------------

  const isPdf = (target: string, type?: string) => type === 'application/pdf' || extname(target) === 'pdf';

  /** The PDF shown read only over the document, or null. */
  let pdf = $state<{ target: string; url: string; size: number | null; page: number } | null>(null);
  /** The page a link asked the next PDF to open at (`#page=N`, 0.91.0), taken by showPdf. */
  let nextPdfPage = 0;

  /** `raw`: the file's ?raw address answers it (a virtual file; anything on the desktop). A PDF kept in
   *  Git on the website is read from ?download (0.84.0): ?raw sends only pictures and clips. */
  /** A new tab of the site at the PDF's address, with `#page=N` when a link named a page (0.110.0). */
  function openPdfTab(target: string) {
    const page = nextPdfPage;
    nextPdfPage = 0;
    const address = addressOf(target);
    if (!address) { void openWindow(target); return; }
    window.open(address + (page ? `#page=${page}` : ''), '_blank', 'noopener');
  }

  /**
   * A page of the site opened at a PDF's address (a Ctrl+click, a copied address, 0.109.1): the PDF
   * view at the address's #page=N, over its converted note when the space has one. Returns false
   * when `initial` isn't a PDF of the open space.
   */
  async function openPdfAtStart(initial: string): Promise<boolean> {
    if (!web || !root || !isPdf(initial) || !initial.startsWith(root + '/')) return false;
    const relative = initial.slice(root.length + 1);
    const listed = new Set(sidebarFiles);
    const page = pageForOriginal(relative, p => listed.has(p));
    if (page) await loadHere(joinPath(root, page), { pushHistory: false });
    nextPdfPage = pdfPageOf(location.hash.slice(1));
    await openFromFolder(relative);
    return true;
  }

  function showPdf(target: string, size: number | null, raw = true) {
    picture = null;
    const url = backend.files.url(target);
    const page = nextPdfPage;
    nextPdfPage = 0;
    pdf = { target, url: raw ? url : url.replace(/\?raw$/, '?download'), size, page };
  }

  // ---- Pictures (website) ----------------------------------------------------------

  /** Pictures a browser shows, which open in the picture view rather than as a note. */
  const SHOWN_PICTURES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'image/avif', 'image/bmp']);

  /** The picture shown over the document, or null. `preview` is its smaller copy (Metatrash 0.97.1). */
  let picture = $state<{ relative: string; url: string; type: string; size: number; preview: string | null } | null>(null);
  let pictureCopied = $state(false);
  let pictureView = $state<HTMLElement | null>(null);

  function showPicture(relative: string, v: VirtualFile) {
    if (!root) return;
    const dot = relative.lastIndexOf('.');
    const stem = dot > relative.lastIndexOf('/') ? relative.slice(0, dot) : relative;
    const preview = [`${stem}.preview.jpg`, `${stem}.preview.png`].find(p => p !== relative && sidebarFiles.includes(p)) ?? null;
    pdf = null;
    picture = { relative, url: backend.files.url(joinPath(root, relative)), type: v.type, size: v.size, preview };
    pictureCopied = false;
    void tick().then(() => pictureView?.focus());
  }

  /** Markdown that shows the picture in a note in the same folder: its preview when it has one. */
  function pictureMarkdown(p: NonNullable<typeof picture>): string {
    const name = basename(p.preview ?? p.relative);
    const alt = basename(p.relative).replace(/\.[^.]+$/, '').replace(/[[\]]/g, '');
    const link = name.replace(/[ ()<>%]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
    return `![${alt}](${link})`;
  }

  async function copyPictureMarkdown() {
    if (!picture) return;
    try {
      await navigator.clipboard.writeText(pictureMarkdown(picture));
      pictureCopied = true;
    } catch (error) {
      await showError(error);
    }
  }

  /** Where a new note goes by default: beside the open document, or at the top of the open folder. */
  function defaultNoteFolder(): string | null {
    return folder() && (currentRelative !== null || !root) ? folder() : root;
  }

  async function createNote(noteName: string, inFolder = defaultNoteFolder()): Promise<string | null> {
    if (!inFolder) {
      await message('Save this document first, so the new note has a folder to go in.', { title: 'Slate Viewer', kind: 'info' });
      return null;
    }
    // Preserve the requested name, including Unicode, spaces and case.
    const inSpace = spaceRelative(joinPath(inFolder, 'x.md')) !== null;
    if (inSpace && openedSpace?.access === 'read only') {
      await message(`${openedSpace.space} is a read-only space, so notes can't be added to it.`, { title: 'Slate Viewer', kind: 'info' });
      return null;
    }
    const fileName = noteName;
    const relative = spaceRelative(joinPath(inFolder, withOwnExtension(fileName)));
    const problem = relative === null ? null : spacePathProblem(relative);
    if (problem) { await message(problem, { title: 'Slate Viewer', kind: 'warning' }); return null; }
    try {
      const created = await backend.files.createNote(inFolder, fileName, noteName);
      const madeRelative = root ? relativeIn(root, created) : null;
      if (madeRelative !== null) showMade(madeRelative, 'file');
      else await refreshFolder();
      return created;
    } catch (error) {
      await showError(error);
      return null;
    }
  }

  /**
   * The Files section's name box: creates the note in `relativeFolder` ("" = the root) and opens it
   * for editing; from `template` (a space path, Metatrash 0.103.0) when it is set.
   */
  async function createNoteFromSidebar(noteName: string, relativeFolder: string, template: string | null = null): Promise<boolean> {
    if (!root) return false;
    const inFolder = relativeFolder ? joinPath(root, relativeFolder) : root;
    const created = template && openedSpace ? await createFromTemplate(noteName, inFolder, template) : await createNote(noteName, inFolder);
    if (created) await openNewNote(created);
    if (created) tourRunner.event('note-created');
    return created !== null;
  }

  // ---- Templates (Metatrash 0.103.0) --------------------------------------------------

  /** A folder's templates and default template (space paths that exist), from its settings and the ones above. */
  async function templatesFor(relativeFolder: string): Promise<{ templates: string[]; defaultTemplate: string }> {
    const dir = root;
    if (!dir || !openedSpace) return { templates: [], defaultTemplate: '' };
    const folder = relativeFolder ? relativeFolder.replace(/\/?$/, '/') : '';
    const texts = new Map(await Promise.all(folderChain(folder).map(async f =>
      [f, await backend.files.read(joinPath(dir, f + SETTINGS_FILE)).then(d => d.text, () => null)] as const)));
    const found = templatesOf(texts, folder);
    const exists = (p: string) => folderTruncated || folderFiles.includes(p);
    // A template being moved (or a move rewriting the settings that name it) is offered from where it is going.
    const templates = [...new Set(found.templates.map(afterMoves))].filter(exists);
    const defaultTemplate = found.defaultTemplate ? afterMoves(found.defaultTemplate) : '';
    return { templates, defaultTemplate: defaultTemplate && exists(defaultTemplate) ? defaultTemplate : '' };
  }

  /** The name a template's newName gives a file made now, or "". */
  async function suggestTemplateName(template: string): Promise<string> {
    if (!root) return '';
    const [doc, person] = await Promise.all([backend.files.read(joinPath(root, template)), formPerson()]);
    return suggestedName(doc.text, { ...localClock(), name: person.name, email: person.email });
  }

  /**
   * A new file from a template: on the website Metatrash makes it, in one change; on the desktop it
   * is filled in here, the same way, and Metatrash Sync sends it.
   */
  async function createFromTemplate(noteName: string, inFolder: string, template: string): Promise<string | null> {
    if (!root) return null;
    if (openedSpace?.access === 'read only') return createNote(noteName, inFolder);
    try {
      if (backend.files.createFromTemplate) {
        const created = await backend.files.createFromTemplate(inFolder, joinPath(root, template), noteName.trim(), localClock());
        await refreshFolder();
        return created;
      }
      const source = (await backend.files.read(joinPath(root, template))).text;
      if (isFormTemplate(source)) {
        await message(`${template} is a form: fill it in and send it, rather than making files from it.`, { title: 'Slate Viewer', kind: 'info' });
        return null;
      }
      const created = await createNote(noteName, inFolder);
      if (!created) return null;
      const person = await formPerson();
      const title = basename(created).replace(/\.[^.]+$/, '');
      await backend.files.write(created, newFileText(source, { ...localClock(), name: person.name, email: person.email, title }), false);
      return created;
    } catch (error) {
      await showError(error);
      return null;
    }
  }

  /** Opens a note just created and puts the cursor at its end in Edit, ready to type. */
  async function openNewNote(created: string) {
    await openDocument(created);
    if (path !== created || !editor || readOnly) return;
    await setMode('edit');
    const end = editor.getMarkdown().length;
    editor.restoreView({ selection: [end, end], topLine: 0, focus: true });
  }

  let filesSection = $state<ReturnType<typeof FilesSection>>();

  /**
   * File > New File: in folder mode, asks for a name in the Files section (beside the open note,
   * or at the top of the folder with `inRoot`); otherwise asks where to save it.
   */
  async function newFile(inRoot = false) {
    if (root) {
      if (!canManageFiles) { await refuseReadOnly(); return; }
      revealSection('files');
      await tick();
      await filesSection?.startCreate(inRoot ? '' : currentFolderRelative());
      return;
    }
    const docFolder = folder();
    const target = await pick(() => backend.dialogs.saveFile({
      title: 'New File',
      defaultPath: docFolder ? joinPath(docFolder, 'Untitled.md') : 'Untitled.md',
      filters: MARKDOWN_FILTERS,
    }));
    if (!target) return;
    const noteName = basename(target);
    const created = await createNote(noteName, dirname(target));
    if (created) await openNewNote(created);
  }

  /** File > New Folder: asks for a name in the Files section, beside the open note or at the top. */
  async function newFolder() {
    if (!root) return;
    if (!canManageFiles) { await refuseReadOnly(); return; }
    revealSection('files');
    await tick();
    await filesSection?.startCreate(currentFolderRelative(), 'folder');
  }

  /** The open document's folder relative to the root, or "" (the root) when it is outside it. */
  function currentFolderRelative(): string {
    return currentRelative !== null ? currentRelative.slice(0, Math.max(0, currentRelative.lastIndexOf('/'))) : '';
  }

  // ---- Managing files (the Files section) ----------------------------------------

  /** Files can be added, renamed, moved and deleted anywhere but in a read-only space. */
  const canManageFiles = $derived(openedSpace?.access !== 'read only' && (!web || editing));
  /**
   * Files that stay where they are: every folder of a space keeps its AGENTS.md and .metatrash.json,
   * and files its settings lock for everyone (readOnly) can't change at all.
   */
  const lockedForEveryone = (relative: string) => openedSpace !== null && fileLock(descriptions, relative) === 'everyone';
  const lockedFiles = $derived(openedSpace ? folderFiles.filter(f => isSpaceFolderFile(f) || lockedForEveryone(f)) : []);
  const folderFileReason = `every folder in a Metatrash space keeps its AGENTS.md and ${SETTINGS_FILE} (they can be rewritten, and go when the folder is deleted)`;
  const everyoneReason = `is read-only for everyone in this space: a readOnly entry in its folder's ${SETTINGS_FILE} locks it. Lift the lock there to change it`;
  /** Why `relative` (a file, or a folder and everything in it) can't be renamed, moved or deleted, or null. */
  function lockedWhy(relative: string, isFolder: boolean): string | null {
    if (!openedSpace) return null;
    if (!isFolder) {
      if (lockedForEveryone(relative)) return `${relative} ${everyoneReason}.`;
      if (isSpaceFolderFile(relative)) return `${relative}: ${folderFileReason}.`;
      return null;
    }
    const inside = folderFiles.find(f => f.startsWith(relative + '/') && lockedForEveryone(f));
    return inside ? `${relative} holds ${inside}, which ${everyoneReason}.` : null;
  }
  const trashName = /Windows/i.test(navigator.userAgent) ? 'Recycle Bin' : 'Trash';

  /**
   * Files dropped on the website while reading (small bugs item 23a): the browser no longer opens them
   * and loses the page. In a space the person can change, asks to switch on Editing and upload them to
   * `folder`; in a read-only space, says so.
   */
  async function dropWhileReading(folder: string, files: UploadItem[], inPrivate = false) {
    if (!files.length) return;
    if (!inPrivate && openedSpace?.access === 'read only') { await refuseReadOnly(); return; }
    const what = files.length === 1 ? asDropped(files[0]).path : `${files.length} files`;
    const where = folder ? `${folder}/` : `the top of ${inPrivate ? 'your Private space' : (openSpaceName ?? 'this space')}`;
    const choice = await message(`You're reading, so nothing has been uploaded. Switch on Editing and upload ${what} to ${where}?`, {
      title: 'Slate Viewer', kind: 'info', buttons: { ok: 'Edit and Upload', cancel: 'Cancel' },
    });
    if (choice !== 'Edit and Upload') return;
    setEditing(true);
    await (inPrivate ? privateUpload(folder, files) : uploadFiles(folder, files));
  }

  /** On the website the whole page takes dropped files, so the browser never opens one in place of
   *  Collumii (23a). Drops the Files lists or the editor take (they prevent the default) are theirs. */
  function onWindowDragOver(event: DragEvent) {
    if (!web || event.defaultPrevented || !event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = root ? 'copy' : 'none';
  }

  async function onWindowDrop(event: DragEvent) {
    if (!web || event.defaultPrevented || !event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    const reading = readDrop(event.dataTransfer);
    const files = await reading;
    if (!root || !files.length) return;
    // To the open page's folder, else the top of the space.
    const folder = currentRelative?.includes('/') ? currentRelative.slice(0, currentRelative.lastIndexOf('/')) : '';
    if (!canManageFiles) { await dropWhileReading(folder, files); return; }
    const what = files.length === 1 ? files[0].path : `${files.length} files`;
    const choice = await message(`Upload ${what} to ${folder ? `${folder}/` : `the top of ${openSpaceName ?? 'this space'}`}?`, {
      title: 'Slate Viewer', kind: 'info', buttons: { ok: 'Upload', cancel: 'Cancel' },
    });
    if (choice === 'Upload') await uploadFiles(folder, files);
  }

  /** A big dropped folder: one question before hundreds of uploads start (item 25). */
  async function confirmManyUploads(count: number): Promise<boolean> {
    if (count <= 200) return true;
    const choice = await message(`Upload ${count} files? Big folders take a while; you can keep working while they go.`, {
      title: 'Slate Viewer', kind: 'info', buttons: { ok: 'Upload', cancel: 'Cancel' },
    });
    return choice === 'Upload';
  }

  async function refuseReadOnly() {
    await message(`${openedSpace?.space ?? 'This'} is a read-only space, so its files can't be changed here.`, { title: 'Slate Viewer', kind: 'info' });
  }

  /** The open folder is (inside) a Metatrash space, so names follow the space rules. */
  const rootInSpace = () => root !== null && spaceRelative(joinPath(root, 'x.md')) !== null;

  /** True when `file` is `target` or inside it (full paths, any slashes, any capitals). */
  function within(file: string, target: string): boolean {
    const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    return norm(file) === norm(target) || norm(file).startsWith(norm(target) + '/');
  }

  /** Why `relative` (a file, or a folder's files once moved there) can't go in the space, or null. */
  function spaceProblem(relative: string, isFolder: boolean, from: string | null): string | null {
    if (!rootInSpace()) return null;
    const own = spacePathProblem(isFolder ? `${relative}/x.md` : relative);
    if (own || !isFolder || from === null) return own;
    const prefix = from.toLowerCase() + '/';
    for (const file of folderFiles) {
      if (!file.toLowerCase().startsWith(prefix)) continue;
      const problem = spacePathProblem(relative + file.slice(from.length));
      if (problem) return `${file}: ${problem}`;
    }
    return null;
  }

  /** Stops watching the open document while its folder is renamed or deleted (Windows refuses otherwise). */
  async function releaseDocument(target: string): Promise<boolean> {
    if (!path || !within(path, target)) return false;
    await backend.files.watchDocument(null).catch(() => {});
    return true;
  }

  /** Creates a folder from the Files section's name box; returns it (relative) or null. */
  async function createFolder(typed: string, relativeFolder: string): Promise<string | null> {
    if (!root) return null;
    if (!canManageFiles) { await refuseReadOnly(); return null; }
    const folderName = typed;
    const rel = relativeFolder ? `${relativeFolder}/${folderName}` : folderName;
    const problem = spaceProblem(rel, true, null);
    if (problem) {
      await message(`${problem}\n\nMetatrash wouldn't sync notes in it.`, { title: 'Slate Viewer', kind: 'warning' });
      return null;
    }
    try {
      await backend.files.createFolder(relativeFolder ? joinPath(root, relativeFolder) : root, folderName);
    } catch (error) {
      await showError(error);
      return null;
    }
    // Shown now; the listing behind it can take seconds in a big space (0.51.0).
    showMade(rel, 'folder');
    tourRunner.event('folder-created');
    return rel;
  }

  /**
   * Renames a file or folder in place. A file keeps its extension unless the new name gives one
   * (any type, or a name starting with a dot, 0.44.1); the requested spelling and case are
   * preserved. Returns the new relative path, or null.
   */
  async function renameEntry(relative: string, isFolder: boolean, typed: string): Promise<string | null> {
    let newName = typed;
    if (!isFolder) {
      const hasExtension = hasOwnExtension(newName);
      const stem = hasExtension ? newName.replace(/\.[^.]+$/, '') : newName;
      const extension = hasExtension ? newName.slice(stem.length) : (/\.[^./]+$/.exec(basename(relative))?.[0] ?? '.md');
      newName = stem + extension;
    }
    if (newName === basename(relative)) return relative;
    const parent = relative.slice(0, Math.max(0, relative.lastIndexOf('/')));
    return relocate(relative, isFolder, parent ? `${parent}/${newName}` : newName);
  }

  /** Drag and drop in Files: moves a file or folder into `toFolder` ("" for the root). */
  async function moveEntry(relative: string, isFolder: boolean, toFolder: string): Promise<string | null> {
    const name = basename(relative);
    return relocate(relative, isFolder, toFolder ? `${toFolder}/${name}` : name);
  }

  /** While a rename or move looks for links to what it moves: what, and how to stop waiting. */
  let linkCheck = $state<{ what: string; cancel: () => void } | null>(null);

  /** Renames and moves the server is still making: from -> to, relative to the root (0.96.0). */
  const movesUnderWay = new Map<string, string>();

  /** Where a path is once the moves under way land: a folder's settings can still name the old place. */
  function afterMoves(relative: string): string {
    for (const [from, to] of movesUnderWay) {
      if (relative === from) return to;
      if (relative.startsWith(from + '/')) return to + relative.slice(from.length);
    }
    return relative;
  }

  /** The Files list shows a rename or move at once, before the listing behind it comes back (0.68.1). */
  function showMoved(relative: string, target: string) {
    movesStamp += 1;
    const moved = (f: string) => (f === relative || f.startsWith(relative + '/') ? target + f.slice(relative.length) : f);
    folderFiles = folderFiles.map(moved);
    emptyFolders = emptyFolders.map(moved);
  }

  /**
   * Before a rename or move on the website: when other pages link to it, asks whether to update their links
   * (small bugs item 17c, Metatrash 0.116.0). true = update (also when nothing else links there: the moved
   * file's own links are kept right), false = move only (or a server without the links index), null = cancelled.
   */
  async function askUpdateLinks(from: string, relative: string, isFolder: boolean): Promise<boolean | null> {
    const lookup = backend.files.linkedFrom?.(from).catch(() => null);
    if (!lookup) return false;
    const what = isFolder ? `files in ${relative}/` : relative;
    // The first look in a big space can take a while: say so at once, with a way out (0.68.1).
    let stop: (value: 'cancelled') => void = () => {};
    const cancelled = new Promise<'cancelled'>(resolve => (stop = resolve));
    const showing = setTimeout(() => (linkCheck = { what, cancel: () => stop('cancelled') }), 200);
    const linking = await Promise.race([lookup, cancelled]);
    clearTimeout(showing);
    linkCheck = null;
    if (linking === 'cancelled') return null;
    if (!linking) return false;
    // Nothing else links here: only the moved file's own links are kept right, without asking.
    if (!linking.length) return true;
    const shown = linking.slice(0, 5).join('\n');
    const more = linking.length > 5 ? `\nand ${linking.length - 5} more` : '';
    const choice = await message(
      `${linking.length === 1 ? '1 page links' : `${linking.length} pages link`} to ${what}:\n\n${shown}${more}\n\nUpdate those links so they keep working after the move? Links in the moved ${isFolder ? 'files' : 'file'} are updated too. Earlier versions stay in history.`,
      { title: 'Slate Viewer', kind: 'info', buttons: { yes: 'Update Links', no: 'Move Only', cancel: 'Cancel' } },
    );
    if (choice === 'Update Links') return true;
    return choice === 'Move Only' ? false : null;
  }

  /**
   * Renames or moves `relative` to `target` (both relative to the root). The open document follows
   * along, unsaved changes and all; saving afterwards writes to its new place. mtsync sees a file
   * that moved with the same content as a move, so it keeps its history in the space.
   */
  async function relocate(relative: string, isFolder: boolean, target: string): Promise<string | null> {
    if (!root) return null;
    if (!canManageFiles) { await refuseReadOnly(); return null; }
    const lockedNote = lockedWhy(relative, isFolder);
    if (lockedNote) {
      await message(`Can't rename or move it. ${lockedNote}`, { title: 'Slate Viewer', kind: 'info' });
      return null;
    }
    const problem = spaceProblem(target, isFolder, relative);
    if (problem) {
      await message(`${problem}\n\nMetatrash wouldn't sync it there.`, { title: 'Slate Viewer', kind: 'warning' });
      return null;
    }
    const from = joinPath(root, relative);
    const to = joinPath(root, target);
    const updateLinks = await askUpdateLinks(from, relative, isFolder);
    if (updateLinks === null) return null;
    // With autosave on, the open note has typing not saved yet (0.96.1): save it first, as Ctrl+S does, then move it. Moved
    // with the typing still on its way, the server's autosave wrote it back at the old place a few seconds
    // later, so Files showed it in one folder, then the other, then the first again ("file or revision not
    // found" in between) until it settled.
    if (autosave && path && within(path, from) && (dirty || (liveStatus && (liveStatus.pending || liveStatus.state !== 'saved')))) {
      if (!(await saveNow())) return null;
    }
    const released = await releaseDocument(from);
    // The new name shows while the server moves it (0.68.1), and goes back if the move fails. Pins follow
    // at once too, and a folder's templates are looked for at the new place meanwhile (0.96.0): both
    // waited for the server, which on a big space took seconds after Files already showed the move.
    showMoved(relative, target);
    const pinsBefore = pins;
    if (pins.length) savePins(movePinned(pins, relative, target));
    movesUnderWay.set(relative, target);
    try {
      await backend.files.rename(from, to, updateLinks);
    } catch (error) {
      showMoved(target, relative);
      if (root && pins !== pinsBefore) savePins(movePinned(pins, target, relative));
      if (released && path) watch(path);
      movesUnderWay.delete(relative);
      void refreshFolder();
      await showError(error);
      return null;
    } finally {
      movesUnderWay.delete(relative);
      movesStamp += 1;
    }
    const moved = (file: string) => (within(file, from) ? to + file.slice(from.length) : file);
    history = history.map(moved);
    forward = forward.map(moved);
    for (const entry of recentFileList.list()) {
      if (within(entry.path, from)) { recentFileList.forget(entry.path); recentFileList.remember(moved(entry.path)); }
    }
    recent = recentFileList.list();
    if (released && path) {
      path = moved(path);
      watch(path);
      recentFileList.remember(path);
      recent = recentFileList.list();
      rememberSession();
      rememberPlace();
    }
    await refreshFolder();
    return target;
  }

  /** Stores files dropped on the Files list or picked with Upload Files in `folder` (relative, "" for the root).
   *  A name already there gets " (2)", " (3)"… so nothing is replaced. In a space, a converted upload
   *  later becomes name.md with the original in assets/ (Metatrash 0.95.8). Each file shows as a row
   *  in Files from the start (waiting, uploading with its percentage, storing), and a failed one stays
   *  there in red until it is clicked (0.30.0). */
  async function uploadFiles(folder: string, items: UploadItem[]) {
    if (!root) return;
    if (!canManageFiles) { await refuseReadOnly(); return; }
    if (!(await confirmManyUploads(items.length))) return;
    const space = root;
    const taken = new Set([...folderFiles, ...uploads.map(u => u.path)].map(f => f.toLowerCase()));
    const queue: { file: File; relative: string }[] = [];
    const rows: UploadRow[] = [];
    for (const { file, path: dropped } of items.map(asDropped)) {
      // A file from a dropped folder keeps its sub-path (item 25): folder/photos/a.jpg.
      const slash = dropped.lastIndexOf('/');
      const at = [folder, dropped.slice(0, Math.max(0, slash))].filter(Boolean).join('/');
      const name = dropped.slice(slash + 1);
      const dot = name.lastIndexOf('.');
      const stem = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot) : '';
      let relative = at ? `${at}/${name}` : name;
      for (let n = 2; taken.has(relative.toLowerCase()) && n < 1000; n++) {
        relative = `${at ? `${at}/` : ''}${stem} (${n})${ext}`;
      }
      taken.add(relative.toLowerCase());
      const problem = storageNameProblem(name) ?? (rootInSpace() ? storagePathProblem(relative) : null);
      if (problem) {
        rows.push({ path: relative, state: 'failed', sent: 0, total: file.size, error: problem });
        continue;
      }
      rows.push({ path: relative, state: 'waiting', sent: 0, total: file.size });
      queue.push({ file, relative });
    }
    uploads = [...uploads, ...rows];
    const update = (relative: string, change: Partial<UploadRow>) => {
      uploads = uploads.map(u => (u.path === relative ? { ...u, ...change } : u));
    };
    for (const { file, relative } of queue) {
      if (root !== space) break;
      update(relative, { state: 'uploading' });
      try {
        await backend.files.upload(joinPath(space, relative), file, (sent, total) => {
          update(relative, { sent, total, state: sent >= total ? 'storing' : 'uploading' });
        });
        // Keep the row until the listing has the file, so it never blinks out.
        await refreshFolder();
        uploadedHere.add(relative);
        if (doclingName(relative) && doclingState === 'ready') {
          // The space queued its conversion before it answered: show it converting from now until
          // the activity lists it, so there is no gap between the upload and the conversion (0.57.0).
          update(relative, { state: 'handing', until: Date.now() + 20_000 });
        } else {
          uploads = uploads.filter(u => u.path !== relative);
        }
        kickActivity();
      } catch (error) {
        update(relative, { state: 'failed', error: error instanceof Error ? error.message : String(error) });
      }
    }
    if (root !== space) uploads = [];
  }

  /** A failed upload's row was clicked: say why, then take the row away. */
  async function dismissUpload(relative: string) {
    const row = uploads.find(u => u.path === relative);
    uploads = uploads.filter(u => u.path !== relative);
    if (row?.state === 'failed') await showError(`Couldn't upload ${basename(relative)}.\n\n${row.error ?? ''}`);
  }

  // ---- Activity: uploads, conversions, agent jobs and who else is here (Metatrash 0.95.9) ----

  /** This page's uploads (waiting, going, failed), shown as rows in Files until the space lists them. */
  let uploads = $state<UploadRow[]>([]);
  /** What the space says is happening; empty where the backend can't say (the desktop for now). */
  let activity = $state<ActivityItem[]>([]);
  /** Files Convert to Markdown is converting afresh, shown converting until the activity lists them. */
  let convertingHere = $state<string[]>([]);
  const shownActivity = $derived([
    ...uploads.map(uploadItem),
    ...convertingHere.filter(p => !activity.some(i => i.kind === 'conversion' && i.path === p))
      .map(p => ({ kind: 'conversion' as const, path: p, state: 'handing', message: 'Converting to Markdown with Docling.' })),
    ...activity,
  ]);
  /** The server's word on Docling from the last activity answer ('ready', 'unreachable' or ''). */
  let doclingState = '';
  /** Files this page uploaded or asked to convert, and the failures already told (0.57.0): a
   *  conversion that fails for one of them gets a pop-up once, not only the small chip. */
  const uploadedHere = new Set<string>();
  const failureTold = new Set<string>();
  let kickActivity: () => void = () => {};

  // Asks every 3 s while something is under way, else every 15 s (presence), only while the page
  // is visible. When work finishes the listing is refreshed at once, so the new name.md appears
  // without waiting for the next poll.
  /** Whether a space is open, apart from its sync state, so the poll below doesn't restart each
   *  time the state is read again (0.57.0). */
  const spaceIsOpen = $derived(openedSpace !== null);
  $effect(() => {
    const dir = root;
    if (!dir || !spaceIsOpen) { activity = []; return; }
    let stopped = false, busy = false, again = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = new Set<string>();
    const run = async () => {
      if (stopped) return;
      if (busy) { again = true; return; }
      busy = true;
      clearTimeout(timer);
      // Idle, ask every 45 seconds: often enough to stay listed as here (the server forgets
      // someone after a minute), and a change to the space asks at once (0.56.1; it was 15).
      let delay = 45000;
      try {
        if (document.visibilityState === 'visible') {
          const out = await backend.sync.activity(dir, untrack(() => currentRelative) ?? '');
          if (stopped) return;
          if (out === null) { activity = []; stopped = true; return; }
          activity = out.items;
          doclingState = out.docling ?? '';
          if (wantFailures) void revealFailures();
          // A handed-over upload gives way to its conversion's own item, or goes after a while.
          if (uploads.some(u => u.state === 'handing')) {
            const at = Date.now();
            uploads = uploads.filter(u => u.state !== 'handing'
              || (at < (u.until ?? 0) && !out.items.some(i => i.kind === 'conversion' && i.path === u.path)));
          }
          for (const item of out.items) {
            if (item.kind !== 'conversion' || item.state !== 'failed' || !item.path || !uploadedHere.has(item.path)) continue;
            const told = `${item.path}@${item.since ?? ''}`;
            if (failureTold.has(told)) continue;
            failureTold.add(told);
            void message(conversionFailure(basename(item.path), item.reason, item.message), { title: 'Slate Viewer', kind: 'warning' });
          }
          const now = new Set(out.items.filter(isRunning).map(i => `${i.kind}:${i.path ?? ''}:${i.action ?? ''}`));
          if ([...running].some(key => !now.has(key))) void refreshFolder();
          running = now;
          if (now.size || untrack(() => uploads.length)) delay = 3000;
        }
      } catch {
        delay = 30000;
      } finally {
        busy = false;
      }
      if (stopped) return;
      if (again) { again = false; void run(); return; }
      timer = setTimeout(() => void run(), delay);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void run(); };
    document.addEventListener('visibilitychange', onVisible);
    kickActivity = () => void run();
    void run();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      kickActivity = () => {};
    };
  });

  // Say which file is open, so others see it.
  $effect(() => {
    void currentRelative;
    untrack(() => kickActivity());
  });

  /** Copies a note beside itself ("plan copy.md", or "plan-copy.md" in a space). */
  async function duplicateEntry(relative: string) {
    if (!root) return;
    if (!canManageFiles) { await refuseReadOnly(); return; }
    try {
      await backend.files.duplicate(joinPath(root, relative), rootInSpace());
    } catch (error) {
      await showError(error);
      return;
    }
    await refreshFolder();
  }

  /** Deletes a file or folder (and everything in it) to the Recycle Bin, after asking. */
  /**
   * The website: the deleteLock settings that could stop deleting `relative`, read from the
   * folders around it and, for a folder, the folders in it (the first 40).
   */
  async function deleteLocksHere(relative: string, isFolder: boolean, base: string | null = root,
    files: string[] = folderFiles, empty: string[] = emptyFolders): Promise<FolderDescription[]> {
    if (!base) return [];
    const own = isFolder ? relative + '/' : relative;
    const folders = new Set<string>(['']);
    for (let i = own.indexOf('/'); i >= 0; i = own.indexOf('/', i + 1)) folders.add(own.slice(0, i + 1));
    if (isFolder) {
      const inside = new Set<string>();
      for (const f of [...files, ...empty.map(e => e + '/')]) {
        if (!f.toLowerCase().startsWith(own.toLowerCase())) continue;
        for (let i = f.indexOf('/', own.length); i >= 0 && inside.size < 40; i = f.indexOf('/', i + 1)) inside.add(f.slice(0, i + 1));
      }
      for (const f of inside) folders.add(f);
    }
    const found = await Promise.all([...folders].map(async folder => {
      try {
        const doc = await backend.files.read(joinPath(base, folder + SETTINGS_FILE));
        const lock = (JSON.parse(doc.text) as { deleteLock?: unknown }).deleteLock;
        return lock === 'folder' || lock === 'all' ? ({ folder, deleteLock: lock } as unknown as FolderDescription) : null;
      } catch {
        return null;
      }
    }));
    return found.filter((d): d is FolderDescription => d !== null);
  }

  async function deleteEntry(relative: string, isFolder: boolean, ask = true) {
    if (!root) return;
    if (!canManageFiles) { await refuseReadOnly(); return; }
    const lockedNote = lockedWhy(relative, isFolder);
    if (lockedNote) {
      await message(`Can't delete it. ${lockedNote}`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    // Protected from deleting in a folder's properties (Metatrash 0.108.0), said before asking
    // (0.55.0). The website's file list doesn't carry these settings, so it reads the folders'
    // settings files; the server still refuses anything this misses.
    const lockedFolder = web ? deleteLockOf(await deleteLocksHere(relative, isFolder), relative, isFolder)
      : openedSpace ? deleteLockOf(descriptions, relative, isFolder) : null;
    if (lockedFolder !== null) {
      const where = lockedFolder === '' ? 'The top folder of this space' : `The folder ${lockedFolder.replace(/\/$/, '')}`;
      await message(`Can't delete it. ${where} is protected from deleting. To delete it, turn that off in the folder's properties (Security) first.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    const target = joinPath(root, relative);
    const count = isFolder ? folderFiles.filter(f => f.toLowerCase().startsWith(relative.toLowerCase() + '/')).length : 0;
    const openInside = path !== null && within(path, target);
    const lines = [
      isFolder
        ? `Delete the folder ${basename(relative)} and everything in it${count ? ` (${count} file${count === 1 ? '' : 's'})` : ''}?`
        : `Delete ${basename(relative)}?`,
      // The website has no Recycle Bin (0.53.0): a delete there is a change to the space, and only
      // the space's history keeps the earlier versions.
      web
        ? `It is deleted from the space. Earlier versions stay in the space's history${backend.sync.deleted ? ': Show Deleted Files (right-click Files, or Ctrl+Shift+P) puts it back' : ''}.`
        : `It goes to the ${trashName}, so you can get it back from there.${rootInSpace() ? ' It is deleted from the space too.' : ''}`,
    ];
    if (openInside && dirty) lines.push(`${name} has unsaved changes, which will be lost.`);
    const choice = !ask ? 'Delete' : await message(lines.join('\n\n'), {
      title: 'Slate Viewer',
      kind: 'warning',
      buttons: { ok: 'Delete', cancel: 'Cancel' },
    });
    if (choice !== 'Delete') return;
    const released = await releaseDocument(target);
    try {
      await backend.files.trash(target);
    } catch (error) {
      if (released && path) watch(path);
      await showError(error);
      return;
    }
    history = history.filter(file => !within(file, target));
    forward = forward.filter(file => !within(file, target));
    for (const entry of recentFileList.list()) if (within(entry.path, target)) recentFileList.forget(entry.path);
    if (root && pins.length) {
      const gone = relativeIn(root, target);
      if (gone !== null) savePins(dropPinned(pins, gone));
    }
    recent = recentFileList.list();
    if (released) await leaveDeletedDocument();
    await refreshFolder();
    if (showDeleted) void loadDeleted();
  }

  /** Deletes several chosen files and folders (0.94.0): asks once, then each in turn. */
  async function deleteMany(items: { path: string; folder: boolean }[]) {
    if (!root || !items.length) return;
    if (!canManageFiles) { await refuseReadOnly(); return; }
    // Anything inside a chosen folder goes with it.
    const top = items.filter(i => !items.some(o => o.folder && o !== i && i.path.startsWith(o.path + '/')));
    if (top.length === 1) { await deleteEntry(top[0].path, top[0].folder); return; }
    const folders = top.filter(i => i.folder).length;
    const listed = top.slice(0, 8).map(i => `  ${i.path}${i.folder ? '/' : ''}`).join('\n') + (top.length > 8 ? `\n  and ${top.length - 8} more` : '');
    const choice = await message([
      `Delete these ${top.length} items${folders ? ` (${folders} folder${folders === 1 ? '' : 's'} with everything in ${folders === 1 ? 'it' : 'them'})` : ''}?\n\n${listed}`,
      web ? "They are deleted from the space. Earlier versions stay in the space's history." : `They go to the ${trashName}, so you can get them back from there.`,
    ].join('\n\n'), { title: 'Slate Viewer', kind: 'warning', buttons: { ok: 'Delete', cancel: 'Cancel' } });
    if (choice !== 'Delete') return;
    for (const i of top) await deleteEntry(i.path, i.folder, false);
  }

  /** The folders of the open folder or space (relative, ending in /), for a pick list. */
  function folderChoices(): string[] {
    return [...new Set([...emptyFolders.map(f => f.replace(/\/?$/, '/')), ...folderFiles.filter(f => f.includes('/')).map(f => f.slice(0, f.lastIndexOf('/') + 1))])]
      .filter(f => !f.split('/').some(part => part.startsWith('.')))
      .sort();
  }

  /** Moves several chosen files and folders (0.94.0): asks where, then moves each. */
  async function moveMany(items: { path: string; folder: boolean }[]) {
    if (!root || !items.length) return;
    if (!canManageFiles) { await refuseReadOnly(); return; }
    const top = items.filter(i => !items.some(o => o.folder && o !== i && i.path.startsWith(o.path + '/')));
    const into = (f: string) => top.some(i => i.folder && (f === i.path + '/' || f.startsWith(i.path + '/')));
    const go = async (folder: string) => {
      for (const i of top) {
        const parent = i.path.includes('/') ? i.path.slice(0, i.path.lastIndexOf('/')) : '';
        if (parent === folder) continue;
        await moveEntry(i.path, i.folder, folder);
      }
    };
    palette = {
      kind: 'pick', label: 'Move to a folder', placeholder: `Folder to move ${top.length} item${top.length === 1 ? '' : 's'} to…`, empty: 'No folders',
      commands: [
        { id: 'move-many/', title: 'The top of the space', group: '', enabled: true, run: () => void go('') },
        ...folderChoices().filter(f => !into(f)).map(f => ({ id: `move-many/${f}`, title: f, group: '', enabled: true, run: () => void go(f.replace(/\/$/, '')) })),
      ],
    };
  }

  /** After the open document was deleted: back to the note before it, or an empty page. */
  async function leaveDeletedDocument() {
    if (!editor) return;
    dirty = false; // the user agreed to lose any changes
    const previous = history.at(-1);
    if (previous) {
      history = history.slice(0, -1);
      await loadHere(previous, { pushHistory: false, quiet: true });
      if (path === previous) return;
    }
    path = null;
    void editor?.setPlainText(false);
    format = { ...NEW_FILE_FORMAT };
    diskText = null;
    missingOnDisk = false;
    watch(null);
    await editor.setMarkdown('');
    baseline = editor.getMarkdown();
    dirty = false;
    checkForm();
    rememberSession();
  }

  /**
   * Searches the open space and, on the website, the Private space beside it (0.55.0): the two
   * lists mixed, file by file, the Private space's marked with a padlock.
   */
  async function searchFolder(query: string, rank: boolean) {
    const at = privateRoot;
    if (!web || !at || inPrivateSpace) return backend.files.search(root!, query, showHidden, rank);
    const [open, mine] = await Promise.all([
      backend.files.search(root!, query, showHidden, rank),
      backend.files.search(at, query, showHidden, rank).catch(() => ({ matches: [], truncated: false })),
    ]);
    const byFile = (matches: SearchMatch[], inPrivate: boolean) => {
      const files: SearchMatch[][] = [];
      for (const m of matches) {
        const last = files.at(-1);
        const match = inPrivate ? { ...m, inPrivate } : m;
        if (last && last[0].path === m.path) last.push(match);
        else files.push([match]);
      }
      return files;
    };
    const a = byFile(open.matches, false), b = byFile(mine.matches, true);
    const matches: SearchMatch[] = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) matches.push(...(a[i] ?? []), ...(b[i] ?? []));
    return { matches, truncated: open.truncated || mine.truncated };
  }

  function openSearchResult(relative: string, options: OpenOptions, inPrivate: boolean) {
    // A result in the file already open changes no address, which is what closes the drawer
    // otherwise: close it here, so the line shows.
    if (narrow && !options.newWindow) drawer = null;
    void openFromFolder(relative, options, inPrivate ? privateRoot : root);
  }

  async function showSearch() {
    revealSection('search');
    await tick();
    await searchSection?.focus();
  }

  // ---- Sidebar sections --------------------------------------------------------

  function setSection(id: SectionId, on: boolean) {
    if (on) tourRunner.event(`panel-opened ${id}`);
    if (sections[id] === on) return;
    sections = { ...sections, [id]: on };
    // Only this section's change is saved, so another window's changes to the others are kept.
    setSectionsPref({ ...sectionsPref(), [id]: on });
    // Slate keeps its own idea of whether the outline is showing (Ctrl+Shift+O inside the editor).
    if (id === 'outline' && editor && editor.isOutlineOpen() !== on) editor.setOutlineOpen(on);
  }

  /**
   * Shows a section for something about to happen in it, whatever the layout. In a narrow window
   * the sections are a drawer, and only an open drawer's section is there at all: a #tag, Find in
   * Folder or Ctrl+Shift+F used to search out of sight, and New File to ask for a name out of sight.
   */
  function revealSection(id: SectionId) {
    if (!narrow) { setSection(id, true); return; }
    if (drawer !== id) tourRunner.event(`panel-opened ${id}`);
    drawer = id;
  }

  function toggleSection(id: SectionId) {
    if (narrow && drawer !== id) tourRunner.event(`panel-opened ${id}`);
    if (narrow) drawer = drawer === id ? null : id;
    // On but folded away (a document without headings): show it, rather than turn it off.
    else if (id === 'outline' && sections.outline && !navShown) navAnyway = true;
    else setSection(id, !sections[id]);
    // Opening Search (its button or the View menu) puts the cursor in its box (0.65.0).
    if (id === 'search' && (narrow ? drawer === id : sections[id])) void tick().then(() => searchSection?.focus());
  }

  // A file opened from the drawer (or a link) closes it, to show the file.
  $effect(() => {
    void path;
    if (untrack(() => narrow)) drawer = null;
    navAnyway = false;
  });

  $effect(() => {
    if (!web) return;
    showAddress(path);
    // The entry names its document (a rename or a new file changes it in place).
    const state = untrack(navState);
    if (path && state.mtDoc !== path) window.history.replaceState({ ...state, mtDoc: path }, '');
  });

  // ---- The browser's Back and Forward (the website, 0.75.0) ------------------------
  //
  // Each document opened is an entry in the browser's history, so the browser's Back and Forward,
  // a phone's back gesture and the app's own Back and Forward buttons all step through them. A
  // panel over the document (Folder Properties, a picture, a PDF, the phone's Files drawer) is an
  // entry too, so Back closes it rather than leaving the page; Settings' pages are #settings/…
  // entries, which Close goes back past. Entries carry mtIndex (the document's place in the
  // sequence), mtDoc (its path), mtOverlay (the panel) and mtSettings (how deep into Settings).

  interface NavState { mtIndex?: number; mtDoc?: string; mtOverlay?: string; mtSettings?: number; [key: string]: unknown }

  /** The current entry's place among the documents this page opened. */
  let navIndex = 0;
  /** The panel whose entry is on top of the browser's history (not state: the effects below must not re-run on it). */
  let overlayEntry: string | null = null;
  /** The app took a panel's entry off itself: the popstate that follows changes nothing. */
  let closingOverlay = false;
  /** Settings pages opened in this visit, each an entry: Close goes back this many. */
  let settingsDepth = 0;
  /** Close went back past Settings' entries: Forward onto one of them doesn't reopen it (0.77.0). */
  let settingsClosed = false;

  function navState(): NavState {
    const state = window.history.state;
    return state && typeof state === 'object' ? state as NavState : {};
  }

  /** A new entry for a document opened here (replacing the entry of a panel it was picked in). */
  function pushDocumentEntry(target: string, replacePanel: boolean) {
    const address = addressOf(target);
    if (!address) return;
    navIndex += 1;
    settingsClosed = false;
    const state: NavState = { mtIndex: navIndex, mtDoc: target };
    if (replacePanel) window.history.replaceState(state, '', address);
    else window.history.pushState(state, '', address);
  }

  /** The panel open over the document, which has an entry of its own, or null. */
  const overlay = $derived(!web ? null
    : propertiesFor !== null ? 'properties'
    : picture ? 'picture'
    : pdf ? 'pdf'
    : narrow && drawer ? 'drawer'
    : null);

  $effect(() => {
    const open = overlay;
    untrack(() => {
      if (open && !overlayEntry) {
        overlayEntry = open;
        window.history.pushState({ ...navState(), mtOverlay: open }, '', location.href);
      } else if (open && overlayEntry !== open) {
        overlayEntry = open;
        window.history.replaceState({ ...navState(), mtOverlay: open }, '', location.href);
      } else if (!open && overlayEntry) {
        dropOverlayEntry();
      }
    });
  });

  /** Takes the panel's entry for a document about to open (true when there was one). */
  function takeOverlayEntry(): boolean {
    if (!web || !overlayEntry) return false;
    overlayEntry = null;
    return true;
  }

  /** Goes back past the panel's entry, which the app closed itself. */
  function dropOverlayEntry() {
    overlayEntry = null;
    if (!navState().mtOverlay) return;
    closingOverlay = true;
    window.history.back();
  }

  /** Back or Forward in the browser (or the app's buttons, which use it). */
  async function onPopState(event: PopStateEvent) {
    if (closingOverlay) { closingOverlay = false; return; }
    if (overlayEntry) {
      // Back with a panel open closes it.
      overlayEntry = null;
      propertiesFor = null;
      picture = null;
      pdf = null;
      drawer = null;
    }
    const state: NavState = event.state && typeof event.state === 'object' ? event.state : {};
    // An entry the page didn't make: a #heading or #settings link (hashchange sees to those).
    if (typeof state.mtIndex !== 'number') return;
    // Back or Forward to another document leaves a guided tour: its bubble folds away (0.78.0).
    // Not when the tour itself closed Settings, which goes back past its pages (0.107.0).
    if (tourClosingSettings) tourClosingSettings = false;
    else tourRunner.navigatedAway();
    const steps = state.mtIndex - navIndex;
    navIndex = state.mtIndex;
    settingsDepth = typeof state.mtSettings === 'number' ? state.mtSettings : 0;
    const target = typeof state.mtDoc === 'string' ? state.mtDoc : pathAtAddress();
    if (!target || target === path) return;
    if (!(await confirmDiscard(true))) {
      // Staying on this document: its entry goes back on top.
      navIndex += 1;
      window.history.pushState({ mtIndex: navIndex, mtDoc: path }, '', (path && addressOf(path)) || location.href);
      return;
    }
    stepHistory(steps);
    // A page that existed only in a guided tour that has ended (0.83.0): the space's home page instead
    // of "File or revision not found", and this entry of the browser's history names it.
    const tourRel = root ? relativeIn(root, target) : null;
    if (web && root && wasTourPage(location.pathname, tourRel)) {
      const notes = folderFiles.filter(f => !isHiddenFile(f) && isMarkdownName(f));
      const home = homeNote(notes, await homeSetting(root));
      if (home) {
        const homePath = joinPath(root, home);
        await loadHere(homePath, { pushHistory: false });
        window.history.replaceState({ mtIndex: navIndex, mtDoc: homePath }, '', addressOf(homePath) || location.href);
        return;
      }
    }
    await loadHere(target, { pushHistory: false });
  }

  /** Keeps the Back and Forward buttons' lists in step with the browser's move of `steps` documents. */
  function stepHistory(steps: number) {
    const leaving = path ? [path] : [];
    if (steps < 0 && history.length >= -steps) {
      const skipped = history.slice(history.length + steps + 1).reverse();
      history = history.slice(0, history.length + steps);
      forward = [...forward, ...leaving, ...skipped];
    } else if (steps > 0 && forward.length >= steps) {
      const skipped = forward.slice(forward.length - steps + 1).reverse();
      forward = forward.slice(0, forward.length - steps);
      history = [...history, ...leaving, ...skipped];
    } else {
      // History made before a reload: the lists start again from here.
      history = [...history, ...leaving];
      forward = [];
    }
  }

  /** The address's # changed: a Settings page opened in this visit is an entry Close goes back past. */
  function noteSettingsEntry(wasOpen: boolean) {
    if (!web) return;
    if (settings === null) { settingsDepth = 0; return; }
    const state = navState();
    if (typeof state.mtSettings === 'number') { settingsDepth = state.mtSettings; return; }
    settingsClosed = false;
    // Opening Settings is a new entry, so the browser drops the pages that were ahead: Forward
    // goes grey rather than staying clickable and doing nothing (0.82.0).
    if (!wasOpen) forward = [];
    settingsDepth = (wasOpen ? settingsDepth : 0) + 1;
    window.history.replaceState({ mtIndex: navIndex, mtDoc: path ?? undefined, mtSettings: settingsDepth }, '');
  }

  function toggleActivityLabels() {
    activityLabels = !activityLabels;
    setActivityLabelsPref(activityLabels);
  }

  /** Pinning moves Document Nav out of the sidebar's stack to a column beside the document (left, or right when its icon is on the right bar); unpinning puts it back. */
  function toggleOutlinePinned() {
    outlinePinned = !outlinePinned;
    setOutlinePinnedPref(outlinePinned);
    setSection('outline', true);
    trackActiveHeading();
  }

  /** Document Nav docked on the right sits right of the document when pinned (0.97.1; it stayed on the left). */
  const navOnRight = $derived(!narrow && toolLayout.dock.outline === 'right');

  function startPinnedResize(event: PointerEvent, right = false) {
    const startX = event.clientX;
    const startWidth = pinnedOutlineWidth;
    trackDrag(event,
      e => { pinnedOutlineWidth = Math.min(500, Math.max(140, startWidth + (right ? startX - e.clientX : e.clientX - startX))); },
      () => setPinnedOutlineWidthPref(pinnedOutlineWidth));
  }

  // After a click in Document Nav the clicked heading stays highlighted (even when the document
  // can't scroll far enough to bring it to the top) until the reader scrolls or types.
  let headingPinned = false;

  function revealHeading(heading: SlateOutlineHeading) {
    editor?.revealLine(heading.line);
    activeHeading = heading.id;
    headingPinned = true;
    // On the site the address follows, so it can be copied to send someone to this heading.
    showAnchorAddress(headingSlug(heading.title));
  }

  /** GitHub-style heading anchor, as Metatrash's website makes them. */
  function headingSlug(text: string) {
    return text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
  }

  /** App links (#settings/…, #properties/…, #panel/…, #command/…), which aren't places in the document. */
  const isAppAnchor = (anchor: string) => /^(settings|properties|panel|command|tour|failed-runs)(\/|$)/.test(anchor) || /^page=\d{1,5}$/.test(anchor);

  /**
   * On the site: puts the #anchor shown in the address bar (without a new history entry or a
   * hashchange), so the address copied from it opens this document at the same heading.
   */
  function showAnchorAddress(anchor: string) {
    if (!web) return;
    window.history.replaceState(window.history.state, '', location.pathname + location.search + '#' + encodeURIComponent(anchor));
  }

  /**
   * Goes to a link's #anchor in this document: a heading or a line (`#L12`). A heading can be
   * named by its GitHub-style slug (`#run-it-from-windows-powershell`) or by its text
   * (`#Run it from Windows (PowerShell)`, %20 for spaces in an address).
   */
  /** Counts jumps to a #anchor, so a new document's move to its top doesn't undo one (0.47.2). */
  let anchorJumps = 0;

  function revealAnchor(anchor: string) {
    if (!editor || !anchor) return;
    anchorJumps += 1;
    const line = /^L(\d+)$/i.exec(anchor);
    if (line) {
      editor.revealLine(Math.max(0, Number(line[1]) - 1));
      showAnchorAddress(`L${line[1]}`);
      return;
    }
    // Obsidian's places (0.84.0, Slate 0.33.0): a block (`^id`, from [[note#^id]]) or a heading under
    // a heading (`Heading#Subheading`). Slate finds them; the address keeps the anchor as written.
    if (anchor.startsWith('^') || anchor.includes('#')) {
      if (editor.revealAnchor(`#${anchor}`)) showAnchorAddress(anchor);
      return;
    }
    const wanted = headingSlug(anchor);
    const find = (headings: SlateOutlineHeading[]): SlateOutlineHeading | null => {
      for (const heading of headings) {
        if (heading.id === anchor || headingSlug(heading.title) === wanted) return heading;
        const child = find(heading.children);
        if (child) return child;
      }
      return null;
    };
    const heading = find(editor.getOutline().headings);
    if (!heading) {
      if (editor.revealAnchor(`#${anchor}`)) showAnchorAddress(anchor);
      return;
    }
    revealHeading(heading);
  }

  /** The page address's #anchor (decoded), when it names a place in the document, or ''. */
  function pageAnchor() {
    let anchor = location.hash.slice(1);
    try { anchor = decodeURIComponent(anchor); } catch { /* keep it as written */ }
    return isAppAnchor(anchor) ? '' : anchor;
  }

  /**
   * On the site: an address ending in #heading (or #L12) opens the document at that place,
   * instead of where the reader last left it (0.34.3). Waits a frame so the document is drawn.
   */
  async function revealPageAnchor() {
    // An address ending in #tour/<id> (Try It Live on the home page) starts that guided tour.
    const raw = web ? decodeURIComponent(location.hash.slice(1)) : '';
    if (raw.startsWith('tour/') && openedSpace && root) {
      window.history.replaceState(window.history.state, '', location.pathname + location.search);
      await followAppLink(raw);
      return;
    }
    const anchor = web ? pageAnchor() : '';
    if (!anchor) return;
    await tick();
    await new Promise(resolve => requestAnimationFrame(resolve));
    revealAnchor(anchor);
  }

  /** The address's # changed (a link pasted or typed into the address bar): Settings, or a heading. */
  // ---- Task links (#task/<record>, from workflow emails, slice 6) -------------
  let pendingTask = $state<string | null>(null);
  function readTaskHash() {
    const hash = decodeURIComponent(location.hash.slice(1));
    if (!web || !hash.startsWith('task/')) return;
    pendingTask = hash.slice('task/'.length);
    window.history.replaceState(window.history.state, '', location.pathname + location.search);
  }
  $effect(() => {
    const id = pendingTask;
    if (!id || !privateRoot) return;
    untrack(() => void openTask(id));
  });
  /** Opens a workflow record's task file from the Private space, beside the open space. */
  async function openTask(id: string) {
    pendingTask = null;
    const at = privateRoot;
    if (!at) return;
    try {
      const task = (await fetchTasks()).find(t => t.record === id);
      if (!task) {
        await message("That task isn't in your Private space: it may have finished, or be for another account.", { title: 'Slate Viewer', kind: 'info' });
        return;
      }
      setSection('private', true);
      await openFromFolder(task.path, {}, at);
    } catch (error) {
      await showError(error);
    }
  }

  // ---- #failed-runs (Metatrash 0.153.0): the account menu's failed agent runs line ------------
  // Opens Files with its list of what failed, once the space's activity has answered.
  let wantFailures = false;
  function readFailedRunsHash() {
    if (!web || location.hash !== '#failed-runs') return;
    wantFailures = true;
    window.history.replaceState(window.history.state, '', location.pathname + location.search);
    kickActivity();
  }
  async function revealFailures() {
    wantFailures = false;
    if (narrow) drawer = 'files';
    else setSection('files', true);
    await tick();
    if (!filesSection?.showFailures()) {
      await message('Nothing is failing in this space now: the runs worked since, or someone dismissed them.', { title: 'Slate Viewer', kind: 'info' });
    }
    flash(document.querySelector('[data-section="files"]'));
  }

  /** The desktop app: the space's failed runs on the website, to try again or dismiss (0.112.0). */
  function failedRunsOnWebsite() {
    if (!openedSpace) return;
    void backend.opener.url(`${openedSpace.server}/spaces/${openedSpace.space}/#failed-runs`).catch(showError);
  }

  /** Try Again or Dismiss on failed agent runs, from the list in Files (Metatrash 0.153.0). */
  async function failedRuns(jobs: string[], what: 'retry' | 'dismiss') {
    const space = openedSpace;
    if (!space) return;
    try {
      const out = await actOnFailedRuns(space.space, jobs, what);
      const done = what === 'retry'
        ? (out.retried ? `${out.retried} ${out.retried === 1 ? 'run' : 'runs'} queued to try again. Their results show here and in the folder's runner.md.` : '')
        : '';
      const left = [...new Set(out.left ?? [])];
      if (left.length) await message([done, ...left].filter(Boolean).join('\n\n'), { title: 'Slate Viewer', kind: 'info' });
    } catch (error) {
      await showError(error);
    } finally {
      accountTodoAt = 0;
      void loadAccountTodo();
      kickActivity();
    }
  }

  /** #getting-started opens the getting-started wizard (0.103.0) and leaves the address as it was. */
  function readGettingStartedHash() {
    if (!web || location.hash !== '#getting-started') return;
    gettingStarted = true;
    window.history.replaceState(window.history.state, '', location.pathname + location.search);
  }

  /**
   * An account without a username gets the wizard on every visit until it has one (0.104.0, Dave):
   * Skip for now hides it for this tab only. It needs a username for a space of its own.
   */
  const GETTING_STARTED_SKIPPED = 'metatrash.gettingStarted.skipped';
  /**
   * Off to start the free trial from the wizard's second step (0.107.0, Dave): once it has started
   * the site comes back to Collumii, but not to the page they were on, the Private page beside it,
   * or the wizard. Kept for a day: the next page of the app goes back to where they were, and then
   * opens the wizard again at its space step.
   */
  const AFTER_TRIAL = 'metatrash.gettingStarted.afterTrial';
  let resumeGuide = $state<boolean | null>(null);
  function leavingForTrial(guide: boolean) {
    const beside = privateRoot && besideRelative !== null ? `${privateRoot}/${besideRelative}` : '';
    try { localStorage.setItem(AFTER_TRIAL, JSON.stringify({ guide, place: location.pathname, beside, at: Date.now() })); } catch { /* not brought back */ }
  }
  /** Back from the trial: true while the page moves on to where they were. */
  function backFromTrial(): boolean {
    if (!web) return false;
    let saved: { guide?: unknown; place?: unknown; beside?: unknown; at?: unknown; back?: boolean } | null = null;
    try { saved = JSON.parse(localStorage.getItem(AFTER_TRIAL) ?? 'null'); } catch { saved = null; }
    if (!saved) return false;
    const fresh = typeof saved.at === 'number' && Date.now() - saved.at < 86_400_000;
    const place = typeof saved.place === 'string' && saved.place.startsWith('/') && !saved.place.startsWith('//') ? saved.place : '';
    try {
      if (fresh && place && !saved.back) {
        localStorage.setItem(AFTER_TRIAL, JSON.stringify({ ...saved, back: true }));
        sessionStorage.setItem(BESIDE_KEY, typeof saved.beside === 'string' ? saved.beside : '');
        location.replace(place);
        return true;
      }
      localStorage.removeItem(AFTER_TRIAL);
    } catch { return false; }
    if (!fresh) return false;
    resumeGuide = saved.guide !== false;
    gettingStarted = true;
    return false;
  }

  function offerGettingStarted(signedInNow: boolean, needsName: boolean) {
    if (!web || !signedInNow || !needsName) return;
    try { if (sessionStorage.getItem(GETTING_STARTED_SKIPPED) === '1') return; } catch { /* storage blocked: offer it */ }
    gettingStarted = true;
  }
  function closeGettingStarted() {
    gettingStarted = false;
    if (needsUsername) {
      try { sessionStorage.setItem(GETTING_STARTED_SKIPPED, '1'); } catch { /* storage blocked: offered again on the next page */ }
    }
  }

  /**
   * The wizard is done (0.103.0): writes the getting started guide (a page and its tour) and opens
   * the page; without the guide, opens the new space. One guide, in the Private space (0.106.0,
   * Dave; in the space just made where the site has no Private spaces): a space made in the wizard
   * opens with the guide beside it, as a Private page always is. A guide already there is left as it is.
   */
  async function finishGettingStarted(result: GettingStartedResult) {
    if (!result.guide) {
      if (result.space) location.href = spaceAddress(result.space);
      return;
    }
    // The Private space is made when the account is read after choosing a username; give it a moment.
    let found: PickerSession | null = null;
    for (let tries = 0; tries < 6; tries++) {
      found = await pickerSession().catch(() => null);
      if (privateSpaceOf(found) || result.space && tries >= 2) break;
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    if (found) siteSession = found;
    const own = privateSpaceOf(found);
    const target = own?.space ?? result.space;
    if (!target) throw new Error('Your space isn\'t ready yet. Choose Getting Started in the command palette in a minute to try again.');
    const at = `/spaces/${target}`;
    const files = gettingStartedFiles(brand, {
      privateSpace: !!own,
      spaceName: own?.name ?? found?.spaces.find(s => s.space === target)?.name ?? target,
    });
    for (const [rel, text] of Object.entries(files)) {
      const there = await backend.files.read(joinPath(at, rel)).then(() => true, () => false);
      if (!there) await backend.files.write(joinPath(at, rel), text, false);
    }
    if (own && result.space) {
      // The space they made gets a welcome page of its own (0.107.0, Dave: it was empty).
      const shared = `/spaces/${result.space}`;
      const sharedName = found?.spaces.find(s => s.space === result.space)?.name ?? result.space;
      for (const [rel, text] of Object.entries(spaceWelcomeFiles(brand, sharedName))) {
        const there = await backend.files.read(joinPath(shared, rel)).then(() => true, () => false);
        if (!there) await backend.files.write(joinPath(shared, rel), text, false).catch(() => {});
      }
      // Into the new space, with the guide open beside it (see BESIDE_KEY).
      try { sessionStorage.setItem(BESIDE_KEY, `${at}/${GUIDE_PAGE}`); } catch { /* the space still opens */ }
      setSection('private', true);
      location.href = spaceAddress(result.space);
      return;
    }
    location.href = spaceAddress(target) + GUIDE_PAGE.split('/').map(encodeURIComponent).join('/');
  }

  function onPageHash() {
    readGettingStartedHash();
    // Forward onto a Settings page that Close left behind: back to the document instead (0.77.0).
    const entry = navState();
    if (web && settingsClosed && settings === null && typeof entry.mtSettings === 'number' && location.hash.startsWith('#settings')) {
      window.history.go(-entry.mtSettings);
      return;
    }
    const wasOpen = settings !== null;
    readSettingsHash();
    readTaskHash();
    readFailedRunsHash();
    noteSettingsEntry(wasOpen);
    void revealPageAnchor();
  }

  function unpinHeading() {
    headingPinned = false;
  }

  /** Highlights the heading at the top of the view as the document scrolls (in any mode). */
  let headingFrame = 0;
  function trackActiveHeading() {
    cancelAnimationFrame(headingFrame);
    headingFrame = requestAnimationFrame(() => {
      if (headingPinned || !editor || !outline || !sections.outline) return;
      const top = editor.getTopLine();
      let first: string | null = null;
      let found: string | null = null;
      const visit = (headings: SlateOutlineHeading[]) => {
        for (const heading of headings) {
          first ??= heading.id;
          if (heading.line <= top) found = heading.id;
          visit(heading.children);
        }
      };
      visit(outline.headings);
      activeHeading = found ?? first;
    });
  }

  function startResize(event: PointerEvent) {
    const startX = event.clientX;
    const startWidth = sidebarWidth;
    trackDrag(event,
      e => { sidebarWidth = Math.min(600, Math.max(160, startWidth + e.clientX - startX)); },
      () => setSidebarWidthPref(sidebarWidth));
  }

  // ---- Tool layout (0.94.0) ------------------------------------------------------

  function sidePrefNumber(key: string, fallback: number, min: number, max: number): number {
    let value = NaN;
    try { value = Number(localStorage.getItem(key)); } catch { /* storage blocked */ }
    return value >= min && value <= max ? value : fallback;
  }

  function saveSideNumber(key: string, value: number) {
    try { localStorage.setItem(key, String(Math.round(value))); } catch { /* storage blocked */ }
  }

  function changeLayout(next: typeof toolLayout) {
    if (next === toolLayout) return;
    toolLayout = next;
    setToolLayoutPref(next);
    saveLayoutToAccount(next);
  }

  // The tool layout follows the account on the website (0.96.0, Metatrash 0.139.0): each change is kept with
  // it, and signing in from another browser brings it there. Where the server doesn't keep settings, the
  // browser keeps it as before. A layout the browser had before the account kept one becomes the account's.
  let layoutFromAccount = false;
  let layoutSaveTimer: ReturnType<typeof setTimeout> | undefined;
  function saveLayoutToAccount(next: typeof toolLayout) {
    if (!web || !signedIn || !layoutFromAccount || !backend.accountSettings) return;
    clearTimeout(layoutSaveTimer);
    layoutSaveTimer = setTimeout(() => void backend.accountSettings?.put('toolLayout', next).catch(console.error), 600);
  }
  async function loadLayoutFromAccount() {
    const settings = await backend.accountSettings?.get().catch(() => null);
    if (!settings) return;
    themeFromAccount(settings.customTheme);
    accountPins = readAccountPins(settings.pins);
    accountPinsStamp += 1;
    layoutFromAccount = true;
    if (settings.toolLayout !== undefined) {
      const kept = normaliseLayout(settings.toolLayout);
      if (JSON.stringify(kept) !== JSON.stringify(toolLayout)) { toolLayout = kept; setToolLayoutPref(kept); }
    } else if (JSON.stringify(toolLayout) !== JSON.stringify(defaultLayout())) {
      saveLayoutToAccount(toolLayout);
    }
  }

  /** A tool dropped on a bar, or sent there from More tools: it moves there and shows. */
  function placeTool(id: SectionId, dock: Dock, before: SectionId | null) {
    changeLayout(moveTool(toolLayout, id, dock, before));
    draggingTool = null;
    if (!sections[id]) setSection(id, true);
  }

  function hideTool(id: SectionId, hide: boolean) {
    changeLayout(setToolHidden(toolLayout, id, hide, availableTools));
  }

  function resetTools() {
    changeLayout(defaultLayout());
  }

  // ---- Pins (0.94.0) ----------------------------------------------------------------

  function savePins(next: Pin[]) {
    pins = next;
    if (!root) return;
    writePins(root, next);
    savePinsToAccount(root, next);
  }

  // Pins follow the account on the website (0.97.1), like the tool layout: kept with it as one setting, so
  // signing out and in again, or another browser, brings them back. The browser's own copy stays as the
  // cache, and is what a place uses until the account has a list for it (then uploaded).
  let accountPins: AccountPins | null = null;
  let accountPinsStamp = $state(0);
  let pinsSaveTimer: ReturnType<typeof setTimeout> | undefined;
  function pinsFor(place: string): Pin[] {
    const kept = accountPins?.[place];
    if (kept) { writePins(place, kept.pins); return kept.pins; }
    const local = readPins(place);
    if (accountPins && local.length) savePinsToAccount(place, local);
    return local;
  }
  function savePinsToAccount(place: string, next: Pin[]) {
    if (!web || !signedIn || !accountPins || !backend.accountSettings) return;
    accountPins = withPlacePins(accountPins, place, next);
    const value = accountPins;
    clearTimeout(pinsSaveTimer);
    pinsSaveTimer = setTimeout(() => void backend.accountSettings?.put('pins', value).catch(console.error), 600);
  }

  /** Pins it, or unpins it if it is pinned; the first pin shows the Pins tool. */
  function pinToggle(pin: Pin) {
    if (!root) return;
    const adding = !pinIsPinned(pins, pin);
    savePins(togglePin(pins, pin));
    if (adding && !sections.pins && pins.length === 1) setSection('pins', true);
  }

  function pinCurrent() {
    if (currentRelative) pinToggle({ kind: 'file', path: currentRelative });
  }

  /** The heading's text in the open note, pinned or unpinned. */
  function pinHeading(heading: SlateOutlineHeading) {
    if (currentRelative) pinToggle({ kind: 'heading', path: currentRelative, heading: heading.title });
  }

  function findHeading(list: SlateOutlineHeading[], title: string): SlateOutlineHeading | null {
    for (const h of list) {
      if (h.title.trim().toLowerCase() === title.trim().toLowerCase()) return h;
      const inner = findHeading(h.children, title);
      if (inner) return inner;
    }
    return null;
  }

  /** F2 on a pinned file or folder (0.96.1): renames it in Files, as F2 there does. */
  async function renamePinned(pin: Pin) {
    if (!root || (pin.kind !== 'file' && pin.kind !== 'folder')) return;
    const relative = (pin.path ?? '').replace(/\/+$/, '');
    if (!relative) return;
    revealSection('files');
    await tick();
    await filesSection?.renameAt(relative, pin.kind === 'folder');
  }

  async function openPin(pin: Pin, newWindow: boolean) {
    if (!root) return;
    if (pin.kind === 'search') {
      revealSection('search');
      await tick();
      // A pinned exact search comes back exact (0.97.1); searchFor turns the switch on.
      if (pin.exact) await searchSection?.searchFor(pin.query ?? '');
      else await searchSection?.searchBest(pin.query ?? '');
      return;
    }
    const relative = (pin.path ?? '').replace(/\/+$/, '');
    if (pin.kind === 'folder') {
      revealSection('files');
      revealFolder = null;
      await tick();
      revealFolder = relative;
      return;
    }
    if (!folderFiles.some(f => f.toLowerCase() === relative.toLowerCase())) {
      const choice = await message(`${relative} isn't in this folder any more. Unpin it?`, { title: 'Slate Viewer', kind: 'warning', buttons: { ok: 'Unpin', cancel: 'Keep' } });
      if (choice === 'Unpin') savePins(pins.filter(p => p !== pin));
      return;
    }
    await openFromFolder(relative, { newWindow });
    if (pin.kind !== 'heading' || newWindow) return;
    // The note's headings come with its outline, a moment after it opens.
    for (let i = 0; i < 20; i++) {
      const found = findHeading(outline?.headings ?? [], pin.heading ?? '');
      if (found && currentRelative?.toLowerCase() === relative.toLowerCase()) { revealHeading(found); return; }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  function startRightResize(event: PointerEvent) {
    const startX = event.clientX;
    const startWidth = rightWidth;
    trackDrag(event,
      e => { rightWidth = Math.min(600, Math.max(160, startWidth - (e.clientX - startX))); },
      () => saveSideNumber('slate-viewer.right-width', rightWidth));
  }

  function startBottomResize(event: PointerEvent) {
    const startY = event.clientY;
    const startHeight = bottomHeight;
    trackDrag(event,
      e => { bottomHeight = Math.min(Math.max(100, window.innerHeight - 160), Math.max(100, startHeight - (e.clientY - startY))); },
      () => saveSideNumber('slate-viewer.bottom-height', bottomHeight));
  }

  // ---- Wiki links ---------------------------------------------------------------

  /**
   * Follows [[note]], and from 0.84.0 [[note#heading]] and [[note#^block]] (Slate 0.33.0 gives the
   * place as `anchor`, without its #): the note opens, then shows that place.
   */
  async function followWikiLink(target: string, newWindow: boolean, anchor = '') {
    // [[report.pdf#page=3]] (0.91.0): a link to a file that isn't a note opens the file.
    if (/\.pdf$/i.test(target) && embeddedFile(target)) return followFileEmbed(target, newWindow, anchor);
    const docFolder = folder();
    let found: string | null = null;
    if (root) {
      found = resolveWikiLink(target, folderFiles, root, path);
    } else if (docFolder) {
      const candidate = joinPath(docFolder, `${noteFileName(target)}.md`);
      found = await backend.files.read(candidate).then(() => candidate, () => null);
    }

    // An alias (front matter aliases:, 0.86.0): the finder knows every note's aliases.
    if (!found && root) found = await findByAlias(target);
    if (!found) {
      const fileName = `${noteFileName(target)}.md`;
      const choice = await message(`There is no note called "${target}" yet.\n\nCreate ${fileName}?`, {
        title: 'Slate Viewer',
        kind: 'info',
        buttons: { ok: 'Create', cancel: 'Cancel' },
      });
      if (choice !== 'Create') return;
      found = await createNote(noteFileName(target));
      if (!found) return;
    }
    if (newWindow) await openWindow(found);
    else {
      await openDocument(found);
      // Only once the note is the one showing (opening it can be cancelled).
      if (anchor && found === path) { await tick(); revealAnchor(anchor); }
    }
  }

  /**
   * The file an ![[embed]] names (0.84.0, Slate 0.33.0), found as a [[link]] finds a note: in a
   * folder or space, the nearest file of that name or path (resolveWikiLink); a document opened on
   * its own looks beside itself.
   */
  function embeddedFile(name: string): string | null {
    if (root) {
      // sidebarFiles: the listing plus the space's virtual files (big clips usually are).
      const found = resolveWikiLink(name, sidebarFiles, root, path);
      // A listing cut short may not hold it: then try beside the document.
      if (found || !folderTruncated) return found;
    }
    const docFolder = folder();
    return docFolder ? joinPath(docFolder, name) : null;
  }

  /** ![[report.pdf]] and other files Slate shows as a link (`.slate-file-embed`): open the file itself. */
  async function followFileEmbed(name: string, newWindow: boolean, anchor = '') {
    // A board or base may sit in the note's hidden .mt.assets/ (0.98.0).
    const found = /\.(canvas|base)$/i.test(name) || isDrawingPath(name) ? await drawingOrCompanion(name) : embeddedFile(name);
    nextPdfPage = pdfPageOf(anchor);
    if (!found) {
      linkProblem(`There is no file ${name} in this space, or you can't read it.`);
      return;
    }
    const relative = root ? relativeIn(root, found) : null;
    if (relative !== null) { await openFromFolder(relative, { newWindow }); return; }
    await backend.opener.path(found).catch(() => backend.opener.reveal(found).catch(showError));
  }

  /**
   * Slate's side of ![[embeds]] (0.84.0, Slate 0.33.0): the address of a picture, video or sound
   * (the site's file?raw, the desktop app's asset address), and the text of an embedded note. Only
   * files this reader can open: the space's listing and the site's own checks decide.
   */
  const wikiHost: SlateWikiHost = {
    canvas: (element, name, options) => drawBoardIn(element, name, options.editable),
    drawing: (element, name, options) => drawDrawingIn(element, name, options.editable),
    suggest: query => suggestNotes(query),
    resolve: name => {
      const found = embeddedFile(name);
      return found ? backend.files.url(found) : '';
    },
    // A change to a view of ![[Books.base]] (0.100.0, Slate 0.41.0) is written into that .base file.
    writeBase: async (name, text) => {
      if (!canWriteBoards()) throw new Error('Turn editing on to change this lens.');
      const found = await companionFile(name);
      if (!found || !/\.base$/i.test(found)) throw new Error(`There is no lens ${name} in this space, or you can't read it.`);
      await backend.files.write(found, text, false);
    },
    read: async name => {
      let found: string | null = null;
      if (root) found = resolveWikiLink(name, sidebarFiles, root, path);
      else if (folder()) found = joinPath(folder()!, `${noteFileName(name)}.md`);
      // A base (Slate 0.39.0, ![[Books.base]]) is read like a note and drawn as its views.
      if (/\.base$/i.test(name)) found = await companionFile(name);
      if (!found || ![...MARKDOWN_EXTENSIONS, 'base'].includes(extname(found).toLowerCase())) return null;
      try {
        return (await backend.files.read(found)).text;
      } catch {
        return null;
      }
    },
  };

  // ---- Finding (0.86.0, Obsidian release B) -----------------------------------------

  /** The note whose front matter gives `target` as an alias (the finder knows them), or null. */
  async function findByAlias(target: string): Promise<string | null> {
    const name = target.split('#')[0].trim();
    if (!root || !name || !backend.files.find) return null;
    try {
      const result = await backend.files.find(root, name, currentRelative, showHidden);
      const hit = result?.names.find(f => f.kind === 'alias' && f.alias?.toLowerCase() === name.toLowerCase());
      return hit ? joinPath(root, hit.path) : null;
    } catch {
      return null;
    }
  }

  function loadLinks(relative: string, unlinked: boolean): Promise<LinksInfo | null> {
    if (!root || !backend.files.links) return Promise.resolve(null);
    return backend.files.links(root, joinPath(root, relative), unlinked);
  }

  /** The graph (0.98.0): notes and links inside `prefix` (a folder relative to root, "" for all). */
  function loadGraph(prefix = ''): Promise<GraphInfo | null> {
    if (!root || !backend.files.graph) return Promise.resolve(null);
    return backend.files.graph(root, prefix, showHidden);
  }

  /** The folders Graph View offers, "" (everything) first. */
  const graphFolders = $derived.by(() => {
    const set = new Set<string>();
    for (const f of [...folderFiles, ...emptyFolders.map(e => `${e}/x`)]) {
      const parts = f.split('/');
      for (let i = 1; i < parts.length; i++) set.add(parts.slice(0, i).join('/'));
    }
    return ['', ...[...set].filter(f => !f.split('/').some(p => p.startsWith('.')) || showHidden).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))];
  });

  /** Slides (0.98.0, Slate 0.39.0): the open note over the whole window, split at `---`. */
  async function presentSlides() {
    if (!editor || editor.isPlainText() || !editor.present) return;
    if (!(await editor.present())) await message('This note has nothing to show as slides.', { title: 'Slate Viewer', kind: 'info' });
  }

  function openGraphView() {
    if (root) graphView = true;
  }

  function loadTags(): Promise<TagCount[] | null> {
    if (!root || !backend.files.tags) return Promise.resolve(null);
    return backend.files.tags(root, showHidden);
  }

  /** Go to File's Create row: a note named as typed, in the open note's folder, opened. */
  async function createFromFinder(name: string, newWindow: boolean) {
    const made = await createNote(name.replace(/\.(md|markdown)$/i, ''));
    if (!made) return;
    if (newWindow) await openWindow(made);
    else await openDocument(made);
  }

  /**
   * [[ suggestions (Slate 0.34.0): the finder's names and aliases, then notes whose text holds what
   * was typed. Each row writes the shortest name that finds its file from this note. Without the
   * finder (an older server), names from the folder's list.
   */
  async function suggestNotes(query: string): Promise<SlateWikiSuggestion[]> {
    if (!root) return [];
    const files = sidebarFiles;
    const nameOf = (relative: string) => wikiNameFor(relative, files, root!, path);
    const where = (relative: string) => (relative.includes('/') ? dirname(relative) : '');
    let result: FindResult | null = null;
    if (query.trim() && backend.files.find) {
      try { result = await backend.files.find(root, query.trim(), currentRelative, showHidden); } catch { result = null; }
    }
    if (!result) {
      return fuzzyFilter(files, query, 30).map(hit => ({ name: nameOf(hit.item), label: displayName(basename(hit.item)), detail: where(hit.item), kind: 'name' as const }));
    }
    const rows: SlateWikiSuggestion[] = [];
    for (const f of result.names) {
      if (f.kind === 'alias' && f.alias) rows.push({ name: `${nameOf(f.path)}|${f.alias}`, label: f.alias, detail: displayName(basename(f.path)), kind: 'alias' });
      else rows.push({ name: nameOf(f.path), label: displayName(basename(f.path)), detail: where(f.path), kind: 'name' });
    }
    for (const f of result.text) rows.push({ name: nameOf(f.path), label: displayName(basename(f.path)), detail: f.text ?? '', kind: 'text' });
    return rows;
  }

  // ---- Page preview (hover) ------------------------------------------------------------

  let hover = $state<{ file: string; at: { left: number; top: number; bottom: number }; title: string; text: string | null; anchor: string } | null>(null);
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  let hoverHideTimer: ReturnType<typeof setTimeout> | undefined;
  let hoverLink: Element | null = null;

  /** The note a link in the document reaches, or null (a web address, a picture, nothing found). */
  function hoverTarget(link: HTMLElement): { file: string; anchor: string } | null {
    if (link.matches('.wiki-link[data-note-name]')) {
      const name = link.dataset.noteName ?? '';
      const found = root ? resolveWikiLink(name, sidebarFiles, root, path) : folder() ? joinPath(folder()!, `${noteFileName(name)}.md`) : null;
      return found && MARKDOWN_EXTENSIONS.includes(extname(found).toLowerCase()) ? { file: found, anchor: link.dataset.anchor ?? '' } : null;
    }
    const href = link.getAttribute('href') ?? '';
    if (!href || href.startsWith('#') || href.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(href)) return null;
    const [bare, fragment = ''] = href.split('#');
    const docFolder = folder();
    const file = docFolder ? toLocalPath(bare, docFolder) : null;
    return file && MARKDOWN_EXTENSIONS.includes(extname(file).toLowerCase()) ? { file, anchor: fragment ? `#${decodeURIComponent(fragment)}` : '' } : null;
  }

  function hideHover() {
    clearTimeout(hoverTimer);
    clearTimeout(hoverHideTimer);
    hoverTimer = undefined;
    hover = null;
    hoverLink = null;
  }

  function onDocumentPointerOver(event: MouseEvent) {
    const link = (event.target as Element | null)?.closest?.('a.wiki-link[data-note-name], a[href]') as HTMLElement | null;
    if (!link || link === hoverLink) { if (link) clearTimeout(hoverHideTimer); return; }
    if (!matchMedia('(hover: hover)').matches) return;
    const target = hoverTarget(link);
    clearTimeout(hoverTimer);
    if (!target) return;
    hoverTimer = setTimeout(() => {
      if (!link.isConnected) return;
      const rect = link.getBoundingClientRect();
      hoverLink = link;
      const shown = { file: target.file, at: { left: rect.left, top: rect.top, bottom: rect.bottom }, title: displayName(basename(target.file)), text: null as string | null, anchor: target.anchor };
      hover = shown;
      backend.files.read(target.file).then(
        loaded => { if (hover?.file === shown.file) hover = { ...hover, text: loaded.text }; },
        () => { if (hover?.file === shown.file) hover = { ...hover, text: '' }; },
      );
    }, 450);
  }

  function onDocumentPointerOut(event: MouseEvent) {
    const link = (event.target as Element | null)?.closest?.('a.wiki-link[data-note-name], a[href]');
    if (!link) return;
    if (link !== hoverLink) { clearTimeout(hoverTimer); return; }
    // The card lets the pointer through (0.99.0), so leaving the link closes it. The short wait only
    // covers moving between the parts of one link (bold text inside it), which come back at once.
    clearTimeout(hoverHideTimer);
    hoverHideTimer = setTimeout(hideHover, 80);
  }

  /** Any click, Escape or scrolling closes the page preview, and stops one about to show (0.99.0). */
  function hideHoverOnInput(event: Event) {
    if (event instanceof KeyboardEvent && event.key !== 'Escape') return;
    if (hover || hoverTimer !== undefined) hideHover();
  }

  /** Back and Forward step through the documents opened in this window (links, sidebar, Open). */
  async function goBack() {
    // On the site the browser's own history leads (0.75.0): its popstate opens the document.
    if (web) { if (history.length) window.history.back(); return; }
    const previous = history.at(-1);
    if (!previous || !(await confirmDiscard(true))) return;
    const leaving = path;
    history = history.slice(0, -1);
    await loadHere(previous, { pushHistory: false });
    if (leaving) forward = [...forward, leaving];
  }

  async function goForward() {
    if (web) { if (forward.length) window.history.forward(); return; }
    const next = forward.at(-1);
    if (!next || !(await confirmDiscard(true))) return;
    const leaving = path;
    forward = forward.slice(0, -1);
    await loadHere(next, { pushHistory: false });
    if (leaving) history = [...history, leaving];
  }

  /**
   * Asks about unsaved changes. Resolves true when it is fine to discard the document. `leaving`:
   * only moving to another document, so on the website, where the server keeps the changes
   * (0.119.0 working files), it just makes sure they are there and doesn't ask.
   */
  async function confirmDiscard(leaving = false): Promise<boolean> {
    if (!dirty) return true;
    if (leaving && keepsWorking() && (await flushWorking())) return true;
    // With autosave on, the server would commit the changes while the question is open (0.68.1):
    // hold them as a private draft until it is answered.
    const resume = path ? await holdWorking(path) : null;
    const choice = await message(`Do you want to save the changes to ${name}?`, {
      title: 'Slate Viewer',
      kind: 'warning',
      buttons: { yes: 'Save', no: "Don't Save", cancel: 'Cancel' },
    });
    if (choice === 'Save') return save();
    if (choice === "Don't Save" && keepsWorking() && path) await dropWorking(path);
    // Cancel: back to editing, and autosave carries on from where it was.
    else if (resume && choice !== "Don't Save") void resume();
    return choice === "Don't Save";
  }

  // ---- Unsaved changes kept on the server (the website, Metatrash 0.119.0) ----------
  //
  // On the website each change is sent to the server a moment after typing stops, where it is
  // safe from a closed tab or a crash. With autosave on, the server commits it as you after 10
  // seconds of quiet (Ctrl+S commits now); with it off it stays your private draft until Save.
  // Either way you can open another file without saving, and the drop-down in the bar lists
  // what is unsaved in all your spaces.

  const workingApi = backend.working;
  /** The server keeps unsaved changes: it answered the list (not the desktop app, an older server, or signed out). */
  let workingOn = $state(false);
  let autosave = $state(autosavePref());
  /** The person's unsaved files in all their spaces, for the drop-down. */
  let workingFiles = $state<WorkingFile[]>([]);
  /** The next send starts the server's row again from the text last read (a load, Keep Mine, a merge). */
  let workingFresh = true;
  /** This document has changes kept on the server. */
  let workingKept = false;
  let workingTimer: ReturnType<typeof setTimeout> | undefined;
  /** When the oldest change not yet sent was made. */
  let workingSince = 0;
  /** Sends go one after another, so an older text never lands after a newer one. */
  let workingQueue: Promise<boolean> = Promise.resolve(true);
  /** Texts this window sent lately: the space showing one of them is its own autosave. */
  const sentTexts: string[] = [];
  /** '' nothing sent yet, 'saving', 'saved' (the server has every change), 'error'. */
  let workingStatus = $state<'' | 'saving' | 'saved' | 'error'>('');
  /**
   * Autosave off, so the changes are a private draft (0.69.0, autosave step 2): a newer version
   * someone else saved meanwhile. It doesn't touch the draft; the title bar marks it, and Save
   * asks whether to review it, merge it or save over it.
   */
  let newer = $state<{ text: string; by: string; at: string } | null>(null);

  /** Autosave is being turned back on and the draft is being saved first: it asks as a draft's Save does (0.82.0). */
  let committingDraft = false;
  function draftMode(): boolean {
    return web && (!autosave || committingDraft) && keepsWorking();
  }

  /** Marks a newer version under the draft, with who saved it and when for the tooltip. */
  async function noteNewer(doc: LoadedDocument) {
    const at = path;
    newer = { text: doc.text, by: '', at: '' };
    try {
      const last = (await backend.sync.history(doc.path, 1, 0)).entries[0];
      if (last && path === at && newer?.text === doc.text) newer = { text: doc.text, by: describeAuthor(last.by) ?? '', at: last.timestamp };
    } catch {
      // Who and when only go in the tooltip.
    }
  }

  /** Saving a draft over a newer version (0.69.0): review it, merge with it, or save over it. */
  async function askNewer(current: LoadedDocument): Promise<boolean | 'again'> {
    if (!editor || diskText === null) return false;
    const known = newer?.text === current.text ? newer : null;
    newer = { text: current.text, by: known?.by ?? '', at: known?.at ?? '' };
    const who = newer.by ? ` by ${newer.by}` : '';
    const choice = await message(`${name} was changed${who} in Metatrash since you started this draft.\n\nReview the two versions side by side, merge their changes with yours and save, or save yours over theirs (theirs stays in History)?`, {
      title: 'Slate Viewer',
      kind: 'warning',
      buttons: { yes: 'Review Changes', no: 'Merge and Save', other: 'Save Over It', cancel: 'Cancel' },
    });
    if (choice === 'Save Over It') {
      diskText = current.text;
      newer = null;
      return true;
    }
    if (choice === 'Review Changes') {
      newer = null;
      await compareWithDisk(current);
      return false;
    }
    if (choice !== 'Merge and Save') return false;
    const merged = merge3(diskText, toFileText(editor.getMarkdown(), format), current.text);
    if (!merged) {
      await message(`${name} is too long to merge here, so Compare shows the two versions side by side instead.`, { title: 'Slate Viewer', kind: 'info' });
      newer = null;
      await compareWithDisk(current);
      return false;
    }
    await editor.setMarkdown(merged.text);
    dirty = true;
    newer = null;
    if (merged.clashes) {
      const places = merged.clashes === 1 ? `One place (line ${merged.clashLines[0]}) was` : `${merged.clashes} places (lines ${merged.clashLines.join(', ')}) were`;
      await message(`${places} changed on both sides. Everything else is merged, and your lines are kept there.\n\nCompare now shows their version beside yours: choose for those lines, then save.`, { title: 'Slate Viewer', kind: 'info' });
      await compareWithDisk(current);
      return false;
    }
    // Merged cleanly: save it, now on top of their version.
    diskText = current.text;
    return 'again';
  }
  let workingRefreshTimer: ReturnType<typeof setTimeout> | undefined;

  // ---- Live editing (the website, Metatrash 0.123.0 with Slate 0.32.0) ------------------
  //
  // With autosave on, a file opened on the website is edited live: everyone who has it open with
  // autosave on shares one copy on the server, sees the others' changes and cursors as they type,
  // and the server commits it on the autosave timer, naming them all. lib/live.ts carries the
  // changes; here the document is joined when it opens and left when another opens. With autosave
  // off the file is a private draft, as before (working files).

  const liveApi = backend.live;
  let liveLink: LiveLink | null = null;
  /** False once the server says it has no live editing (an older server, tables not there yet). */
  let liveOn = true;
  let liveStatus = $state<LiveStatus | null>(null);
  /** The clash note last asked about, so a clash asks once. */
  let liveAsked = '';
  const liveClient = Math.random().toString(36).slice(2, 10);
  let liveSerial = 0;
  /** Counts joins and leaves: a join that finishes after a newer one (or a leave) stands down. */
  let liveGen = 0;
  /** Leaving the live copy is under way. */
  let liveStopping = 0;

  function liveEligible(): boolean {
    return web && autosave && editing && !!liveApi && liveOn && !!editor && keepsWorking() && !workingKept && !publishedView;
  }

  // Live editing is for the people editing (0.82.0): in reading view this window leaves the live
  // copy, so the others' "live" mark and cursors show only who is editing with them; it reads the
  // file's saved versions as before. Turning Editing on joins again.
  $effect(() => {
    const on = editing;
    untrack(() => {
      if (!web || !liveApi) return;
      if (!on && liveLink) void stopLive();
      else if (on && !liveLink && path && !dirty) void startLive(path);
    });
  });

  /** Joins the open document's live copy: its text replaces the one loaded (it may hold others' changes). */
  async function startLive(target: string) {
    await stopLive();
    // Two joins at once (a save that reloads while Autosave comes back on) made two links, and the
    // one left over showed as a second cursor of your own (0.82.0): the newest call wins.
    const gen = ++liveGen;
    if (!liveApi || !liveEligible() || target !== path || !editor || dirty) return;
    let first;
    try {
      first = await liveApi.join(target);
    } catch (error) {
      const why = (error as Error).name;
      if (why === 'LiveUnavailable') liveOn = false;
      else if (why !== 'NotLive') console.warn('Live editing not started:', error);
      return;
    }
    // Typed meanwhile, or moved on: those changes go the usual way.
    if (gen !== liveGen || target !== path || !editor || dirty || liveLink) return;
    const clientID = `${liveClient}-${++liveSerial}`;
    await editor.startCollab({ text: first.text ?? editor.getMarkdown(), version: first.version, clientID });
    if (gen !== liveGen || liveLink) return;
    baseline = editor.getMarkdown();
    dirty = missingOnDisk;
    const link: LiveLink = new LiveLink(liveApi, editor, target, clientID, first, {
      status: status => { if (liveLink === link) onLiveStatus(status); },
      closed: reason => { if (liveLink === link) void onLiveClosed(link, reason); },
      resync: () => { if (liveLink === link) void onLiveResync(link); },
    });
    liveLink = link;
    // Not dirty, so any copy the server kept matches the file: the live copy carries it from here.
    clearTimeout(workingTimer);
    workingTimer = undefined;
    workingKept = false;
    link.start();
  }

  /** Leaves the live copy (sending what is left first, unless `send` is false). */
  async function stopLive(send = true) {
    liveGen += 1;
    const link = liveLink;
    liveLink = null;
    liveStatus = null;
    liveAsked = '';
    if (!link) return;
    // Others' changes still arriving while it leaves are the file's, not this person's: they must
    // not start a private copy (0.82.0: turning Editing off and on again then never rejoined).
    liveStopping += 1;
    try {
      await link.stop(send);
    } finally {
      liveStopping -= 1;
    }
    if (editor && path === link.path) {
      baseline = editor.getMarkdown();
      dirty = missingOnDisk;
    }
  }

  function onLiveStatus(status: LiveStatus) {
    liveStatus = status;
    if (!status.conflict) {
      liveAsked = '';
      return;
    }
    if (liveAsked === status.note) return;
    liveAsked = status.note;
    void (async () => {
      const choice = await message(`${name}: ${status.note}\n\nKeep the text here (saving it over the file's), or take the file's text here?`, {
        title: 'Slate Viewer',
        kind: 'warning',
        buttons: { yes: 'Keep Mine', no: 'Take Theirs', cancel: 'Decide Later' },
      });
      if (!liveLink || (choice !== 'Keep Mine' && choice !== 'Take Theirs')) return;
      try {
        await liveLink.resolve(choice === 'Keep Mine' ? 'ours' : 'theirs');
        historyStamp += 1;
      } catch (error) {
        await showError(error);
      }
    })();
  }

  /** The live copy ended on the server: the file moved, was deleted, or the copy was let go. */
  async function onLiveClosed(link: LiveLink, reason: string) {
    liveLink = null;
    liveStatus = null;
    if (editor && path === link.path) baseline = editor.getMarkdown();
    if (reason.startsWith('moved:')) {
      const rel = placeOf(link.path)?.rel ?? null;
      const moved = rel === null ? null : link.path.slice(0, link.path.length - rel.length) + reason.slice('moved:'.length);
      // A rename made here moves the open document itself a moment later.
      await new Promise(resolve => setTimeout(resolve, 1500));
      if (moved && path === moved) await startLive(moved);
      else if (moved && path === link.path && !dirty) await loadHere(moved, { quiet: true });
      return;
    }
    if (reason === 'deleted') {
      if (path === link.path) {
        missingOnDisk = true;
        dirty = true;
      }
      return;
    }
    if (path === link.path) await startLive(link.path);
  }

  /** Too far behind (or the server lost this editor): join again, and offer changes that didn't go. */
  async function onLiveResync(link: LiveLink) {
    if (!editor) return;
    const local = editor.getMarkdown();
    const unsent = editor.getSendableUpdates().updates.length > 0;
    liveLink = null;
    liveStatus = null;
    await link.stop(false);
    if (path !== link.path) return;
    baseline = editor.getMarkdown();
    dirty = false;
    await startLive(link.path);
    if (unsent && liveLink && editor.getMarkdown() !== local) {
      await message(`${name}: some of your latest changes didn't reach the server. Compare shows them beside the live text: use what you want to keep.`, { title: 'Slate Viewer', kind: 'info' });
      await editor.compare(local, { label: 'your unsent changes' });
    }
  }

  /** Ctrl+S while live: the server commits now. */
  async function commitLive(link: LiveLink): Promise<boolean> {
    try {
      if (!(await link.commit())) {
        await message(`${name}: the server can't be reached just now. Your changes are sent and saved when it can be.`, { title: 'Slate Viewer', kind: 'info' });
        return false;
      }
    } catch (error) {
      await showError(error);
      return false;
    }
    historyStamp += 1;
    syncPendingSince = Date.now();
    return true;
  }

  async function refreshWorking() {
    if (!workingApi) return;
    try {
      workingFiles = await workingApi.list();
      workingOn = true;
    } catch (error) {
      if ((error as Error).name === 'WorkingUnavailable' || (error as { status?: number }).status === 401) {
        workingOn = false;
        workingFiles = [];
      }
    }
  }
  /** Asked once at start; loading a document waits for it, so its kept changes come back. */
  const workingReady = web ? refreshWorking() : Promise.resolve();

  function scheduleWorkingRefresh() {
    clearTimeout(workingRefreshTimer);
    workingRefreshTimer = setTimeout(() => void refreshWorking(), 1500);
  }

  /**
   * The Unsaved files list looks again while an autosave is due (0.69.1): the server commits a file
   * that isn't open on its own timer (10 s after the last change, 60 s at most), and nothing told
   * the list, so it showed the file until it was opened again.
   */
  let workingDueTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    if (!workingOn) return;
    const due = workingFiles.filter(f => f.mode === 'autosave' && f.pending && !f.conflict && !f.unavailable);
    if (!due.length) return;
    const soonest = Math.min(...due.map(f => Date.parse(f.updatedAt) || Date.now()));
    // A little after the soonest is due; never more often than every 10 seconds.
    const wait = Math.min(60_000, Math.max(10_000, soonest + 12_000 - Date.now()));
    workingDueTimer = setTimeout(() => void refreshWorking(), wait);
    return () => clearTimeout(workingDueTimer);
  });

  /** The open document's changes go to the server: an editable file in a space, on the website. */
  function keepsWorking(): boolean {
    // A Private page open beside the space too (0.108.0, Dave): its notes never autosaved, so leaving
    // asked about unsaved changes.
    return workingOn && !!workingApi && !!path && !!placeOf(path) && !lockReason && !missingOnDisk;
  }

  /** A change was made: send it a second after typing stops, or every few seconds while it goes on. */
  function scheduleWorking() {
    if (!dirty || !keepsWorking()) return;
    const now = Date.now();
    if (!workingTimer) workingSince = now;
    clearTimeout(workingTimer);
    workingTimer = setTimeout(() => {
      workingTimer = undefined;
      void sendWorking();
    }, Math.max(0, Math.min(1000, workingSince + 5000 - now)));
  }

  /**
   * Sends the document's text now (after any send under way). True when the server has it.
   * `hold`: keep it as a private draft for now, so the server's autosave timer stops (0.68.1).
   */
  function sendWorking(hold?: 'draft'): Promise<boolean> {
    clearTimeout(workingTimer);
    workingTimer = undefined;
    if (!workingApi || !editor || !path || !keepsWorking()) return Promise.resolve(false);
    const target = path;
    const text = toFileText(editor.getMarkdown(), format);
    const mode = hold ?? (autosave ? 'autosave' : 'draft');
    workingStatus = 'saving';
    workingQueue = workingQueue.then(async () => {
      try {
        const fresh = target === path && workingFresh;
        await workingApi.put(target, text, mode, fresh);
        sentTexts.push(text);
        if (sentTexts.length > 20) sentTexts.shift();
        // A send that started before the document joined the live copy (the one as it opens)
        // doesn't make it a private copy: that kept Editing-on from joining again (0.82.0).
        if (target === path && !liveLink?.running) {
          if (fresh) workingFresh = false;
          workingKept = true;
          workingStatus = 'saved';
        }
        scheduleWorkingRefresh();
        return true;
      } catch (error) {
        if ((error as Error).name === 'WorkingUnavailable') workingOn = false;
        if (target === path) workingStatus = 'error';
        console.warn('Unsaved changes not kept:', error);
        return false;
      }
    });
    return workingQueue;
  }

  /** Makes sure the server has the document's latest text. True when it does. */
  async function flushWorking(): Promise<boolean> {
    if (!keepsWorking()) return false;
    return sendWorking();
  }

  /** Waits for sends under way and stops the timer (before a Save writes the file itself). */
  async function settleWorking() {
    clearTimeout(workingTimer);
    workingTimer = undefined;
    await workingQueue;
  }

  /** Drops what the server kept for `target` (saved, or the changes thrown away). */
  async function dropWorking(target: string) {
    if (!workingApi) return;
    if (target === path) {
      await settleWorking();
      workingKept = false;
      workingFresh = true;
      workingStatus = '';
    }
    try {
      await workingApi.discard(target);
    } catch (error) {
      console.warn('Kept changes not dropped:', error);
    }
    workingFiles = workingFiles.filter(file => file.path !== target);
    scheduleWorkingRefresh();
  }

  /** Puts back changes the server kept for this document, from an earlier visit or another tab. */
  async function restoreWorking(target: string) {
    await workingReady;
    workingKept = false;
    if (!workingApi || !editor || target !== path || !keepsWorking()) return;
    let kept: WorkingFile | null;
    try {
      kept = await workingApi.get(target);
    } catch {
      return;
    }
    if (!kept || kept.text === undefined || target !== path || !editor) return;
    // Saving now compares against what these changes were made on, so a change someone made
    // since is noticed (Compare, or Keep Mine) instead of written over.
    if (kept.baseText !== undefined) diskText = kept.baseText;
    await editor.setMarkdown(kept.text);
    workingFresh = false;
    workingKept = true;
    dirty = true;
    workingStatus = 'saved';
    if (kept.conflict && kept.note) {
      void message(`${name}: ${kept.note}`, { title: 'Slate Viewer', kind: 'warning' });
    }
  }

  /** Ctrl+S with autosave on: the server commits the kept text now. */
  async function commitWorking(target: string): Promise<boolean> {
    if (!workingApi || !editor) return writeTo(target);
    const markdown = editor.getMarkdown();
    const text = toFileText(markdown, format);
    if (!(await flushWorking())) return writeTo(target);
    try {
      await workingApi.commit(target);
    } catch (error) {
      // Changed underneath (or refused): the usual save asks, with their version.
      if ((error as Error).name === 'SaveConflict') return writeTo(target);
      await showError(error);
      return false;
    }
    if (target === path && editor) {
      diskText = text;
      baseline = markdown;
      dirty = editor.getMarkdown() !== baseline;
      historyStamp += 1;
      syncPendingSince = Date.now();
    }
    scheduleWorkingRefresh();
    return true;
  }

  function setAutosave(on: boolean) {
    autosave = on;
    setAutosavePref(on);
    // Off: the live changes are committed and the file becomes a private draft from here.
    // On: the document joins the live copy; a private draft is saved first (0.77.0: it used to stay
    // out of the live copy until a reload), asking as Save does when a newer version came meanwhile.
    if (!on && liveLink) {
      const link = liveLink;
      void (async () => {
        try { await link.commit(); } catch (error) { console.warn('Live changes not committed:', error); }
        await stopLive();
      })();
      if (dirty && keepsWorking()) void sendWorking();
    } else if (on && path) {
      const target = path;
      void (async () => {
        if (dirty && keepsWorking()) {
          committingDraft = true;
          let saved = false;
          try { saved = await commitWorking(target); } finally { committingDraft = false; }
          if (!saved) return;
        }
        if (path === target && !dirty && autosave) await startLive(target);
      })();
    } else if (dirty && keepsWorking()) void sendWorking();
  }

  /** Opens a file from the drop-down: here when it is in the open space, otherwise at its address. */
  async function openWorking(target: string) {
    if (target === path) return;
    if (openedSpace && spaceRelative(target) !== null) {
      await openDocument(target);
      return;
    }
    // A Private page opens beside the space, as it always does (0.108.0).
    const own = placeOf(target);
    if (own && privateRoot && own.place.folder === privateRoot) {
      await openFromFolder(own.rel, {}, privateRoot);
      return;
    }
    if (dirty && keepsWorking() && !(await flushWorking())) {
      if (!(await confirmDiscard())) return;
    }
    location.href = target.split('/').map(encodeURIComponent).join('/');
  }

  /**
   * Stops the server committing `target` while a question about it is open (0.68.1): its changes
   * become a private draft for now. Returns how to put autosave back, or null when nothing was held.
   */
  async function holdWorking(target: string): Promise<(() => Promise<unknown>) | null> {
    if (!workingApi) return null;
    if (target === path && keepsWorking()) {
      if (!autosave || !dirty || !(await sendWorking('draft'))) return null;
      return async () => { if (dirty && keepsWorking()) await sendWorking(); };
    }
    const listed = workingFiles.find(f => f.path === target);
    if (!listed || listed.mode !== 'autosave' || !listed.pending || listed.conflict || listed.unavailable) return null;
    try {
      const kept = await workingApi.get(target);
      if (!kept || kept.text === undefined || kept.mode !== 'autosave') return null;
      const text = kept.text;
      await workingApi.put(target, text, 'draft', false);
      return () => workingApi.put(target, text, 'autosave', false).catch(error => console.warn('Autosave not resumed:', error));
    } catch {
      return null;
    }
  }

  async function discardWorking(target: string) {
    const file = workingFiles.find(f => f.path === target);
    const draft = file?.mode === 'draft';
    // With autosave on, the server would save the changes while the question is open.
    const resume = await holdWorking(target);
    const choice = await message(`Throw away the unsaved changes to ${basename(target)}?${draft ? ' Only you have seen them.' : ''}`, {
      title: 'Slate Viewer',
      kind: 'warning',
      buttons: { ok: 'Discard Changes', cancel: 'Cancel' },
    });
    if (choice !== 'Discard Changes') {
      if (resume) await resume();
      // Autosave is back on for it: the list shows that now, and drops it once it is saved.
      scheduleWorkingRefresh();
      return;
    }
    await dropWorking(target);
    if (target === path && editor) {
      // Back to the file as it is in the space.
      try {
        await reloadFrom(await backend.files.read(target));
      } catch (error) {
        await showError(error);
      }
    }
  }

  if (web && typeof window !== 'undefined') {
    // The tab is closing or going away: send what is waiting (a small text goes with keepalive).
    window.addEventListener('pagehide', () => {
      if (workingTimer) void sendWorking();
      // Leaving the live copy now, so the others' view drops this cursor at once rather than
      // after the server's timeout (0.82.0); the leave goes with keepalive.
      if (liveLink) void stopLive(false);
    });
    window.addEventListener('pageshow', event => {
      if (event.persisted && path && !liveLink && !dirty) void startLive(path);
    });
    // A hidden tab's timers are slowed down or held back, so the change typed just before
    // switching away reached the server late, and the server's commit wasn't noticed until the
    // next change (0.68.1). Send it as the tab hides; on coming back, see what the server did.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        if (workingTimer) void sendWorking();
      } else if (workingOn) {
        void refreshWorking();
        if (path && editor) onDiskChange();
      }
    });
  }

  // ---- Changes made by other programs ------------------------------------------

  let diskCheckTimer: ReturnType<typeof setTimeout> | undefined;
  let diskPromptOpen = false;

  function onDiskChange() {
    clearTimeout(diskCheckTimer);
    diskCheckTimer = setTimeout(() => void checkDisk(), 250);
  }

  /**
   * Whether a failed read means the file is no longer there (0.47.2), not only that this read
   * failed: the site answers 404, the desktop app's read the system's "not found" (os error 2, or
   * 3 when its folder went too).
   */
  function fileIsGone(error: unknown): boolean {
    if ((error as { status?: number } | null)?.status === 404) return true;
    const text = error instanceof Error ? error.message : String(error);
    return /\(os error [23]\)/.test(text);
  }

  async function checkDisk() {
    if (!editor || !path || diskPromptOpen) return;
    const watched = path;
    let doc: LoadedDocument;
    try {
      doc = await backend.files.read(watched);
    } catch (error) {
      // Deleted or renamed away. Keep the text and treat it as unsaved, so closing asks first.
      // Only when the file is really gone (0.47.2): a refused or failed read (the site's rate
      // limit, a dropped connection) said nothing about the file, yet marked a document only being
      // read as changed, so leaving it asked to save changes nobody made.
      if (!fileIsGone(error)) return;
      missingOnDisk = true;
      dirty = true;
      return;
    }
    if (watched !== path) return;
    missingOnDisk = false;
    if (publishedView?.path === watched) {
      // The published text stays on screen; the change may be a new version, so ask Metatrash.
      diskText = doc.text;
      schedulePolicies(1000);
      return;
    }
    if (liveLink?.running && liveLink.path === watched) {
      // Edited live: the server merges changes made elsewhere into the live text and commits it,
      // so a new version on the server is news for History only.
      diskText = doc.text;
      historyStamp += 1;
      return;
    }

    const current = editor.getMarkdown();
    if (doc.text === toFileText(current, format) && doc.hasBom === format.hasBom) {
      // Our own save, or someone saved exactly what we have.
      diskText = doc.text;
      baseline = current;
      dirty = false;
      newer = null;
      if (workingOn) scheduleWorkingRefresh();
      return;
    }
    // This window's own autosave, committed by the server while more was typed (0.119.0).
    if (sentTexts.includes(doc.text)) {
      diskText = doc.text;
      historyStamp += 1;
      scheduleWorkingRefresh();
      return;
    }
    // The text this window last read or saved (0.47.2): nobody else changed the file. The site
    // reports this window's own save a moment later, and with more typed since, that looked like
    // someone else's change and asked about a conflict.
    if (doc.text === diskText) {
      newer = null;
      return;
    }
    if (dirty && draftMode()) {
      // A private draft (autosave off, 0.69.0): their version waits until Save asks.
      if (newer?.text !== doc.text) void noteNewer(doc);
      return;
    }

    if (dirty) {
      diskPromptOpen = true;
      const where = placeOf(watched) ? 'in Metatrash' : 'by another program';
      const choice = await message(`${name} changed ${where} while you were editing.\n\nCompare the two versions, use theirs and lose your changes here, or keep yours (saving replaces theirs)?`, {
        title: 'Slate Viewer',
        kind: 'warning',
        buttons: { yes: 'Compare', no: 'Use Theirs', cancel: 'Keep Mine' },
      }).finally(() => { diskPromptOpen = false; });
      if (watched !== path) return;
      if (choice === 'Compare') { await compareWithDisk(doc); return; }
      if (choice !== 'Use Theirs') {
        // Keep Mine: the user has seen theirs, so the next save replaces it without asking again.
        diskText = doc.text;
        // Kept changes now start from theirs, so autosave replaces it too.
        workingFresh = true;
        if (dirty) scheduleWorking();
        return;
      }
    }
    await reloadFrom(doc);
    void offerConflictResolve();
  }

  // ---- Comparing versions (Slate's Compare) ----------------------------------------

  /** While merging a sync conflict copy into its original: both full paths. */
  let resolving: { copy: string; original: string } | null = null;
  /** Conflict copies this window has already offered to resolve, so it asks once each. */
  const offeredConflicts = new Set<string>();

  /** Shows the file's current text beside the user's unsaved edits, to merge in place. */
  async function compareWithDisk(doc: LoadedDocument) {
    if (!editor || !path) return;
    // The user is looking at this version now, so saving the merge mustn't warn about it again.
    diskText = doc.text;
    workingFresh = true;
    const label = placeOf(path) ? 'Metatrash version' : 'Disk version';
    try {
      await editor.compare(doc.text, { label });
    } catch (error) {
      await showError(error);
    }
  }

  function folderOf(relative: string) {
    return relative.slice(0, relative.lastIndexOf('/') + 1);
  }

  /** The open document's conflict pair in the folder (relative paths), newest copy first. */
  function conflictPair(): { copy: string; original: string } | null {
    const rel = currentRelative;
    if (!rel) return null;
    const dir = folderOf(rel).toLowerCase();
    const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
    const originalName = conflictOriginal(basename(rel));
    if (originalName) {
      const original = folderFiles.find(f => same(f, folderOf(rel) + originalName));
      return original ? { copy: rel, original } : null;
    }
    const copies = folderFiles
      .filter(f => same(folderOf(f), dir) && same(conflictOriginal(basename(f)) ?? '', basename(rel)))
      .sort()
      .reverse();
    return copies.length ? { copy: copies[0], original: rel } : null;
  }

  /**
   * When the open file is a sync conflict copy, or has one (mtsync keeps the user's version as
   * `name.conflict-….md` when the file changed on both sides), offers to merge them once.
   */
  async function offerConflictResolve() {
    if (!editor || !root || readOnly || resolving || diskPromptOpen || editor.isComparing()) return;
    const pair = conflictPair();
    if (!pair || offeredConflicts.has(pair.copy)) return;
    offeredConflicts.add(pair.copy);
    const original = basename(pair.original);
    const locked = spaceLock(pair.original);
    if (locked) {
      // Nothing can be merged into a file that can't be changed: say where the edit went.
      await message(`${locked}\n\nYour edit is kept in ${basename(pair.copy)}.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    const choice = await message(`${basename(pair.copy)} holds your version of ${original}: sync kept it because ${original} also changed in the space.\n\nCompare the two and merge them into ${original}?`, {
      title: 'Slate Viewer',
      kind: 'warning',
      buttons: { ok: 'Compare', cancel: 'Not Now' },
    });
    if (choice === 'Compare' && root) await resolveConflict(joinPath(root, pair.copy), joinPath(root, pair.original));
  }

  /** Opens the original and compares it with the conflict copy; the user merges into the original. */
  async function resolveConflict(copyPath: string, originalPath: string) {
    if (!editor) return;
    let copy: LoadedDocument;
    try {
      copy = await backend.files.read(copyPath);
    } catch (error) {
      await showError(error);
      return;
    }
    if (path !== originalPath) {
      if (!(await confirmDiscard(true))) return;
      await loadHere(originalPath);
      if (path !== originalPath) return;
    }
    resolving = { copy: copyPath, original: originalPath };
    try {
      await editor.compare(copy.text, { label: 'Your copy' });
    } catch (error) {
      resolving = null;
      await showError(error);
    }
  }

  // ---- Version history (a space file's earlier versions, through mtsync) -----------

  /** Bumped when the open file is saved or reloaded, so the history list refreshes. */
  let historyStamp = $state(0);
  /** The revision Slate is comparing with, while it is. */
  let historyRevision = $state<string | null>(null);
  // A visitor of a space that keeps its History to its members has none to show (Metatrash 0.121.0).
  const historyFile = $derived(path && !$historyHidden && placeOf(path) ? path : null);

  async function compareWithRevision(entry: HistoryEntry) {
    if (!editor || !path) return;
    if (readOnly) {
      await message(lockReason
        ? `${lockReason} Earlier versions can only be compared with a document you can edit.`
        : 'Turn off Read Only (Ctrl+Shift+R) to compare with an earlier version.', { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    const file = path;
    let text: string;
    try {
      text = await revisionText(entry, file);
    } catch (error) {
      await showError(error);
      return;
    }
    if (path !== file) return;
    resolving = null;
    try {
      await editor.compare(text, { label: versionLabel(entry.timestamp) });
      historyRevision = entry.revision;
    } catch (error) {
      await showError(error);
    }
  }

  async function onCompareEnd(detail: SlateCompareEndDetail) {
    if (!editor) return;
    syncFormView();
    historyRevision = null;
    // Merged back to exactly what is on disk: nothing left to save.
    if (diskText !== null && toFileText(editor.getMarkdown(), format) === diskText) baseline = editor.getMarkdown();
    dirty = missingOnDisk || (!liveLink?.running && editor.getMarkdown() !== baseline);
    const job = resolving;
    resolving = null;
    if (!job || detail.reason !== 'done' || path !== job.original) return;

    // Done merging a conflict: save the original, then (only if the user says so) delete the copy.
    const copyName = basename(job.copy);
    const choice = await message(dirty
      ? `Save ${name} and delete the conflict copy ${copyName}?\n\nDeleting the copy removes it from the space too.`
      : `Delete the conflict copy ${copyName}?\n\nIt is removed from the space too.`, {
      title: 'Slate Viewer',
      kind: 'info',
      buttons: dirty
        ? { yes: 'Save and Delete Copy', no: 'Save Only', cancel: 'Cancel' }
        : { ok: 'Delete Copy', cancel: 'Keep Copy' },
    });
    if (choice !== 'Save and Delete Copy' && choice !== 'Save Only' && choice !== 'Delete Copy') return;
    if (dirty && !(await save())) return;
    if (choice === 'Save Only') return;
    try {
      await backend.files.deleteConflictCopy(job.copy);
    } catch (error) {
      await showError(error);
    }
    await refreshFolder();
  }

  async function reloadFrom(doc: LoadedDocument) {
    if (!editor) return;
    const scroller = host.querySelector<HTMLElement>('#previewPane');
    const scrollTop = scroller?.scrollTop ?? 0;
    setDocument(doc);
    await editor.setMarkdown(doc.text);
    baseline = editor.getMarkdown();
    dirty = false;
    // Their version replaced what was kept on the server.
    if (workingKept && keepsWorking()) void dropWorking(doc.path);
    checkForm();
    historyStamp += 1;
    if (scroller) scroller.scrollTop = scrollTop;
  }

  // ---- Show Changes (Slate 0.17.0): what changed since another version, read only ------

  let showingChanges = $state(false);
  /** The history versions picked to show changes from and to (to: null is the text on screen). */
  let changesFrom = $state<HistoryEntry | null>(null);
  let changesTo = $state<HistoryEntry | null>(null);
  let changesRequest = 0;

  function sameText(a: string, b: string) {
    const tidy = (text: string) => text.replace(/\r\n?/g, '\n').replace(/\s+$/, '');
    return tidy(a) === tidy(b);
  }

  async function showChangesFrom(fromText: string, label: string, to?: { text: string; label: string }) {
    if (!editor) return;
    await editor.showChanges(fromText, { label, to: to?.text ?? null, toLabel: to?.label });
    showingChanges = true;
  }

  /**
   * History (small bugs item 39, 0.88.0): a click shows what that save changed (from the version below it, or from an
   * empty file for the first one); Shift+click or right-click shows what changed since then up to the text on screen
   * (the click before 0.88.0, which showed nothing for the newest entry); Ctrl+click picks the version they go up to.
   */
  async function pickVersion(entry: HistoryEntry, how: 'save' | 'since' | 'second', before?: HistoryEntry | null) {
    if (!editor || !path) return;
    if (how === 'save' && before !== undefined) {
      if (changesTo?.revision === entry.revision && (changesFrom?.revision ?? null) === (before?.revision ?? null) && showingChanges) {
        editor.hideChanges();
        return;
      }
      const request = ++changesRequest;
      const file = path;
      try {
        const [fromText, toText] = await Promise.all([before ? revisionText(before, file) : '', revisionText(entry, file)]);
        if (request !== changesRequest || path !== file) return;
        await showChangesFrom(fromText, before ? entryLabel(before) : 'an empty file', { text: toText, label: entryLabel(entry) });
        changesFrom = before;
        changesTo = entry;
      } catch (error) {
        if (request === changesRequest) await showError(error);
      }
      return;
    }
    const second = how === 'second';
    let from = changesFrom;
    let to = changesTo;
    if (second && from && from.revision !== entry.revision) {
      to = to?.revision === entry.revision ? null : entry;
    } else if (!second && from?.revision === entry.revision && !to && showingChanges) {
      editor.hideChanges();
      return;
    } else {
      from = entry;
      to = null;
    }
    // From the older to the newer, whichever was picked first.
    if (to && Date.parse(to.timestamp) < Date.parse(from!.timestamp)) [from, to] = [to, from];
    const request = ++changesRequest;
    const file = path;
    try {
      const [fromText, toText] = await Promise.all([revisionText(from!, file), to ? revisionText(to, file) : null]);
      if (request !== changesRequest || path !== file) return;
      await showChangesFrom(fromText, entryLabel(from!), to && toText !== null ? { text: toText, label: entryLabel(to) } : undefined);
      changesFrom = from;
      changesTo = to;
    } catch (error) {
      if (request === changesRequest) await showError(error);
    }
  }

  /** Changes from the file as published in `version` of its folder to the text on screen; false when it wasn't in it. */
  async function showChangesSinceVersion(version: number, label = `version ${version}`): Promise<boolean> {
    if (!path) return false;
    const file = path;
    const request = ++changesRequest;
    const entry = await findPublishedEntry(file, version);
    if (!entry || request !== changesRequest || path !== file) return false;
    const text = await revisionText(entry, file);
    if (request !== changesRequest || path !== file) return false;
    await showChangesFrom(text, label);
    changesFrom = entry;
    changesTo = null;
    return true;
  }

  /** The policy bar's buttons: changes since an earlier published version. */
  async function changesSince(version: number, label: string) {
    try {
      if (!(await showChangesSinceVersion(version, label))) {
        await message(`This file isn't in version ${version} of its folder, so there is nothing to compare with.`, { title: 'Slate Viewer', kind: 'info' });
      }
    } catch (error) {
      await showError(error);
    }
  }

  /**
   * The ± Changes toggle (and Ctrl+Shift+D): a draft shows its changes since the published
   * version; a published text, its changes since the version before; any other file, its changes
   * since it was last saved to the space (or, when it is that, since the save before).
   */
  async function showDefaultChanges() {
    if (!editor || !path) return;
    const file = path;
    const request = ++changesRequest;
    const stale = () => request !== changesRequest || path !== file;
    try {
      const found = currentPolicy;
      if (found?.file) {
        const { folder, file: published } = found;
        if (publishedView?.path !== file && published.draft && published.publishedFile) {
          const text = await backend.sync.show(published.publishedFile, folder.revision);
          if (stale()) return;
          await showChangesFrom(text, `version ${folder.version}`);
          return;
        }
        if (folder.version > 1 && (await showChangesSinceVersion(folder.version - 1))) return;
        if (stale()) return;
      }
      const page = await fileHistory(file, 0);
      if (stale()) return;
      const usable = page.entries.filter(entry => entry.operation !== 'delete' && entry.file);
      const current = editor.getMarkdown();
      for (const [index, entry] of usable.slice(0, 2).entries()) {
        const text = await revisionText(entry, file);
        if (stale()) return;
        if (index === 0 && sameText(text, current) && usable.length > 1) continue;
        await showChangesFrom(text, entryLabel(entry));
        changesFrom = entry;
        changesTo = null;
        return;
      }
      await message('There is no earlier version of this file to compare with yet.', { title: 'Slate Viewer', kind: 'info' });
    } catch (error) {
      if (!stale()) await showError(error);
    }
  }

  async function toggleChanges() {
    if (!editor) return;
    if (editor.isShowingChanges()) editor.hideChanges();
    else if (historyFile) await showDefaultChanges();
  }

  function onChangesEnd(_detail: SlateChangesEndDetail) {
    syncFormView();
    changesRequest += 1;
    showingChanges = false;
    changesFrom = null;
    changesTo = null;
  }

  // Slate's ± Changes toggle, for files that have a history in the space. The website has its own
  // in the title bar instead (0.38.0), so a page being read has no toolbar above it.
  $effect(() => {
    const offered = historyFile !== null && !web;
    editor?.setChangesToggle(offered ? () => showDefaultChanges() : null);
  });

  // ---- Published versions and read confirmations (Metatrash 0.48.0) ------------------

  /** The space's published folders and what this person still has to read, from mtsync. */
  let policies = $state<Policies | null>(null);
  /** Why they couldn't be read (mtsync too old, signed out), shown on files in a publishing folder. */
  let policiesProblem = $state<string | null>(null);
  /** The open file shows its published text rather than the file on disk. */
  let publishedView = $state<{ path: string; version: number; revision: string } | null>(null);
  /** Files whose draft the person chose to see in this window. */
  const draftChosen = new Set<string>();
  let confirming = $state(false);
  let policiesTimer: ReturnType<typeof setTimeout> | undefined;
  let policiesRequest = 0;
  let publishedRequest = 0;

  const unreadFiles = $derived(outstandingFiles(policies));
  /** What the account icon's red number stands for (0.35.2), such as "2 to review and 1 sent back". */
  const todoText = $derived.by(() => {
    const said = [
      policies?.outstanding ? `${policies.outstanding} to read` : '',
      policies?.toReview.length ? `${policies.toReview.length} to review` : '',
      policies?.toFix.length ? `${policies.toFix.length} sent back to you` : '',
    ].filter(Boolean);
    return said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said[said.length - 1]}` : said[0] ?? '';
  });
  /** What waits in each of the person's spaces (website, Metatrash 0.95.22); null where it can't be asked. */
  let accountTodo = $state<AccountTodo | null>(null);
  let accountTodoAt = 0;
  let accountTodoRequest = 0;

  async function loadAccountTodo() {
    if (!web || !signedIn || Date.now() - accountTodoAt < 20_000) return;
    accountTodoAt = Date.now();
    const request = ++accountTodoRequest;
    try {
      const found = await fetchAccountTodo();
      if (request === accountTodoRequest) accountTodo = found;
    } catch { /* keep what was known */ }
  }

  /** The open space's entry in the account-wide answer, which its own live answer replaces. */
  function sameSpace(a: string, b: string | undefined | null): boolean {
    return !!b && a.toLowerCase() === b.toLowerCase();
  }

  /** The account icon's red number (0.36.0): every space's, with the open one's as it is now. */
  const todoCount = $derived.by(() => {
    const here = thingsToDo(policies);
    if (!accountTodo) return here;
    const listed = accountTodo.spaces.find(sp => sameSpace(sp.space, openedSpace?.space));
    return accountTodo.total - (listed ? listed.toRead + listed.toReview + listed.sentBack : 0) + here;
  });

  /** The account menu's lines: each space with something waiting, linked to it. Failed agent runs get a
   *  line of their own that opens the list of what failed in Files (#failed-runs, Metatrash 0.153.0). */
  const todoSpaces = $derived.by(() => {
    // Failed agent runs come only from the account-wide answer (Metatrash 0.152.0), the open space's too.
    const hereFailed = accountTodo?.spaces.find(sp => sameSpace(sp.space, openedSpace?.space))?.failedRuns ?? 0;
    const hereCounts = { toRead: policies?.outstanding ?? 0, toReview: policies?.toReview.length ?? 0, sentBack: policies?.toFix.length ?? 0 };
    if (!accountTodo) return todoText ? [{ text: `${todoText} in this space`, href: null as string | null }] : [];
    const lines: { text: string; href: string | null }[] = [];
    let hereListed = false;
    for (const sp of accountTodo.spaces) {
      const here = sameSpace(sp.space, openedSpace?.space);
      hereListed ||= here;
      const name = here ? 'This space' : sp.name || sp.space;
      const words = todoWords(here ? hereCounts : { ...sp, failedRuns: 0 });
      if (words) lines.push({ text: `${name}: ${words}`, href: here ? null : `/spaces/${sp.space}/` });
      const failed = here ? hereFailed : sp.failedRuns ?? 0;
      if (failed) lines.push({ text: `${name}: ${failedRunsWords(failed)}`, href: here ? '#failed-runs' : `/spaces/${sp.space}/#failed-runs` });
    }
    if (!hereListed && todoText && openedSpace) lines.unshift({ text: `This space: ${todoText}`, href: null });
    return lines;
  });

  const currentPolicy = $derived(currentRelative !== null && !isSpaceFolderFile(currentRelative) ? policyFor(policies, currentRelative) : null);
  /** A publishing folder (by its settings) holds the open file, but mtsync couldn't say more. */
  const policyNotice = $derived.by(() => {
    if (!policiesProblem || policies || currentRelative === null || isSpaceFolderFile(currentRelative)) return null;
    const rel = currentRelative;
    return descriptions.some(d => d.publishedVersion && rel.startsWith(d.folder)) ? policiesProblem : null;
  });

  async function loadPolicies() {
    clearTimeout(policiesTimer);
    const space = openedSpace;
    if (!space) return;
    const request = ++policiesRequest;
    try {
      const found = await fetchPolicies(space.folder);
      if (request !== policiesRequest || openedSpace?.folder !== space.folder) return;
      policies = found;
      policiesProblem = null;
    } catch (error) {
      if (request !== policiesRequest || openedSpace?.folder !== space.folder) return;
      // Keep what was known (offline for a moment); an older mtsync or server just has none.
      policiesProblem = String(error);
    }
    void loadAccountTodo();
    await syncPublishedView();
  }

  /** Asks again shortly, once a burst of changes (a sync pass) has settled. */
  function schedulePolicies(delay = 3000) {
    if (!openedSpace) return;
    clearTimeout(policiesTimer);
    policiesTimer = setTimeout(() => void loadPolicies(), delay);
  }

  // Published versions can change without a file changing here (someone confirms, a new member).
  $effect(() => {
    if (!openedSpace?.folder) return;
    const timer = setInterval(() => void loadPolicies(), 5 * 60_000);
    return () => clearInterval(timer);
  });

  // The red number on the taskbar button: published files this person still has to read, and
  // forms waiting for them (copies to review, forms sent back; Metatrash 0.95.20).
  $effect(() => {
    void setAttentionBadge(todoCount).catch(() => {});
  });

  // The other spaces' count (website): when signed in, and every five minutes.
  $effect(() => {
    if (!web || !signedIn) return;
    void loadAccountTodo();
    const timer = setInterval(() => void loadAccountTodo(), 5 * 60_000);
    return () => clearInterval(timer);
  });

  /**
   * Shows the open file's published text when it has a draft (unless the person chose the draft),
   * and goes back to the file when it no longer has one.
   */
  async function syncPublishedView() {
    if (!editor || !path) return;
    const target = path;
    const found = currentPolicy;
    const file = found?.file;
    const want = !!(found && file?.draft && file.publishedFile && !draftChosen.has(target));
    const showing = publishedView?.path === target ? publishedView : null;
    if (showing && want && showing.revision === found!.folder.revision) return;
    if (showing && !want) { await showFileOnDisk(); return; }
    if (!want || dirty) return;
    const request = ++publishedRequest;
    let text: string;
    try {
      text = await backend.sync.show(file!.publishedFile!, found!.folder.revision);
    } catch (error) {
      logFault('published', String(error));
      return;
    }
    if (request !== publishedRequest || path !== target || dirty) return;
    if (editor.isShowingChanges()) editor.hideChanges();
    publishedView = { path: target, version: found!.folder.version, revision: found!.folder.revision };
    await editor.setMarkdown(text);
    baseline = editor.getMarkdown();
    dirty = false;
    checkForm();
  }

  /** Back from the published text to the file as it is now. */
  async function showFileOnDisk() {
    if (!path) return;
    const target = path;
    try {
      const doc = await backend.files.read(target);
      if (path === target) await reloadFrom(doc);
    } catch (error) {
      await showError(error);
    }
  }

  async function showDraft() {
    if (!path) return;
    draftChosen.add(path);
    await showFileOnDisk();
  }

  async function showPublished() {
    if (!path) return;
    if (dirty) {
      await message('Save or undo your changes first, then show the published version.', { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    draftChosen.delete(path);
    await syncPublishedView();
  }

  /** I Have Read This: Metatrash records that this person read the published text. */
  async function confirmRead() {
    const found = currentPolicy;
    if (!found?.file || !path || confirming) return;
    confirming = true;
    try {
      await acknowledge(found.file.file ?? path, found.folder.version);
      await loadPolicies();
    } catch (error) {
      await loadPolicies();
      await showError(error);
    } finally {
      confirming = false;
    }
  }

  // ---- Forms (Metatrash 0.49.0, Slate 0.19.0) ------------------------------------------
  // A form's Preview is the form, ready to fill in (Slate's inPreview fill mode); Edit and
  // Source show the template. Where it can't be sent from here, the fields show greyed out.

  /** The open document as a form template (front matter with a form key), or null. */
  let currentForm = $state<SlateForm | null>(null);
  /** The open note was converted from an upload (0.91.0): where its original is. */
  let convertedPage = $state<ConvertedPage | null>(null);
  /** The answers kept on this computer for the open form, until they are sent. */
  let formDraft = $state<FormDraft | null>(null);
  /** What this window sent for the open form, shown on its bar until another file opens. */
  let sentForm = $state<{ path: string; receipt: Receipt } | null>(null);
  /** The form being filled in: the file its draft belongs to (null when not filling). */
  let fillingPath: string | null = null;
  /** Slate shows the form with its inputs (fill mode). */
  let filling = $state(false);
  /** Fill mode shows the fields greyed out: the form can't be sent from here just now. */
  let fillReadOnly = $state(false);
  /** Edit, Preview or Source, as Slate last reported it. */
  let workspaceMode = $state<SlateWorkspaceMode>('preview');

  // ---- CSV and TSV as a grid (0.58.0) ------------------------------------------------
  /** Bumped whenever a document is (re)loaded, so the grid reads its text again. */
  let gridRevision = $state(0);
  // Preview shows the grid read-only, Edit the same grid editable, Source the text (0.60.0, Dave).
  const gridShown = $derived(!!path && isGridName(path) && workspaceMode !== 'source' && !picture);
  const gridEditable = $derived.by(() => workspaceMode === 'edit' && !readOnly && !lockReason);
  let gridText = $state('');
  $effect(() => {
    if (!gridShown) return;
    void gridRevision;
    gridText = untrack(() => editor?.getMarkdown() ?? diskText ?? '');
  });

  // ---- Canvas boards (0.98.0, Obsidian release H) ---------------------------------------
  // A .canvas file shows as a board in Preview (read only) and Edit; Source shows its JSON.
  const canvasShown = $derived(!!path && /\.canvas$/i.test(path) && workspaceMode !== 'source' && !picture);
  const canvasEditable = $derived.by(() => workspaceMode === 'edit' && !readOnly && !lockReason);
  let canvasText = $state('');
  let canvasTheme = $state('light');
  $effect(() => {
    if (!canvasShown) return;
    void gridRevision;
    canvasText = untrack(() => editor?.getMarkdown() ?? diskText ?? '');
    void theme;
    canvasTheme = document.documentElement.dataset.theme || 'light';
  });

  async function onCanvasChange(text: string) {
    if (!editor) return;
    canvasText = text;
    await editor.setMarkdown(text);
    dirty = missingOnDisk || editor.getMarkdown() !== baseline;
  }

  /** Draws a canvas card's Markdown as Preview does (Slate 0.39.0 renderInto). */
  async function canvasRender(element: HTMLElement, markdown: string): Promise<unknown> {
    // The board can show before Slate has mounted the file: wait for it (up to 10 s).
    for (let i = 0; i < 100 && !editor?.renderInto; i++) await new Promise(r => setTimeout(r, 100));
    if (editor?.renderInto) return editor.renderInto(element, markdown, { footnotes: false });
    element.textContent = markdown;
  }

  /** A canvas file card's note (path from the top of the folder, as JSON Canvas writes it). */
  async function canvasNote(file: string): Promise<string | null> {
    if (!root) return null;
    try {
      return (await backend.files.read(joinPath(root, file))).text;
    } catch {
      return null;
    }
  }

  // ---- Boards and bases in notes (0.98.0, Slate 0.39.0; Dave 2026-12-14) -------------------------
  // Obsidian's own files, never a copy: ![[Board.canvas]] draws the companion board in the note,
  // editable where the note is; a .base file opens as its views (Slate 0.41.0); Insert Canvas makes a board.

  /** Slate's ![[x.canvas]]: the board drawn into `element`; the function Slate calls to take it away. */
  async function drawBoardIn(element: HTMLElement, name: string, editable: boolean): Promise<() => void> {
    const found = await companionFile(name);
    if (!found || !/\.canvas$/i.test(found)) throw new Error(`There is no board ${name} in this space, or you can't read it.`);
    const component = mount(BoardEmbed, {
      target: element,
      props: {
        name,
        editable: editable && canWriteBoards(),
        theme: document.documentElement.dataset.theme || 'light',
        files: sidebarFiles,
        load: async () => (await backend.files.read(found)).text,
        save: async (text: string) => { await backend.files.write(found, text, false); },
        readNote: canvasNote,
        fileUrl: (file: string) => (root ? backend.files.url(joinPath(root, file)) : ''),
        render: canvasRender,
        onOpenBoard: (newWindow: boolean) => { void openBoardFile(found, newWindow); },
        onOpen: (file: string, newWindow: boolean) => void openFromFolder(file, { newWindow }),
        onWikiLink: (link: string, newWindow: boolean) => void followWikiLink(link, newWindow),
        onLink: (url: string) => void backend.opener.url(url).catch(showError),
      },
    });
    return () => { void unmount(component); };
  }

  /**
   * A board or base a note embeds: by name in the space (resolveWikiLink), or else in the note's own
   * hidden .mt.assets/ (Files leaves hidden folders out unless Show Hidden is on), as a full path.
   */
  async function companionFile(name: string): Promise<string | null> {
    const found = embeddedFile(name);
    if (found && (await backend.files.read(found).then(() => true, () => false))) return found;
    const docFolder = folder();
    if (!docFolder) return null;
    for (const candidate of [joinPath(docFolder, `${ATTACHMENT_FOLDER}/${name}`), joinPath(docFolder, name)]) {
      if (await backend.files.read(candidate).then(() => true, () => false)) return candidate;
    }
    return null;
  }

  /** Boards in a note change their own file: only where this reader may change files. This is
   *  also whether a base's own setup (its views, columns, filters, card order) is kept: the page. */
  function canWriteBoards(): boolean {
    return !readOnly && !lockReason && !(web && !editing);
  }

  /**
   * Whether notes' properties may be changed from a base, a Kanban board, a calendar or a task list
   * (0.102.0, Dave 2026-12-19): data, apart from the page. On the website that needs no Editing:
   * editors and members who change data only may tick, pick a status and move cards while reading;
   * readers may not. On the desktop it follows the note, as before.
   */
  function canChangeData(): boolean {
    if (!web) return canWriteBoards();
    if (!openedSpace) return false;
    return openedSpace.access !== 'read only' || openedSpace.data === true;
  }

  async function openBoardFile(full: string, newWindow: boolean) {
    const relative = root ? relativeIn(root, full) : null;
    if (relative !== null) await openFromFolder(relative, { newWindow });
    else await openDocument(full);
  }

  /**
   * The Obsidian vault holding `note` (relative to root): the nearest folder above it with a
   * .obsidian/ folder (its app.json, or its workspace.json when there is no app.json), or null.
   */
  const vaultCache = new Map<string, Promise<{ vault: string; appJson: string | null } | null>>();
  function vaultFor(note: string): Promise<{ vault: string; appJson: string | null } | null> {
    const dir = root;
    if (!dir) return Promise.resolve(null);
    const parent = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
    const at = async (folderRel: string): Promise<{ vault: string; appJson: string | null } | null> => {
      const key = `${dir}\n${folderRel}`;
      let known = vaultCache.get(key);
      if (!known) {
        known = (async () => {
          const prefix = folderRel ? `${folderRel}/` : '';
          const app = await backend.files.read(joinPath(dir, `${prefix}.obsidian/app.json`)).then(d => d.text, () => null);
          if (app !== null) return { vault: folderRel, appJson: app };
          const workspace = await backend.files.read(joinPath(dir, `${prefix}.obsidian/workspace.json`)).then(() => true, () => false);
          return workspace ? { vault: folderRel, appJson: null } : null;
        })();
        vaultCache.set(key, known);
      }
      const found = await known;
      if (found) return found;
      return folderRel ? at(parent(folderRel)) : null;
    };
    return at(parent(note));
  }

  /** Where a base's folders start in the space (Slate's baseRoot): the vault's folder, else the top. */
  let baseRootFolder = $state('/');
  $effect(() => {
    const relative = currentRelative;
    if (relative === null) { baseRootFolder = '/'; return; }
    void vaultFor(relative).then(found => {
      if (currentRelative !== relative) return;
      const next = found && found.vault ? `/${found.vault}/` : '/';
      if (next === baseRootFolder) return;
      baseRootFolder = next;
      // Bases drawn before the vault was known are drawn again from it (Slate 0.39.0).
      editor?.refreshCards();
    });
  });

  /** Insert Canvas: a new board beside the note (its .mt.assets/, or the vault's attachments folder) and ![[it]] at the cursor. */
  async function insertCanvas() {
    if (!editor || !canWriteHere || !root || currentRelative === null || !MARKDOWN_EXTENSIONS.includes(extname(currentRelative).toLowerCase())) {
      await message('A board goes in at the cursor in Edit or Source, in a note of a folder or space you can change.', { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    try {
      const found = await vaultFor(currentRelative);
      const noteFolder = currentRelative.includes('/') ? currentRelative.slice(0, currentRelative.lastIndexOf('/')) : '';
      const folderRel = found ? obsidianAttachmentFolder(found.appJson, currentRelative, found.vault) : (noteFolder ? `${noteFolder}/${ATTACHMENT_FOLDER}` : ATTACHMENT_FOLDER);
      const taken = new Set(sidebarFiles.map(f => f.slice(f.lastIndexOf('/') + 1).toLowerCase()));
      const name = boardName(currentRelative, taken);
      if (!web && folderRel) {
        // The desktop writes into the folder: make it first (the website makes folders by itself).
        const parentRel = folderRel.includes('/') ? folderRel.slice(0, folderRel.lastIndexOf('/')) : '';
        await backend.files.createFolder(parentRel ? joinPath(root, parentRel) : root, folderRel.slice(folderRel.lastIndexOf('/') + 1)).catch(() => undefined);
      }
      await backend.files.write(joinPath(root, folderRel ? `${folderRel}/${name}` : name), EMPTY_BOARD, false);
      await refreshFolder();
      if (!editor.insertText(`![[${name}]]\n`)) await message(`The board ${name} is made; put ![[${name}]] where it should show.`, { title: 'Slate Viewer', kind: 'info' });
    } catch (error) {
      await showError(error);
    }
  }

  // ---- Excalidraw drawings (0.101.0, roadmap phase 3) -------------------------------------------
  // A .excalidraw file (Excalidraw's JSON) or an Obsidian .excalidraw.md note (or any note whose front
  // matter says excalidraw-plugin:) shows as the drawing in Preview (look only) and Edit (draw);
  // Source shows its text. ![[Sketch.excalidraw]] draws it inside a note; Insert Drawing makes one.
  let drawingMark = $state(false);
  $effect(() => {
    const current = path;
    void gridRevision;
    drawingMark = !!current && /\.(md|markdown)$/i.test(current) && untrack(() => isDrawingMarkdown(diskText ?? editor?.getMarkdown() ?? ''));
  });
  const drawingShown = $derived(!!path && (isDrawingPath(path) || drawingMark) && workspaceMode !== 'source' && !picture);
  const drawingEditable = $derived.by(() => workspaceMode === 'edit' && !readOnly && !lockReason);
  let drawingText = $state('');
  let drawingRevision = -1;
  $effect(() => {
    if (!drawingShown) return;
    const revision = gridRevision;
    // A file just (re)loaded: its text from disk (the editor gets it a moment later); back from
    // Source: the editor's text, which may have changed there.
    drawingText = untrack(() => {
      const fresh = revision !== drawingRevision;
      drawingRevision = revision;
      return (fresh ? diskText ?? editor?.getMarkdown() : editor?.getMarkdown() ?? diskText) ?? '';
    });
    void theme;
    canvasTheme = document.documentElement.dataset.theme || 'light';
  });

  async function onDrawingChange(text: string) {
    if (!editor) return;
    drawingText = text;
    await editor.setMarkdown(text);
    dirty = missingOnDisk || editor.getMarkdown() !== baseline;
  }

  /** The folder a full path sits in. */
  const parentOf = (full: string) => (full.includes('/') ? full.slice(0, full.lastIndexOf('/')) : '');

  /** A picture a drawing links ([[Pasted image.png]]), beside the drawing or by name in the space, as a data: address. */
  async function drawingPicture(drawing: string, name: string): Promise<string | null> {
    const candidates = [joinPath(parentOf(drawing), name)];
    const byName = embeddedFile(name);
    if (byName) candidates.push(byName);
    for (const candidate of candidates) {
      try {
        const response = await fetch(backend.files.url(candidate));
        if (!response.ok) continue;
        const blob = await response.blob();
        return await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
      } catch {
        // the next place
      }
    }
    return null;
  }

  /** A picture pasted into a .excalidraw.md: saved beside it (its .mt.assets/, or the vault's attachments folder). */
  async function saveDrawingPicture(drawing: string, suggested: string, bytes: Uint8Array): Promise<string | null> {
    if (!canWriteBoards()) return null;
    let folderName = ATTACHMENT_FOLDER;
    const relative = root ? relativeIn(root, drawing) : null;
    if (relative !== null) {
      const found = await vaultFor(relative);
      if (found) {
        // The vault's attachments folder when it sits under the drawing's folder (Obsidian finds pictures by name).
        const target = obsidianAttachmentFolder(found.appJson, relative, found.vault);
        const here = parentOf(relative);
        if (!here) folderName = target;
        else if (target.startsWith(`${here}/`)) folderName = target.slice(here.length + 1);
      }
    }
    return backend.files.saveAttachment(drawing, folderName, suggested, Array.from(bytes));
  }

  /** A drawing a note names: by name in the space, as `name.md` (Obsidian's ![[x.excalidraw]] finds x.excalidraw.md), or in its .mt.assets/. */
  async function drawingOrCompanion(name: string): Promise<string | null> {
    if (!isDrawingPath(name)) return companionFile(name);
    const found = await companionFile(name);
    if (found) return found;
    return /\.excalidraw$/i.test(name) ? companionFile(`${name}.md`) : null;
  }

  /** Slate's ![[x.excalidraw]]: the drawing drawn into `element`; the function Slate calls to take it away. */
  async function drawDrawingIn(element: HTMLElement, name: string, editable: boolean): Promise<() => void> {
    const found = await drawingOrCompanion(name);
    if (!found) throw new Error(`There is no drawing ${name} in this space, or you can't read it.`);
    const component = mount(DrawingEmbed, {
      target: element,
      props: {
        name,
        path: found,
        editable: editable && canWriteBoards(),
        theme: document.documentElement.dataset.theme || 'light',
        load: async () => (await backend.files.read(found)).text,
        save: async (text: string) => { await backend.files.write(found, text, false); },
        loadPicture: (picture: string) => drawingPicture(found, picture),
        savePicture: (suggested: string, _mime: string, bytes: Uint8Array) => saveDrawingPicture(found, suggested, bytes),
        onOpenDrawing: (newWindow: boolean) => { void openBoardFile(found, newWindow); },
        onLink: (link: string, newWindow: boolean) => followDrawingLink(link, newWindow),
      },
    });
    return () => { void unmount(component); };
  }

  /** An element's link in a drawing: [[note]] opens the note, an address opens in the browser. */
  function followDrawingLink(link: string, newWindow: boolean) {
    const wiki = /^\[\[([^\]]+)\]\]$/.exec(link.trim());
    if (wiki) { void followWikiLink(wiki[1], newWindow); return; }
    if (/^(https?:|mailto:)/i.test(link)) { void backend.opener.url(link).catch(showError); return; }
    void followWikiLink(link, newWindow);
  }

  /** Insert Drawing: a new Excalidraw drawing beside the note (like Insert Canvas) and ![[it]] at the cursor. */
  async function insertDrawing() {
    if (!editor || !canWriteHere || !root || currentRelative === null || !MARKDOWN_EXTENSIONS.includes(extname(currentRelative).toLowerCase())) {
      await message('A drawing goes in at the cursor in Edit or Source, in a note of a folder or space you can change.', { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    try {
      const found = await vaultFor(currentRelative);
      const noteFolder = parentOf(currentRelative);
      const folderRel = found ? obsidianAttachmentFolder(found.appJson, currentRelative, found.vault) : (noteFolder ? `${noteFolder}/${ATTACHMENT_FOLDER}` : ATTACHMENT_FOLDER);
      const taken = new Set(sidebarFiles.map(f => f.slice(f.lastIndexOf('/') + 1).toLowerCase()));
      const name = drawingName(currentRelative, taken);
      if (!web && folderRel) {
        const parentRel = parentOf(folderRel);
        await backend.files.createFolder(parentRel ? joinPath(root, parentRel) : root, folderRel.slice(folderRel.lastIndexOf('/') + 1)).catch(() => undefined);
      }
      await backend.files.write(joinPath(root, folderRel ? `${folderRel}/${name}` : name), newDrawingText(name), false);
      await refreshFolder();
      // Obsidian's way: the link leaves .md off (![[Note drawing.excalidraw]] finds Note drawing.excalidraw.md).
      const link = name.replace(/\.md$/i, '');
      if (!editor.insertText(`![[${link}]]\n`)) await message(`The drawing ${name} is made; put ![[${link}]] where it should show.`, { title: 'Slate Viewer', kind: 'info' });
    } catch (error) {
      await showError(error);
    }
  }

  /** A .base file (Obsidian's bases) shows as its grid cards unless View › Source is on. */
  /** A .base file (Obsidian's bases) shows as its views unless View › Source is on. */
  const baseShown = $derived(!!path && /\.base$/i.test(path) && workspaceMode !== 'source' && !picture);
  let baseText = $state('');
  $effect(() => {
    if (!baseShown) return;
    void gridRevision;
    baseText = untrack(() => editor?.getMarkdown() ?? diskText ?? '');
    void theme;
    canvasTheme = document.documentElement.dataset.theme || 'light';
  });

  // Bases on the page follow reading and editing (0.101.2): reading can't change notes or save views.
  $effect(() => {
    void readOnly;
    void editing;
    void lockReason;
    void openedSpace?.access;
    void openedSpace?.data;
    untrack(() => queueMicrotask(repaintBases));
  });

  /** Draws the base's text as Slate's cards into `element` (Slate 0.39.0). */
  function drawBase(element: HTMLElement, what: { text: string; root: string }) {
    const draw = async (t: string) => {
      for (let i = 0; i < 100 && !editor?.renderInto; i++) await new Promise(r => setTimeout(r, 100));
      if (!editor?.renderInto) { element.textContent = t; return; }
      const fence = '`'.repeat(Math.max(4, ...[...t.matchAll(/`{3,}/g)].map(m => m[0].length + 1)));
      await editor.renderInto(element, `${fence}base\n${t.replace(/\n$/, '')}\n${fence}\n`, { footnotes: false, title: false, properties: false, saveBase: saveBaseFile });
    };
    void draw(what.text);
    return { update: (next: { text: string; root: string }) => void draw(next.text) };
  }

  /** A change to one of the open .base file's views (Slate 0.41.0): the file's new text, saved like an edit. */
  async function saveBaseFile(text: string) {
    if (!editor || readOnly || lockReason || (web && !editing)) throw new Error('Turn editing on to change this lens.');
    await replaceText(text);
    dirty = missingOnDisk || editor.getMarkdown() !== baseline;
  }

  /**
   * The open document's whole text becomes `text`, as typing would change it (0.101.2): with live
   * editing on, only typing reaches the server, so a view changed in a .base file and then Reading
   * switched on before the autosave was lost. The part that changed is replaced; setMarkdown is
   * kept for an editor that can't (not editing, an older Slate).
   */
  async function replaceText(text: string) {
    if (!editor) return;
    const now = editor.getMarkdown();
    if (now === text) return;
    let from = 0;
    while (from < now.length && from < text.length && now[from] === text[from]) from++;
    let end = 0;
    while (end < now.length - from && end < text.length - from && now[now.length - 1 - end] === text[text.length - 1 - end]) end++;
    if (editor.replaceRanges?.([[from, now.length - end, text.slice(from, text.length - end)]])) return;
    await editor.setMarkdown(text);
  }

  /** A change made in the grid: it becomes the document's text, saved like any other edit. */
  async function onGridChange(text: string) {
    if (!editor) return;
    gridText = text;
    await replaceText(text);
    dirty = missingOnDisk || editor.getMarkdown() !== baseline;
  }
  let formSync: Promise<void> = Promise.resolve();
  /** The answers were sent, so ending fill mode keeps no draft. */
  let fillSent = false;
  let submissionsDialog = $state<{ id?: string } | null>(null);
  /**
   * The person's copy of the open form that a reviewer sent back for more information, with the
   * answers sent (Metatrash 0.95.10). Sending the form while there is one replaces that copy.
   */
  let sentBack = $state<{ path: string; receipt: Receipt } | null>(null);
  let formTimer: ReturnType<typeof setTimeout> | undefined;
  let draftTimer: ReturnType<typeof setTimeout> | undefined;

  function checkForm() {
    clearTimeout(formTimer);
    currentForm = editor && path ? editor.getForm() : null;
    const copy = editor && path && !currentForm ? parseFiledCopy(editor.getMarkdown()) : null;
    if (copy?.submission !== filedCopy?.submission) reviewProblem = '';
    // The copy synced back with the review this window saved.
    if (reviewedText && (reviewedText.path !== path || (copy && copy.reviewedAt === parseFiledCopy(reviewedText.text)?.reviewedAt))) reviewedText = null;
    filedCopy = copy;
    formDraft = currentForm && path ? loadDraft(path) : null;
    const inSpace = editor && path && root && !currentForm ? relativeIn(root, path) : null;
    convertedPage = inSpace !== null && editor ? readConvertedPage(inSpace, editor.getMarkdown()) : null;
    syncFormView();
  }

  function scheduleFormCheck() {
    clearTimeout(formTimer);
    formTimer = setTimeout(checkForm, 400);
  }

  /** Why the open form can't be sent from this window, or null. */
  const formUnavailable = $derived.by(() => {
    if (!currentForm || !path) return null;
    if (!placeOf(path)) return 'Open it from its Metatrash space (File > Open Metatrash Space) to fill it in and send it.';
    return null;
  });

  /** Which form to ask about a sent-back copy: its synced folder and path in the space, or ''. */
  const sentBackKey = $derived(currentForm && !currentForm.error && path && openedSpace && currentRelative !== null && !formUnavailable
    ? `${openedSpace.folder}\n${currentRelative}\n${path}` : '');

  $effect(() => {
    const key = sentBackKey;
    untrack(() => void loadSentBack(key));
  });

  /** Asks the space whether the person's newest copy of the open form was sent back. */
  async function loadSentBack(key: string) {
    if (sentBack && sentBack.path !== path) sentBack = null;
    if (!key) return;
    const [folder, relative, file] = key.split('\n');
    let receipt: Receipt | null = null;
    try {
      receipt = await needsInfo(folder, relative);
    } catch {
      return; // Older servers and mtsync have no such state; the form works as before.
    }
    if (sentBackKey !== key) return;
    sentBack = receipt ? { path: file, receipt } : null;
  }

  /** Why the open form shows greyed out instead of ready to fill in, or null. */
  function fillBlocked(): string | null {
    if (formUnavailable) return 'Open it from its Metatrash space to fill it in.';
    if (dirty) return 'Save your changes to the form to fill it in.';
    // In a published folder, the form people fill in is the published one (Metatrash 0.50.0).
    if (currentPolicy?.file?.draft && publishedView?.path !== path) return 'This is a draft of the form. Choose Show Published Version to fill it in.';
    const quiz = currentQuiz?.quiz;
    if (quiz?.status === 'passed') return 'You have passed this quiz.';
    if (quiz?.status === 'waiting') return 'Your answers are waiting for a reviewer to mark them.';
    if (quiz?.status === 'failed' && quiz.retryAt && Date.parse(quiz.retryAt) > quizClock) return `Not passed. You can try again from ${formatWhen(quiz.retryAt)}.`;
    // Metatrash 0.51.0: the policies it covers are read first (readFirst, the default).
    if (quiz?.readFirst && quiz.toRead?.length) return `Read ${quiz.toRead.length === 1 ? 'the policy' : `the ${quiz.toRead.length} policies`} it covers first: ${quiz.toRead.map(p => p.split('/').pop()).join(', ')}.`;
    return null;
  }

  /** The quizzes that cover the open file, with this person's state in each (Metatrash 0.51.0). */
  const coveringQuizzes = $derived(currentRelative !== null ? quizzesCovering(policies, currentRelative) : []);

  /** The open quiz, with this person's state in it (Metatrash 0.50.0). */
  const currentQuiz = $derived(currentPolicy && currentRelative !== null ? quizFor(currentPolicy.folder, currentRelative) : null);
  /** Moves on when a failed quiz can be taken again. */
  let quizClock = $state(Date.now());

  $effect(() => {
    const at = currentQuiz?.quiz.status === 'failed' && currentQuiz.quiz.retryAt ? Date.parse(currentQuiz.quiz.retryAt) : NaN;
    if (!(at > Date.now())) return;
    const timer = setTimeout(() => { quizClock = Date.now(); void loadPolicies(); }, Math.min(at - Date.now() + 1000, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  });

  /** Shows the open form, in Preview, ready to fill in (or greyed out); one at a time. */
  function syncFormView() {
    formSync = formSync.then(applyFormView, applyFormView);
  }

  /** Who is filling in forms on each server, for @name and @email defaults (Metatrash 0.95.19). */
  const formPeople = new Map<string, Promise<{ name: string; email: string }>>();
  function formPerson(): Promise<{ name: string; email: string }> {
    const server = web ? location.origin : (openedSpace?.server ?? DEFAULT_SERVER);
    let person = formPeople.get(server);
    if (!person) {
      person = backend.sync.whoami(web ? null : server).then(text => {
        const who = text ? JSON.parse(text) : null;
        return { name: typeof who?.account === 'string' ? who.account : '', email: typeof who?.email === 'string' ? who.email : '' };
      });
      // Asked again next time when it couldn't say.
      person.catch(() => formPeople.delete(server));
      formPeople.set(server, person);
    }
    return person.catch(() => ({ name: '', email: '' }));
  }

  async function applyFormView() {
    if (!editor) return;
    const mode = editor.getWorkspaceMode();
    workspaceMode = mode;
    const wanted = currentForm !== null && !currentForm.error && path !== null && mode === 'preview'
      && !editor.isShowingChanges() && !editor.isComparing();
    if (!wanted || !path) return;
    const blocked = fillBlocked();
    const readOnly = blocked !== null;
    if (filling && fillingPath === path && fillReadOnly === readOnly) return;
    if (filling) {
      // Another way of showing the same form: keep what was typed.
      clearTimeout(draftTimer);
      if (fillingPath && !fillReadOnly && !fillSent) saveDraft(fillingPath, editor.getFormAnswers());
    }
    const draft = readOnly ? null : loadDraft(path);
    const sent = sentForm?.path === path;
    fillingPath = path;
    fillReadOnly = readOnly;
    fillSent = false;
    try {
      filling = true;
      const person = readOnly ? undefined : await formPerson();
      // A workflow template (Collumii, 0.54.0): the sender fills in the first section only.
      const first = web && currentForm?.workflow ? currentForm.sections[0]?.id : undefined;
      await editor.startFill({
        inPreview: true,
        readOnly,
        person,
        ...(first ? { section: first } : {}),
        answers: draft?.answers,
        status: blocked
          ?? (draft ? draft.note ?? `Your draft from ${formatWhen(new Date(draft.savedAt).toISOString())}.`
            : sent ? 'Sent. You can fill it in again to send another.'
              : 'Your answers are kept on this computer until you send them.'),
      });
    } catch (error) {
      fillingPath = null;
      filling = false;
      console.error(error);
    }
  }

  // Saving, a lost space or the published text decide whether the form can be filled in.
  $effect(() => {
    void [dirty, formUnavailable, publishedView, currentQuiz?.quiz.status, currentQuiz?.quiz.retryAt, currentQuiz?.quiz.toRead?.length, currentPolicy?.file?.draft, quizClock];
    untrack(() => { if (currentForm) syncFormView(); });
  });

  /** Fill In from Edit or Source: the form is filled in in Preview. */
  async function fillInForm() {
    if (!editor || !currentForm) return;
    if (editor.getWorkspaceMode() !== 'preview') await setMode('preview');
    syncFormView();
  }

  function onFormInput(answers: SlateFormAnswers) {
    const file = fillingPath;
    if (!file || fillReadOnly) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      saveDraft(file, answers);
      if (file === path) formDraft = loadDraft(file);
    }, 600);
  }

  function onFillEnd(detail: SlateFillEndDetail) {
    clearTimeout(draftTimer);
    recordFilling = null;
    recordFillShown = false;
    const file = fillingPath;
    fillingPath = null;
    filling = false;
    if (file && !fillSent && !fillReadOnly) saveDraft(file, detail.answers);
    fillReadOnly = false;
    fillSent = false;
    if (file === path) formDraft = file ? loadDraft(file) : null;
    // After sending, the form comes back empty, ready for another.
    if (detail.reason === 'host' && file === path) syncFormView();
  }

  /** Send: mtsync checks the template is the one on screen, and Metatrash files the copy. */
  async function sendForm(detail: SlateFormSubmitDetail) {
    if (!editor || !fillingPath) return;
    const file = fillingPath;
    editor.setFormStatus('Sending…', { busy: true });
    // A form in a published folder is sent as published, in this version of its folder.
    const relative = spaceRelative(file);
    const published = relative !== null ? policyFor(policies, relative) : null;
    const version = published?.file && !(published.file.draft && publishedView?.path !== file) ? published.folder.version : undefined;
    const resends = sentBack?.path === file ? sentBack.receipt.id : undefined;
    if (web && currentForm?.workflow && relative !== null && openedSpace) {
      await sendWorkflow(file, openedSpace.space, relative, detail.answers);
      return;
    }
    let result;
    try {
      result = await submitForm(file, detail.answers, version, resends);
    } catch (error) {
      editor.setFormStatus(String(error), { kind: 'error', busy: false });
      return;
    }
    if (fillingPath !== file) return;
    if (result.ok) {
      fillSent = true;
      clearDraft(file);
      sentForm = { path: file, receipt: result.receipt };
      if (sentBack?.path === file) sentBack = null;
      editor.endFill();
      // A guided tour waiting for this form carries on (0.73.0).
      tourRunner.event(`form-submitted ${result.receipt.form}`);
      // Sending it counted as reading it, a quiz was marked or a form sent back was sent again:
      // the dots and the bars catch up.
      void loadPolicies();
      return;
    }
    const { code, message: text, fields } = result.error;
    if (code === 'invalid_answers' && fields?.length) {
      editor.setFormProblems(fields);
      editor.setFormStatus(fields.length === 1 ? '1 answer needs fixing.' : `${fields.length} answers need fixing.`, { kind: 'error', busy: false });
    } else if (code === 'template_changed') {
      editor.setFormStatus(version !== undefined
        ? 'A new version of this form was published since it was opened. Wait for it to sync, check your answers and send again.'
        : 'This form was changed in the space since it was opened. Wait for it to sync, check your answers and send again.', { kind: 'error', busy: false });
      void loadPolicies();
    } else if (code === 'not_needs_info') {
      // The reviewer changed their mind, or it was sent again from elsewhere: send it as a new copy.
      if (sentBack?.path === file) sentBack = null;
      editor.setFormStatus(`${text} Choose Send to send it as a new copy.`, { kind: 'error', busy: false });
    } else if (['quiz_passed', 'quiz_waiting', 'retry_later', 'not_published', 'read_first'].includes(code)) {
      editor.setFormStatus(text, { kind: 'error', busy: false });
      void loadPolicies();
    } else {
      editor.setFormStatus(text || 'The form could not be sent.', { kind: 'error', busy: false });
    }
  }

  async function discardDraft() {
    if (!path) return;
    const choice = await message('Forget the answers saved on this computer for this form?', {
      title: 'Slate Viewer',
      kind: 'warning',
      buttons: { ok: 'Discard Draft', cancel: 'Keep' },
    });
    if (choice !== 'Discard Draft' || !path) return;
    clearTimeout(draftTimer);
    clearDraft(path);
    formDraft = null;
    if (editor?.isFilling() && fillingPath === path && !fillReadOnly) {
      await editor.setFormAnswers({});
      editor.setFormStatus('Your answers are kept on this computer until you send them.');
    }
  }

  /** After a failed quiz: the answers last sent, with the wrong ones marked (only which, never the right answer). */
  async function fixAnswers() {
    if (!editor || !path || !openedSpace || !currentRelative || !editor.isFilling() || fillReadOnly) return;
    const target = path;
    const relative = currentRelative;
    let last: Receipt | null = null;
    try {
      const found = (await fetchReceipts(openedSpace.folder)).find(r => r.template === relative && r.quiz);
      if (found) last = await fetchReceipt(openedSpace.folder, found.id);
    } catch (error) {
      editor.setFormStatus(String(error), { kind: 'error' });
      return;
    }
    if (path !== target || !editor.isFilling()) return;
    if (!last?.answers) {
      editor.setFormStatus('Your last answers to this quiz could not be found.', { kind: 'error' });
      return;
    }
    await editor.setFormAnswers(last.answers);
    saveDraft(target, editor.getFormAnswers());
    formDraft = loadDraft(target);
    const wrong = Object.entries(last.marks ?? {}).filter(([, m]) => m === false).map(([name]) => ({ name, message: 'This answer was not right.' }));
    editor.setFormProblems(wrong);
    editor.setFormStatus(wrong.length === 1 ? 'Your last answers: 1 was not right.' : `Your last answers: ${wrong.length} were not right.`);
  }

  /** A form sent back for more information: the answers as sent, to change and send again. */
  async function fixSentBack() {
    const back = sentBack;
    if (!editor || !path || !back || back.path !== path || !editor.isFilling() || fillReadOnly) return;
    if (!back.receipt.answers) {
      editor.setFormStatus('The answers you sent could not be found. Fill the form in again and choose Send.', { kind: 'error' });
      return;
    }
    await editor.setFormAnswers(back.receipt.answers);
    saveDraft(path, editor.getFormAnswers());
    formDraft = loadDraft(path);
    editor.setFormProblems([]);
    editor.setFormStatus('Your answers as you sent them. Change what the reviewer asked for, then choose Send.');
  }

  /** After a failed quiz: an empty form. */
  async function startAgain() {
    if (!editor || !path || !editor.isFilling() || fillReadOnly) return;
    clearTimeout(draftTimer);
    clearDraft(path);
    formDraft = null;
    await editor.setFormAnswers({});
    editor.setFormProblems([]);
    editor.setFormStatus('Your answers are kept on this computer until you send them.');
  }

  // ---- Workflows (Collumii, Enterprise; Viewer 0.54.0) ------------------------------------
  // A form whose front matter names a workflow file is sent a section at a time: the sender fills
  // in the first, and each person after gets a task file (a record pointer) in their Private space.
  // Opening one shows the record (the site reads the pointer as it) with the record bar above it.

  /** The open space's record pointers (workflow task and record files), path -> record ID. */
  let recordFiles = $state<Record<string, string>>({});

  // The Private space's files, listed beside the open space while its section shows or a search
  // looks there (0.55.0). In the Private space itself, Files has them already.
  let privateFiles = $state<string[]>([]);
  let privateEmptyFolders = $state<string[]>([]);
  let privateRecords = $state<Record<string, string>>({});
  let privateTruncated = $state(false);
  let privateProblem = $state('');
  /** Task files (record pointers) whose record is new or changed for the person: bold, like unread files. */
  let unreadTasks = $state<string[]>([]);
  let privateRequest = 0;
  let privateVirtual = $state<Record<string, VirtualFile>>({});
  let privateDescriptions = $state<FolderDescription[]>([]);
  const privateSidebarFiles = $derived.by(() => {
    const listed = new Set(privateFiles);
    const extra = Object.keys(privateVirtual).filter(f => !listed.has(f));
    return extra.length ? [...privateFiles, ...extra] : privateFiles;
  });
  /** The Private space as the folder properties dialog takes a space. */
  const privatePlace = $derived(privateSpace && privateRoot
    ? { space: privateSpace.space, server: openedSpace?.server ?? DEFAULT_SERVER, access: 'read and write', folder: privateRoot, state: '' } : null);

  // ---- The Private space isn't opened as a space (Dave, slice 3c, 0.56.0) ------------
  // It is always beside the open space, in its own section. An address that opens it (an old link,
  // a bookmark) goes to the last other space instead, with the file it named open beside it.
  const BESIDE_KEY = 'metatrash.openBeside';

  $effect(() => {
    if (!web || !privateSpace || !inPrivateSpace) return;
    untrack(() => {
      const own = siteSession?.spaces.find(s => s.owned && !s.privateSpace)?.space;
      const target = lastOtherSpace(privateSpace.space) ?? own ?? 'public';
      const base = spaceAddress(privateSpace.space);
      const address = decodeURIComponent(location.pathname);
      const rel = address.startsWith(decodeURIComponent(base)) ? address.slice(decodeURIComponent(base).length) : '';
      try {
        if (rel && !rel.endsWith('/')) sessionStorage.setItem(BESIDE_KEY, `${privateRoot}/${rel}`);
        else sessionStorage.setItem(BESIDE_KEY, '');
      } catch { /* private window: the section still opens */ }
      setSection('private', true);
      location.replace(spaceAddress(target));
    });
  });

  // The file an address of the Private space named, opened beside this space once it is ready.
  let besideHandled = false;
  $effect(() => {
    if (!web || !privateRoot || inPrivateSpace || !root || !editor || besideHandled) return;
    besideHandled = true;
    let wanted: string | null = null;
    try { wanted = sessionStorage.getItem(BESIDE_KEY); sessionStorage.removeItem(BESIDE_KEY); } catch { /* nothing kept */ }
    if (wanted === null) return;
    const at = privateRoot;
    untrack(() => {
      setSection('private', true);
      if (wanted && wanted.startsWith(at + '/')) setTimeout(() => void openFromFolder(wanted!.slice(at.length + 1), {}, at), 400);
    });
  });

  // ---- Working in the Private space section (slice 3c, 0.56.0) ------------------------
  // The same actions as Files, on the Private space. Each refreshes that section afterwards and,
  // when the document open beside moves or goes, follows it.

  async function privateCreate(noteName: string, relativeFolder: string, template: string | null = null): Promise<boolean> {
    const at = privateRoot;
    if (!at) return false;
    const inFolder = relativeFolder ? joinPath(at, relativeFolder) : at;
    const problem = spacePathProblem(relativeFolder ? `${relativeFolder}/${withOwnExtension(noteName)}` : withOwnExtension(noteName));
    if (problem) { await message(problem, { title: 'Slate Viewer', kind: 'warning' }); return false; }
    try {
      const created = template && backend.files.createFromTemplate
        ? await backend.files.createFromTemplate(inFolder, joinPath(at, template), noteName.trim(), localClock())
        : await backend.files.createNote(inFolder, noteName, noteName);
      await listPrivate();
      await openNewNote(created);
      tourRunner.event('note-created');
      return true;
    } catch (error) {
      await showError(error);
      return false;
    }
  }

  async function privateTemplates(relativeFolder: string): Promise<{ templates: string[]; defaultTemplate: string }> {
    const at = privateRoot;
    if (!at) return { templates: [], defaultTemplate: '' };
    const folder = relativeFolder ? relativeFolder.replace(/\/?$/, '/') : '';
    const texts = new Map(await Promise.all(folderChain(folder).map(async f =>
      [f, await backend.files.read(joinPath(at, f + SETTINGS_FILE)).then(d => d.text, () => null)] as const)));
    const found = templatesOf(texts, folder);
    const exists = (p: string) => privateTruncated || privateFiles.includes(p);
    return { templates: found.templates.filter(exists), defaultTemplate: found.defaultTemplate && exists(found.defaultTemplate) ? found.defaultTemplate : '' };
  }

  async function privateSuggestName(template: string): Promise<string> {
    if (!privateRoot) return '';
    const [doc, person] = await Promise.all([backend.files.read(joinPath(privateRoot, template)), formPerson()]);
    return suggestedName(doc.text, { ...localClock(), name: person.name, email: person.email });
  }

  async function privateCreateFolder(typed: string, relativeFolder: string): Promise<string | null> {
    const at = privateRoot;
    if (!at) return null;
    const rel = relativeFolder ? `${relativeFolder}/${typed}` : typed;
    const problem = spacePathProblem(`${rel}/x.md`);
    if (problem) { await message(problem, { title: 'Slate Viewer', kind: 'warning' }); return null; }
    try {
      await backend.files.createFolder(relativeFolder ? joinPath(at, relativeFolder) : at, typed);
    } catch (error) {
      await showError(error);
      return null;
    }
    privateEmptyFolders = [...privateEmptyFolders, rel];
    void listPrivate();
    tourRunner.event('folder-created');
    return rel;
  }

  /** Why a Private space file can't be renamed, moved or deleted: a task file, or a folder's own files. */
  function privateLockedWhy(relative: string, isFolder: boolean): string | null {
    const inside = (f: string) => f === relative || f.startsWith(relative + '/');
    const tasks = Object.keys(privateRecords).filter(f => (isFolder ? inside(f) : f === relative));
    if (tasks.length && !isFolder) return `${relative} is a workflow task: Collumii keeps it.`;
    if (!isFolder && isSpaceFolderFile(relative)) return `${basename(relative)} belongs to its folder, so it can't be renamed, moved or deleted on its own.`;
    return null;
  }

  async function privateRelocate(relative: string, isFolder: boolean, target: string): Promise<string | null> {
    const at = privateRoot;
    if (!at) return null;
    const locked = privateLockedWhy(relative, isFolder);
    if (locked) { await message(`Can't rename or move it. ${locked}`, { title: 'Slate Viewer', kind: 'info' }); return null; }
    const problem = spacePathProblem(isFolder ? `${target}/x.md` : target);
    if (problem) { await message(problem, { title: 'Slate Viewer', kind: 'warning' }); return null; }
    const from = joinPath(at, relative), to = joinPath(at, target);
    const updateLinks = await askUpdateLinks(from, relative, isFolder);
    if (updateLinks === null) return null;
    const released = await releaseDocument(from);
    try {
      await backend.files.rename(from, to, updateLinks);
    } catch (error) {
      if (released && path) watch(path);
      await showError(error);
      return null;
    }
    if (released && path) { path = to + path.slice(from.length); watch(path); }
    await listPrivate();
    return target;
  }

  async function privateRename(relative: string, isFolder: boolean, typed: string): Promise<string | null> {
    let newName = typed;
    if (!isFolder) {
      const hasExtension = hasOwnExtension(newName);
      const stem = hasExtension ? newName.replace(/\.[^.]+$/, '') : newName;
      newName = stem + (hasExtension ? newName.slice(stem.length) : (/\.[^./]+$/.exec(basename(relative))?.[0] ?? '.md'));
    }
    if (newName === basename(relative)) return relative;
    const parent = relative.slice(0, Math.max(0, relative.lastIndexOf('/')));
    return privateRelocate(relative, isFolder, parent ? `${parent}/${newName}` : newName);
  }

  async function privateDuplicate(relative: string) {
    if (!privateRoot) return;
    try {
      await backend.files.duplicate(joinPath(privateRoot, relative), true);
    } catch (error) {
      await showError(error);
      return;
    }
    await listPrivate();
  }

  async function privateDelete(relative: string, isFolder: boolean) {
    const at = privateRoot;
    if (!at) return;
    const locked = privateLockedWhy(relative, isFolder);
    if (locked) { await message(`Can't delete it. ${locked}`, { title: 'Slate Viewer', kind: 'info' }); return; }
    const lockedFolder = deleteLockOf(await deleteLocksHere(relative, isFolder, at, privateFiles, privateEmptyFolders), relative, isFolder);
    if (lockedFolder !== null) {
      const where = lockedFolder === '' ? 'The top folder of your Private space' : `The folder ${lockedFolder.replace(/\/$/, '')}`;
      await message(`Can't delete it. ${where} is protected from deleting. To delete it, turn that off in the folder's properties (Security) first.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    const target = joinPath(at, relative);
    const notes = isFolder ? privateFiles.filter(f => f.startsWith(relative + '/')).length : 0;
    const lines = [
      isFolder ? `Delete the folder ${basename(relative)} and everything in it${notes ? ` (${notes} file${notes === 1 ? '' : 's'})` : ''}?` : `Delete ${basename(relative)}?`,
      'It is deleted from your Private space. Earlier versions stay in its history.',
    ];
    if (path !== null && within(path, target) && dirty) lines.push(`${name} has unsaved changes, which will be lost.`);
    if ((await message(lines.join('\n\n'), { title: 'Slate Viewer', kind: 'warning', buttons: { ok: 'Delete', cancel: 'Cancel' } })) !== 'Delete') return;
    const released = await releaseDocument(target);
    try {
      await backend.files.trash(target);
    } catch (error) {
      if (released && path) watch(path);
      await showError(error);
      return;
    }
    if (released) await leaveDeletedDocument();
    await listPrivate();
  }

  const isFolderConfigName = isSettingsFile;

  /** A name in `taken` (lower case) that isn't used yet: name, name (2), name (3)… */
  function freeName(wanted: string, taken: Set<string>): string {
    if (!taken.has(wanted.toLowerCase())) return wanted;
    const slash = wanted.lastIndexOf('/');
    const dot = wanted.lastIndexOf('.');
    const cut = dot > slash + 1 ? dot : wanted.length;
    for (let n = 2; n < 1000; n++) {
      const next = `${wanted.slice(0, cut)} (${n})${wanted.slice(cut)}`;
      if (!taken.has(next.toLowerCase())) return next;
    }
    return wanted;
  }

  async function privateUpload(folder: string, items: UploadItem[]) {
    const at = privateRoot;
    if (!at) return;
    if (!(await confirmManyUploads(items.length))) return;
    const taken = new Set(privateSidebarFiles.map(f => f.toLowerCase()));
    for (const { file, path: dropped } of items.map(asDropped)) {
      const rel = freeName(folder ? `${folder}/${dropped}` : dropped, taken);
      taken.add(rel.toLowerCase());
      try {
        await backend.files.upload(joinPath(at, rel), file);
      } catch (error) {
        await showError(error);
        break;
      }
    }
    await listPrivate();
  }

  // ---- Dragging between spaces (slice 3c, 0.56.0) --------------------------------------
  // There is no server route between two spaces, so the website copies through the routes that
  // are there: each file is read from its space and written to the other, a picture or PDF
  // downloaded and stored again. Each step is checked by the server against its own space, as if
  // the person did it by hand. A move deletes the original once every copy is in; its history stays
  // in the space it came from.

  const MAX_ACROSS_FILES = 500;
  const MAX_ACROSS_BYTES = 200 * 1024 * 1024;
  let acrossBusy = $state('');

  async function dropAcross(from: { root: string; path: string; folder: boolean }, toRoot: string | null, toFolder: string, copy: boolean) {
    if (!web || !toRoot || acrossBusy) return;
    const sameSpace = from.root === toRoot;
    const move = !copy && !sameSpace;
    const fromRel = from.path;
    const name = basename(fromRel);
    // What is at the source: its files (hidden ones too), pictures and PDFs, and task files.
    let sourceFiles: string[];
    let sourceVirtual: Record<string, VirtualFile> = {};
    let sourceRecords: Record<string, string>;
    try {
      const listing = await backend.files.list(from.root, true);
      sourceFiles = listing.files;
      sourceRecords = backend.sync.records?.(from.root) ?? {};
      for (const v of await backend.sync.virtual(from.root).catch(() => [] as VirtualFile[])) {
        const rel = relativeIn(from.root, v.file);
        if (rel !== null) sourceVirtual[rel] = v;
      }
    } catch (error) {
      await showError(error);
      return;
    }
    const all = [...new Set([...sourceFiles, ...Object.keys(sourceVirtual)])];
    const picked = from.folder ? all.filter(f => f.startsWith(fromRel + '/')) : all.filter(f => f === fromRel);
    const tasks = picked.filter(f => sourceRecords[f]);
    const files = picked.filter(f => !sourceRecords[f]);
    if (!files.length && !from.folder) {
      await message(tasks.length ? `${name} is a workflow task: Collumii keeps it where it is.` : `${name} isn't there any more.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    const bytes = files.reduce((n, f) => n + (sourceVirtual[f]?.size ?? 0), 0);
    if (files.length > MAX_ACROSS_FILES || bytes > MAX_ACROSS_BYTES) {
      await message(`${name} holds ${files.length} files (${sizeLabel(bytes)}): more than this can ${move ? 'move' : 'copy'} at once (${MAX_ACROSS_FILES} files, ${sizeLabel(MAX_ACROSS_BYTES)}). Do it a folder at a time.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    // An organisation can stop copies from its spaces into Private spaces (the copy guard, slice 6):
    // an accident guard the server answers and logs. A site without workflows has no such route.
    if (toRoot === privateRoot && from.root !== privateRoot) {
      const space = spaceOfPath(from.root);
      if (space) {
        try {
          const check = await copyCheck(space);
          if (check.blocked) {
            void copyRefused(space, fromRel).catch(() => {});
            await message(check.message ?? "Your organisation doesn't let people copy files from its spaces into their Private spaces.", { title: 'Slate Viewer', kind: 'info' });
            return;
          }
        } catch (error) {
          if ((error as AccountError).status !== 404) {
            await message(`Couldn't check whether this may go into your Private space: ${(error as Error).message}`, { title: 'Slate Viewer', kind: 'warning' });
            return;
          }
        }
      }
    }
    // Dropped on a list that is read only right now (Editing is off in the Private space section).
    if (toRoot === privateRoot && !editing) {
      await message('Turn on Editing to copy or move files into your Private space.', { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    if (toRoot === root && !canManageFiles) {
      await message(openedSpace?.access === 'read only' ? `You can only read ${openSpaceName ?? 'this space'}, so files can't be added to it.` : 'Turn on Editing to copy or move files here.', { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    // A move takes the original away: refused where deleting it would be.
    if (move) {
      const lockedFolder = deleteLockOf(await deleteLocksHere(fromRel, from.folder, from.root, sourceFiles, []), fromRel, from.folder);
      if (lockedFolder !== null) {
        await message(`Can't move it: ${lockedFolder === '' ? 'the top folder' : `the folder ${lockedFolder.replace(/\/$/, '')}`} is protected from deleting. Hold Ctrl as you drop to copy it instead.`, { title: 'Slate Viewer', kind: 'info' });
        return;
      }
      if (tasks.length) {
        await message(`Can't move it: it holds workflow tasks, which Collumii keeps where they are. Hold Ctrl as you drop to copy the rest.`, { title: 'Slate Viewer', kind: 'info' });
        return;
      }
    }
    // Where it lands: the same name, or name (2)… when that is taken.
    let destFiles: string[];
    let destEmpty: string[];
    try {
      const listing = await backend.files.list(toRoot, true);
      destFiles = [...listing.files, ...Object.keys(toRoot === root ? virtualFiles : toRoot === privateRoot ? privateVirtual : {})];
      destEmpty = listing.emptyFolders;
    } catch (error) {
      await showError(error);
      return;
    }
    const taken = new Set([...destFiles, ...destEmpty].map(f => f.toLowerCase()));
    for (const f of destFiles) for (let i = f.indexOf('/'); i >= 0; i = f.indexOf('/', i + 1)) taken.add(f.slice(0, i).toLowerCase());
    const landing = freeName(toFolder ? `${toFolder}/${name}` : name, taken);
    if (sameSpace && from.folder && (landing + '/').startsWith(fromRel + '/')) return;
    const destOf = (f: string) => landing + f.slice(fromRel.length);
    const problem = spacePathProblem(from.folder ? `${landing}/x.md` : landing);
    if (problem) { await message(problem, { title: 'Slate Viewer', kind: 'warning' }); return; }

    const verb = move ? 'Moving' : 'Copying';
    acrossBusy = `${verb} ${name}…`;
    let done = 0;
    const settingsKept: string[] = [];
    try {
      if (from.folder) {
        // Folders first, top down: each starts with its AGENTS.md; the copied one replaces it.
        const folders = new Set<string>([landing]);
        for (const f of files) {
          const rest = destOf(f);
          for (let i = rest.indexOf('/', landing.length + 1); i >= 0; i = rest.indexOf('/', i + 1)) folders.add(rest.slice(0, i));
        }
        for (const folder of [...folders].sort((a, b) => a.split('/').length - b.split('/').length)) {
          const slash = folder.lastIndexOf('/');
          try {
            await backend.files.createFolder(slash < 0 ? toRoot : joinPath(toRoot, folder.slice(0, slash)), folder.slice(slash + 1));
          } catch (error) {
            if ((error as Error).name !== 'FileExists') throw error;
          }
        }
      }
      // Settings last, so a lock copied with a folder doesn't stop the copies going into it.
      const ordered = [...files.filter(f => !isFolderConfigName(f)), ...files.filter(isFolderConfigName)];
      for (const f of ordered) {
        acrossBusy = `${verb} ${name}: ${done + 1} of ${files.length}…`;
        const src = joinPath(from.root, f), dest = joinPath(toRoot, destOf(f));
        const v = sourceVirtual[f];
        if (v && !v.text) {
          const blob = await fetch(backend.files.url(src), { credentials: 'include' }).then(r => {
            if (!r.ok) throw new Error(`${f} couldn't be read (${r.status}).`);
            return r.blob();
          });
          await backend.files.upload(dest, new File([blob], basename(f), { type: v.type || blob.type }));
        } else {
          const doc = await backend.files.read(src);
          try {
            await backend.files.write(dest, doc.text, false);
          } catch (error) {
            // A folder's settings the other space won't take (a GitHub folder, say): the folder
            // keeps the new space's own settings, and the copy goes on.
            if (!isFolderConfigName(f)) throw error;
            settingsKept.push(settingsFolder(f) || 'the top folder');
          }
        }
        done++;
      }
    } catch (error) {
      acrossBusy = '';
      await listPrivate();
      if (toRoot === root || from.root === root) await refreshFolder();
      await message(`${verb} ${name} stopped after ${done} of ${files.length} files: ${(error as Error).message}${move ? '\n\nNothing was taken away from where it came from.' : ''}`, { title: 'Slate Viewer', kind: 'warning' });
      return;
    }
    let left = '';
    if (move) {
      const original = joinPath(from.root, fromRel);
      const released = await releaseDocument(original);
      try {
        await backend.files.trash(original);
        if (released && path) { path = joinPath(toRoot, landing) + path.slice(original.length); watch(path); }
      } catch (error) {
        if (released && path) watch(path);
        left = `\n\nThe copy is in, but the original couldn't be taken away: ${(error as Error).message}`;
      }
    }
    acrossBusy = '';
    await listPrivate();
    if (toRoot === root || from.root === root) await refreshFolder();
    const skipped = tasks.length ? ` ${tasks.length} workflow task${tasks.length === 1 ? '' : 's'} stayed where ${tasks.length === 1 ? 'it was' : 'they were'}: Collumii keeps them.` : '';
    const kept = settingsKept.length ? ` The settings of ${settingsKept.join(', ')} weren't copied: that space keeps its own.` : '';
    if (left || skipped || kept) await message(`${move ? 'Moved' : 'Copied'} ${name}.${skipped}${kept}${left}`, { title: 'Slate Viewer', kind: left ? 'warning' : 'info' });
  }
  const currentRecord = $derived(!web ? null
    : currentRelative !== null ? recordFiles[currentRelative] ?? null
    : besideRelative !== null ? privateRecords[besideRelative] ?? null : null);

  async function listPrivate() {
    const at = privateRoot;
    if (!web || !at || inPrivateSpace) return;
    const request = ++privateRequest;
    try {
      const listing = await backend.files.list(at, showHidden);
      if (request !== privateRequest || at !== privateRoot) return;
      privateFiles = listing.files;
      privateEmptyFolders = listing.emptyFolders;
      privateTruncated = listing.truncated;
      privateRecords = backend.sync.records?.(at) ?? {};
      const virtual: Record<string, VirtualFile> = {};
      for (const v of await backend.sync.virtual(at).catch(() => [] as VirtualFile[])) {
        const rel = relativeIn(at, v.file);
        if (rel !== null) virtual[rel] = v;
      }
      if (request !== privateRequest) return;
      privateVirtual = virtual;
      privateDescriptions = await backend.files.folderDescriptions(at).catch(() => []);
      privateProblem = '';
    } catch (error) {
      if (request === privateRequest) privateProblem = (error as Error).message;
    }
  }

  $effect(() => {
    if (!web || !privateRoot || inPrivateSpace || !sections.private) return;
    void showHidden;
    untrack(() => void listPrivate());
  });
  let recordView = $state<RecordView | null>(null);
  let recordProblem = $state('');
  let recordBusy = $state(false);
  /** The record whose section is being filled in, and whether its fill shows. */
  let recordFilling: string | null = null;
  let recordFillShown = $state(false);
  /** A task in the Private space is new or changed: the red dot on its button. */
  let tasksUnread = $state(false);

  $effect(() => {
    const id = currentRecord;
    untrack(() => void loadRecord(id));
  });

  async function loadRecord(id: string | null) {
    recordProblem = '';
    if (!id) { recordView = null; return; }
    if (recordView?.record !== id) recordView = null;
    try {
      const view = await fetchRecord(id);
      if (currentRecord === id) recordView = view;
    } catch (error) {
      if (currentRecord === id) recordProblem = (error as Error).message;
    }
    void loadTasks();
  }

  let tasksOff = false;
  async function loadTasks() {
    if (!web || !privateSpace || tasksOff) return;
    try {
      const tasks = await fetchTasks();
      tasksUnread = tasks.some(t => t.unread);
      unreadTasks = tasks.filter(t => t.unread).map(t => t.path);
      if (sections.private && !inPrivateSpace) void listPrivate();
    } catch (error) {
      // A site without workflows (not Enterprise, or before Collumii 0.96.84) has no such route.
      if ((error as AccountError).status === 404) tasksOff = true;
      tasksUnread = false;
    }
  }

  $effect(() => {
    if (!web || !privateSpace) return;
    untrack(() => void loadTasks());
    const timer = setInterval(() => void loadTasks(), 120_000);
    return () => clearInterval(timer);
  });

  async function fillRecord() {
    const view = recordView;
    if (!editor || !view?.yours || !view.template) return;
    if (editor.getWorkspaceMode() !== 'preview') await setMode('preview');
    recordFilling = view.record;
    try {
      await editor.startFill({
        inPreview: true,
        template: view.template,
        section: view.yours,
        earlier: view.earlier,
        answers: view.draft,
        submitLabel: 'Submit',
        person: await formPerson(),
        status: 'Submit sends your part on. Save keeps it in the record for later.',
      });
      recordFillShown = true;
    } catch (error) {
      recordFilling = null;
      await showError(error);
    }
  }

  async function recordAction(action: string, extra: { answers?: SlateFormAnswers; note?: string; to?: number; at?: number; person?: string } = {}) {
    const view = recordView;
    if (!view || recordBusy) return;
    // Someone with two steps running at once acts on the one shown (Company 0.96.93).
    if (view.yourStep && action !== 'cancel') extra = { ...extra, at: view.yourStep };
    if (action === 'cancel') {
      const choice = await message(`Cancel your ${view.title}? Nobody will need to do anything more on it.`, { title: 'Slate Viewer', kind: 'warning', buttons: { ok: 'Cancel Request', cancel: 'Keep It' } });
      if (choice !== 'Cancel Request') return;
    }
    if ((action === 'save' || action === 'submit') && !extra.answers && editor?.isFilling()) extra = { ...extra, answers: editor.getFormAnswers() };
    recordBusy = true;
    recordProblem = '';
    if (action === 'submit' && editor?.isFilling()) editor.setFormStatus('Sending…', { busy: true });
    try {
      const next = await stepRecord(view.record, action, view.revision, extra);
      recordView = next;
      if (action === 'save') {
        if (editor?.isFilling()) editor.setFormStatus('Saved in the record. Submit sends it on.', { busy: false });
      } else {
        if (recordFilling && editor?.isFilling()) editor.endFill();
        recordFilling = null;
        recordFillShown = false;
        // The record reads differently now: read the file again.
        if (path) await loadHere(path, { pushHistory: false, quiet: true });
      }
      void loadTasks();
    } catch (error) {
      const e = error as AccountError;
      if (e.code === 'invalid_answers' && e.fields?.length && editor?.isFilling()) {
        editor.setFormProblems(e.fields);
        editor.setFormStatus(e.fields.length === 1 ? '1 answer needs fixing.' : `${e.fields.length} answers need fixing.`, { kind: 'error', busy: false });
      } else {
        if (editor?.isFilling()) editor.setFormStatus(e.message, { kind: 'error', busy: false });
        recordProblem = e.message;
        // Someone else acted first: show the record as it is now.
        if (e.code === 'conflict' || e.code === 'record_closed' || e.code === 'not_your_step') void loadRecord(view.record);
      }
    } finally {
      recordBusy = false;
    }
  }

  /** Send on a workflow template: the first section starts a record. */
  async function sendWorkflow(file: string, space: string, relative: string, answers: SlateFormAnswers) {
    if (!editor) return;
    try {
      await startWorkflow(space, relative, answers);
    } catch (error) {
      const e = error as AccountError;
      if (fillingPath !== file) return;
      if (e.code === 'invalid_answers' && e.fields?.length) {
        editor.setFormProblems(e.fields);
        editor.setFormStatus(e.fields.length === 1 ? '1 answer needs fixing.' : `${e.fields.length} answers need fixing.`, { kind: 'error', busy: false });
      } else editor.setFormStatus(e.message || 'The form could not be sent.', { kind: 'error', busy: false });
      return;
    }
    if (fillingPath !== file) return;
    fillSent = true;
    clearDraft(file);
    editor.endFill();
    void loadTasks();
    await message(`Sent. It goes to the next person now. Your task file for it is in your Private space, where you can follow it.`, { title: 'Slate Viewer', kind: 'info' });
  }

  /** Publish Workflow: the form and its workflow file, checked together, become a new version. */
  async function publishCurrent() {
    const relative = currentRelative;
    if (!openedSpace || relative === null) return;
    if (dirty && !(await save())) return;
    try {
      const out = await publishWorkflow(openedSpace.space, relative);
      await message(`Published version ${out.version} of ${out.title}, with ${out.steps} steps. New requests use it; requests already started keep the version they began on.`, { title: 'Slate Viewer', kind: 'info' });
    } catch (error) {
      await message(`The workflow wasn't published: ${(error as Error).message}`, { title: 'Slate Viewer', kind: 'warning' });
    }
  }

  // ---- Reviews (Metatrash 0.50.0) ------------------------------------------------------
  // A copy of a form filed in a review space names its submission in its front matter. Someone
  // who can write to that space reviews it there: approve or decline a form, tick a quiz's
  // written answers. A quiz copy with the right answers becomes the quiz's answer key.

  /** The open document as a filed copy, or null. */
  let filedCopy = $state<FiledCopy | null>(null);
  let reviewing = $state(false);
  let reviewProblem = $state('');
  /** The review just saved from this window, for the bar to say so plainly (0.35.1). */
  let reviewDone = $state<{ path: string; status: string } | null>(null);
  /** What the last review here said, until the copy syncs back. */
  let reviewedText = $state<{ path: string; text: string } | null>(null);
  const shownCopy = $derived(reviewedText && reviewedText.path === path ? parseFiledCopy(reviewedText.text) : filedCopy);
  const canReview = $derived(shownCopy !== null && path !== null && openedSpace !== null && spaceRelative(path) !== null && canManageFiles);

  async function sendReview(review: Review) {
    if (!path || reviewing) return;
    const target = path;
    reviewing = true;
    reviewProblem = '';
    reviewDone = null;
    try {
      const result = await reviewCopy(target, review);
      if (result.ok) {
        if (result.receipt.text) reviewedText = { path: target, text: result.receipt.text };
        reviewDone = { path: target, status: result.receipt.status ?? '' };
        // Its dot goes at once; Metatrash says the same once asked.
        const rel = spaceRelative(target);
        if (policies && rel !== null) {
          const approved = policies.approved.filter(p => p !== rel);
          if (result.receipt.status === 'approved') approved.push(rel);
          policies = { ...policies, toReview: policies.toReview.filter(p => p !== rel), approved };
        }
        schedulePolicies(1000);
      } else {
        reviewProblem = result.error.message || 'The review could not be saved.';
      }
    } catch (error) {
      reviewProblem = String(error);
    } finally {
      reviewing = false;
    }
  }

  /** Use This as Answers: the copy, without its submission, becomes `<space>-<form>-answers.md` beside it. */
  async function useAsAnswers() {
    const copy = shownCopy;
    if (!path || !copy || !copy.quiz) return;
    const target = joinPath(dirname(path), answerKeyName(copy));
    const exists = await backend.files.read(target).then(() => true, () => false);
    const choice = await message(`${exists ? 'Replace the answer key for' : 'Use these answers as the answer key for'} ${copy.title || copy.form}?\n\nIt is saved as ${basename(target)} in this folder. Once it syncs, Metatrash marks everyone's answers to this text of the quiz with it; when the quiz is published again with changes, send it again with the right answers to make a new key.`, {
      title: 'Slate Viewer',
      kind: 'info',
      buttons: { ok: exists ? 'Replace' : 'Use as Answers', cancel: 'Cancel' },
    });
    if (choice !== (exists ? 'Replace' : 'Use as Answers')) return;
    try {
      const doc = await backend.files.read(path);
      await backend.files.write(target, answerKeyText(doc.text), false);
      syncPendingSince = Date.now();
    } catch (error) {
      await showError(error);
    }
  }

  function showSubmissions(id?: string) {
    if (!openedSpace && !web) return;
    submissionsDialog = { id };
  }

  /** The website's address for a file in a space (/spaces/owner/slug/path), each part encoded. */
  function siteFileAddress(file: string): string {
    return file.split('/').map(encodeURIComponent).join('/');
  }

  /** The form a receipt was sent from, as it is now (0.36.0): a site path, or a file on this computer. */
  function receiptForm(r: AccountReceipt): string | null {
    if (web) {
      // Across all spaces the server says where the form is now; one space's list says where it was.
      if (r.space) return r.current ? `/spaces/${r.space}/${r.current}` : null;
      return openedSpace ? `/spaces/${openedSpace.space}/${r.template}` : null;
    }
    return openedSpace ? joinPath(openedSpace.folder, r.template) : null;
  }

  /** Opens a form from My Submissions: a sent-back one to fix, a draft to finish. */
  async function openSubmissionForm(file: string) {
    submissionsDialog = null;
    if (web) await followLink(siteFileAddress(file), false);
    else if (file !== path) await openDocument(file);
  }

  /**
   * Use These Answers (0.36.0): a copy sent before starts a new one of the same, unchanged form. The
   * answers become the form's draft (photos left out), and the form opens with them filled in.
   */
  async function useAnswers(r: AccountReceipt) {
    const target = receiptForm(r);
    if (!target || !r.sameForm || !r.answers) return;
    const existing = loadDraft(target);
    if (existing) {
      const choice = await message(`You have answers in ${target.split('/').pop()} that you haven't sent yet, from ${formatWhen(new Date(existing.savedAt).toISOString())}.\n\nReplace them with the answers from your copy sent ${formatWhen(r.submittedAt)}?`, {
        title: 'Slate Viewer',
        kind: 'warning',
        buttons: { ok: 'Replace', cancel: 'Cancel' },
      });
      if (choice !== 'Replace') return;
    }
    const answers = reusableAnswers(r.answers);
    const note = `Answers from your copy sent ${formatWhen(r.submittedAt)}. Check them, change what's different, then choose Send.`;
    submissionsDialog = null;
    if (editor && path === target && filling && !fillReadOnly) {
      // The form is open and being filled in: put the answers in now.
      clearTimeout(draftTimer);
      await editor.setFormAnswers(answers);
      saveDraft(target, editor.getFormAnswers(), note);
      formDraft = loadDraft(target);
      editor.setFormProblems([]);
      editor.setFormStatus(note);
      return;
    }
    saveDraft(target, answers, note);
    await openSubmissionForm(target);
  }

  /** Waits (up to about 40 s) for mtsync to send this window's saves to the space. */
  async function waitForSync() {
    for (let i = 0; i < 25 && syncPendingSince !== null; i++) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      await refreshSpaceState();
    }
  }

  /**
   * Publishes the next version of a folder ("" for the top of the space): raises publishedVersion
   * in its .metatrash.json, so the files as the space has them now become the official text.
   */
  async function publishFolder(relative: string) {
    if (!root || !openedSpace || !canManageFiles) return;
    const dir = root;
    const prefix = relative ? relative + '/' : '';
    const label = relative || openedSpace.space;
    const readText = (rel: string) => backend.files.read(joinPath(dir, rel)).then(d => d.text, () => null);
    const chain = folderChain(prefix);
    const texts = new Map(await Promise.all(chain.map(async f => [f, await readText(f + SETTINGS_FILE)] as const)));
    const frozen = frozenKeys(texts, prefix);
    if (frozen.has('publishedVersion')) {
      await message(`Publishing ${label} is locked for everyone. Lift the lock in its Properties (Security) first.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    const current = toSavedVersion(texts.get(prefix) ?? null);
    const asks = descriptions.find(d => d.folder === prefix)?.acknowledge === true;
    let askToRead = false;
    if (current === null) {
      const canAsk = openedSpace.space !== 'public' && !frozen.has('services');
      const choice = await message(`Publish version 1 of ${label}?\n\nIts files as they are now become the official text, which everyone opens by default. Later edits are a draft until you publish the next version.${canAsk ? '\n\nAlso ask everyone in the space to confirm they have read its Markdown files?' : ''}`, {
        title: 'Slate Viewer',
        kind: 'info',
        buttons: canAsk ? { yes: 'Publish and Ask to Read', no: 'Publish Only', cancel: 'Cancel' } : { ok: 'Publish', cancel: 'Cancel' },
      });
      if (choice !== 'Publish and Ask to Read' && choice !== 'Publish Only' && choice !== 'Publish') return;
      askToRead = choice === 'Publish and Ask to Read';
    } else {
      const next = `Publish Version ${current + 1}`;
      const choice = await message(`Publish version ${current + 1} of ${label}?\n\nIts files as they are now replace version ${current} as the official text.${asks ? ' Everyone is asked to read the files that changed.' : ''}`, {
        title: 'Slate Viewer',
        kind: 'info',
        buttons: { ok: next, cancel: 'Cancel' },
      });
      if (choice !== next) return;
    }
    // Unsaved edits go first, and must reach the space before the version does.
    if (dirty && !(await confirmDiscard())) return;
    await waitForSync();
    try {
      const now = await readText(prefix + SETTINGS_FILE);
      await backend.files.write(joinPath(dir, prefix + SETTINGS_FILE), publishText(now, prefix, askToRead), false);
    } catch (error) {
      await showError(error);
      return;
    }
    syncPendingSince = Date.now();
    void loadDescriptions();
  }

  // ---- View ---------------------------------------------------------------------

  function applyTheme() {
    const custom = themeDraft ?? (theme === 'custom' ? customTheme : null);
    const resolved = custom ? custom.base : theme === 'system' || theme === 'custom' ? (systemDark.matches ? 'dark' : 'light') : theme;
    host.dataset.theme = resolved;
    document.documentElement.dataset.theme = resolved;
    showCustomTheme(custom);
    // Paper is a light theme as far as the window frame goes.
    void appWindow.setTheme(theme === 'system' && !custom ? null : resolved === 'dark' ? 'dark' : 'light').catch(() => {});
  }

  /** The look showing now, where a first theme of your own starts. */
  function showingBase(): ThemeBase {
    const shown = document.documentElement.dataset.theme;
    return shown === 'dark' || shown === 'paper' ? shown : 'light';
  }

  function editTheme() {
    themeEditing = true;
  }

  function previewTheme(draft: CustomTheme) {
    themeDraft = draft;
    applyTheme();
  }

  function endThemeEdit() {
    themeEditing = false;
    themeDraft = null;
    applyTheme();
  }

  /** Saves your own theme and uses it; one that changes nothing is forgotten (0.99.0). */
  function saveCustomTheme(next: CustomTheme | null) {
    const kept = next && !isPlainTheme(next) ? next : null;
    customTheme = kept;
    setCustomThemePref(kept);
    if (web && signedIn) void backend.accountSettings?.put('customTheme', kept).catch(() => {});
    themeEditing = false;
    themeDraft = null;
    if (kept) { theme = 'custom'; setThemePref('custom'); }
    else if (theme === 'custom') { theme = next?.base ?? 'system'; setThemePref(theme); }
    applyTheme();
  }

  /** The theme kept with the account (website, signed in): it wins over this browser's copy. */
  function themeFromAccount(value: unknown) {
    if (value === undefined) {
      // Kept only in this browser so far: the account gets it, for the person's other browsers.
      if (customTheme) void backend.accountSettings?.put('customTheme', customTheme).catch(() => {});
      return;
    }
    const kept = readTheme(value);
    const chosenBefore = themeChosen();
    if (JSON.stringify(kept) === JSON.stringify(customTheme)) return;
    customTheme = kept;
    setCustomThemePref(kept);
    if (theme === 'custom' && !kept) { theme = 'system'; setThemePref('system'); }
    // A browser that never picked a theme starts on the account's own.
    if (kept && theme !== 'custom' && !chosenBefore) { theme = 'custom'; setThemePref('custom'); }
    if (!themeEditing) applyTheme();
  }

  /** Windows start hidden (see open_document_window in lib.rs) until the theme is applied. */
  let windowShown = false;
  function showWindow() {
    if (windowShown) return;
    windowShown = true;
    // Shows it in front: a window opened from Explorer while the app runs would otherwise stay behind.
    appWindow.show().catch(() => {});
  }

  function chooseTheme(next: ThemePref) {
    // Custom with none saved yet opens the theme editor instead.
    if (next === 'custom' && !customTheme) { editTheme(); return; }
    theme = next;
    setThemePref(next);
    fadeTheme(applyTheme);
  }

  async function setMode(mode: SlateWorkspaceMode) {
    if (!editor || (readOnly && mode !== 'preview')) return;
    await editor.setWorkspaceMode(mode);
    findBar?.refresh();
    schedulePlaceSave();
  }

  /** A file opened from Explorer opens for reading: Read Only checklist mode, in Preview. */
  async function openForReading() {
    if (!editor || readOnly) return;
    readOnly = true;
    editor.setInteractiveTasks(true);
    await editor.setReadOnly(true);
  }

  async function toggleReadOnly() {
    if (!editor) return;
    if (web) {
      if (!lockReason) setEditing(!editing);
      return;
    }
    if (lockReason && readOnly) {
      await message(lockReason, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    readOnly = !readOnly;
    // Read only is "checklist mode": text is locked, task boxes still tick (and mark the file changed).
    editor.setInteractiveTasks(readOnly);
    await editor.setReadOnly(readOnly);
  }

  // ---- Metatrash spaces ---------------------------------------------------------

  /** Why the open document can't be edited (a read-only space), or null. */
  const lockReason = $derived.by(() => {
    if (!path) return null;
    if (besideRelative !== null) {
      if (isSpaceFolderFile(besideRelative)) return `${besideRelative} keeps the Private space's settings: change them in the folder's properties.`;
      if (privateRecords[besideRelative]) return `${besideRelative} is a workflow record: Collumii keeps it, so it can't be edited. Use the bar above it.`;
      return null;
    }
    if (!openedSpace) return null;
    const rel = currentRelative;
    if (rel === null) return null;
    if (publishedView?.path === path) return 'You are reading the published version. Choose Show Draft above the document to see the file as it is now, and edit it.';
    return spaceLock(rel);
  });

  /** Why the space file at `rel` (relative to the open space) can't be changed here, or null. */
  function spaceLock(rel: string): string | null {
    if (!openedSpace) return null;
    if (openedSpace.access === 'read only') return openedSpace.data ? `In ${openedSpace.space} you can change data (tick, pick a status, move cards) but not edit pages.` : `${openedSpace.space} is a read-only space.`;
    if (lockedForEveryone(rel)) return `${rel} ${everyoneReason}.`;
    if (recordFiles[rel]) return `${rel} is a workflow record: Collumii keeps it, so it can't be edited. Use the bar above it.`;
    const source = virtualFiles[rel]?.source;
    if (source) return `${rel} comes from ${source}, so it can't be changed here: Metatrash Sync puts the space's version back.`;
    return null;
  }

  // Lock (and unlock) the editor as documents in and out of a locked space open.
  let lockedByUs = false;
  $effect(() => {
    const locked = lockReason !== null || (web && !editing);
    if (!editor) return;
    if (locked && !readOnly) {
      lockedByUs = true;
      readOnly = true;
      editor.setInteractiveTasks(false);
      void editor.setReadOnly(true);
    } else if (!locked && lockedByUs) {
      lockedByUs = false;
      readOnly = false;
      void editor.setReadOnly(false);
    }
  });

  /** `target` relative to the open space's folder (with /), or null when it is outside. */
  function spaceRelative(target: string): string | null {
    if (!openedSpace) return null;
    const base = openedSpace.folder.replace(/[\\/]+$/, '').replace(/\\/g, '/');
    const doc = target.replace(/\\/g, '/');
    return doc.toLowerCase().startsWith(base.toLowerCase() + '/') ? doc.slice(base.length + 1) : null;
  }

  /**
   * The space a file is in as this window has it, and its path there: the open space, or the
   * Private space beside it (0.108.0, Dave: "private spaces should work the same as any other
   * space"). A Private page only ever shows beside another space, and checks of "is it in the open
   * space" left it out: no autosave, no history, no page footer when printed.
   */
  function placeOf(target: string | null | undefined): { place: OpenedSpace; rel: string } | null {
    if (!target) return null;
    const rel = spaceRelative(target);
    if (rel !== null && openedSpace) return { place: openedSpace, rel };
    if (web && privatePlace && !inPrivateSpace) {
      const own = relativeIn(privatePlace.folder, target);
      if (own !== null) return { place: privatePlace, rel: own };
    }
    return null;
  }

  /** The space rules mtsync enforces, checked before saving rather than silently not syncing. */
  async function spaceAllowsSave(target: string, rel: string, text: string): Promise<boolean> {
    const refuse = async (why: string) => {
      await message(why, { title: 'Slate Viewer', kind: 'warning' });
      return false;
    };
    if (target !== path) {
      const problem = spacePathProblem(rel);
      if (problem) {
        const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/') + 1) : '';
        const suggestion = dir + 'New Note.md';
        return refuse(`${problem}\n\nMetatrash wouldn't sync this file. Try a name like "${suggestion}".`);
      }
      const clash = folderFiles.find(f => f !== rel && f.toLowerCase() === rel.toLowerCase());
      if (clash && backend.capabilities.kind === 'desktop') return refuse(`"${clash}" already exists. Spaces treat names that differ only by capitals as different files, but Windows doesn't, so pick another name.`);
    }
    const bytes = new TextEncoder().encode(text).length;
    if (bytes > SPACE_FILE_LIMIT) {
      return refuse(`This note is ${Math.ceil(bytes / 1024)} KB. Metatrash spaces hold files up to ${spaceLimitText}, so it wouldn't sync. Split it into smaller notes first.`);
    }
    return true;
  }

  /** If `dir` is a folder mtsync syncs, remembers which space it is and starts showing its status. */
  async function detectSpace(dir: string) {
    openedSpace = null;
    syncPendingSince = null;
    descriptions = [];
    virtualFiles = {};
    policies = null;
    try {
      const info = await mtsync.info();
      if (!info.path) return;
      const registration = (await mtsync.list()).find(r => sameFolder(r.folder, dir));
      // Remember which kind it is, for the icons in the recent lists.
      recentFolderList.setKind(dir, registration ? 'space' : 'folder');
      recentFolders = recentFolderList.list();
      if (!registration || dir !== root) return;
      const server = registration.server ?? DEFAULT_SERVER;
      const row = await mtsync.spaces(server).then(rows => rows.find(r => r.space === registration.space), () => undefined);
      const access = row?.access ?? 'read and write';
      if (dir !== root) return;
      openedSpace = { space: registration.space, server, access, folder: registration.folder, state: registration.state, data: row?.data === true, skipped: registration.skipped ?? [], notUploaded: registration.notUploaded ?? [] };
      // On the website the space picker lists the spaces this browser opened.
      if (web && registration.space !== siteSession?.docsSpace) rememberSpace(registration.space, row && row.name !== row.space ? row.name : undefined, row?.web ?? false);
      void loadDescriptions();
      void loadVirtualFiles();
      void loadPolicies();
    } catch {
      // mtsync missing or failing: an ordinary folder.
    }
  }

  /** Marks the recent folders mtsync syncs as spaces (and the rest as folders), for their icons. */
  async function markRecentSpaces() {
    try {
      if (!recentFolders.length || !(await mtsync.info()).path) return;
      const registrations = await mtsync.list();
      for (const entry of recentFolderList.list()) {
        recentFolderList.setKind(entry.path, registrations.some(r => sameFolder(r.folder, entry.path)) ? 'space' : 'folder');
      }
      recentFolders = recentFolderList.list();
    } catch {
      // mtsync missing or failing: keep what was remembered.
    }
  }

  /** Asks mtsync which of the space's files are virtual: they show in Files without Show Hidden Files. */
  async function loadVirtualFiles() {
    if (!root) return;
    const dir = root;
    const found = await mtsync.virtual(dir).catch(() => [] as VirtualFile[]);
    if (dir !== root) return;
    const next: Record<string, VirtualFile> = {};
    for (const v of found) {
      const rel = relativeIn(dir, v.file);
      if (rel !== null) next[rel] = v;
    }
    virtualFiles = next;
  }

  /** The listing plus the space's virtual files, which a listing of notes alone would hide, and the
   *  uploads still on their way. */
  const sidebarFiles = $derived.by(() => {
    const listed = new Set(folderFiles);
    const extra = [...Object.keys(virtualFiles), ...uploads.map(u => u.path)].filter(f => !listed.has(f));
    return extra.length ? [...folderFiles, ...new Set(extra)] : folderFiles;
  });

  /** What the Converted bar calls a note's original (0.91.0; before, the link at the top of the note). */
  const ORIGINAL_KIND: Record<string, string> = {
    'application/pdf': 'PDF',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word file',
    'text/html': 'web page',
    'application/xhtml+xml': 'web page',
    'image/jpeg': 'picture',
    'image/png': 'picture',
    'image/tiff': 'picture',
  };

  /**
   * Convert to Markdown: saves the space's Markdown for a PDF, Word or HTML file as `<name>.md`
   * and moves the original into `assets/` beside it, linked from the top of the Markdown, then
   * opens the Markdown. mtsync sends the rename as a move, so the original keeps its history. An
   * original already in an `assets/` folder stays there and its Markdown goes in the folder above.
   *
   * 0.57.0: on the website a PDF, Word, PowerPoint or Excel file is converted afresh with Docling
   * first (the space keeps the Markdown it made before, and Docling keeps improving), shown as
   * converting until it's done; a failure says why in a pop-up and writes nothing. When the copy in
   * assets/ is there already (the same file dropped again), the question names both files and
   * Replace takes the old copy away first, so the move no longer fails with "Destination exists".
   * A file that can't be converted (a zip) says so.
   *
   * 0.65.0: a picture (JPEG, PNG, TIFF) is converted the same way when asked: its text goes in
   * `<name>.md` and the picture moves into `assets/`. Pictures are never converted on upload.
   */
  async function convertToMarkdown(relative: string) {
    if (!root) return;
    const space = root;
    const v = virtualFiles[relative];
    if (!v) return;
    const name = basename(relative);
    const picture = PICTURE_TYPES.has(v.type);
    const docling = DOCLING_TYPES.has(v.type) || picture;
    const fresh = docling && !!backend.sync.convertAgain && !!backend.sync.convertStatus;
    if (!docling && !canConvert(v)) {
      await message(`${name} can't be converted to Markdown. Convert to Markdown reads PDF, Word, PowerPoint and Excel files, pictures, and web pages.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    if (picture && !fresh && !v.text) {
      await message(`${name} is a picture. Pictures are converted to Markdown on the website: open this space there and use Convert to Markdown.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    if (!fresh && !v.text) {
      await message(`${name} has no text to convert yet. Try again in a minute.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    const parentOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
    const folder = parentOf(relative);
    const inAssets = isAssetsFolderName(basename(folder));
    const docFolder = inAssets ? parentOf(folder) : folder;
    const assetFolder = inAssets ? folder : (folder ? `${folder}/${ATTACHMENT_FOLDER}` : ATTACHMENT_FOLDER);
    const markdown = (docFolder ? `${docFolder}/` : '') + name.replace(/\.[^./]+$/, '') + '.md';
    const assetCopy = `${assetFolder}/${name}`;
    const target = joinPath(space, markdown);
    const exists = await backend.files.read(target).then(() => true, () => false);
    const oldCopy = !inAssets && (assetCopy in virtualFiles || folderFiles.includes(assetCopy));
    if (exists || oldCopy) {
      const same = oldCopy && virtualFiles[assetCopy]?.sha256 && virtualFiles[assetCopy]?.sha256 === v.sha256;
      const question = exists && oldCopy
        ? `${basename(target)} and ${assetCopy} already exist. Replace both with ${name}?`
        : exists ? `${basename(target)} already exists. Replace it with the Markdown of ${name}?`
        : `${assetCopy} already exists. Replace it with ${name}?`;
      const choice = await message(`${question}${same ? `\n\n${assetCopy} is the same file.` : ''}\n\nEarlier versions stay in the space's history.`, {
        title: 'Slate Viewer',
        kind: 'warning',
        buttons: { ok: exists && oldCopy ? 'Replace both' : 'Replace', cancel: 'Cancel' },
      });
      if (choice !== 'Replace' && choice !== 'Replace both') return;
    }
    if (fresh && !(await convertAfresh(relative, v.file, name))) return;
    let text: string;
    try {
      text = await mtsync.text(v.file);
    } catch (error) {
      await showError(error);
      return;
    }
    if (!inAssets) {
      try {
        // The earlier original goes first, so the move has somewhere to go (it stays in the history).
        if (oldCopy) await backend.files.trash(joinPath(space, assetCopy));
        // On the website the move makes the folder (and its AGENTS.md) by itself.
        if (!web) await backend.files.createFolder(joinPath(space, folder), ATTACHMENT_FOLDER).catch(() => undefined); // there already
        await backend.files.rename(joinPath(space, relative), joinPath(space, assetCopy));
      } catch (error) {
        await showError(error);
        await refreshFolder();
        return;
      }
    }
    // 0.91.0: the page's front matter names its original, the converter and a fingerprint of the
    // text, so the Converted / Original switch and Convert Again work (Metatrash 0.134.0).
    const front = await convertedFrontMatter(`${basename(assetFolder)}/${name}`, fresh ? 'docling' : 'text', convertedToday(), text);
    try {
      await backend.files.write(target, front + text, false);
    } catch (error) {
      await showError(error);
      return;
    }
    await refreshFolder();
    await openDocument(target);
  }

  // ---- Converted notes (0.91.0, Obsidian release E) ----------------------------------

  let reconverting = $state(false);
  /** Whether the converted note's original is in the space (it is usually hidden in .mt.assets/). */
  let originalThere = $state(true);

  $effect(() => {
    const original = convertedPage?.original, at = root;
    if (!original || !at) return;
    if (virtualFiles[original] || sidebarFiles.includes(original)) { originalThere = true; return; }
    untrack(() => {
      void backend.files.read(joinPath(at, original)).then(() => true, () => false).then(there => {
        if (convertedPage?.original === original && root === at) originalThere = there;
      });
    });
  });

  /** The original of the converted note shown now (Converted / Original switch). */
  async function showOriginal() {
    if (!convertedPage) return;
    await openFromFolder(convertedPage.original);
  }

  /** Markdown linking to page `n` of the PDF at `target`, from the open note's folder (else the top). */
  function pageLinkFor(target: string, n: number): string {
    const at = root ? relativeIn(root, target) ?? basename(target) : basename(target);
    const from = currentRelative && currentRelative.includes('/') ? currentRelative.slice(0, currentRelative.lastIndexOf('/')) : '';
    return pdfPageLink(from, at, n);
  }

  /** A PDF shown over the document whose converted note is in the space: that note, else null. */
  const pdfPage = $derived.by(() => {
    if (!pdf || !root || !pdf.target.startsWith(root + '/')) return null;
    const listed = new Set(sidebarFiles);
    return pageForOriginal(pdf.target.slice(root.length + 1), p => listed.has(p));
  });

  /**
   * Convert Again on a converted note: the space converts its original afresh, then writes the note
   * again from that (Metatrash 0.134.0 reconvert), keeping the note's own front matter. A note
   * changed since it was converted asks first; History keeps the text it replaces.
   */
  /** Convert Again from a converted note's right-click in Files (0.110.0): opens the note, then as its bar's button. */
  async function convertPageAgain(relative: string) {
    if (!root) return;
    const target = joinPath(root, relative);
    if (path !== target) await openFromFolder(relative);
    await tick();
    if (path !== target) return;
    if (!convertedPage) {
      await message(`${basename(relative)} doesn't say which file it was converted from, so it can't be converted again.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    await convertNoteAgain();
  }

  async function convertNoteAgain() {
    if (!root || !path || !convertedPage || !backend.sync.reconvert || reconverting) return;
    const page = path, original = convertedPage.original, name = basename(original);
    if (!originalThere) {
      await message(`${original} isn't in the space any more, so ${basename(page)} can't be converted again.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    if (dirty && !(await save())) return;
    const ask = (why: string) => message(`${why}\n\nConverting again replaces its text with a fresh conversion of ${name}. History keeps the text it has now.`, {
      title: 'Slate Viewer', kind: 'warning', buttons: { ok: 'Convert Again', cancel: 'Cancel' },
    }).then(choice => choice === 'Convert Again');
    let replace = false;
    if (convertedPage && (await pageEdited(convertedPage))) {
      const why = convertedPage.hash ? `${basename(page)} was changed after it was converted.` : `${basename(page)} was converted before Collumii kept track of changes, so it may have been changed since.`;
      if (!(await ask(why))) return;
      replace = true;
    }
    reconverting = true;
    try {
      if (backend.sync.convertAgain && backend.sync.convertStatus && !(await convertAfresh(original, virtualFiles[original]?.file ?? joinPath(root, original), name))) return;
      try {
        await backend.sync.reconvert(page, replace);
      } catch (error) {
        const code = (error as { code?: string }).code ?? '';
        if (code !== 'page_edited' || replace || !(await ask(error instanceof Error ? error.message.replace(/ Converting again.*$/, '') : String(error)))) {
          if (code !== 'page_edited' || replace) await showError(error);
          return;
        }
        await backend.sync.reconvert(page, true);
      }
      if (path === page) await reloadFrom(await backend.files.read(page));
      await refreshFolder();
    } catch (error) {
      await showError(error);
    } finally {
      reconverting = false;
    }
  }

  /**
   * Asks the space to convert `file` again with Docling and waits for it, shown as converting in
   * Files meanwhile. True once converted; false after saying why it wasn't (a pop-up). A server
   * without Docling (or an older one) is not a failure: the text it has is used, as before.
   */
  async function convertAfresh(relative: string, file: string, name: string): Promise<boolean> {
    const ask = backend.sync.convertAgain!, status = backend.sync.convertStatus!;
    convertingHere = [...convertingHere.filter(p => p !== relative), relative];
    kickActivity();
    try {
      let st: ConvertStatus;
      try {
        st = await ask(file);
      } catch (error) {
        const code = (error as { code?: string; status?: number }).code ?? '';
        const httpStatus = (error as { status?: number }).status ?? 0;
        if (code === 'docling_unavailable' || httpStatus === 404 || httpStatus === 405) return true; // no Docling here: keep its text
        await message(error instanceof Error ? error.message : String(error), { title: 'Slate Viewer', kind: code === 'not_convertible' ? 'info' : 'warning' });
        return false;
      }
      const deadline = Date.now() + 30 * 60_000;
      while (st.state === 'queued' || st.state === 'converting') {
        if (Date.now() > deadline) {
          await message(`${name} is still converting. Try Convert to Markdown again later to save it.`, { title: 'Slate Viewer', kind: 'info' });
          return false;
        }
        await new Promise(resolve => setTimeout(resolve, 2000));
        st = await status(file);
      }
      if (st.state === 'failed') {
        uploadedHere.delete(relative); // told here, not again from the activity
        await message(conversionFailure(name, st.reason, st.message), { title: 'Slate Viewer', kind: 'warning' });
        return false;
      }
      return true;
    } catch (error) {
      await showError(error);
      return false;
    } finally {
      convertingHere = convertingHere.filter(p => p !== relative);
      kickActivity();
    }
  }

  async function loadDescriptions() {
    if (!root) return;
    const dir = root;
    const found = await backend.files.folderDescriptions(dir).catch(() => []);
    if (dir === root) descriptions = found;
  }

  async function refreshSpaceState() {
    if (!openedSpace) return;
    const space = openedSpace;
    const registration = await mtsync.list().then(list => list.find(r => sameFolder(r.folder, space.folder)), () => undefined);
    if (openedSpace !== space) return;
    const state = registration?.state ?? 'service not running';
    const skipped = registration?.skipped ?? space.skipped ?? [];
    const notUploaded = registration?.notUploaded ?? space.notUploaded ?? [];
    // A new object only when the state changed: everything that reads openedSpace runs again on
    // each assignment, and the activity poll restarted every 3 s because of it (0.57.0).
    if (state !== space.state || JSON.stringify(skipped) !== JSON.stringify(space.skipped ?? []) || JSON.stringify(notUploaded) !== JSON.stringify(space.notUploaded ?? []))
      openedSpace = { ...space, state, skipped, notUploaded };
    if (syncPendingSince !== null && !syncStillPending(state, syncPendingSince)) {
      syncPendingSince = null;
      historyStamp += 1; // the save has reached the space, so it is in the history now
      schedulePolicies(500); // and a published version, if it was one, is known there
    }
  }

  /**
   * True until mtsync reports a pass that ended after `since` (in a later second, as the state has
   * no milliseconds). mtsync checks the folder every 2 s (5 s before 0.70.0) and waits for a file
   * to settle, so a pass normally lands within about 10 s; it gives up after 30 s, so a save mtsync
   * skips can't leave it stuck.
   */
  function syncStillPending(state: string, since: number): boolean {
    if (!state.startsWith('in sync') || Date.now() - since > 30_000) return false;
    const last = lastSyncTime(state);
    return last === null || last < Math.floor(since / 1000) * 1000 + 1000;
  }

  // Check often while a save is on its way up, otherwise every few seconds (the service writes
  // its status every 3 s).
  const openedFolder = $derived(openedSpace?.folder ?? null);
  $effect(() => {
    if (!openedFolder) return;
    const timer = setInterval(() => void refreshSpaceState(), syncPendingSince !== null ? 1000 : 3000);
    return () => clearInterval(timer);
  });

  /** What the open folder is, for the icon by its name: known once mtsync answers, remembered from last time until then. */
  const rootKind = $derived.by(() => {
    if (openedSpace) return 'space' as const;
    const known = root ? recentFolders.find(e => sameFolder(e.path, root!))?.kind : undefined;
    return known === 'space' ? 'space' as const : 'folder' as const;
  });

  /** The space's sync conflict copies (`plan.conflict-20261120-101500.md`) and the files they belong to (0.51.0). */
  const conflicts = $derived.by((): ConflictEntry[] => {
    if (!openedSpace) return [];
    const listed = new Set(folderFiles);
    const out: ConflictEntry[] = [];
    for (const copy of folderFiles) {
      const original = conflictOriginal(basename(copy));
      if (original === null) continue;
      const dir = copy.includes('/') ? copy.slice(0, copy.lastIndexOf('/') + 1) : '';
      const stamp = /\.conflict-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(copy);
      const at = stamp ? new Date(+stamp[1], +stamp[2] - 1, +stamp[3], +stamp[4], +stamp[5], +stamp[6]) : null;
      const when = at && !Number.isNaN(at.getTime()) ? at.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
      out.push({ copy, original: dir + original, when, originalExists: listed.has(dir + original) });
    }
    return out;
  });
  const conflictCount = $derived(conflicts.length);

  /** Files mtsync couldn't download (0.110.2), less the ones dismissed; dismissing bumps dismissStamp. */
  let dismissStamp = $state(0);
  const skippedFiles = $derived.by(() => {
    void dismissStamp;
    return openedSpace && !web ? shownSkipped(openedSpace.folder, openedSpace.skipped) : [];
  });

  /** Local files the space refused (0.113.0, mtsync 0.155.0), less the ones dismissed. */
  const notUploadedFiles = $derived.by(() => {
    void dismissStamp;
    return openedSpace && !web ? shownSkipped(openedSpace.folder, openedSpace.notUploaded) : [];
  });

  /** Opens the space's settings on the website, where its owner raises or removes its storage limit. */
  function openSpaceSettingsOnWebsite() {
    if (!openedSpace) return;
    void backend.opener.url(`${openedSpace.server}/spaces/#settings/spaces/${openedSpace.space}`).catch(showError);
  }

  /** Shows a file the space refused in the folder, so it can be made smaller, moved out or deleted. */
  function revealNotUploaded(file: SkippedFile) {
    if (!openedSpace) return;
    void backend.opener.reveal(joinPath(openedSpace.folder, file.path)).catch(showError);
  }

  function dismissSkippedFile(file: SkippedFile) {
    if (!openedSpace) return;
    dismissSkipped(openedSpace.folder, file);
    dismissStamp += 1;
  }

  /** Opens a skipped file's page on the website, where it can be uploaded again or deleted. */
  function openSkippedOnWebsite(file: SkippedFile) {
    if (!openedSpace) return;
    const page = `${openedSpace.server}/spaces/${openedSpace.space}/${file.path.split('/').map(encodeURIComponent).join('/')}`;
    void backend.opener.url(page).catch(showError);
  }

  const syncStatus = $derived.by(() => {
    if (!openedSpace) return null;
    const { label, tone } = syncing ? { label: 'Syncing…', tone: 'busy' as const } : describeState(openedSpace.state);
    const parts = [label];
    if (skippedFiles.length) parts.push(`${skippedFiles.length} not downloaded`);
    if (notUploadedFiles.length) parts.push(`${notUploadedFiles.length} not uploaded`);
    if (conflictCount) parts.push(`${conflictCount} conflict${conflictCount === 1 ? '' : 's'}`);
    if (policies?.outstanding) parts.push(`${policies.outstanding} to read`);
    if (policies?.toReview.length) parts.push(`${policies.toReview.length} to review`);
    if (policies?.toFix.length) parts.push(`${policies.toFix.length} sent back`);
    if (currentRelative !== null && docBytes > SPACE_FILE_LIMIT * 0.85) parts.push(`${Math.ceil(docBytes / 1024)} KB of ${spaceLimitText}`);
    // The website has no sync to report: the chip shows only what to read and the file's size.
    if (web) parts.shift();
    if (!parts.length) return null;
    return {
      label: parts.join(' · '),
      tone: tone !== 'error' && (conflictCount || skippedFiles.length || notUploadedFiles.length || docBytes > SPACE_FILE_LIMIT) ? ('warn' as const) : tone,
      title: `${openedSpace.space}${openedSpace.access === 'read only' ? (openedSpace.data ? ' (change data)' : ' (read only)') : ''}: ${openedSpace.state}`,
      hint: conflictCount ? 'Click to see the conflicts and resolve them' : skippedFiles.length ? 'Click to see the files that could not be downloaded'
        : notUploadedFiles.length ? 'Click to see the files the space refused' : undefined,
    };
  });

  /** Conflicts panel: keeps the space's version of a file by deleting its conflict copy, once confirmed (0.51.0). */
  async function keepSpaceVersion(entry: ConflictEntry) {
    if (!root) return;
    const copyName = basename(entry.copy);
    const choice = await message(`Keep ${basename(entry.original)} as it is in the space and delete ${copyName}?\n\nThe copy holds the computer's version. Deleting it removes it from the space too, so anything only in it is lost (the space's history still has it).`, {
      title: 'Slate Viewer',
      kind: 'warning',
      buttons: { ok: 'Delete Copy', cancel: 'Cancel' },
    });
    if (choice !== 'Delete Copy') return;
    try {
      await backend.files.deleteConflictCopy(joinPath(root, entry.copy));
    } catch (error) {
      await showError(error);
    }
    await refreshFolder();
    if (!conflictCount) conflictsMenu = null;
  }

  /** The status chip opens (or closes) the sync menu: recent activity, Sync now, mtsync's version. */
  function onSyncClick(chip: DOMRect) {
    // With conflicts, the chip opens them first; the sync menu is one click further (0.51.0).
    if (conflictCount && !syncMenu) {
      conflictsMenu = conflictsMenu ? null : chip;
      return;
    }
    conflictsMenu = null;
    syncMenu = syncMenu ? null : chip;
  }

  const syncing = $derived(!!openedSpace && syncPendingSince !== null && syncStillPending(openedSpace.state, syncPendingSince));

  /** Sync now: mtsync checks the folder and the space at once; the chip shows Syncing… until it has. */
  async function syncNow() {
    if (!openedSpace) return;
    try {
      await mtsync.syncNow(openedSpace.folder);
      syncPendingSince = Date.now();
      await refreshSpaceState();
    } catch (error) {
      await showError(error);
    }
  }

  async function startSyncService() {
    try {
      await mtsync.start();
      await refreshSpaceState();
    } catch (error) {
      await showError(error);
    }
  }

  /** Open Space… found or set up the space's folder: open it, then the note from the address. */
  async function onSpaceOpened(dir: string, ref: SpaceRef) {
    spaceDialog = false;
    await openFolder(dir);
    if (root !== dir) return;
    const wanted = ref.path.replace(/\/+$/, '');
    if (ref.path.endsWith('/') && wanted) { revealFolder = wanted; return; }
    // The first download can take a while; open the note as soon as it appears.
    const deadline = Date.now() + (wanted ? 5 * 60_000 : 60_000);
    while (root === dir && Date.now() < deadline) {
      const target = wanted || firstNote(folderFiles, await homeSetting(dir));
      if (target && folderFiles.includes(target)) {
        if (!path && !dirty) await openFromFolder(target);
        else if (wanted) await openFromFolder(target);
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 1000));
      await refreshFolder();
    }
  }

  function toggleOutline() {
    toggleSection('outline');
  }

  // ---- Deleted files (0.91.0, Obsidian release E; Metatrash 0.134.0) ------------------

  /** View > Show Deleted Files (or the Files menu): deleted files that can come back, in red in Files. */
  let showDeleted = $state(false);
  let deletedFiles = $state<DeletedFile[]>([]);
  let deletedRequest = 0;
  const canShowDeleted = $derived(web && !!openedSpace && !!backend.sync.deleted && openedSpace.access !== 'read only');

  async function loadDeleted() {
    const request = ++deletedRequest;
    if (!showDeleted || !root || !backend.sync.deleted) { deletedFiles = []; return; }
    const at = root;
    try {
      const list = await backend.sync.deleted(at, '');
      if (request === deletedRequest && at === root) deletedFiles = list.files;
    } catch (error) {
      if (request !== deletedRequest) return;
      deletedFiles = [];
      showDeleted = false;
      await showError(error);
    }
  }

  // Another space (or none): its own deleted files, if they are shown.
  $effect(() => {
    void root;
    untrack(() => { deletedFiles = []; void loadDeleted(); });
  });

  function toggleShowDeleted() {
    showDeleted = !showDeleted;
    void loadDeleted();
  }

  async function restoreDeleted(file: DeletedFile) {
    if (!root || !backend.sync.restore) return;
    const at = root;
    try {
      await backend.sync.restore(at, file.path, file.revision);
    } catch (error) {
      await showError(error);
      return;
    }
    await refreshFolder();
    await loadDeleted();
    if (at === root) await openFromFolder(file.path);
  }

  /** View > Show Hidden Files, or the switch in Files: AGENTS.md, .metatrash.json and other dot names (and, on the computer, files that aren't notes). */
  function toggleShowHidden() {
    showHidden = !showHidden;
    setShowHiddenPref(showHidden);
    void refreshFolder();
  }

  function setZoom(next: number) {
    zoom = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next)) * 10) / 10;
    setZoomPref(zoom);
    void appWindow.setZoom(zoom);
  }

  const resetZoomText = $derived(`&Reset Zoom${zoom === 1 ? '' : ` (${Math.round(zoom * 100)}%)`}`);

  /**
   * Ctrl+mouse wheel zooms, a step per wheel notch. A touchpad sends many small steps
   * (pinching sends Ctrl+wheel too), so those add up to a notch first.
   */
  let wheelSum = 0;
  function onZoomWheel(event: WheelEvent) {
    // On the website Ctrl+wheel is the browser's own zoom, like Ctrl+= and Ctrl+0 (0.60.1). The
    // site used to set its own CSS zoom here, which the keys and the browser couldn't undo.
    if (web) return;
    if (!(event.ctrlKey || event.metaKey) || event.deltaY === 0) return;
    event.preventDefault();
    wheelSum = Math.abs(event.deltaY) >= 50 ? event.deltaY : wheelSum + event.deltaY;
    if (Math.abs(wheelSum) < 50) return;
    setZoom(zoom + (wheelSum < 0 ? 0.1 : -0.1));
    wheelSum = 0;
  }

  async function print() {
    if (!editor || await viewOnlyRefused('printed')) return;
    const previous = editor.getWorkspaceMode();
    if (previous !== 'preview') {
      await editor.setWorkspaceMode('preview');
      window.addEventListener('afterprint', () => {
        if (!readOnly) void editor?.setWorkspaceMode(previous);
      }, { once: true });
    }
    await diagramsDrawn();
    await addPrintImage();
    window.print();
  }

  // ---- Export as Word, PDF or HTML (0.99.0, Obsidian release I; lib/pandoc.ts) ----------------

  const canExport = $derived(!!path && MARKDOWN_EXTENSIONS.includes(extname(path).toLowerCase()) && !!backend.files.exportNote);

  /** A path from the note's folder to `target` (both full paths), with forward slashes. */
  function fromNoteFolder(target: string): string {
    const from = dirname(path ?? '').replace(/\\/g, '/').split('/').filter(Boolean);
    const to = target.replace(/\\/g, '/').split('/').filter(Boolean);
    let same = 0;
    while (same < from.length && same < to.length - 1 && from[same].toLowerCase() === to[same].toLowerCase()) same += 1;
    return [...from.slice(same).map(() => '..'), ...to.slice(same)].join('/');
  }

  /** What the export is doing, shown at the bottom of the window (0.99.2); null when idle. */
  let exportStatus = $state<string | null>(null);

  const TOOL_NAMES: Record<string, string> = { pandoc: 'Pandoc', typst: 'Typst' };
  /** Download sizes of the pinned release files (src-tauri/src/export.rs), for the question. */
  const TOOL_MB: Record<string, number> = { pandoc: 44, typst: 22 };

  /**
   * On the desktop (0.99.2): when Pandoc (and for PDF, Typst) isn't on this computer, offer to set
   * it up here and now, instead of sending the person off to install it. true when ready to export.
   */
  async function exportToolsReady(format: ExportFormat, label: string): Promise<boolean> {
    if (!backend.files.exportToolsMissing || !backend.files.installExportTools) return true;
    const missing = await backend.files.exportToolsMissing(format);
    if (!missing.length) return true;
    const names = missing.map(n => TOOL_NAMES[n] ?? n);
    const what = names.length > 1 ? `${names.join(' and ')}, two free converters` : `${names[0]}, a free converter`;
    const mb = missing.reduce((sum, n) => sum + (TOOL_MB[n] ?? 0), 0);
    const choice = await message(
      `Exporting as ${label} uses ${what}. Slate Viewer can set ${names.length > 1 ? 'them' : 'it'} up for you now: about ${mb} MB from ${names.length > 1 ? 'their' : 'its'} official GitHub releases, checked and kept in Slate Viewer's own folder. Nothing else on this computer changes.`,
      { title: `Export as ${label}`, kind: 'info', buttons: { ok: 'Set Up', cancel: 'Not Now' } },
    );
    if (choice !== 'Set Up') return false;
    try {
      exportStatus = `Setting up ${names.join(' and ')}…`;
      await backend.files.installExportTools(missing, p => {
        const name = TOOL_NAMES[p.name] ?? p.name;
        exportStatus = p.unpacking
          ? `Setting up ${name}…`
          : `Downloading ${name}… ${p.total ? Math.floor((p.done / p.total) * 100) + '%' : Math.round(p.done / 1048576) + ' MB'}`;
      });
      return true;
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      await message(`${text}\n\nYou can also install Pandoc from https://pandoc.org/installing.html${format === 'pdf' ? ' and Typst from https://github.com/typst/typst/releases' : ''}, then try again.`, { title: `Export as ${label}`, kind: 'warning' });
      return false;
    } finally {
      exportStatus = null;
    }
  }

  async function exportAs(format: ExportFormat) {
    if (!editor || !path || !backend.files.exportNote || await viewOnlyRefused('exported')) return;
    const label = EXPORT_FORMATS.find(f => f.format === format)?.label ?? format;
    if (!await exportToolsReady(format, label)) return;
    const markdown = toPandocMarkdown(editor.getMarkdown(), {
      resolve: name => {
        const found = root ? resolveWikiLink(name, sidebarFiles, root, path) : null;
        return found ? fromNoteFolder(found) : null;
      },
    });
    document.body.classList.add('exporting');
    try {
      exportStatus = `Exporting as ${label}…`;
      await backend.files.exportNote(root, path, format, markdown);
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      if (text.includes('PANDOC_MISSING') || text.includes('TYPST_MISSING')) {
        // Removed between the check and the export: offer the set-up again next time.
        await message(`Exporting as ${label} needs ${text.includes('PANDOC') ? 'Pandoc' : 'Typst'}, which isn't on this computer any more. Try the export again to set it up.`, { title: 'Export', kind: 'info' });
      } else {
        await message(text, { title: `Export as ${label}`, kind: 'warning' });
      }
    } finally {
      exportStatus = null;
      document.body.classList.remove('exporting');
    }
  }

  let printTitle: HTMLStyleElement | null = null;
  let printImageBox: HTMLElement | null = null;
  let printLinks: Array<{ link: Element; attribute: string; value: string }> = [];

  function beforePrint() {
    setPrintTitle();
    absoluteLinksForPrint();
  }

  function afterPrint() {
    for (const { link, attribute, value } of printLinks) link.setAttribute(attribute, value);
    printLinks = [];
    printImageBox?.remove();
    printImageBox = null;
  }

  /**
   * In a Metatrash space, the image the document's folder settings name (print.image) goes at the
   * top of the printout, above the title, on the first page only; it is never put in the file.
   * Waits (up to 5 s) for it to load, and prints without it if it can't.
   */
  async function addPrintImage() {
    printImageBox?.remove();
    printImageBox = null;
    const found = placeOf(path);
    const pane = host.querySelector<HTMLElement>('#previewPane');
    if (!found || !pane) return;
    const relative = found.rel;
    const dir = found.place.folder;
    const folder = relative.includes('/') ? relative.slice(0, relative.lastIndexOf('/') + 1) : '';
    const readText = (rel: string) => backend.files.read(joinPath(dir, rel)).then(d => d.text, () => null);
    const chain = folderChain(folder);
    const texts = new Map(await Promise.all(chain.map(async f => [f, await readText(f + SETTINGS_FILE)] as const)));
    const address = printImage(effectiveSettings(texts, folder));
    if (!address) return;
    const box = document.createElement('div');
    box.className = 'print-image';
    const image = box.appendChild(document.createElement('img'));
    image.alt = '';
    image.src = address;
    pane.prepend(box);
    printImageBox = box;
    const loaded = await Promise.race([
      image.decode().then(() => true, () => false),
      new Promise<boolean>(resolve => setTimeout(() => resolve(false), 5000)),
    ]);
    if (!loaded && printImageBox === box) {
      box.remove();
      printImageBox = null;
    }
  }

  // ---- Page footer on the website (Metatrash 0.88.0) ---------------------------------------

  /**
   * On the site, the footer line (footer in .metatrash.json) of the nearest folder at or above the
   * open document that sets one, or null. The desktop app shows none: it is the website's.
   */
  let pageFooterText = $state<string | null>(null);
  let footerRequest = 0;
  const footerSpaceFolder = $derived(web ? placeOf(path)?.place.folder ?? null : null);

  $effect(() => {
    const dir = footerSpaceFolder;
    const file = path;
    untrack(() => void loadPageFooter(dir, file));
  });

  async function loadPageFooter(dir: string | null, file: string | null) {
    const request = ++footerRequest;
    const relative = dir !== null && file ? relativeIn(dir, file) : null;
    if (dir === null || relative === null) {
      pageFooterText = null;
      return;
    }
    const folder = relative.includes('/') ? relative.slice(0, relative.lastIndexOf('/') + 1) : '';
    const chain = folderChain(folder);
    const texts = new Map(await Promise.all(chain.map(async f =>
      [f, await backend.files.read(joinPath(dir, f + SETTINGS_FILE)).then(d => d.text, () => null)] as const)));
    if (request === footerRequest) pageFooterText = pageFooter(texts, folder);
  }

  let footerBox: HTMLElement | null = null;
  let footerWatch: MutationObserver | null = null;

  // Shown below the document in Preview while reading; not while editing on the site.
  $effect(() => {
    const text = pageFooterText !== null && workspaceMode === 'preview' && !editing ? pageFooterText : null;
    untrack(() => placePageFooter(text));
  });

  /**
   * Puts the footer last in Slate's Preview pane, so it scrolls with the document and prints with
   * it. Slate replaces the pane's children each time it draws, so the footer goes back in after.
   */
  function placePageFooter(text: string | null) {
    footerWatch?.disconnect();
    footerWatch = null;
    footerBox?.remove();
    footerBox = null;
    const pane = text === null ? null : host?.querySelector<HTMLElement>('#previewPane');
    if (!pane || text === null) return;
    const box = renderFooter(text);
    const keep = () => { if (!box.isConnected) pane.append(box); };
    keep();
    footerWatch = new MutationObserver(keep);
    footerWatch.observe(pane, { childList: true });
    footerBox = box;
  }

  /** Puts the document's name in the print footer (app.css): its first # heading, or its file name. */
  function setPrintTitle() {
    const heading = host.querySelector<HTMLElement>('#previewPane h1')?.innerText.trim();
    const title = (heading || name.replace(/\.[^.]+$/, '')).replace(/\s+/g, ' ');
    printTitle ??= document.head.appendChild(document.createElement('style'));
    printTitle.textContent = `@page { @bottom-left { content: ${JSON.stringify(title)}; } }`;
  }

  /**
   * In a Metatrash space, the printout's links to other files point at them on the website
   * (server/spaces/owner/slug/path), so they work from a PDF wherever it's opened, for anyone
   * who may read the space. Links put back after printing.
   */
  function absoluteLinksForPrint() {
    const found = placeOf(path);
    if (!found) return;
    const relative = found.rel;
    const page = `${found.place.server}/spaces/${found.place.space}/${relative.split('/').map(encodeURIComponent).join('/')}`;
    // Diagrams' links are SVG <a> elements, whose link may be in xlink:href.
    for (const link of host.querySelectorAll('#previewPane a')) {
      const attribute = link.hasAttribute('href') ? 'href' : link.hasAttribute('xlink:href') ? 'xlink:href' : null;
      if (!attribute) continue;
      const value = link.getAttribute(attribute) ?? '';
      const target = (link as HTMLElement).dataset?.mdUrl ?? value;
      // Web addresses (and mailto: and the like) already work; #heading links stay in the document.
      if (!target || target.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
      let absolute: string;
      try { absolute = new URL(target, page).href; } catch { continue; }
      printLinks.push({ link, attribute, value });
      link.setAttribute(attribute, absolute);
    }
  }

  /** Waits (up to 5 s) for Preview's diagrams to be drawn, so a print doesn't catch their source. */
  async function diagramsDrawn() {
    const pending = () => [...host.querySelectorAll<HTMLElement>('.slate-diagram')]
      .some(diagram => !diagram.dataset.renderedTheme && !diagram.closest('.editor-pane'));
    const until = Date.now() + 5000;
    while (pending() && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 50));
    // One frame for the drawn SVGs to lay out.
    await new Promise(resolve => requestAnimationFrame(resolve));
  }

  const isWindows = /Windows/i.test(navigator.userAgent);

  /** Windows doesn't let apps make themselves the default, so this opens Settings at Slate Viewer's page. */
  async function openDefaultApps() {
    await backend.app.openDefaultAppsSettings().catch(showError);
  }

  async function showAbout() {
    const version = await backend.app.version().catch(() => '?');
    await message(`Slate Viewer ${version}\nSlate editor ${editor?.version ?? '?'}`, { title: 'About Slate Viewer', kind: 'info' });
  }

  // ---- Commands, Today's note and templates at the cursor (0.87.0, Obsidian release C) --------
  //
  // One list of commands (lib/commands.ts) feeds the palette (Ctrl+Shift+P) and the person's own
  // hotkeys: every menu item, plus the ones below that live only in the palette. On the website,
  // where there is no menu bar, the palette is how menu commands are reached by keyboard.

  /** Open: the command palette, or a picker (Insert Template, Daily Notes Folder) drawn the same way. */
  let palette = $state<null | { kind: 'commands' } | { kind: 'pick'; label: string; placeholder: string; empty: string; commands: Command[]; typed?: (query: string) => Command | null; initial?: string }>(null);
  let hotkeys = $state<Record<string, string>>(hotkeysPref());

  const DAILY_FOLDER_KEY = 'slate-viewer.daily-folder';
  function dailyFolderPref(): string {
    try { return dailyFolder(localStorage.getItem(DAILY_FOLDER_KEY) ?? DEFAULT_DAILY_FOLDER) ?? DEFAULT_DAILY_FOLDER; } catch { return DEFAULT_DAILY_FOLDER; }
  }
  let dailyNotesFolder = $state(dailyFolderPref());

  /** Menu items that only make sense in the desktop app: left out of the website's palette. */
  const DESKTOP_ONLY = new Set([
    'file/new-window', 'file/open', 'file/open-folder', 'file/open-metatrash-space', 'file/open-recent/clear-recent', 'file/close-folder',
    'file/close-window', 'file/make-slate-viewer-the-default-for-md-files', 'help/check-for-updates', 'help/open-log-folder', 'help/developer-tools',
  ]);

  /** Text can be put in the open document now: Edit or Source, not read only, not a code or CSV file. */
  const canWriteHere = $derived(!!editor && !readOnly && workspaceMode !== 'preview');

  const paletteOnly = $derived.by((): Command[] => {
    const out: Command[] = [
      { id: 'note/daily-notes-folder', title: `Daily Notes Folder (${dailyNotesFolder || 'top of the space'})`, group: 'Note', enabled: true, run: () => pickDailyFolder() },
      { id: 'space/folder-properties', title: 'Folder Properties', group: 'Space', enabled: !!openedSpace && !!root, run: () => followAppLink('properties') },
      { id: 'space/folder-actions', title: 'Folder Actions (Automation)', group: 'Space', enabled: !!openedSpace && !!root, run: () => followAppLink('properties/automation') },
    ];
    const relative = currentRelative;
    if (openedSpace && relative && canManageFiles && doclingName(relative)) {
      out.push({ id: 'file/convert-to-markdown', title: 'Convert to Markdown', group: 'File', enabled: true, run: () => convertToMarkdown(relative) });
    }
    if (web) {
      out.push(
        { id: 'space/change-space', title: 'Change Space', group: 'Space', enabled: true, run: () => followAppLink('command/change-space') },
        { id: 'space/settings', title: 'Settings', group: 'Account', enabled: !!siteSession, run: () => { location.hash = '#settings'; } },
        { id: 'space/getting-started', title: 'Getting Started', group: 'Account', enabled: !!siteSession, run: () => { gettingStarted = true; } },
      );
      if (canShowDeleted) {
        out.push({ id: 'view/show-deleted', title: showDeleted ? 'Hide Deleted Files' : 'Show Deleted Files', group: 'View', enabled: true, run: toggleShowDeleted });
      }
      if (openedSpace && openedSpace.access !== 'read only') {
        out.push({ id: 'view/editing', title: editing ? 'Stop Editing' : 'Edit This Space', group: 'View', enabled: true, run: () => setEditing(!editing) });
      }
    }
    return out;
  });


  function runCommand(command: Command) {
    palette = null;
    noteRecentCommand(command.id);
    // After the palette has gone, so focus goes back where it was.
    void tick().then(() => command.run());
  }

  function setHotkey(id: string, keys: string | null) {
    const next = { ...hotkeys };
    if (keys) {
      for (const [other, k] of Object.entries(next)) if (k === keys) delete next[other];
      next[id] = keys;
    } else delete next[id];
    hotkeys = next;
    setHotkeysPref(next);
  }

  /** A hotkey the person set, ahead of the built-in keys; true when it ran a command. */
  function runHotkey(event: KeyboardEvent): boolean {
    if (palette || quickOpen) return false;
    const keys = eventKeys(event);
    if (!keys) return false;
    const id = Object.keys(hotkeys).find(k => hotkeys[k] === keys);
    const command = id ? allCommands.find(c => c.id === id) : undefined;
    if (!command) return false;
    event.preventDefault();
    event.stopPropagation();
    if (command.enabled) { noteRecentCommand(command.id); void command.run(); }
    return true;
  }

  /** The menus show the person's own key where they set one. */
  function withHotkeys(entries: MenuEntry[], prefix: string[] = []): MenuEntry[] {
    if (!Object.keys(hotkeys).length) return entries;
    const slug = (t: string) => t.replace(/&(&?)/g, '$1').replace(/…/g, '').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
    return entries.map(entry => {
      if ('separator' in entry) return entry;
      const path = [...prefix, slug(entry.text)];
      if (entry.items) return { ...entry, items: withHotkeys(entry.items, path) };
      const own = hotkeys[path.join('/')];
      return own ? { ...entry, keys: own } : entry;
    });
  }

  /** The open document's folder in the open space or folder ("" = its top), or null. */
  const docFolder = () => (currentRelative === null ? null : currentRelative.includes('/') ? currentRelative.slice(0, currentRelative.lastIndexOf('/')) : '');

  /** A template's text ready to go in at the cursor: filled in, without its front matter. */
  async function templateForInsert(template: string): Promise<string> {
    const text = (await backend.files.read(joinPath(root!, template))).text;
    if (isFormTemplate(text)) throw new Error(`${template} is a form: fill it in and send it, rather than putting it in a note.`);
    const person = await formPerson();
    const title = path ? basename(path).replace(/\.[^.]+$/, '') : '';
    const filled = fillTemplate(stripTemplateKeys(text), { ...localClock(), name: person.name, email: person.email, title });
    // Front matter belongs to the note it is in: what goes in is the template's text below it.
    return filled.replace(/^﻿?---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)(?:[ \t]*\r?\n)?/, '');
  }

  /** Insert Template…: the open document's folder's templates, the chosen one put in at the cursor. */
  async function pickTemplate() {
    if (!editor || !canWriteHere) { await message('Templates go in at the cursor in Edit or Source, in a document you can change.', { title: 'Slate Viewer', kind: 'info' }); return; }
    const folderOf = docFolder();
    const found = folderOf === null ? { templates: [], defaultTemplate: '' } : await templatesFor(folderOf);
    const list = [...new Set([...found.templates, ...(found.defaultTemplate ? [found.defaultTemplate] : [])])];
    palette = {
      kind: 'pick', label: 'Insert template', placeholder: 'Insert a template at the cursor…',
      empty: openedSpace ? "This folder has no templates: Folder Properties lists them." : 'Templates come from a space folder\'s settings.',
      commands: list.map(t => ({ id: `template/${t}`, title: templateLabel(t), group: t.includes('/') ? t.slice(0, t.lastIndexOf('/')) : '', enabled: true, run: () => insertTemplate(t) })),
    };
  }

  async function insertTemplate(template: string) {
    try {
      const text = await templateForInsert(template);
      if (!editor?.insertText(text)) await message('Templates go in at the cursor in Edit or Source, in a document you can change.', { title: 'Slate Viewer', kind: 'info' });
    } catch (error) {
      await showError(error);
    }
  }

  /** Slash commands from the host (Slate 0.35.0): the folder's templates, as "Template: name". */
  const slashHost = {
    commands: async () => {
      const folderOf = docFolder();
      if (folderOf === null || !openedSpace) return [];
      const found = await templatesFor(folderOf).catch(() => ({ templates: [] as string[], defaultTemplate: '' }));
      const boards = [
        { label: 'Canvas board', keywords: 'canvas board whiteboard obsidian', detail: 'A new board beside this note, drawn here', block: true, text: () => { void insertCanvas(); return ''; } },
        { label: 'Drawing', keywords: 'drawing excalidraw sketch diagram whiteboard', detail: 'A new Excalidraw drawing beside this note, drawn here', block: true, text: () => { void insertDrawing(); return ''; } },
      ];
      return [...boards, ...[...new Set([...found.templates, ...(found.defaultTemplate ? [found.defaultTemplate] : [])])].map(t => ({
        label: `Template: ${templateLabel(t)}`, keywords: 'template insert', detail: t, block: true, text: () => templateForInsert(t),
      }))];
    },
  };

  /**
   * A template's "Use for a Folder…" (0.93.0): pick a folder; its new notes then start from the
   * template (full path `template`) and its notes show the template's fields.
   */
  async function pickTemplateFolder(template: string | null) {
    const dir = root;
    const relative = dir && template ? relativeIn(dir, template) : null;
    if (!dir || relative === null) {
      await message('Open the template from a folder or a space first: its folders are the ones it can be used for.', { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    if (!canManageFiles) { await refuseReadOnly(); return; }
    const folders = folderChoices();
    const own = relative.includes('/') ? relative.slice(0, relative.lastIndexOf('/') + 1) : '';
    palette = {
      kind: 'pick', label: 'Use template for a folder', placeholder: `Folder whose new notes start from ${templateLabel(relative)}…`, empty: 'No folders',
      commands: [
        ...folders.map(f => ({ id: `use-template/${f}`, title: f, group: f === own ? 'now' : '', enabled: true, run: () => void useTemplateFor(f, relative) })),
        { id: 'use-template/', title: 'The top of the space', group: '', enabled: true, run: () => void useTemplateFor('', relative) },
      ],
    };
  }

  /** Makes `template` (relative) the template of `folder` (relative, "" or ending in /): its settings get defaultTemplate and templates. */
  async function useTemplateFor(folder: string, template: string) {
    const dir = root;
    if (!dir) return;
    try {
      // The folder's settings file: .mt.json, or an older .metatrash.json still there (desktop).
      let path = joinPath(dir, folder + SETTINGS_FILE);
      let text = await backend.files.read(path).then(d => d.text, () => null);
      if (text === null) {
        const older = joinPath(dir, folder + '.metatrash.json');
        const old = await backend.files.read(older).then(d => d.text, () => null);
        if (old !== null) { path = older; text = old; }
      }
      await backend.files.write(path, useTemplateIn(text, template, folder === ''), false);
      void loadDescriptions();
      void refreshFolder();
      const where = folder ? folder.replace(/\/$/, '') : 'the top of the space';
      await message(`New notes in ${where} now start from ${templateLabel(template)}, and its notes show the template's fields.`, { title: 'Slate Viewer', kind: 'info' });
    } catch (error) {
      await showError(error);
    }
  }

  /** Daily Notes Folder: where Today's note goes, picked from the folders there or typed. */
  function pickDailyFolder() {
    const folders = [...new Set([DEFAULT_DAILY_FOLDER, ...emptyFolders.map(f => f.replace(/\/?$/, '/')), ...folderFiles.filter(f => f.includes('/')).map(f => f.slice(0, f.lastIndexOf('/') + 1))])]
      .filter(f => !f.split('/').some(part => part.startsWith('.')))
      .sort();
    const choose = (folderPath: string) => () => {
      dailyNotesFolder = folderPath;
      try { localStorage.setItem(DAILY_FOLDER_KEY, folderPath); } catch { /* storage blocked */ }
    };
    palette = {
      kind: 'pick', label: 'Daily notes folder', placeholder: 'Choose the folder Today\'s notes go in…', empty: 'No folders',
      commands: [
        ...folders.map(f => ({ id: `daily/${f}`, title: f, group: f === dailyNotesFolder ? 'now' : '', enabled: true, run: choose(f) })),
        { id: 'daily/', title: 'The top of the space', group: dailyNotesFolder === '' ? 'now' : '', enabled: true, run: choose('') },
      ],
    };
  }

  /**
   * Today's note: Daily/2026-12-10.md, made when missing, unfinished to-dos carried over from the
   * last one. On the website it goes in the person's Private space when they have one (collumii.com
   * makes one for every account), otherwise in the open space; on the desktop, in the open folder.
   */
  async function openToday() {
    const target = web && privateRoot ? privateRoot : root;
    if (!target) {
      await message("Open a folder or a space first: Today's note goes in its daily notes folder.", { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    if (target === root && openedSpace?.access === 'read only') {
      await message(`${openedSpace.space} is a read-only space, so Today's note can't go in it.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    try {
      const clock = localClock();
      let made: string;
      if (backend.files.openToday) {
        made = (await backend.files.openToday(target, dailyNotesFolder, clock)).path;
      } else {
        made = await makeTodayHere(target, dailyNotesFolder, clock);
      }
      if (target === root) await refreshFolder();
      await openDocument(made);
    } catch (error) {
      await showError(error);
    }
  }

  /** The desktop app's Today (Metatrash's daily.go, the same way): `dir` is the open folder. */
  async function makeTodayHere(dir: string, folder: string, clock: { today: string; now: string }): Promise<string> {
    const relative = `${folder}${clock.today}.md`;
    const made = joinPath(dir, relative);
    if (folderFiles.includes(relative)) return made;
    const person = await formPerson();
    const values = { ...clock, name: person.name, email: person.email, title: clock.today };
    let base = '', own = false;
    const found = await templatesFor(folder.replace(/\/$/, ''));
    if (found.defaultTemplate) {
      const text = (await backend.files.read(joinPath(dir, found.defaultTemplate))).text;
      if (isFormTemplate(text)) throw new Error(`${found.defaultTemplate} is a form, so daily notes can't start from it: name another default template for ${folder || 'the top of the space'}.`);
      base = fillTemplate(stripTemplateKeys(text), values);
      own = true;
    }
    const before = previousDailyNote(folderFiles, folder, clock.today);
    const todos = before ? unfinishedTodos((await backend.files.read(joinPath(dir, before))).text) : [];
    const { text } = dailyText(base, values, own, todos);
    // The folder may not be there yet: make each part that isn't.
    let parent = dir;
    for (const part of folder.split('/').filter(Boolean)) {
      const here = relativeIn(dir, joinPath(parent, part)) ?? part;
      const exists = folderFiles.some(f => f.startsWith(`${here}/`)) || emptyFolders.some(f => f.replace(/\/$/, '') === here);
      if (!exists) await backend.files.createFolder(parent, part).catch(() => undefined);
      parent = joinPath(parent, part);
    }
    await backend.files.write(made, text, false);
    return made;
  }

  /** New Unique Note: a note named by the date and time (202612100930) beside the open one, from the folder's default template. */
  async function newUniqueNote() {
    if (!root) { await message('Open a folder or a space first.', { title: 'Slate Viewer', kind: 'info' }); return; }
    if (!canManageFiles) { await refuseReadOnly(); return; }
    const clock = localClock();
    const name = formatTemplateDate(clock.today, clock.now, 'YYYYMMDDHHmm');
    const relativeFolder = docFolder() ?? '';
    const inFolder = relativeFolder ? joinPath(root, relativeFolder) : root;
    const found = openedSpace ? await templatesFor(relativeFolder).catch(() => ({ templates: [], defaultTemplate: '' })) : { templates: [], defaultTemplate: '' };
    let unique = name;
    for (let n = 2; folderFiles.includes(`${relativeFolder ? `${relativeFolder}/` : ''}${unique}.md`); n++) unique = `${name} ${n}`;
    const created = found.defaultTemplate ? await createFromTemplate(unique, inFolder, found.defaultTemplate) : await createNote(unique, inFolder);
    if (created) await openNewNote(created);
  }

  // ---- Obsidian vaults (0.88.0, Obsidian release D) ----------------------------

  /** Import Obsidian Vault: on the website, a vault's zip goes into the top of the open space. */
  async function importObsidian() {
    if (!web || !backend.files.importVault) {
      await message('On the desktop a vault is already a folder: open it with File > Open Folder, or copy it into this folder. Then File > Check Folder as Obsidian Vault says what to look at.', { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    if (!root || !openedSpace) { await message('Open a space first: the vault goes into it.', { title: 'Slate Viewer', kind: 'info' }); return; }
    if (!canManageFiles) { await refuseReadOnly(); return; }
    importDialog = true;
  }

  const sendVaultPart = (part: Blob, progress: (sent: number) => void) => {
    const space = root;
    if (!space || !backend.files.importVault) return Promise.reject(new Error('The space was closed.'));
    return backend.files.importVault(space, '', part, sent => progress(sent));
  };

  async function vaultImported(total: VaultImportTotal, zipName: string) {
    try {
      await refreshFolder();
      await writeVaultReport(total.folder, total, zipName);
    } catch (error) {
      await showError(error);
    } finally {
      importDialog = false;
    }
  }

  /** Check Folder as Obsidian Vault: the open note's folder (else the top), written up as a note and opened. */
  async function checkVault() {
    if (!root) { await message('Open a folder or a space first.', { title: 'Slate Viewer', kind: 'info' }); return; }
    if (!canManageFiles) { await refuseReadOnly(); return; }
    const folder = docFolder();
    try {
      await writeVaultReport(folder ? `${folder}/` : '', null, '');
    } catch (error) {
      await showError(error);
    }
  }

  /**
   * New Lens on This Folder (0.89.0, Obsidian release F): a note beside the open note's folder (the
   * top of the space when none is open) whose base (0.100.0; a grid card before) lists that
   * folder's notes with their properties, cells editable. An existing lens is opened instead.
   */
  async function newLens(clicked?: string) {
    const dir = root;
    if (!dir) { await message('Open a folder or a space first.', { title: 'Slate Viewer', kind: 'info' }); return; }
    if (!canManageFiles) { await refuseReadOnly(); return; }
    // From a folder's right-click (0.100.0) that folder; from the File menu the open note's.
    const folder = clicked ?? docFolder() ?? '';
    const place = lensPlace(folder);
    const full = joinPath(dir, place.path);
    try {
      // The folder's lens is already there: open it rather than make another.
      if (await backend.files.read(full).then(() => true, () => false)) { await openDocument(full); return; }
      // Otherwise the name box, like New File's, where the lens goes (0.93.0).
      lensTarget = folder;
      revealSection('files');
      await tick();
      const at = place.path.includes('/') ? place.path.slice(0, place.path.lastIndexOf('/')) : '';
      await filesSection?.startLens(at, place.title, folder ? `${folder.replace(/\/+$/, '')}/` : 'the top of the space');
    } catch (error) {
      await showError(error);
    }
  }

  /**
   * New from Business Template… (0.101.0, roadmap phase 8): an edition's ready-made business setups (jobs, sales,
   * projects, bookings): pick one, name its folder, and its notes, base and template are written
   * beside the open document. Hidden when the edition has none.
   */
  function newFromBusinessTemplate() {
    if (!root) return;
    if (!canManageFiles) { void refuseReadOnly(); return; }
    palette = {
      kind: 'pick', label: 'New from business template', placeholder: 'Pick a ready-made setup…', empty: 'No business templates here.',
      commands: businessTemplates.map(t => ({ id: `business/${t.id}`, title: `${t.name}: ${t.description}`, group: '', enabled: true, run: () => nameBusinessFolder(t) })),
    };
  }

  function nameBusinessFolder(template: BusinessTemplate) {
    const parent = currentFolderRelative();
    palette = {
      kind: 'pick', label: `New ${template.name}`, placeholder: 'Name of its folder…', empty: 'Type a name for the folder',
      initial: template.folder,
      commands: [],
      typed: query => ({ id: 'business/make', title: `Make the folder “${query.trim()}” in ${parent || 'the top of the space'}`, group: template.name, enabled: !templateFolderProblem(query), run: () => void makeBusinessFolder(template, query.trim(), parent) }),
    };
  }

  async function makeBusinessFolder(template: BusinessTemplate, folder: string, parent: string) {
    const dir = root;
    if (!dir) return;
    const problem = templateFolderProblem(folder);
    if (problem) { await message(problem, { title: 'Slate Viewer', kind: 'warning' }); return; }
    const at = parent ? `${parent}/${folder}` : folder;
    if (folderFiles.some(f => f.toLowerCase() === at.toLowerCase() || f.toLowerCase().startsWith(`${at.toLowerCase()}/`))) {
      await message(`${at} is already there. Choose another name.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    const files = templateFiles(template, folder, parent, new Date(), SETTINGS_FILE);
    for (const f of files) {
      const why = openedSpace ? spacePathProblem(f.path) : null;
      if (why) { await message(why, { title: 'Slate Viewer', kind: 'warning' }); return; }
    }
    try {
      // The desktop writes into folders it makes first (the website makes them itself).
      if (!web) {
        for (const f of templateFolders(files.map(x => x.path))) {
          const slash = f.lastIndexOf('/');
          await backend.files.createFolder(slash < 0 ? dir : joinPath(dir, f.slice(0, slash)), f.slice(slash + 1)).catch(() => undefined);
        }
      }
      for (const f of files) {
        let text = f.text;
        // The folder's settings: the new keys go into the ones the folder was made with (inherit, locks).
        if (f.path.endsWith(`/${SETTINGS_FILE}`)) {
          const had = await backend.files.read(joinPath(dir, f.path)).then(d => parseObject(d.text), () => null);
          if (had && typeof had === 'object') text = `${JSON.stringify({ ...had, ...JSON.parse(f.text) }, null, 2)}\n`;
        }
        await backend.files.write(joinPath(dir, f.path), text, false);
      }
      await refreshFolder();
      const open = template.open ? files.find(f => f.path === `${at}/${template.open}`) : files.find(f => /\.(base|md)$/i.test(f.path) && !f.path.endsWith('/AGENTS.md'));
      if (open) await openDocument(joinPath(dir, open.path));
    } catch (error) {
      await showError(error);
    }
  }

  /** The folder (relative) the lens being named will show. */
  let lensTarget = '';

  /** The name box's Enter for a lens: writes it in `relativeFolder` and opens it. */
  // ---- Note composer (0.94.0, Obsidian release G) ----------------------------------

  /** Extract Selection to a New Note: asks a name (the first line suggested), then moves it. */
  function startExtract() {
    if (!editor || !root || !currentRelative) return;
    const [start, end] = editor.getSourceSelection();
    const text = editor.getMarkdown().slice(Math.min(start, end), Math.max(start, end));
    if (!text.trim()) {
      void message('Select the text to move to a new note first.', { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    const folder = currentRelative.includes('/') ? currentRelative.slice(0, currentRelative.lastIndexOf('/') + 1) : '';
    palette = {
      kind: 'pick', label: 'Extract to a new note', placeholder: 'Name of the new note…', empty: 'Type a name for the new note',
      initial: suggestedNoteName(text),
      commands: [],
      typed: query => ({ id: 'extract/new', title: `Make “${query.replace(/\.md$/i, '')}” in ${folder ? folder.replace(/\/$/, '') : 'the top folder'}`, group: 'New note', enabled: true, run: () => void extractTo(query, [Math.min(start, end), Math.max(start, end)], text) }),
    };
  }

  async function extractTo(name: string, range: [number, number], text: string) {
    const dir = root;
    const here = currentRelative;
    if (!dir || !here || !editor) return;
    if (!canManageFiles) { await refuseReadOnly(); return; }
    const title = name.trim().replace(/\.md$/i, '').trim();
    if (!title || /[\\/]/.test(title)) { await message('A note name can\'t be empty or have / or \\ in it.', { title: 'Slate Viewer', kind: 'warning' }); return; }
    const folder = here.includes('/') ? here.slice(0, here.lastIndexOf('/') + 1) : '';
    const relative = `${folder}${title}.md`;
    const problem = openedSpace ? spacePathProblem(relative) : null;
    if (problem) { await message(problem, { title: 'Slate Viewer', kind: 'warning' }); return; }
    if (folderFiles.some(f => f.toLowerCase() === relative.toLowerCase())) {
      await message(`${title}.md is already there. Choose another name, or use Merge Into… instead.`, { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    // The text must still be where it was (nobody typed meanwhile).
    if (editor.getMarkdown().slice(range[0], range[1]) !== text) {
      await message('The selection changed. Select the text again.', { title: 'Slate Viewer', kind: 'info' });
      return;
    }
    try {
      await backend.files.write(joinPath(dir, relative), extractedText(text), false);
    } catch (error) {
      await showError(error);
      return;
    }
    // A block stays a block: the link goes on its own line when the text was whole lines.
    const whole = (range[0] === 0 || editor.getMarkdown()[range[0] - 1] === '\n') && /\n\s*$/.test(text);
    editor.replaceRanges([[range[0], range[1], `[[${title}]]${whole ? '\n' : ''}`]]);
    showMade(relative, 'file');
    void refreshFolder();
  }

  /** Merge Into…: pick the note this one's (or, from Files' right-click, that one's: 0.96.0) text goes into. */
  function startMerge(source: string | null = currentRelative) {
    if (!root || !source) return;
    const here = source;
    const notes = folderFiles.filter(f => MARKDOWN_EXTENSIONS.includes(extname(f).toLowerCase()) && f.toLowerCase() !== here.toLowerCase());
    palette = {
      kind: 'pick', label: 'Merge into', placeholder: `Note that ${basename(here).replace(/\.md$/i, '')} goes into…`, empty: 'No other notes',
      commands: notes.map(f => ({ id: `merge/${f}`, title: f.replace(/\.md$/i, ''), group: '', enabled: true, run: () => void mergeInto(f, here) })),
    };
  }

  async function mergeInto(target: string, source: string | null = currentRelative) {
    const dir = root;
    if (!dir || !source) return;
    if (!canManageFiles) { await refuseReadOnly(); return; }
    const sourceName = basename(source).replace(/\.md$/i, '');
    const targetName = basename(target).replace(/\.md$/i, '');
    const choice = await message(`Merge ${sourceName} into ${targetName}?\n\nIts text goes to the end of ${targetName}, links to it point to ${targetName}, and ${sourceName} is deleted${web ? ' (it stays in the space\'s history)' : ` (to the ${trashName})`}.`, {
      title: 'Slate Viewer', kind: 'warning', buttons: { ok: 'Merge', cancel: 'Cancel' },
    });
    if (choice !== 'Merge') return;
    if (dirty && !(await save())) return;
    try {
      const sourceText = (await backend.files.read(joinPath(dir, source))).text;
      const into = await backend.files.read(joinPath(dir, target));
      await backend.files.write(joinPath(dir, target), retargetLinks(mergedText(into.text, sourceText), source, target), into.hasBom);
      // Notes linking to the merged one now link to where its text went.
      const info = await loadLinks(source, false).catch(() => null);
      const others = (info?.linkedFrom ?? []).map(l => l.path).filter(p => p.toLowerCase() !== source.toLowerCase() && p.toLowerCase() !== target.toLowerCase());
      for (const other of others) {
        const doc = await backend.files.read(joinPath(dir, other));
        const changed = retargetLinks(doc.text, source, target);
        if (changed !== doc.text) await backend.files.write(joinPath(dir, other), changed, doc.hasBom);
      }
      await deleteEntry(source, false, false);
      await openFromFolder(target);
    } catch (error) {
      await showError(error);
    }
  }

  async function createLens(name: string, relativeFolder: string): Promise<boolean> {
    const dir = root;
    if (!dir) return false;
    const title = name.trim().replace(/\.md$/i, '').trim();
    if (!title) return false;
    if (/[\\/]/.test(title)) { await message('A lens name can\'t have / or \\ in it.', { title: 'Slate Viewer', kind: 'warning' }); return false; }
    const relative = (relativeFolder ? `${relativeFolder}/` : '') + `${title}.md`;
    const problem = openedSpace ? spacePathProblem(relative) : null;
    if (problem) { await message(problem, { title: 'Slate Viewer', kind: 'warning' }); return false; }
    const full = joinPath(dir, relative);
    try {
      if (await backend.files.read(full).then(() => true, () => false)) {
        await message(`${title}.md is already in ${relativeFolder ? `${relativeFolder}/` : 'the top of the space'}. Choose another name.`, { title: 'Slate Viewer', kind: 'info' });
        return false;
      }
      const folder = lensTarget;
      // Columns from the folder's templates and what its notes use; without an answer, just names.
      const info = await (backend.sync.properties?.(folder ? joinPath(dir, folder) : dir) ?? Promise.resolve(null)).catch(() => null);
      await backend.files.write(full, lensText(folder, info, title, baseRootFolder), false);
      showMade(relative, 'file');
      await openDocument(full);
      return true;
    } catch (error) {
      await showError(error);
      return false;
    }
  }

  async function writeVaultReport(folder: string, imported: VaultImportTotal | null, zipName: string) {
    const dir = root;
    if (!dir || !backend.files.vaultReport) throw new Error("Vaults can't be checked here.");
    const report = await backend.files.vaultReport(dir, folder);
    const when = new Date().toLocaleDateString('en-NZ', { day: 'numeric', month: 'long', year: 'numeric' });
    const made = joinPath(dir, reportPath(folder));
    await backend.files.write(made, reportText(report, imported, zipName, when), false);
    await refreshFolder();
    await openDocument(made);
  }

  // ---- Menu -------------------------------------------------------------------

  const separator = { separator: true } as const;

  // Drawn by TitleBar on Windows and Linux; the native menu on macOS.
  const menu = $derived.by((): MenuItem[] => [
      {
        text: '&File',
        items: [
          { text: '&New Window', keys: 'Ctrl+N', action: () => void newWindow() },
          { text: 'New F&ile…', keys: 'Ctrl+Alt+N', action: () => void newFile() },
          { text: 'New File in Roo&t…', enabled: root !== null && canManageFiles, action: () => void newFile(true) },
          { text: 'New Fo&lder…', enabled: root !== null && canManageFiles, action: () => void newFolder() },
          { text: 'New Uni&que Note', enabled: root !== null && canManageFiles, action: () => void newUniqueNote() },
          { text: "&Today's Note", keys: 'Ctrl+Alt+D', action: () => void openToday() },
          { text: 'Insert Te&mplate…', enabled: canWriteHere, action: () => void pickTemplate() },
          { text: 'Insert Can&vas', enabled: canWriteHere && !!root && !!path && MARKDOWN_EXTENSIONS.includes(extname(path).toLowerCase()), action: () => void insertCanvas() },
          { text: 'Insert Dra&wing', enabled: canWriteHere && !!root && !!path && MARKDOWN_EXTENSIONS.includes(extname(path).toLowerCase()), action: () => void insertDrawing() },
          { text: 'Import Obsidian Vault (.&zip)…', enabled: root !== null && canManageFiles, action: () => void importObsidian() },
          { text: 'Chec&k Folder as Obsidian Vault', enabled: root !== null && canManageFiles, action: () => void checkVault() },
          { text: 'New Le&ns on This Folder', enabled: root !== null && canManageFiles, action: () => void newLens() },
          ...(businessTemplates.length ? [{ text: 'New from &Business Template…', enabled: root !== null && canManageFiles, action: () => newFromBusinessTemplate() }] : []),
          { text: 'Extract Selection to a New Note…', enabled: root !== null && !!currentRelative && canManageFiles && workspaceMode !== 'preview', action: startExtract },
          { text: 'Merge This Note Into…', enabled: root !== null && !!currentRelative && canManageFiles && MARKDOWN_EXTENSIONS.includes(extname(currentRelative ?? '').toLowerCase()), action: () => startMerge() },
          { text: '&Open…', keys: 'Ctrl+O', action: () => void chooseAndOpen() },
          { text: 'Open &Folder…', keys: 'Ctrl+Alt+O', action: () => void chooseFolder() },
          { text: 'Open Metatrash S&pace…', keys: 'Ctrl+Alt+M', action: () => { spaceDialog = true; } },
          {
            text: 'Open &Recent',
            enabled: recent.length + recentFolders.length > 0,
            items: [
              ...byDate(recent, recentFolders).map(entry => ({
                text: entry.path.replace(/&/g, '&&'),
                icon: entry.kind,
                action: () => void (entry.kind === 'file' ? openDocument(entry.path) : openFolder(entry.path)),
              })),
              separator,
              {
                text: '&Clear Recent',
                action: () => { recentFileList.clear(); recentFolderList.clear(); recent = []; recentFolders = []; },
              },
            ],
          },
          { text: 'Close Fol&der', enabled: root !== null, action: closeFolder },
          separator,
          { text: '&Save', keys: 'Ctrl+S', action: () => void once('save', save) },
          { text: 'Save &As…', keys: 'Ctrl+Shift+S', action: () => void once('save', saveAs) },
          separator,
          { text: 'Fill In For&m', enabled: currentForm !== null && !currentForm.error && workspaceMode !== 'preview', action: () => void fillInForm() },
          { text: 'My Su&bmissions…', enabled: openedSpace !== null || web, action: () => showSubmissions() },
          separator,
          { text: '&Print…', keys: 'Ctrl+P', action: () => void once('print', print) },
          {
            text: 'E&xport As',
            items: EXPORT_FORMATS.map(f => ({ text: `${f.label}…`, enabled: canExport, action: () => void once('export', () => exportAs(f.format)) })),
          },
          separator,
          ...(isWindows ? [{ text: 'Make Slate Viewer the &Default for .md Files…', action: () => void openDefaultApps() }, separator] : []),
          { text: '&Close Window', keys: 'Ctrl+W', action: () => void appWindow.close() },
        ],
      },
      {
        text: '&View',
        items: [
          { text: '&Edit', keys: 'Ctrl+1', enabled: !readOnly, action: () => void setMode('edit') },
          { text: '&Preview', keys: 'Ctrl+2', action: () => void setMode('preview') },
          { text: '&Source', keys: 'Ctrl+3', enabled: !readOnly, action: () => void setMode('source') },
          { text: 'Fold All Headings and Lists', keys: 'Ctrl+Alt+[', enabled: !!editor && workspaceMode !== 'preview', action: () => void editor?.foldAll() },
          { text: 'Unfold All', keys: 'Ctrl+Alt+]', enabled: !!editor && workspaceMode !== 'preview', action: () => void editor?.unfoldAll() },
          { text: 'Present as Sli&des', keys: 'Ctrl+Alt+P', enabled: !!editor && !!path && MARKDOWN_EXTENSIONS.includes(extname(path).toLowerCase()), action: () => void presentSlides() },
          { text: 'Show Ch&anges', keys: 'Ctrl+Shift+D', checked: showingChanges, enabled: showingChanges || historyFile !== null, action: () => void toggleChanges() },
          separator,
          { text: 'Read Only (&Checklist Mode)', keys: 'Ctrl+Shift+R', checked: readOnly, action: () => void toggleReadOnly() },
          { text: '&Files', keys: 'Ctrl+Shift+E', checked: sections.files, action: () => toggleSection('files') },
          ...(privateSpace ? [{ text: 'Private &Space', checked: sections.private, action: () => toggleSection('private') }] : []),
          { text: 'P&ins', keys: 'Ctrl+Shift+B', checked: sections.pins, action: () => toggleSection('pins') },
          { text: 'Searc&h', checked: sections.search, action: () => toggleSection('search') },
          { text: 'Lin&ks', keys: 'Ctrl+Shift+L', checked: sections.links, action: () => toggleSection('links') },
          { text: 'Ta&gs', keys: 'Ctrl+Shift+G', checked: sections.tags, action: () => toggleSection('tags') },
          { text: 'Local G&raph', checked: sections.graph, action: () => toggleSection('graph') },
          { text: 'Graph &View', keys: 'Ctrl+G', enabled: !!root && !!backend.files.graph, action: openGraphView },
          { text: 'Document &Navigation', keys: 'Ctrl+Shift+O', checked: sections.outline, action: toggleOutline },
          { text: 'Document Navigation Beside the Document', checked: outlinePinned, action: toggleOutlinePinned },
          ...($historyHidden ? [] : [{ text: 'Version Histor&y', keys: 'Ctrl+Shift+H', checked: sections.history, action: () => toggleSection('history') }]),
          { text: 'Sidebar &Labels', checked: activityLabels, action: toggleActivityLabels },
          { text: '&More Tools…', enabled: !narrow, action: () => { toolsMenu = { x: 56, y: 80 }; } },
          { text: 'Reset Tool Layout', action: resetTools },
          { text: 'Pin the Open &Note', enabled: !!root && !!currentRelative, checked: !!currentRelative && pinIsPinned(pins, { kind: 'file', path: currentRelative }), action: pinCurrent },
          { text: 'Show Hidden Fil&es', checked: showHidden, action: toggleShowHidden },
          ...(canShowDeleted ? [{ text: 'Show Dele&ted Files', checked: showDeleted, action: toggleShowDeleted }] : []),
          separator,
          {
            text: '&Theme',
            items: [
              { text: 'Match &System', checked: theme === 'system', action: () => chooseTheme('system') },
              { text: '&Light', checked: theme === 'light', action: () => chooseTheme('light') },
              { text: '&Dark', checked: theme === 'dark', action: () => chooseTheme('dark') },
              { text: '&Paper', checked: theme === 'paper', action: () => chooseTheme('paper') },
              { text: '&Your Own', checked: theme === 'custom', enabled: !!customTheme, action: () => chooseTheme('custom') },
              separator,
              { text: '&Edit Your Own Theme…', action: editTheme },
            ],
          },
          // On the website the browser's own zoom does this (0.60.1).
          ...(web ? [] : [
            separator,
            { text: 'Zoom &In', keys: 'Ctrl+=', action: () => setZoom(zoom + 0.1) },
            { text: 'Zoom O&ut', keys: 'Ctrl+-', action: () => setZoom(zoom - 0.1) },
            { text: resetZoomText, keys: 'Ctrl+0', enabled: zoom !== 1, action: () => setZoom(1) },
          ]),
        ],
      },
      {
        text: '&Go',
        items: [
          { text: 'Command &Palette…', keys: 'Ctrl+Shift+P', action: () => { palette = { kind: 'commands' }; } },
          separator,
          { text: 'F&ind in Document…', keys: 'Ctrl+F', action: () => void findBar?.open() },
          { text: 'R&eplace in Document…', keys: 'Ctrl+H', action: () => void findBar?.openReplace() },
          { text: 'Go to &File…', keys: web ? 'Ctrl+O' : 'Ctrl+T', enabled: root !== null, action: () => { quickOpen = true; } },
          { text: 'Find in F&older…', keys: 'Ctrl+Shift+F', action: () => void showSearch() },
          separator,
          { text: '&Back', keys: 'Alt+Left', enabled: history.length > 0, action: () => void once('nav', goBack) },
          { text: 'For&ward', keys: 'Alt+Right', enabled: forward.length > 0, action: () => void once('nav', goForward) },
          separator,
          { text: 'Remember &Position in Each Document', checked: rememberPositions, action: toggleRememberPositions },
          { text: 'Forget &Document Positions', action: () => void forgetPositions() },
        ],
      },
      {
        text: '&Help',
        items: [
          { text: 'Check for &Updates…', action: () => { updateDialog = { initial: null }; } },
          { separator: true },
          { text: 'Open &Log Folder', action: () => void backend.app.openLogFolder().catch(showError) },
          { text: '&Developer Tools', action: () => void backend.app.toggleDevtools().catch(showError) },
          { separator: true },
          { text: '&About Slate Viewer', action: () => void showAbout() },
        ],
      },
  ]);

  /** Every command: the menus (less the desktop's own on the website) and the palette's own (0.87.0). */
  const allCommands = $derived([...menuCommands(menu).filter(c => !(web && DESKTOP_ONLY.has(c.id))), ...paletteOnly]);

  /** The menus as drawn: with the person's own hotkeys shown (0.87.0). */
  const shownMenu = $derived(withHotkeys(menu) as MenuItem[]);

  $effect(() => {
    if (!customTitleBar) void appWindow.setMenu(shownMenu).catch(console.error);
  });

  function newWindow() {
    return once('new-window', () => openWindow(null));
  }

  // ---- Slate hooks ----------------------------------------------------------

  function resolveUrl(url: string, { kind }: { kind: 'image' | 'link' }) {
    if (kind !== 'image') return null;
    const local = toLocalPath(url, folder());
    return local ? backend.files.url(local) : null;
  }

  async function handleAttachments(files: File[]): Promise<SlateUploadedAttachment[] | null> {
    if (!path) {
      await message('Save this document first, so attachments can be stored next to it.', { title: 'Slate Viewer', kind: 'info' });
      return null;
    }
    const results: SlateUploadedAttachment[] = [];
    for (const file of files) {
      const fileName = /^image\.(png|jpe?g|gif|webp)$/i.test(file.name) || !file.name
        ? `pasted-${new Date().toISOString().replace(/[:.]/g, '-')}.${file.type.split('/')[1] || 'png'}`
        : file.name;
      const bytes = Array.from(new Uint8Array(await file.arrayBuffer()));
      const relative = await backend.files.saveAttachment(path, ATTACHMENT_FOLDER, fileName, bytes);
      results.push({ file, url: encodeURI(relative), label: fileName.replace(/\.[^.]+$/, '') });
    }
    return results;
  }

  // ---- Guided tours (0.73.0) -------------------------------------------------------
  // lib/demo plays a space's tours/*.md. What a tour changes is staged for this tab only
  // (lib/demo/overlay.ts); the app reads through it, so pages, lists and cards show it.

  // A tour started from a page of the Private space, open beside this space, plays in the Private
  // space (0.106.0): its files, its pages, its own section in the side bar.
  let tourInPrivate = $state(false);
  const tourRoot = () => (tourInPrivate ? privateRoot : openedSpace ? root : null);
  const tourHost: TourHost = {
    root: tourRoot,
    perform: wait => { if (wait === 'editing-on' && !editing) setEditing(true); },
    files: () => (tourInPrivate ? privateFiles : folderFiles),
    read: async rel => (await backend.files.read(joinPath(tourRoot()!, rel))).text,
    open: async rel => {
      if (tourInPrivate) {
        if (privateRoot) await openFromFolder(rel, {}, privateRoot);
        if (tourRunner.tour?.reading !== false) await tourHost.reading();
        return;
      }
      if (!root) return;
      const target = joinPath(root, rel);
      if (path && target.toLowerCase() === path.toLowerCase()) await loadHere(target, { pushHistory: false, quiet: true, atTop: true });
      else if (!dirty) await loadHere(target, { atTop: true });
      else await openDocument(target);
      if (tourRunner.tour?.reading !== false) await tourHost.reading();
    },
    current: () => (tourInPrivate ? besideRelative : root && path ? relativeIn(root, path) : null),
    reading: async () => {
      // On the website reading is the editing switch turned off (0.83.0): 0.78.0 put the page in
      // Preview with the switch still on, which the toolbar showed as Editing.
      if (web) {
        if (!editing) return null;
        setEditing(false);
        return 'web-editing';
      }
      // Edit and Source get in a tour's way (0.78.0): it reads the page in Preview.
      if (!editor) return null;
      const mode = editor.getWorkspaceMode();
      if (mode === 'preview') return null;
      await setMode('preview');
      return mode;
    },
    restoreMode: async mode => {
      if (mode === 'web-editing') setEditing(true);
      else if (mode === 'edit' || mode === 'source') await setMode(mode);
    },
    panel: id => {
      if (!SECTION_IDS.includes(id as SectionId)) return;
      if (narrow) drawer = id as SectionId;
      else setSection(id as SectionId, true);
    },
    reload: async () => {
      if (tourInPrivate) await listPrivate();
      else await refreshFolder();
      if (path && !dirty) await loadHere(path, { pushHistory: false, quiet: true });
    },
    prefill: (rel, answers, note) => {
      const at = tourRoot();
      if (at) saveDraft(joinPath(at, rel), answers, note);
    },
  };

  // The address of a page only the tour has is kept for this tab (0.83.0): see rememberTourPage.
  $effect(() => {
    if (web && currentRelative && demoStagedOnly(currentRelative)) rememberTourPage(location.pathname);
  });

  // Staged changes (a tour's step, Exit): read the page and the list again.
  // While the tour itself is busy it opens or reads the page once, after staging (0.81.0): reading here
  // too doubled every request (the site's rate limit noticed).
  $effect(() => onDemoChange(() => { if (!tourRunner.busy) void tourHost.reload(); }));
  // A tour this tab was playing carries on after a reload, once the space's files are listed.
  $effect(() => {
    if (openedSpace && root && folderFiles.length) untrack(() => {
      const running = demoSession();
      tourInPrivate = !!(web && running && privateRoot && running.root.toLowerCase() === privateRoot.toLowerCase());
      void tourRunner.resume(tourHost);
    });
  });

  // ---- Links that work the app ------------------------------------------------------
  //
  // A document can link to a part of the app (0.34.1): #panel/<files|search|outline|history>[/open|/close],
  // #properties/<folder>/<page>, #command/<name>. They only open or show things, never change
  // a file or the account: anyone can put a link in a shared document. The button the link
  // stands for flashes, so the reader learns where it is.

  /** Properties pages by their guide's name (guides/folder-properties/<page>.md). */
  const PROPERTIES_PAGES = ['general', 'security', 'connections', 'publishing', 'automation', 'settings-file'];

  function flash(element: Element | null | undefined) {
    if (!element) return;
    element.classList.remove('link-flash');
    void (element as HTMLElement).offsetWidth; // restart the animation
    element.classList.add('link-flash');
    setTimeout(() => element.classList.remove('link-flash'), 1600);
  }

  function linkProblem(text: string) {
    void message(text, { title: 'Slate Viewer', kind: 'info' });
  }

  /** Follows #panel/…, #properties/… and #command/…; false for any other anchor. */
  async function followAppLink(anchor: string): Promise<boolean> {
    const [kind, ...parts] = anchor.split('/');
    if (kind === 'tour' && parts[0]) {
      // A guided tour (0.73.0): #tour/<id>[/<step>]. What it changes stays in this tab.
      if (!openedSpace || !root) { linkProblem('A guided tour plays in a space. Open the space first.'); return true; }
      // From a page of the Private space, open beside this space: the tour is there (0.106.0).
      tourInPrivate = !!(web && privateRoot && besideRelative !== null);
      if (tourInPrivate) { setSection('private', true); await listPrivate(); }
      await tourRunner.start(tourHost, parts[0], parts[1]);
      return true;
    }
    if (kind === 'panel' && parts.length) {
      const id = parts[0] as SectionId;
      if (!SECTION_IDS.includes(id)) { linkProblem(`There is no ${parts[0]} panel. The panels are ${SECTION_IDS.join(', ')}.`); return true; }
      const want = parts[1] === 'open' ? true : parts[1] === 'close' ? false : null;
      if (narrow) drawer = want === false ? (drawer === id ? null : drawer) : want === true ? id : drawer === id ? null : id;
      else setSection(id, want ?? !sections[id]);
      if (id === 'search' && (narrow ? drawer === id : sections[id])) { await tick(); await searchSection?.focus(); }
      flash(document.querySelector(`[data-section="${id}"]`));
      return true;
    }
    if (kind === 'properties') {
      if (!openedSpace || !root) { linkProblem('Folder Properties opens for a folder of a space. Open a space first.'); return true; }
      const segments = parts.filter(Boolean);
      const page = segments.length && PROPERTIES_PAGES.includes(segments[segments.length - 1]) ? segments.pop()! : 'general';
      const base = root.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase() + '/';
      const inSpace = (file: string) => { const f = file.replace(/\\/g, '/'); return f.toLowerCase().startsWith(base) ? f.slice(base.length) : f; };
      // No folder: the open document's folder. "." (#properties/./security) or an empty folder
      // (#properties//security) is the top of the space.
      const top = parts[0] === '' || segments[0] === '.';
      let folder: string;
      if (top) folder = segments.filter(s => s !== '.').join('/');
      else if (!segments.length) {
        const here = path ? inSpace(path) : '';
        folder = here.includes('/') ? here.slice(0, here.lastIndexOf('/')) : '';
      } else folder = segments.filter(s => s !== '.').join('/');
      const want = folder.toLowerCase() + '/';
      if (folder && !folderTruncated && ![...folderFiles, ...emptyFolders.map(f => f + '/')].some(f => inSpace(f).toLowerCase().startsWith(want))) {
        linkProblem(`This space has no folder ${folder}.`);
        return true;
      }
      propertiesFor = null;
      await tick();
      propertiesPage = page;
      propertiesFor = folder;
      return true;
    }
    if (kind === 'command' && parts.length) {
      const name = parts.join('/');
      const button = (selector: string) => document.querySelector<HTMLElement>(selector);
      switch (name) {
        case 'change-space': {
          const picker = button('[data-space-picker]');
          // The desktop app's equivalent is File > Open Metatrash Space.
          if (!picker) { spaceDialog = true; return true; }
          flash(picker);
          picker.click();
          return true;
        }
        case 'find': flash(button('.titlebar [aria-label="Find in document"]')); await findBar?.open(); return true;
        case 'search': await showSearch(); flash(button('[data-section="search"]')); return true;
        case 'print': flash(button('.titlebar .print')); await once('print', print); return true;
        case 'back': await once('nav', goBack); return true;
        case 'forward': await once('nav', goForward); return true;
        case 'edit-on':
        case 'edit-off':
          if (!web || !openedSpace || openedSpace.access === 'read only') { linkProblem('Editing can only be switched on metatrash.com, in a space you can change.'); return true; }
          setEditing(name === 'edit-on');
          flash(button('.titlebar .mode'));
          return true;
        case 'theme/edit': editTheme(); return true;
        case 'theme/light': case 'theme/dark': case 'theme/system': case 'theme/paper': case 'theme/custom':
          chooseTheme(name.slice(6) as ThemePref);
          flash(button('.titlebar .theme'));
          return true;
        default:
          linkProblem(`Slate Viewer doesn't know the link #command/${name}.`);
          return true;
      }
    }
    return false;
  }

  /** Links never navigate the webview: web links go to the browser, .md links open here. */
  async function followLink(url: string, newWindow: boolean) {
    const hash = url.indexOf('#');
    let anchor = hash < 0 ? '' : url.slice(hash + 1);
    try { anchor = decodeURIComponent(anchor); } catch { /* keep it as written */ }
    if (hash === 0) {
      // #settings/<tab>/<page> in a document opens that Settings page: here on the site,
      // in the browser on the desktop (the dialog lives on the site).
      if (await followAppLink(anchor)) return;
      if (anchor === 'settings' || anchor.startsWith('settings/')) {
        if (web && !newWindow) location.hash = url;
        else {
          const site = web ? location.origin : (openedSpace?.server ?? DEFAULT_SERVER);
          await backend.opener.url(`${site}/spaces/${url}`).catch(showError);
        }
        return;
      }
      revealAnchor(anchor);
      return;
    }
    if (web) {
      // An address on this site: a page of this space opens here, any other loads.
      const site = siteLink(url);
      if (site && 'navigate' in site) {
        if (newWindow) window.open(site.navigate, '_blank', 'noopener');
        else location.assign(site.navigate);
        return;
      }
      if (site) url = site.path + (hash < 0 ? '' : url.slice(hash));
    }
    if (/^(https?|mailto):/i.test(url)) {
      await backend.opener.url(url).catch(error => showError(`Couldn't open ${url} in the browser.\n\n${error}`));
      return;
    }
    const local = toLocalPath(url, folder());
    if (!local) return;
    if (MARKDOWN_EXTENSIONS.includes(extname(local))) {
      if (newWindow) await openWindow(local);
      else {
        if (local !== path) await openDocument(local);
        // Only once the linked file is the one showing (opening it can be cancelled).
        if (local === path) revealAnchor(anchor);
      }
      return;
    }
    nextPdfPage = pdfPageOf(anchor);
    const missingLink = (name: string) => linkProblem(`There is no file ${name} in this space, or you can't read it. Check the link's spelling and folder: a link with no folder in it is to a file beside this note.`);
    if (web && /\.(png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i.test(local)) {
      // A picture still opens as file?raw, which the site serves; one the open space's listing
      // doesn't have says so first (0.59.1), rather than opening a tab that answers 404.
      const relative = root ? relativeIn(root, local) : null;
      if (relative !== null && !folderTruncated && !sidebarFiles.includes(relative)) { missingLink(relative); return; }
    } else if (web) {
      // On the website a link to a space's .csv, .json or other text file opens it here, as a click
      // in Files does (0.58.0). Before, it went to the browser as file?raw, which the site serves for
      // pictures and virtual files only, so the link answered 404.
      // A link to a file that isn't there says so (0.59.0): before, it too went to file?raw and a 404.
      const relative = root ? relativeIn(root, local) : null;
      const readable = (relative !== null && !!virtualFiles[relative]) || await backend.files.read(local).then(() => true, () => false);
      if (!readable) {
        missingLink(relative ?? local);
        return;
      }
      if (relative !== null) { await openFromFolder(relative, { newWindow }); return; }
      if (newWindow) await openWindow(local);
      else if (local !== path) await openDocument(local);
      return;
    }
    try {
      await backend.opener.path(local);
    } catch {
      // Not a file type we hand to other apps (or it is missing): show it in Explorer instead.
      await backend.opener.reveal(local).catch(showError);
    }
  }

  /** A link in the document: `text` is what it shows; `icon` when the click was on a web link's ↗. */
  type ClickedLink = ({ url: string; wiki?: undefined } | { url?: undefined; wiki: string; anchor: string; file: boolean }) & { text: string; icon: boolean };

  function linkFromEvent(event: MouseEvent): ClickedLink | null {
    const anchor = (event.target as Element | null)?.closest?.('a, .wiki-link, .slate-external-icon');
    // Links drawn inside a diagram are SVG <a> elements, which may carry xlink:href.
    if (!(anchor instanceof HTMLElement || anchor instanceof SVGElement) || !host.contains(anchor)) return null;
    const text = anchor.textContent ?? '';
    if (anchor.classList.contains('wiki-link')) {
      const wiki = anchor.dataset.noteName || text;
      // Slate 0.33.0: data-anchor is the place in the note (`#heading`, `#^id`); a file embed shown
      // as a link (`.slate-file-embed`, a PDF say) opens that file, not a note of that name.
      const place = (anchor.dataset.anchor ?? '').replace(/^#/, '');
      return wiki ? { wiki, anchor: place, file: anchor.classList.contains('slate-file-embed'), text, icon: false } : null;
    }
    if (anchor.dataset.attachmentId) return null;
    const url = anchor.dataset.mdUrl ?? anchor.getAttribute('href') ?? anchor.getAttribute('xlink:href') ?? '';
    if (!url || url === '#') return null;
    return { url, text, icon: anchor.classList.contains('slate-external-icon') };
  }

  function follow(link: ClickedLink, newWindow: boolean) {
    if (link.wiki === undefined) return followLink(link.url, newWindow);
    return link.file ? followFileEmbed(link.wiki, newWindow, link.anchor) : followWikiLink(link.wiki, newWindow, link.anchor);
  }

  function onHostClick(event: MouseEvent) {
    const link = linkFromEvent(event);
    if (!link || !editor) return;
    const modifier = event.ctrlKey || event.metaKey;
    // In Edit and Source a plain click places the caret to edit the link, as in Slate itself;
    // Ctrl+click follows. The ↗ after a web link opens it with a plain click everywhere.
    if (editor.getWorkspaceMode() !== 'preview' && !modifier && !link.icon) {
      // Never let the webview follow it itself (a diagram's link would load into this window,
      // a target="_blank" one would open a new window).
      event.preventDefault();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void follow(link, modifier || event.shiftKey);
  }

  function onHostAuxClick(event: MouseEvent) {
    const link = linkFromEvent(event);
    if (!link || event.button !== 1) return;
    event.preventDefault();
    void follow(link, true);
  }

  // ---- Right-click menu in the document ----------------------------------------------

  let contextMenu = $state<{ x: number; y: number; items: MenuEntry[] } | null>(null);

  /** Text for a menu item: in quotes, cut short, `&` kept literal. */
  function quoted(text: string) {
    return `“${text.length > 32 ? `${text.slice(0, 31)}…` : text}”`.replace(/&/g, '&&');
  }

  /** What to search for to find the other links to the same place. */
  function linkSearchText(link: ClickedLink): string {
    if (link.wiki !== undefined) return `[[${link.wiki}`;
    // A bare www. address is a link to http://www.…, but the notes have it as written.
    if (/^https?:\/\/www\./i.test(link.url) && /^www\./i.test(link.text)) return link.text;
    if (/^[a-z][a-z0-9+.-]*:/i.test(link.url) || link.url.startsWith('#')) return link.url;
    // A file: other notes reach it by other relative paths, so look for its name.
    const file = link.url.split(/[?#]/)[0];
    try { return basename(decodeURI(file)); } catch { return basename(file); }
  }

  /** A #tag clicked in a note or the Tags section (0.86.0): best matches for tag:name, which finds
   *  the notes carrying it (and tags nested under it), front matter tags: included. */
  async function findTag(tag: string) {
    revealSection('search');
    await tick();
    await searchSection?.searchBest(`tag:${tag}`);
  }

  async function findInFolder(text: string) {
    revealSection('search');
    await tick();
    await searchSection?.searchFor(text);
  }

  async function pasteText() {
    editor?.focus();
    try {
      document.execCommand('insertText', false, await navigator.clipboard.readText());
    } catch {
      await message('Press Ctrl+V to paste here.', { title: 'Slate Viewer', kind: 'info' });
    }
  }

  /**
   * Our own menu when there is selected text or a link under the mouse (Find, link actions);
   * otherwise the webview's usual one.
   */
  function onHostContextMenu(event: MouseEvent) {
    if (!editor) return;
    const selection = window.getSelection();
    let selected = selection && !selection.isCollapsed && host.contains(selection.anchorNode) ? selection.toString() : '';
    // In the editor the page's selection can be empty while text is selected (0.96.0): Chrome and Edge give the
    // editor its own text input (EditContext), so the selection lives in the editor only. Without this the
    // right-click showed the browser's menu, with no Cut, Copy, formatting or Extract.
    if (!selected && (event.target as Element).closest?.('.cm-content')) {
      const [a, b] = editor.getSourceSelection();
      selected = editor.getMarkdown().slice(Math.min(a, b), Math.max(a, b));
    }
    // Search works line by line, so a selection over several lines finds its first line.
    const find = selected.split(/\r?\n/).map(line => line.trim()).find(Boolean)?.slice(0, 200) ?? '';
    const link = linkFromEvent(event);
    if (!find && !link && zoom === 1) return;
    event.preventDefault();

    const editable = !readOnly && editor.getWorkspaceMode() !== 'preview' && !!(event.target as Element).closest?.('.cm-content');
    const items: MenuEntry[] = [];
    const separate = () => { if (items.length && !('separator' in items[items.length - 1])) items.push({ separator: true }); };
    if (find) {
      if (editable) items.push({ text: 'Cu&t', keys: 'Ctrl+X', action: () => {
        // The editor's own selection (see above), cut through the editor, which works with EditContext too.
        if (!editor) return;
        const [a, b] = editor.getSourceSelection();
        if (a === b) { editor.focus(); document.execCommand('cut'); return; }
        void navigator.clipboard.writeText(editor.getMarkdown().slice(Math.min(a, b), Math.max(a, b))).then(() => {
          editor?.replaceRanges([[Math.min(a, b), Math.max(a, b), '']]);
          editor?.focus();
        }, showError);
      } });
      items.push({ text: '&Copy', keys: 'Ctrl+C', action: () => void navigator.clipboard.writeText(selected).catch(showError) });
      if (editable) items.push({ text: '&Paste', keys: 'Ctrl+V', action: () => void pasteText() });
      separate();
      if (editable) {
        // Formatting (0.94.0): the same as the toolbar's buttons, on the selection.
        separate();
        const format = (kind: string) => () => { editor?.focus(); host.querySelector<HTMLButtonElement>(`[data-format="${kind}"]`)?.click(); };
        items.push({ text: '&Bold', keys: 'Ctrl+B', action: format('bold') });
        items.push({ text: '&Italic', keys: 'Ctrl+I', action: format('italic') });
        items.push({ text: '&Highlight', action: format('highlight') });
        items.push({ text: 'Strike&through', action: format('strike') });
        items.push({ text: '&Link…', keys: 'Ctrl+K', action: format('link') });
        separate();
      }
      if (editable && root && currentRelative && canManageFiles) items.push({ text: 'E&xtract Selection to a New Note…', action: startExtract });
      separate();
      if (root) items.push({ text: `&Find ${quoted(find)} in Folder`, keys: 'Ctrl+Shift+F', action: () => void findInFolder(find) });
      items.push({ text: `Find ${quoted(find)} in &Document`, keys: 'Ctrl+F', action: () => void findBar?.open(find) });
    }
    if (link) {
      separate();
      const web = link.url !== undefined && /^(https?|mailto):/i.test(link.url);
      const note = (link.wiki !== undefined && !link.file) || (link.url !== undefined && MARKDOWN_EXTENSIONS.includes(extname(link.url.split(/[?#]/)[0])));
      items.push({ text: web ? '&Open Link in Browser' : '&Open Link', action: () => void follow(link, false) });
      if (note) items.push({ text: 'Open in New &Window', action: () => void follow(link, true) });
      items.push({
        text: 'Copy Link &Address',
        action: () => void navigator.clipboard.writeText(link.wiki !== undefined ? `[[${link.wiki}${link.anchor ? `#${link.anchor}` : ''}]]` : link.url).catch(showError),
      });
      const others = linkSearchText(link);
      items.push({
        text: 'Find Other &Uses of This Link',
        action: () => void (root ? findInFolder(others) : findBar?.open(others)),
      });
    }
    if (zoom !== 1) {
      separate();
      items.push({ text: resetZoomText, keys: 'Ctrl+0', action: () => setZoom(1) });
    }
    contextMenu = { x: event.clientX, y: event.clientY, items };
  }

  let findRefreshTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleFindRefresh() {
    clearTimeout(findRefreshTimer);
    findRefreshTimer = setTimeout(() => findBar?.refresh(), 120);
  }

  /** The mouse's own back and forward buttons. */
  function onMouseUp(event: MouseEvent) {
    // On the site the browser's own Back and Forward (0.75.0), which come back as popstate.
    if (web || (event.button !== 3 && event.button !== 4)) return;
    event.preventDefault();
    void once('nav', event.button === 3 ? goBack : goForward);
  }

  // ---- Keyboard ---------------------------------------------------------------

  /** The browser's own shortcuts, and the app's that only mean something in a window of its own. */
  function webKeepsKey(event: KeyboardEvent): boolean {
    if (!(event.ctrlKey || event.metaKey)) return false;
    if (event.altKey) return event.code === 'KeyO' || event.code === 'KeyM';
    // Picking a suggestion from a list (a datalist) sends a keydown with no key (0.56.1).
    const key = (event.key ?? '').toLowerCase();
    if (['n', 'w', 'o', '=', '+', '-', '_', '0'].includes(key) && !event.shiftKey) return true;
    if (key === 'r') return true;
    return !event.shiftKey && /^Digit[1-9]$/.test(event.code);
  }

  function onKeydown(event: KeyboardEvent) {
    // The person's own hotkeys first (0.87.0).
    if (runHotkey(event)) return;
    if (event.altKey && !event.ctrlKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      // On the site the browser goes back itself (0.75.0); its popstate opens the document.
      if (web) return;
      event.preventDefault();
      void once('nav', event.key === 'ArrowLeft' ? goBack : goForward);
      return;
    }
    // Alt+F, Alt+V… open the title bar's menus.
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.key?.length === 1 && titleBar?.openMenuByKey(event.key)) {
      event.preventDefault();
      return;
    }
    if (event.key === 'F3') {
      event.preventDefault();
      if (!findBar?.isOpen()) void findBar?.open();
      else if (event.shiftKey) findBar.previous();
      else findBar.next();
      return;
    }
    // F2 renames in Files even when the keyboard focus isn't on its row (0.96.0): a row with the focus
    // handles it itself, and so does a pin (0.96.1); from the document or the page it renames the row last
    // clicked in Files, or the open file once another one opened. Not in a box being typed in.
    if (event.key === 'F2' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && filesSection && !event.defaultPrevented) {
      const target = event.target as HTMLElement | null;
      if (!target?.closest?.('input, textarea, select, .row')) {
        event.preventDefault();
        void filesSection.renameCurrent();
        return;
      }
    }
    // Picking a suggestion from a list (a datalist) sends a keydown with no key (0.56.1).
    const key = (event.key ?? '').toLowerCase();
    const shift = event.shiftKey;
    const handle = (action: () => unknown) => { event.preventDefault(); void action(); };
    // Go to File on the website is Ctrl+O (0.86.1), Obsidian's key: browsers keep Ctrl+T for a new tab and never
    // pass it to the page. Without a folder or space open, Ctrl+O stays the browser's.
    if (web && root && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && (event.key ?? '').toLowerCase() === 'o') {
      event.preventDefault();
      quickOpen = true;
      return;
    }
    // The browser keeps its own Ctrl+N, Ctrl+W, Ctrl+T, Ctrl+O, Ctrl+1…, zoom and Ctrl+Shift+R (reload).
    if (web && webKeepsKey(event)) return;
    if ((event.ctrlKey || event.metaKey) && event.altKey && event.code === 'KeyD' && !event.shiftKey) {
      handle(openToday);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.altKey && (event.code === 'BracketLeft' || event.code === 'BracketRight') && !event.shiftKey) {
      handle(() => (event.code === 'BracketLeft' ? editor?.foldAll() : editor?.unfoldAll()));
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.altKey && event.code === 'KeyP' && !event.shiftKey) {
      handle(presentSlides);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.altKey && event.code === 'KeyO') {
      handle(chooseFolder);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.altKey && event.code === 'KeyN') {
      handle(() => newFile());
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.altKey && event.code === 'KeyM') {
      handle(() => { spaceDialog = true; });
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;

    if (root && key === 't' && !shift) { handle(() => { quickOpen = true; }); return; }
    if (key === 'p' && shift) { handle(() => { palette = { kind: 'commands' }; }); return; }
    if (key === 'h' && !shift) { handle(() => findBar?.openReplace()); return; }
    if (key === 'f' && shift) { handle(showSearch); return; }
    // Our own find bar searches the document only (the webview's built-in one searches the whole window).
    if (key === 'f' && !shift) { handle(() => findBar?.open()); return; }
    if (key === 'e' && shift) { handle(() => toggleSection('files')); return; }
    if (key === 'l' && shift) { handle(() => toggleSection('links')); return; }
    if (key === 'g' && shift) { handle(() => toggleSection('tags')); return; }
    if (key === 'g' && !shift && root) { handle(openGraphView); return; }
    if (key === 'b' && shift) { handle(() => toggleSection('pins')); return; }
    if (key === 'h' && shift && !$historyHidden) { handle(() => toggleSection('history')); return; }
    if (key === 'd' && shift) { handle(toggleChanges); return; }
    // Inside the editor Slate handles Ctrl+Shift+O itself and tells us with slate:outline-toggle.
    if (key === 'o' && shift && !event.defaultPrevented) { handle(toggleOutline); return; }

    if (key === 'o' && !shift) handle(chooseAndOpen);
    else if (key === 'n' && !shift) handle(newWindow);
    else if (key === 'w' && !shift) handle(() => appWindow.close());
    else if (key === 'p' && !shift) handle(() => once('print', print));
    // Inside the editor Slate handles Ctrl+S and sends slate:save-request instead.
    else if (key === 's' && !event.defaultPrevented) handle(() => once('save', shift ? saveAs : save));
    else if (key === 'r' && shift) handle(toggleReadOnly);
    else if (event.code === 'Digit1' && !shift) handle(() => setMode('edit'));
    else if (event.code === 'Digit2' && !shift) handle(() => setMode('preview'));
    else if (event.code === 'Digit3' && !shift) handle(() => setMode('source'));
    else if (key === '=' || key === '+') handle(() => setZoom(zoom + 0.1));
    else if (key === '-' || key === '_') handle(() => setZoom(zoom - 0.1));
    else if (key === '0' && !shift) handle(() => setZoom(1));
  }

  onMount(() => {
    const cleanups: Array<() => void> = [];
    let disposed = false;

    if (web) {
      readSettingsHash();
      readTaskHash();
      readFailedRunsHash();
      readGettingStartedHash();
      // A "view in Collumii only" record isn't copied to the clipboard (slice 6).
      const noCopy = (event: ClipboardEvent) => { if (currentRecord && recordView?.viewOnly) event.preventDefault(); };
      document.addEventListener('copy', noCopy, true);
      document.addEventListener('cut', noCopy, true);
      cleanups.push(() => { document.removeEventListener('copy', noCopy, true); document.removeEventListener('cut', noCopy, true); });
      addEventListener('hashchange', onPageHash);
      cleanups.push(() => removeEventListener('hashchange', onPageHash));
      // This entry's place (kept across a reload); a panel's or Settings' from before doesn't hold.
      const state = navState();
      navIndex = typeof state.mtIndex === 'number' ? state.mtIndex : 0;
      settingsDepth = settings !== null && typeof state.mtSettings === 'number' ? state.mtSettings : 0;
      window.history.replaceState({ mtIndex: navIndex, mtDoc: state.mtDoc, ...(settingsDepth ? { mtSettings: settingsDepth } : {}) }, '');
      const onPop = (event: PopStateEvent) => void onPopState(event);
      addEventListener('popstate', onPop);
      cleanups.push(() => removeEventListener('popstate', onPop));
      void backend.sync.whoami(null).then(text => {
        const who = text ? JSON.parse(text) : null;
        signedIn = who?.signedIn === true;
        account = typeof who?.account === 'string' ? who.account : '';
        needsUsername = who?.needsUsername === true;
        // Signed in again on the home page: off to where this account left off (0.107.0).
        if (rememberPlacesWhile(signedIn, account)) return;
        if (signedIn && !needsUsername && backFromTrial()) return;
        offerGettingStarted(signedIn, needsUsername);
        if (signedIn) void pickerSession().then(found => { siteSession = found; }, () => {});
        if (signedIn) void loadLayoutFromAccount();
      }, () => rememberPlacesWhile(false));
      const phone = matchMedia('(max-width: 800px)');
      const update = () => { narrow = phone.matches; drawer = null; };
      update();
      phone.addEventListener('change', update);
      cleanups.push(() => phone.removeEventListener('change', update));
    }

    host.addEventListener('click', onHostClick, true);
    void markRecentSpaces();
    host.addEventListener('auxclick', onHostAuxClick, true);
    host.addEventListener('contextmenu', onHostContextMenu);
    // Not passive, so Ctrl+wheel can zoom the window instead of scrolling.
    window.addEventListener('wheel', onZoomWheel, { passive: false });
    cleanups.push(() => window.removeEventListener('wheel', onZoomWheel));
    window.addEventListener('beforeprint', beforePrint);
    window.addEventListener('afterprint', afterPrint);
    cleanups.push(() => window.removeEventListener('beforeprint', beforePrint));
    cleanups.push(() => window.removeEventListener('afterprint', afterPrint));
    host.addEventListener('slate:change', () => {
      if (liveLink?.running) {
        // Live: every change goes to the server at once; nothing waits here to be saved.
        dirty = missingOnDisk;
        liveLink.changed();
      } else if (liveStopping) {
        dirty = missingOnDisk;
      } else {
        if (editor) dirty = missingOnDisk || editor.getMarkdown() !== baseline;
        scheduleWorking();
      }
      scheduleFormCheck();
      if (editor && openedSpace) docBytes = new TextEncoder().encode(editor.getMarkdown()).length;
      scheduleFindRefresh();
      schedulePlaceSave();
    });
    host.addEventListener('slate:outline', event => {
      outline = (event as CustomEvent<SlateOutline>).detail;
      trackActiveHeading();
      scheduleFindRefresh(); // sent after every render, so the document's text nodes are new
    });
    host.addEventListener('slate:compare-end', event => {
      void onCompareEnd((event as CustomEvent<SlateCompareEndDetail>).detail);
    });
    host.addEventListener('slate:changes-end', event => {
      onChangesEnd((event as CustomEvent<SlateChangesEndDetail>).detail);
    });
    host.addEventListener('slate:form-input', event => {
      onFormInput((event as CustomEvent<{ name: string; answers: SlateFormAnswers }>).detail.answers);
    });
    host.addEventListener('slate:form-submit', event => {
      const detail = (event as CustomEvent<SlateFormSubmitDetail>).detail;
      if (recordFilling) void recordAction('submit', { answers: detail.answers });
      else void sendForm(detail);
    });
    host.addEventListener('slate:fill-end', event => {
      onFillEnd((event as CustomEvent<SlateFillEndDetail>).detail);
    });
    host.addEventListener('slate:mode-change', event => {
      workspaceMode = (event as CustomEvent<SlateModeChangeDetail>).detail.mode;
      syncFormView();
    });
    host.addEventListener('slate:outline-toggle', event => {
      setSection('outline', (event as CustomEvent<{ open: boolean }>).detail.open);
    });
    host.addEventListener('scroll', trackActiveHeading, true);
    // Scrolling, moving the cursor and typing change where the user is in the document.
    for (const type of ['scroll', 'keyup', 'pointerup']) host.addEventListener(type, schedulePlaceSave, true);
    window.addEventListener('pagehide', rememberPlace);
    for (const type of ['wheel', 'keydown', 'pointerdown']) host.addEventListener(type, unpinHeading, true);
    // A #tag clicked in the document (Slate 0.33.0): find it in the folder, or in the document alone.
    // Page preview (0.86.0): rest the pointer on a link to another note.
    host.addEventListener('mouseover', onDocumentPointerOver);
    host.addEventListener('mouseout', onDocumentPointerOut);
    for (const kind of ['pointerdown', 'keydown', 'scroll', 'wheel'] as const) window.addEventListener(kind, hideHoverOnInput, { capture: true, passive: true });
    cleanups.push(() => {
      host.removeEventListener('mouseover', onDocumentPointerOver);
      host.removeEventListener('mouseout', onDocumentPointerOut);
      for (const kind of ['pointerdown', 'keydown', 'scroll', 'wheel'] as const) window.removeEventListener(kind, hideHoverOnInput, { capture: true });
      hideHover();
    });
    host.addEventListener('slate:tag', event => {
      const tag = (event as CustomEvent<SlateTagEventDetail>).detail.tag;
      void (root ? findTag(tag) : findBar?.open(`#${tag}`));
    });
    host.addEventListener('slate:save-request', event => {
      const wantsSaveAs = (event as CustomEvent<{ saveAs: boolean }>).detail.saveAs;
      void once('save', wantsSaveAs ? saveAs : save);
    });
    const onSystemTheme = () => { if (theme === 'system') fadeTheme(applyTheme); };
    systemDark.addEventListener('change', onSystemTheme);
    cleanups.push(() => systemDark.removeEventListener('change', onSystemTheme));

    (async () => {
      editor = await window.SlateMarkdownEditor.mount(host, {
        markdown: '',
        persist: false,
        persistSettings: true,
        showReadyToast: false,
        attachmentHandler: handleAttachments,
        resolveUrl,
        // Collumii's own pictures and videos load at once; any other site's wait for a click (Slate 0.37.1).
        trustedOrigins: [DEFAULT_SERVER],
        wikiHost,
        slashHost,
        outlinePanel: false,
        cardHost: cardHost({
          dashboard: () => path,
          root: () => root,
          person: () => cardPerson,
          open: relative => { void openFromFolder(relative).catch(showError); },
          changed: () => { kickActivity(); void refreshFolder(); },
          useTemplate: () => { void pickTemplateFolder(path); },
          baseRoot: () => baseRootFolder,
          pictureUrl: name => {
            const found = embeddedFile(name);
            return found ? backend.files.url(found) : '';
          },
          canWrite: canChangeData,
          canEditPage: canWriteBoards,
        }),
        outlineOpen: sections.outline,
      });
      outline = editor.getOutline();
      editor.setChangesToggle(historyFile && !web ? () => showDefaultChanges() : null);
      applyTheme();
      if (web && !editing) {
        // The site opens spaces for reading until the editing switch is on (the lock effect above
        // ran before the editor existed).
        lockedByUs = true;
        readOnly = true;
        await editor.setReadOnly(true);
      }
      showWindow();
      // A zoom the website saved before 0.60.1 is dropped: the browser zooms the site now.
      if (web) { zoom = 1; if (zoomPref() !== 1) setZoomPref(1); } else if (zoom !== 1) void appWindow.setZoom(zoom);
      baseline = editor.getMarkdown();
      const initialFolder = window.__SLATE_VIEWER_INITIAL_FOLDER__;
      const initial = window.__SLATE_VIEWER_INITIAL_FILE__;
      // A folder from Explorer picks up where it was left; New Window and Ctrl+click keep this
      // window's folder without opening anything in it.
      if (initialFolder) await openFolder(initialFolder, { restore: launched && !initial, showFiles: !landing });
      if (initial) {
        // A file from Explorer opens on its own (no folder, whatever the last session had) and
        // replaces the session, but its scroll position and cursor come back.
        if (!(await openPdfAtStart(initial))) await loadHere(initial);
        if (launched && !initialFolder) {
          await openForReading();
          const view = path ? placeView(path) : null;
          if (view) await whileRestoring(() => restoreView(view));
        }
      } else if (!initialFolder && resumeSession) {
        await resumeLastSession();
      }
      // metatrash.com/spaces/…/file.md#heading: the address's heading wins over the remembered place.
      await revealPageAnchor();

      cleanups.push(await backend.on('document-changed', onDiskChange));
      cleanups.push(await backend.on('folder-changed', onFolderChange));
      cleanups.push(await backend.on('sync-state-changed', onSyncStateChange));
      cleanups.push(await backend.on('update-available', check => {
        if (!updateDialog) updateDialog = { initial: check };
      }));
      cleanups.push(await appWindow.onCloseRequested(async event => {
        rememberPlace();
        // Live changes still on their way to the server: the browser's question gives them time.
        if (web && liveLink && liveStatus && liveStatus.state !== 'saved') { event.preventDefault(); return; }
        if (!dirty) return;
        if (web) {
          // A browser asks "Leave site?" itself and can't show Collumii's question instead; asking
          // ours after it (when the person stayed) asked twice (0.82.0). Changes kept on the server
          // (autosave or a private draft, sent as the page goes) need no question at all.
          if (!keepsWorking()) event.preventDefault();
          return;
        }
        event.preventDefault();
        if (await confirmDiscard()) await appWindow.destroy();
      }));
      if (disposed) cleanups.forEach(fn => fn());
    })().catch(error => {
      showWindow();
      showError(error);
    });
    // In case Slate never finishes mounting, don't leave an invisible window behind.
    const showTimer = setTimeout(showWindow, 3000);
    cleanups.push(() => clearTimeout(showTimer));

    return () => {
      disposed = true;
      cleanups.forEach(fn => fn());
    };
  });
</script>

<svelte:window onkeydown={onKeydown} onmouseup={onMouseUp} ondragover={onWindowDragOver} ondrop={event => void onWindowDrop(event)} />

{#snippet toolSection(id: SectionId)}
    {#if id === 'files'}
      <FilesSection
        bind:this={filesSection}
        {root}
        spaceName={openSpaceName}
        files={sidebarFiles}
        {virtualFiles}
        onConvert={openedSpace ? (relative => void convertToMarkdown(relative)) : undefined}
        onConvertAgain={openedSpace && backend.sync.reconvert ? (relative => void convertPageAgain(relative)) : undefined}
        onUpload={uploadFiles}
        onDropWhileReading={web && openedSpace ? dropWhileReading : undefined}
        activity={shownActivity}
        onDismissUpload={relative => void dismissUpload(relative)}
        onFailedRuns={web && openedSpace ? failedRuns : undefined}
        onFailedOnWebsite={!web && openedSpace ? failedRunsOnWebsite : undefined}
        {emptyFolders}
        truncated={folderTruncated}
        current={currentRelative}
        {recentFolders}
        {rootKind}
        onOpen={(relative, options) => void openFromFolder(relative, options)}
        onFolderOpen={relative => void openFolderHome(relative)}
        onCreate={createNoteFromSidebar}
        templatesFor={openedSpace ? templatesFor : undefined}
        suggestName={openedSpace ? suggestTemplateName : undefined}
        editable={canManageFiles}
        locked={lockedFiles}
        onCreateFolder={createFolder}
        onCreateLens={createLens}
        onNewLens={folder => void newLens(folder)}
        onPin={(relative, isFolder) => pinToggle({ kind: isFolder ? 'folder' : 'file', path: relative })}
        onMerge={relative => startMerge(relative)}
        isPinned={(relative, isFolder) => pinIsPinned(pins, { kind: isFolder ? 'folder' : 'file', path: relative })}
        onRename={renameEntry}
        onMove={moveEntry}
        onDuplicate={relative => void duplicateEntry(relative)}
        onDelete={(relative, isFolder) => void deleteEntry(relative, isFolder)}
        onMoveMany={moveMany}
        onDeleteMany={deleteMany}
        onProperties={openedSpace ? (relative => { propertiesPage = 'general'; propertiesInPrivate = false; propertiesFor = relative; }) : undefined}
        onDropAcross={web && root ? ((from, toFolder, copy) => dropAcross(from, root, toFolder, copy)) : undefined}
        {showHidden}
        onToggleHidden={toggleShowHidden}
        deleted={deletedFiles}
        {showDeleted}
        onToggleDeleted={canShowDeleted ? toggleShowDeleted : undefined}
        onRestore={canManageFiles && backend.sync.restore ? (file => void restoreDeleted(file)) : undefined}
        unread={unreadFiles}
        toReview={policies?.toReview ?? []}
        toFix={policies?.toFix ?? []}
        approved={policies?.approved ?? []}
        onPublish={openedSpace ? (relative => void publishFolder(relative)) : undefined}
        onCloseFolder={closeFolder}
        onChooseFolder={() => void chooseFolder()}
        onOpenFolder={dir => void openFolder(dir)}
        {descriptions}
        reveal={revealFolder}
        onOpenSpace={() => (spaceDialog = true)}
      />
    {:else if id === 'private'}
      {#if inPrivateSpace}
        <p class="side-note">This is your Private space: its files are in Files.</p>
      {:else if privateProblem && privateFiles.length === 0}
        <p class="side-note">Your Private space couldn't be listed: {privateProblem}</p>
      {:else}
        {#if acrossBusy}<p class="side-note">{acrossBusy}</p>{/if}
        <FilesSection
          root={privateRoot}
          tourPrefix="private-"
          spaceName={privateSpace?.name}
          files={privateSidebarFiles}
          virtualFiles={privateVirtual}
          emptyFolders={privateEmptyFolders}
          truncated={privateTruncated}
          current={besideRelative}
          recentFolders={[]}
          rootKind="space"
          onOpen={(relative, options) => void openFromFolder(relative, options, privateRoot)}
          onCreate={privateCreate}
          templatesFor={privateTemplates}
          suggestName={privateSuggestName}
          editable={editing}
          locked={[...Object.keys(privateRecords), ...privateFiles.filter(isSpaceFolderFile)]}
          onCreateFolder={privateCreateFolder}
          onRename={privateRename}
          onMove={(relative, isFolder, toFolder) => privateRelocate(relative, isFolder, toFolder ? `${toFolder}/${basename(relative)}` : basename(relative))}
          onDuplicate={relative => void privateDuplicate(relative)}
          onDelete={(relative, isFolder) => void privateDelete(relative, isFolder)}
          onProperties={relative => { propertiesPage = 'general'; propertiesInPrivate = true; propertiesFor = relative; }}
          onUpload={privateUpload}
          onDropWhileReading={(folder, files) => dropWhileReading(folder, files, true)}
          onDropAcross={(from, toFolder, copy) => dropAcross(from, privateRoot, toFolder, copy)}
          descriptions={privateDescriptions}
          {showHidden}
          onToggleHidden={toggleShowHidden}
          unread={unreadTasks}
          onCloseFolder={() => {}}
          onChooseFolder={() => {}}
          onOpenFolder={() => {}}
        />
      {/if}
    {:else if id === 'search'}
      <SearchSection
        bind:this={searchSection}
        bind:query={searchQuery}
        {root}
        onOpen={openSearchResult}
        onSearch={searchFolder}
        onPin={(query, exact) => pinToggle(exact ? { kind: 'search', query, exact } : { kind: 'search', query })}
        isPinned={(query, exact) => pinIsPinned(pins, exact ? { kind: 'search', query, exact } : { kind: 'search', query })}
      />
    {:else if id === 'links'}
      <LinksSection
        current={currentRelative && MARKDOWN_EXTENSIONS.includes(extname(currentRelative).toLowerCase()) ? currentRelative : null}
        load={loadLinks}
        stamp={[folderFiles, linksStamp]}
        onOpen={(relative, options) => void openFromFolder(relative, options)}
        onCreate={name => void followWikiLink(name, false)}
      />
    {:else if id === 'pins'}
      <PinsSection
        {pins}
        current={root ? currentRelative : null}
        onOpen={(pin, newWindow) => void openPin(pin, newWindow)}
        onUnpin={pin => savePins(pins.filter(p => p !== pin))}
        onMove={(from, to) => savePins(movePin(pins, from, to))}
        onPinCurrent={pinCurrent}
        onDropItems={(items, at) => { if (root) savePins(addPinsAt(pins, items.map(i => ({ kind: i.folder ? 'folder' : 'file', path: i.path })), at)); }}
        onRename={pin => void renamePinned(pin)}
      />
    {:else if id === 'graph'}
      <GraphSection
        {root}
        current={currentRelative && MARKDOWN_EXTENSIONS.includes(extname(currentRelative).toLowerCase()) ? currentRelative : null}
        load={() => loadGraph('')}
        stamp={[folderFiles, linksStamp, showHidden]}
        onOpen={(relative, newWindow) => void openFromFolder(relative, { newWindow })}
        onCreate={name => void followWikiLink(name, false)}
        onOpenView={openGraphView}
      />
    {:else if id === 'tags'}
      <TagsSection {root} load={loadTags} stamp={[folderFiles, linksStamp, showHidden]} onPick={tag => void findTag(tag)} />
    {:else if id === 'history'}
      <HistoryPanel
        file={historyFile}
        stamp={historyStamp}
        comparing={historyRevision}
        from={changesFrom}
        to={changesTo}
        onPick={(entry, how, before) => void pickVersion(entry, how, before)}
        onMerge={entry => void compareWithRevision(entry)}
        onClear={() => editor?.hideChanges()}
      />
    {:else}
      <OutlineSection {outline} active={activeHeading} onReveal={revealHeading} onTogglePin={toggleOutlinePinned}
        onPinHeading={root && currentRelative ? pinHeading : undefined}
        isPinned={heading => !!currentRelative && pinIsPinned(pins, { kind: 'heading', path: currentRelative, heading: heading.title })} />
    {/if}
{/snippet}

<div class="shell">
<TitleBar
  bind:this={titleBar}
  menu={shownMenu}
  title={name}
  detail={root ? basename(root) : path ? basename(dirname(path)) : undefined}
  dirty={dirty || !!(liveStatus && (liveStatus.pending || liveStatus.state !== 'saved'))}
  backTo={history.length ? basename(history[history.length - 1]) : null}
  forwardTo={forward.length ? basename(forward[forward.length - 1]) : null}
  onBack={() => void once('nav', goBack)}
  onForward={() => void once('nav', goForward)}
  onFind={() => { if (findBar?.isOpen()) findBar.close(); else void findBar?.open(); }}
  finding={findOpen}
  sync={syncStatus}
  onSync={web && !conflictCount ? undefined : onSyncClick}
  syncOpen={!!syncMenu || !!conflictsMenu}
  editing={web && openedSpace && openedSpace.access !== 'read only' ? editing : null}
  onEditing={setEditing}
  changes={web && (historyFile !== null || showingChanges) ? showingChanges : null}
  onChanges={() => void toggleChanges()}
  {theme}
  onTheme={chooseTheme}
  hasCustomTheme={!!customTheme}
  onEditTheme={editTheme}
  onPrint={() => void once('print', print)}
  onExport={canExport ? format => void once('export', () => exportAs(format)) : undefined}
  {signedIn}
  {account}
  space={web ? spaceOfPath(root) : null}
  onSubmissions={openedSpace || web ? () => showSubmissions() : undefined}
  todo={todoCount}
  {todoSpaces}
  working={web && workingOn ? workingFiles : null}
  current={path}
  {autosave}
  onAutosave={setAutosave}
  onOpenWorking={target => void once('nav', () => openWorking(target))}
  onDiscardWorking={target => void discardWorking(target)}
  onWorkingMenu={() => void refreshWorking()}
  kept={liveStatus ? liveStatus.state : keepsWorking() ? workingStatus : ''}
  live={liveStatus ? [...new Set(liveStatus.people.map(person => person.name))] : null}
  newer={newer && draftMode() ? { by: newer.by, at: newer.at } : null}
/>
{#snippet pinnedNavBlock(right: boolean)}
  <!-- Document Nav beside the document (0.97.1): on the side its icon is docked, left or right. -->
    {#if sections.outline && navShown}
      {#if right}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="resizer right" onpointerdown={event => startPinnedResize(event, true)}></div>
      {/if}
      <div class="pinned-nav" class:right style:width="{pinnedOutlineWidth}px">
        <OutlineSection
          {outline}
          active={activeHeading}
          onReveal={revealHeading}
          pinned
          onTogglePin={toggleOutlinePinned}
          onPinHeading={root && currentRelative ? pinHeading : undefined}
          isPinned={heading => !!currentRelative && pinIsPinned(pins, { kind: 'heading', path: currentRelative, heading: heading.title })}
          onCollapse={() => { if (navUseful) setSection('outline', false); else navAnyway = false; }}
        />
      </div>
      {#if !right}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="resizer" onpointerdown={event => startPinnedResize(event, false)}></div>
      {/if}
    {:else}
      <button class="nav-strip" class:right title="Show Document Nav (Ctrl+Shift+O)" aria-label="Show Document Nav" onclick={() => { navAnyway = true; setSection('outline', true); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={right ? 'M14 7l-5 5 5 5' : 'M10 7l5 5-5 5'} /></svg>
        <span>Document Nav</span>
      </button>
    {/if}
{/snippet}

<div class="layout" class:narrow>
  <ActivityBar sections={shownSections} tools={toolsLeft} side="left" expanded={activityLabels && !narrow} onToggle={toggleSection} onToggleExpanded={toggleActivityLabels}
    privateSpace={privateSpace ? { name: privateSpace.name, dot: tasksUnread } : null}
    onToolsMenu={narrow ? undefined : at => { toolsMenu = toolsMenu ? null : at; }}
    onDropTool={narrow ? undefined : placeTool}
    onDragTool={id => { draggingTool = id; }}
    dropping={!!draggingTool}
  />
  {#if openLeft.length}
    <div class="side" style:width="{sidebarWidth}px">
      <SidePanel
        open={openLeft}
        weights={sectionWeights}
        onWeightsChange={weights => { sectionWeights = weights; setSectionWeightsPref(weights); }}
        section={toolSection}
      />
    </div>
    {#if narrow}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="drawer-backdrop" onclick={() => (drawer = null)}></div>
    {:else}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="resizer" onpointerdown={startResize}></div>
    {/if}
  {/if}
  {#if outlinePinned && !narrow && !navOnRight}{@render pinnedNavBlock(false)}{/if}
  <div class="editor">
    {#if currentPolicy}
      <PolicyBanner
        folder={currentPolicy.folder}
        file={currentPolicy.file}
        viewing={publishedView?.path === path ? 'published' : 'current'}
        busy={confirming}
        onShowDraft={() => void showDraft()}
        onShowPublished={() => void showPublished()}
        onConfirm={() => void confirmRead()}
        quizzes={coveringQuizzes}
        onTakeQuiz={relative => void openFromFolder(relative)}
        onChangesSince={(version, label) => void changesSince(version, label)}
      />
    {:else if policyNotice}
      <p class="policy-notice">This folder publishes versions, but they can't be shown here: {policyNotice}</p>
    {/if}
    {#if currentForm}
      <FormBanner
        form={currentForm}
        unavailable={formUnavailable}
        editing={workspaceMode !== 'preview'}
        draft={formDraft}
        sent={sentForm?.path === path ? sentForm.receipt : null}
        onFill={() => void fillInForm()}
        onDiscardDraft={() => void discardDraft()}
        onSubmissions={showSubmissions}
        quiz={currentQuiz}
        canRetry={currentQuiz?.quiz.status === 'failed' && filling && !fillReadOnly}
        onFixAnswers={() => void fixAnswers()}
        onStartAgain={() => void startAgain()}
        sentBack={sentBack?.path === path ? sentBack.receipt : null}
        canFixSentBack={filling && !fillReadOnly}
        onFixSentBack={() => void fixSentBack()}
        onPublish={web && currentForm.workflow && openedSpace && openedSpace.access !== 'read only' ? () => void publishCurrent() : undefined}
      />
    {:else if currentRecord}
      <RecordBar
        view={recordView}
        problem={recordProblem}
        busy={recordBusy}
        filling={recordFillShown}
        onFill={() => void fillRecord()}
        onSave={() => void recordAction('save')}
        onAcknowledge={() => void recordAction('acknowledge')}
        onReturn={(to, note) => void recordAction('return', { to, note })}
        onDecline={note => void recordAction('decline', { note })}
        onCancel={() => void recordAction('cancel')}
        onClaim={() => void recordAction('claim')}
        onRelease={() => void recordAction('release')}
        onGive={(action, person, note) => void recordAction(action, { person, note })}
      />
    {:else if shownCopy && canReview}
      <ReviewBanner
        copy={shownCopy}
        busy={reviewing}
        problem={reviewProblem}
        done={reviewDone?.path === path ? reviewDone.status : ''}
        onReview={review => void sendReview(review)}
        onUseAsAnswers={() => void useAsAnswers()}
      />
    {/if}
    {#if convertedPage && !currentForm && !currentRecord}
      <ConvertedBar
        name={basename(convertedPage.original)}
        kind={ORIGINAL_KIND[virtualFiles[convertedPage.original]?.type ?? ''] ?? (/\.pdf$/i.test(convertedPage.original) ? 'PDF' : 'file')}
        canOpen={originalThere}
        canConvert={web && !!backend.sync.reconvert && !readOnly}
        busy={reconverting}
        onOriginal={() => void showOriginal()}
        onConvertAgain={() => void convertNoteAgain()}
      />
    {/if}
    <div class="host-area">
      <!-- Find in document (0.99.0): a strip across the very top of the document, above the page
           rather than floating over it lines down, so no text shows above it and it stays put. -->
      <FindBar bind:this={findBar} onVisible={open => { findOpen = open; if (open && narrow) drawer = null; }} getHost={() => host} getEditor={() => editor} inEditor={() => !!editor && (editor.getWorkspaceMode() !== 'preview' || editor.isPlainText())} canReplace={() => !!editor && !readOnly && editor.getWorkspaceMode() !== 'preview'} />
      <div class="host" data-tour="doc" bind:this={host}></div>
      {#if gridShown && path}
        <CsvGrid text={gridText} fileName={path} editable={gridEditable} onChange={text => void onGridChange(text)} />
      {/if}
      {#if baseShown && path}
        <div class="base-file slate-editor-host" data-theme={canvasTheme}>
          <p class="base-file-bar">A lens, kept in Obsidian's .base format so it opens there too. Click a property to change that note; sort, filter, group and add views with the buttons, or change the lens's text in View › Source.</p>
          <div class="preview-pane view-only markdown-body" use:drawBase={{ text: baseText, root: baseRootFolder }}></div>
        </div>
      {/if}
      {#if canvasShown && path}
        <CanvasView
          text={canvasText}
          editable={canvasEditable}
          theme={canvasTheme}
          files={sidebarFiles}
          readNote={canvasNote}
          fileUrl={file => (root ? backend.files.url(joinPath(root, file)) : '')}
          render={canvasRender}
          onChange={text => void onCanvasChange(text)}
          onOpen={(file, newWindow) => void openFromFolder(file, { newWindow })}
          onWikiLink={(name, newWindow) => void followWikiLink(name, newWindow)}
          onLink={url => void backend.opener.url(url).catch(showError)}
        />
      {/if}
      {#if drawingShown && path}
        {#key path}
          <DrawingView
            {path}
            text={drawingText}
            editable={drawingEditable}
            theme={canvasTheme}
            onChange={text => void onDrawingChange(text)}
            onLink={(link, newWindow) => followDrawingLink(link, newWindow)}
            loadPicture={name => drawingPicture(path!, name)}
            savePicture={(suggested, _mime, bytes) => saveDrawingPicture(path!, suggested, bytes)}
          />
        {/key}
      {/if}
    </div>
    {#if picture}
      <div class="picture-view" bind:this={pictureView} role="dialog" aria-label="Picture {basename(picture.relative)}" tabindex="0"
        onkeydown={event => { if (event.key === 'Escape') { event.stopPropagation(); picture = null; } }}>
        <div class="picture-bar">
          <span class="picture-name" title={picture.relative}>{basename(picture.relative)}</span>
          <span class="picture-size">{sizeLabel(picture.size)}</span>
          <span class="picture-actions">
            <button type="button" onclick={() => void copyPictureMarkdown()}
              title={picture.preview ? `Copies Markdown that shows ${basename(picture.preview)}, the smaller copy, in a note in this folder` : 'Copies Markdown that shows this picture in a note in this folder'}
            >{pictureCopied ? 'Copied' : 'Copy Markdown'}</button>
            <a href={picture.url} target="_blank" rel="noopener">Open in New Tab</a>
            <button type="button" class="picture-close" aria-label="Close picture" title="Close (Esc)" onclick={() => (picture = null)}>×</button>
          </span>
        </div>
        <div class="picture-frame">
          <img src={picture.url} alt={basename(picture.relative)} />
        </div>
      </div>
    {/if}
    {#if pdf}
      <PdfView url={pdf.url} name={basename(pdf.target)} size={pdf.size} externalLabel={web ? 'Download' : 'Open in Your App'}
        page={pdf.page}
        onConverted={pdfPage ? () => { const p = pdfPage; if (p && root) { pdf = null; void openFromFolder(p); } } : undefined}
        pageLink={root && pdf.target.startsWith(root + '/') ? (n => pageLinkFor(pdf!.target, n)) : undefined}
        onExternal={() => { if (pdf) void openExternally(pdf.target, web && root && pdf.target.startsWith(root + '/') ? virtualFiles[pdf.target.slice(root.length + 1)] : undefined).catch(showError); }}
        onClose={() => (pdf = null)} />
    {/if}
  </div>
  {#if outlinePinned && !narrow && navOnRight}{@render pinnedNavBlock(true)}{/if}
  {#if openRight.length}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="resizer right" onpointerdown={startRightResize}></div>
    <div class="side side-right" style:width="{rightWidth}px">
      <SidePanel open={openRight} weights={sectionWeights} onWeightsChange={weights => { sectionWeights = weights; setSectionWeightsPref(weights); }} section={toolSection} />
    </div>
  {/if}
  {#if toolsRight.length || draggingTool}
    <ActivityBar sections={shownSections} tools={toolsRight} side="right" expanded={false} onToggle={toggleSection}
      privateSpace={privateSpace ? { name: privateSpace.name, dot: tasksUnread } : null}
      onToolsMenu={at => { toolsMenu = toolsMenu ? null : at; }} onDropTool={placeTool} onDragTool={id => { draggingTool = id; }} dropping={!!draggingTool}
    />
  {/if}
</div>
{#if openBottom.length}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="resizer bottom" onpointerdown={startBottomResize}></div>
  <div class="side-bottom" style:height="{bottomHeight}px">
    <SidePanel across open={openBottom} weights={sectionWeights} onWeightsChange={weights => { sectionWeights = weights; setSectionWeightsPref(weights); }} section={toolSection} />
  </div>
{/if}
{#if toolsBottom.length || draggingTool}
  <ActivityBar sections={shownSections} tools={toolsBottom} side="bottom" expanded={false} onToggle={toggleSection}
    privateSpace={privateSpace ? { name: privateSpace.name, dot: tasksUnread } : null}
    onToolsMenu={at => { toolsMenu = toolsMenu ? null : at; }} onDropTool={placeTool} onDragTool={id => { draggingTool = id; }} dropping={!!draggingTool}
  />
{/if}
</div>

{#if toolsMenu}
  <ToolsMenu
    at={toolsMenu}
    layout={toolLayout}
    available={availableTools}
    sections={shownSections}
    privateName={privateSpace?.name ?? null}
    onToggle={toggleSection}
    onHide={hideTool}
    onDock={(id, dock) => placeTool(id, dock, null)}
    onReset={resetTools}
    onClose={() => (toolsMenu = null)}
  />
{/if}

{#if linkCheck}
  <div class="web-dialog-backdrop">
    <div class="web-dialog info" role="dialog" aria-modal="true" aria-live="polite">
      <p>Checking for links to {linkCheck.what}…</p>
      <div class="buttons"><button onclick={() => linkCheck?.cancel()}>Cancel</button></div>
    </div>
  </div>
{/if}
{#if importDialog}
  <ImportVault
    folder=""
    folderLabel={`the top of ${openedSpace?.space ?? 'the space'}`}
    send={sendVaultPart}
    onDone={(total, zipName) => void vaultImported(total, zipName)}
    onCancel={() => (importDialog = false)}
  />
{/if}
{#if graphView && root}
  <GraphView
    load={loadGraph}
    folders={graphFolders}
    current={currentRelative}
    onOpen={(relative, newWindow) => void openFromFolder(relative, { newWindow })}
    onCreate={name => void followWikiLink(name, false)}
    onClose={() => (graphView = false)}
  />
{/if}
{#if gettingStarted && web && signedIn}
  <GettingStarted
    username={needsUsername ? '' : account}
    onUsername={name => { account = name; needsUsername = false; void pickerSession().then(found => { siteSession = found; }, () => {}); }}
    onFinish={finishGettingStarted}
    onClose={closeGettingStarted}
    onOffer={leavingForTrial}
    {resumeGuide}
  />
{/if}
{#if spaceDialog}
  <OpenSpace onOpened={(folder, ref) => void onSpaceOpened(folder, ref)} onClose={() => (spaceDialog = false)} />
{/if}

{#if propertiesFor !== null && propertiesInPrivate && privatePlace && privateRoot}
  <FolderProperties
    root={privateRoot}
    folder={propertiesFor ? propertiesFor + '/' : ''}
    space={privatePlace}
    descriptions={privateDescriptions}
    onClose={() => (propertiesFor = null)}
    onSaved={() => void listPrivate()}
    onOpenFile={relative => void openFromFolder(relative, {}, privateRoot)}
    initialPage={propertiesPage}
  />
{:else if propertiesFor !== null && openedSpace && root}
  <FolderProperties
    {root}
    folder={propertiesFor ? propertiesFor + '/' : ''}
    space={openedSpace}
    {descriptions}
    onClose={() => (propertiesFor = null)}
    onSaved={() => { syncPendingSince = Date.now(); void loadDescriptions(); }}
    onOpenFile={relative => void openFromFolder(relative)}
    initialPage={propertiesPage}
  />
{/if}

{#if submissionsDialog && (openedSpace || web)}
  <SubmissionsDialog
    folder={openedSpace?.folder ?? null}
    space={openedSpace?.space ?? null}
    draftRoot={web ? '/spaces/' : openedSpace?.folder ?? null}
    initialId={submissionsDialog.id}
    formFileOf={receiptForm}
    onOpenForm={file => void openSubmissionForm(file)}
    onUseAnswers={r => void useAnswers(r)}
    onClose={() => (submissionsDialog = null)}
  />
{/if}

{#if settings !== null}
  <SettingsDialog
    address={settings}
    current={web ? spaceOfPath(root) : null}
    onNavigate={next => { location.hash = next; }}
    onClose={closeSettings}
    {rememberPositions}
    onRememberPositions={toggleRememberPositions}
    onForgetPositions={() => void forgetPositions()}
  />
{/if}

{#if openedSpace}
  <TourBubble {narrow} />
{/if}

{#if updateDialog}
  <UpdateDialog initial={updateDialog.initial} onClose={() => (updateDialog = null)} />
{/if}

{#if conflictsMenu && openedSpace && conflicts.length}
  <ConflictsMenu
    anchor={conflictsMenu}
    {conflicts}
    canChange={openedSpace.access !== 'read only'}
    onCompare={entry => { conflictsMenu = null; if (root) void resolveConflict(joinPath(root, entry.copy), joinPath(root, entry.original)); }}
    onOpen={copy => { conflictsMenu = null; void openFromFolder(copy); }}
    onKeepSpace={entry => void keepSpaceVersion(entry)}
    onSyncMenu={web ? undefined : () => { syncMenu = conflictsMenu; conflictsMenu = null; }}
    onClose={() => (conflictsMenu = null)}
  />
{/if}

{#if syncMenu && openedSpace && syncStatus}
  <SyncMenu
    anchor={syncMenu}
    space={openedSpace.space}
    readOnly={openedSpace.access === 'read only'}
    syncState={openedSpace.state}
    tone={syncStatus.tone}
    skipped={skippedFiles}
    onDismissSkipped={dismissSkippedFile}
    onOpenSkipped={openSkippedOnWebsite}
    notUploaded={notUploadedFiles}
    onDismissNotUploaded={dismissSkippedFile}
    onRevealNotUploaded={revealNotUploaded}
    onOpenSpaceSettings={openSpaceSettingsOnWebsite}
    {syncing}
    onSyncNow={() => void syncNow()}
    onStart={() => void startSyncService()}
    onSignIn={() => { syncMenu = null; spaceDialog = true; }}
    onClose={() => (syncMenu = null)}
  />
{/if}

{#if contextMenu}
  {#key contextMenu}
    <ContextMenu x={contextMenu.x} y={contextMenu.y} items={contextMenu.items} onClose={() => (contextMenu = null)} />
  {/key}
{/if}

{#if themeEditing}
  <ThemeEditor start={customTheme} showing={showingBase()} onPreview={previewTheme} onSave={saveCustomTheme} onCancel={endThemeEdit} />
{/if}

{#if exportStatus}
  <div class="export-status" role="status" aria-live="polite"><span class="export-spinner" aria-hidden="true"></span>{exportStatus}</div>
{/if}

{#if hover}
  <HoverPreview
    at={hover.at}
    title={hover.title}
    text={hover.text}
    anchor={hover.anchor}
  />
{/if}

{#if palette}
  {#if palette.kind === 'commands'}
    <CommandPalette
      commands={allCommands}
      {hotkeys}
      {web}
      recent={recentCommandsPref()}
      onRun={runCommand}
      onSetHotkey={setHotkey}
      onClose={() => (palette = null)}
    />
  {:else}
    <CommandPalette
      commands={palette.commands}
      label={palette.label}
      placeholder={palette.placeholder}
      empty={palette.empty}
      typed={palette.typed ?? null}
      initial={palette.initial ?? ''}
      onRun={command => { palette = null; void tick().then(() => command.run()); }}
      onClose={() => (palette = null)}
    />
  {/if}
{/if}

{#if quickOpen && root}
  <QuickOpen
    files={sidebarFiles}
    find={backend.files.find ? (query => backend.files.find!(root!, query, currentRelative, showHidden)) : null}
    onClose={() => (quickOpen = false)}
    onPick={(relative, newWindow, line) => { quickOpen = false; void openFromFolder(relative, { newWindow, line }); }}
    onCreate={openedSpace?.access === 'read only' ? null : (name, newWindow) => { quickOpen = false; void createFromFinder(name, newWindow); }}
  />
{/if}

<style>
  .shell { display: flex; flex-direction: column; height: 100%; }
  .layout { flex: 1; min-height: 0; display: flex; }
  .side { flex: none; height: 100%; border-right: 1px solid var(--side-border); }
  .layout.narrow { position: relative; }
  /* The drawer: over the document, beside the icon bar, as wide as a phone allows. */
  .layout.narrow .side {
    position: absolute; z-index: 20; left: 44px; top: 0; bottom: 0; width: min(320px, calc(100vw - 64px)) !important;
    background: var(--side-bg); box-shadow: 4px 0 18px rgba(0, 0, 0, .18);
  }
  .drawer-backdrop { position: absolute; z-index: 19; inset: 0 0 0 44px; background: rgba(0, 0, 0, .25); }
  .resizer { flex: none; width: 5px; margin-left: -3px; cursor: col-resize; z-index: 1; }
  .resizer:hover { background: var(--side-accent-soft); }
  .resizer.right { margin-left: 0; margin-right: -3px; }
  .resizer.bottom { width: auto; height: 5px; margin: 0 0 -3px; cursor: row-resize; }
  .side-right { border-right: 0; border-left: 1px solid var(--side-border); }
  .side-bottom { flex: none; min-height: 0; border-top: 1px solid var(--side-border); }
  .editor { position: relative; flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; }
  .pinned-nav {
    flex: none; height: 100%; min-width: 0; border-right: 1px solid var(--side-border);
    background: var(--side-bg); color: var(--side-fg); font: 13px/1.35 Inter, "Segoe UI", system-ui, sans-serif;
  }
  .nav-strip {
    flex: none; display: flex; flex-direction: column; align-items: center; gap: 8px; width: 22px; height: 100%; padding: 8px 0;
    border: 0; border-right: 1px solid var(--side-border); background: var(--side-bg); color: var(--side-muted);
    font: 11px/1 Inter, "Segoe UI", system-ui, sans-serif; letter-spacing: .06em; text-transform: uppercase; cursor: pointer;
  }
  .pinned-nav.right, .nav-strip.right { border-right: 0; border-left: 1px solid var(--side-border); }
  .nav-strip:hover { color: var(--side-fg); background: var(--side-hover); }
  .nav-strip span { writing-mode: vertical-rl; }
  .nav-strip svg { flex: none; width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
  .host-area { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; }
  /* A .base file (0.98.0; whole bases 0.100.0): its views over the editor, like a canvas board. */
  .base-file { position: absolute; inset: 0; z-index: 4; overflow: auto; background: var(--bg, #fff); padding: 12px 24px 40px; }
  .base-file-bar { margin: 0 0 10px; font-size: 13px; color: var(--text-muted); }
  .host { flex: 1; min-height: 0; }
  .picture-view {
    position: absolute; inset: 0; z-index: 5; display: flex; flex-direction: column;
    background: var(--side-bg); color: var(--side-fg); font: 13px/1.35 Inter, "Segoe UI", system-ui, sans-serif; outline: none;
  }
  .picture-bar {
    flex: none; display: flex; align-items: center; gap: 10px; padding: 7px 10px 7px 14px; min-width: 0;
    border-bottom: 1px solid var(--side-border);
  }
  .picture-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .picture-size { color: var(--side-muted); flex: none; }
  .picture-actions { margin-left: auto; display: flex; align-items: center; gap: 8px; flex: none; }
  .picture-actions button, .picture-actions a {
    font: inherit; color: var(--side-fg); background: var(--side-input); border: 1px solid var(--side-border);
    border-radius: 6px; padding: 3px 9px; cursor: pointer; text-decoration: none;
  }
  .picture-actions button:hover, .picture-actions a:hover { background: var(--side-hover); }
  .picture-actions .picture-close { font-size: 16px; line-height: 1; padding: 2px 8px; }
  .picture-frame { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; padding: 16px; overflow: auto; }
  .picture-frame img { max-width: 100%; max-height: 100%; object-fit: contain; box-shadow: 0 1px 6px rgba(0, 0, 0, .18); }
  .policy-notice {
    margin: 0; padding: 7px 14px; font: 13px/1.4 Inter, "Segoe UI", system-ui, sans-serif;
    color: var(--side-muted); background: var(--side-bg); border-bottom: 1px solid var(--side-border);
  }
  /* A button a link in the document stands for (#panel/…, #command/…): two pulses. */
  :global(.link-flash) { animation: link-flash 0.8s ease-in-out 2; border-radius: 6px; }
  @keyframes link-flash {
    0%, 100% { box-shadow: 0 0 0 0 transparent; }
    50% { box-shadow: 0 0 0 3px var(--accent, #3b82f6); }
  }
  .side-note { margin: 10px 14px; color: var(--side-muted); font-size: 12px; }
  .export-status {
    position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 60;
    display: flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 8px;
    font: 13px/1.4 Inter, "Segoe UI", system-ui, sans-serif; color: var(--side-fg);
    background: var(--side-bg); border: 1px solid var(--side-border); box-shadow: 0 6px 24px rgb(0 0 0 / .18);
  }
  .export-spinner {
    width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--side-border);
    border-top-color: var(--accent, #3b82f6); animation: export-spin 0.8s linear infinite;
  }
  @keyframes export-spin { to { transform: rotate(360deg); } }
</style>
