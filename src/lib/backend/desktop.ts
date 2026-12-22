// The Backend for Slate Viewer: Tauri commands (src-tauri) and plugins.

import { invoke, convertFileSrc, Channel } from '@tauri-apps/api/core';
import { getVersion } from '@tauri-apps/api/app';
import { homeDir } from '@tauri-apps/api/path';
import { Menu, NativeIcon, type MenuOptions } from '@tauri-apps/api/menu';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { EXPORT_FORMATS, exportName } from '../pandoc';
import type { ActivityResult } from '../activity';
import { open, save, message, type MessageDialogOptions } from '@tauri-apps/plugin-dialog';
import { openUrl, openPath, revealItemInDir } from '@tauri-apps/plugin-opener';
import { isSeparator, type MenuEntry } from '../menu';
import type { Receipt, SubmitResult, SubmitRefusal } from '../forms';
import type { Policies, ReaderReport } from '../policies';
import type { HistoryPage } from '../history';
import type { VirtualFile } from '../space';
import type { CardQueryResult, NoticeStatus } from '../cards';
import type { SlatePropertyInfo } from '../../../public/slate/slate-editor';
import type { Backend, FolderListing } from './types';

const appWindow = getCurrentWindow();

/** mtsync submit/review: its exit status, its JSON output and its error text. */
type Outcome = { ok: boolean; json: string; message: string };

function outcome(out: Outcome): SubmitResult {
  let parsed: unknown = null;
  try { parsed = out.json ? JSON.parse(out.json) : null; } catch { /* not JSON */ }
  if (out.ok && parsed) return { ok: true, receipt: parsed as Receipt };
  const error = (parsed as { error?: SubmitRefusal } | null)?.error;
  return { ok: false, error: error ?? { code: '', message: out.message || 'The form could not be sent.' } };
}

function toNative(entries: MenuEntry[]): MenuOptions['items'] {
  return entries.map(entry => {
    if (isSeparator(entry)) return { item: 'Separator' as const };
    const text = entry.keys ? `${entry.text}\t${entry.keys}` : entry.text;
    if (entry.items) return { text, enabled: entry.enabled, items: toNative(entry.items) };
    // macOS has no file or cloud icon for menus; Folder and Network are the nearest.
    const icon = entry.icon === 'folder' ? NativeIcon.Folder : entry.icon === 'space' ? NativeIcon.Network : undefined;
    if (icon) return { text, enabled: entry.enabled, icon, action: entry.action };
    return { text, enabled: entry.enabled, checked: entry.checked, action: entry.action };
  }) as MenuOptions['items'];
}

let menuGeneration = 0;

export const backend: Backend = {
  capabilities: { kind: 'desktop', windows: true, menuBar: true, updates: true, syncService: true, fileManager: true },

  files: {
    read: path => invoke('read_document', { path }),
    write: (path, text, hasBom) => invoke('write_document', { path, text, hasBom }),
    list: async (root, hidden, only) => {
      const listing = await invoke<FolderListing>('list_folder', { root, hidden });
      if (!only) return listing;
      const prefix = only.prefix ?? '';
      const files = listing.files.filter(f => f.startsWith(prefix));
      const limit = only.limit ?? files.length;
      return { files: files.slice(0, limit), emptyFolders: listing.emptyFolders.filter(f => f.startsWith(prefix)), truncated: listing.truncated || files.length > limit };
    },
    search: (root, query, hidden, rank) => invoke(rank ? 'rank_folder' : 'search_folder', { root, query, hidden }),
    times: (root, folder) => invoke('file_times', { root, folder }),
    // Finding (0.86.0): the same answers as Metatrash 0.129.0, read from the folder (src-tauri/src/links.rs).
    find: (root, query, near, hidden) => invoke('find_in_folder', { root, query, near, hidden }),
    links: (root, path, unlinked) => invoke('links_of_file', { root, path, unlinked }),
    tags: (root, hidden) => invoke('tags_in_folder', { root, hidden }),
    graph: (root, prefix, hidden) => invoke('graph_of_folder', { root, prefix, hidden }),
    exportNote: async (root, path, format, markdown) => {
      const kind = EXPORT_FORMATS.find(f => f.format === format)!;
      const target = await save({
        title: `Export as ${kind.label}`,
        defaultPath: path.replace(/[^\\/]*$/, exportName(path.split(/[\\/]/).pop() ?? 'Note', format)),
        filters: [{ name: kind.filter, extensions: [kind.ext] }],
      });
      if (!target) return 'cancelled';
      const folder = path.replace(/[\\/][^\\/]*$/, '');
      await invoke('export_note', { root: root ?? folder, documentPath: path, format, markdown, target });
      return 'saved';
    },
    exportToolsMissing: format => invoke('export_tools_missing', { format }),
    installExportTools: async (names, onProgress) => {
      const channel = new Channel<{ name: string; done: number; total: number; unpacking?: boolean }>();
      channel.onmessage = onProgress;
      await invoke('install_export_tools', { names, onProgress: channel });
    },
    vaultReport: (root, folder) => invoke('vault_report', { root, folder }),
    createNote: (folder, name, title) => invoke('create_note', { folder, name, title }),
    createFolder: (parent, name) => invoke('create_folder', { parent, name }),
    rename: (from, to) => invoke('rename_path', { from, to }),
    duplicate: (path, spaceNames) => invoke('duplicate_file', { path, spaceNames }),
    trash: path => invoke('trash_path', { path }),
    deleteConflictCopy: path => invoke('delete_conflict_copy', { path }),
    saveAttachment: (documentPath, folder, name, bytes) => invoke('save_attachment', { documentPath, folder, name, bytes }),
    upload: async (path, file) => {
      // The bytes go as the raw request body; the path as hex, since headers carry ASCII only.
      const hex = Array.from(new TextEncoder().encode(path), b => b.toString(16).padStart(2, '0')).join('');
      await invoke('upload_file', new Uint8Array(await file.arrayBuffer()), { headers: { 'x-path': hex } });
    },
    folderDescriptions: root => invoke('folder_descriptions', { root }),
    watchDocument: path => invoke('watch_document', { path }),
    watchFolder: root => invoke('watch_folder', { root }),
    url: path => convertFileSrc(path),
    homeDir: () => homeDir(),
  },

  sync: {
    info: () => invoke('mtsync_info'),
    setup: () => invoke('mtsync_setup'),
    spaces: server => invoke('mtsync_spaces', { server }),
    list: () => invoke('mtsync_list'),
    whoami: server => invoke('mtsync_whoami', { server }),
    add: (space, folder, server) => invoke('mtsync_add', { space, folder, server }),
    start: () => invoke('mtsync_start'),
    log: lines => invoke('mtsync_log', { lines }),
    syncNow: folder => invoke('mtsync_sync', { folder }),
    // The activity line on the desktop (0.111.0, mtsync 0.154.0); null from an older mtsync.
    activity: async folder => JSON.parse(await invoke<string>('mtsync_activity', { folder })) as ActivityResult | null,
    virtual: async folder => JSON.parse(await invoke<string>('mtsync_virtual', { folder })) as VirtualFile[],
    text: file => invoke('mtsync_text', { file }),
    login: server => invoke('mtsync_login', { server }),
    cancelLogin: () => invoke('mtsync_cancel_login'),
    history: async (file, limit, offset) => JSON.parse(await invoke<string>('mtsync_history', { file, limit, offset })) as HistoryPage,
    show: (file, revision) => invoke('mtsync_show', { file, revision }),
    submit: async (file, answers, version, resends) =>
      outcome(await invoke<Outcome>('mtsync_submit', { file, answers: JSON.stringify(answers), version, resends })),
    review: async (file, review) => outcome(await invoke<Outcome>('mtsync_review', { file, review: JSON.stringify(review) })),
    submissions: async folder => {
      const out = JSON.parse(await invoke<string>('mtsync_submissions', { folder })) as { submissions?: Receipt[] };
      return out.submissions ?? [];
    },
    submission: async (folder, id) => JSON.parse(await invoke<string>('mtsync_submissions', { folder, id })) as Receipt,
    // mtsync asks one space at a time; My Submissions and the count stay with the open space.
    accountSubmissions: async () => null,
    accountSubmission: async () => null,
    todo: async () => null,
    policies: async folder => JSON.parse(await invoke<string>('mtsync_policies', { folder })) as Policies,
    acknowledge: (file, version) => invoke('mtsync_ack', { file, version }),
    readers: async folder => JSON.parse(await invoke<string>('mtsync_readers', { folder })) as ReaderReport,
    query: async (dashboard, query) => {
      // mtsync has no SQL yet (Viewer 0.63.0): sql cards show on the website.
      if (query.sql) throw new Error('SQL cards show on the website; the desktop app can’t run them yet.');
      return JSON.parse(await invoke<string>('mtsync_query', { dashboard, query: JSON.stringify(query) })) as CardQueryResult;
    },
    properties: async folder => JSON.parse(await invoke<string>('mtsync_properties', { folder })) as SlatePropertyInfo,
    notices: async files => (JSON.parse(await invoke<string>('mtsync_notices', { files })) as { notices: NoticeStatus[] }).notices,
    notice: (file, blob) => invoke('mtsync_notice', { file, blob }),
  },

  app: {
    version: () => getVersion(),
    logFault: (kind, message) => invoke('log_fault', { kind, message }),
    openWindow: (path, folder) => invoke('open_window', { path, folder }),
    openDefaultAppsSettings: () => invoke('open_default_apps_settings'),
    openLogFolder: () => invoke('open_log_folder'),
    toggleDevtools: () => invoke('toggle_devtools'),
    setAttentionBadge: count => invoke('set_attention_badge', { count }),
    changeNotes: () => invoke('change_notes'),
    changeNote: version => invoke('change_note', { version }),
    checkForUpdates: () => invoke('check_for_updates'),
    skipUpdate: version => invoke('skip_update', { version }),
    installUpdate: () => invoke('install_update'),
  },

  window: {
    setTitle: title => appWindow.setTitle(title),
    setTheme: theme => appWindow.setTheme(theme),
    // Shows it in front: a window opened from Explorer while the app runs would otherwise stay behind.
    show: () => invoke<void>('show_window').catch(() => appWindow.show()),
    close: () => appWindow.close(),
    destroy: () => appWindow.destroy(),
    minimize: () => appWindow.minimize(),
    toggleMaximize: () => appWindow.toggleMaximize(),
    isMaximized: () => appWindow.isMaximized(),
    onResized: handler => appWindow.onResized(() => handler()),
    onCloseRequested: handler => appWindow.onCloseRequested(handler),
    setZoom: zoom => getCurrentWebview().setZoom(zoom),
    setMenu: async entries => {
      const mine = ++menuGeneration;
      const menu = await Menu.new({ items: toNative(entries) });
      if (mine === menuGeneration) await menu.setAsWindowMenu(appWindow);
    },
  },

  dialogs: {
    message: (text, options) => message(text, options as MessageDialogOptions),
    openFiles: async filters => {
      const picked = await open({ multiple: true, directory: false, filters });
      return Array.isArray(picked) ? picked : picked ? [picked] : [];
    },
    openFolder: async defaultPath => {
      const picked = await open({ directory: true, multiple: false, defaultPath });
      return typeof picked === 'string' ? picked : null;
    },
    saveFile: options => save(options),
  },

  opener: {
    url: url => openUrl(url),
    path: path => openPath(path),
    reveal: path => revealItemInDir(path),
  },

  on: (event, handler) => getCurrentWebviewWindow().listen(event, e => handler(e.payload as never)),
};
