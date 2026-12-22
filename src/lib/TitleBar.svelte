<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { brand, headerAdditions } from '$edition';
  import { backend, capabilities } from './backend';
  import MenuBar from './MenuBar.svelte';
  import SpacePicker from './SpacePicker.svelte';
  import { pickerSession, type OtherAccount } from './siteSpaces';
  import { forgetPlace, goingHome, placeAfterSwitch } from './site';
  import { keepInView } from './keepInView';
  import { EXPORT_FORMATS, type ExportFormat } from './pandoc';
  import { customTitleBar, type MenuItem } from './menu';
  import { tourRunner } from './demo/runner.svelte';
  import type { ThemePref } from './prefs';
  import type { WorkingFile } from './backend';

  interface Props {
    menu: MenuItem[];
    title: string;
    /** Muted text after the title, such as the folder name. */
    detail?: string;
    dirty: boolean;
    /** File names Back and Forward would open, or null when there is nowhere to go. */
    backTo: string | null;
    forwardTo: string | null;
    onBack: () => void;
    onForward: () => void;
    onFind: () => void;
    /** The find strip is open (0.99.0): the Find button shows pressed, and a second press closes it. */
    finding?: boolean;
    /** Metatrash Sync status for an open space, or null outside one. */
    sync?: { label: string; tone: 'ok' | 'busy' | 'warn' | 'error'; title: string; hint?: string } | null;
    /** The status chip was clicked: `chip` is its box, to open the sync menu under it. */
    onSync?: (chip: DOMRect) => void;
    /** The sync menu is open (the chip shows pressed). */
    syncOpen?: boolean;
    /** metatrash.com: the editing switch's state, or null to hide it (a space the person can only read). */
    editing?: boolean | null;
    onEditing?: (on: boolean) => void;
    /**
     * metatrash.com: the Changes toggle (0.38.0; it was Slate's toolbar button, which kept a bar
     * above every page): whether changes are showing, or null to hide it (a file with no history).
     */
    changes?: boolean | null;
    onChanges?: () => void;
    /** metatrash.com: the theme selector (the desktop app has View > Theme). */
    theme?: ThemePref;
    onTheme?: (theme: ThemePref) => void;
    /** Export the open note (0.99.0); absent when it can't be (not a note, or no server support). */
    onExport?: (format: ExportFormat) => void;
    /** Your own theme (0.99.0): one is saved (Your own shows in the menu), and the menu's Edit row. */
    hasCustomTheme?: boolean;
    onEditTheme?: () => void;
    /** metatrash.com: the print button (the desktop app has File > Print). */
    onPrint?: () => void;
    /** metatrash.com: Change Space when signed in, Sign In when not. */
    signedIn?: boolean;
    /** metatrash.com: the signed-in account's name, for the account menu. */
    account?: string;
    /** metatrash.com: the open space (owner/slug or public), ticked in the space picker. */
    space?: string | null;
    /** metatrash.com: opens My Submissions, the forms sent from all the person's spaces (0.36.0). */
    onSubmissions?: () => void;
    /** metatrash.com: things waiting for this person in all their spaces (to read, to review, sent back; 0.36.0): a red number on the account icon. */
    todo?: number;
    /** What that number is made of, a line per space, such as "HR: 2 to review"; href opens that space. */
    todoSpaces?: { text: string; href: string | null }[];
    /**
     * metatrash.com (0.119.0): the person's unsaved files in all their spaces, kept on the server,
     * for the drop-down; null hides it (the server keeps none, or signed out).
     */
    working?: WorkingFile[] | null;
    /** The open document's full path, ticked in the list. */
    current?: string | null;
    /** Whether changes are committed on their own (on) or kept as a draft until Save (off). */
    autosave?: boolean;
    onAutosave?: (on: boolean) => void;
    onOpenWorking?: (path: string) => void;
    onDiscardWorking?: (path: string) => void;
    /** How the open document's changes stand on the server, for the dot's tooltip. */
    kept?: '' | 'saving' | 'saved' | 'error';
    /** metatrash.com (0.69.0): a newer version saved under the open private draft, who and when. */
    newer?: { by: string; at: string } | null;
    /** metatrash.com (0.69.1): the Unsaved files list was opened, so it can be brought up to date. */
    onWorkingMenu?: () => void;
    /** metatrash.com (0.72.0): the file is edited live; the names of the others editing it now. */
    live?: string[] | null;
  }

  let {
    menu, title, detail, dirty, backTo, forwardTo, onBack, onForward, onFind, finding = false, sync = null, onSync, syncOpen = false,
    editing = null, onEditing, changes = null, onChanges, theme = 'system', onTheme, onExport, hasCustomTheme = false, onEditTheme, onPrint, signedIn = true, account = '', space = null,
    onSubmissions, todo = 0, todoSpaces = [],
    working = null, current = null, autosave = true, onAutosave, onOpenWorking, onDiscardWorking, onWorkingMenu, kept = '', newer = null, live = null,
  }: Props = $props();

  /** metatrash.com: the unsaved files menu (0.119.0). */
  let workingOpen = $state(false);

  /** "notes/plan.md" and "dave/notes" for a full path /spaces/dave/notes/notes/plan.md. */
  function workingWhere(file: WorkingFile): { name: string; folder: string; space: string } {
    const parts = file.path.replace(/^\/spaces\//, '').split('/');
    const owned = parts[0] !== 'public';
    const space = owned ? `${parts[0]}/${parts[1]}` : 'public';
    const rest = parts.slice(owned ? 2 : 1);
    return { name: rest.at(-1) ?? '', folder: rest.slice(0, -1).join('/'), space };
  }

  function workingAge(iso: string): string {
    const seconds = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
    return new Date(iso).toLocaleDateString();
  }

  const dirtyTitle = $derived(
    live ? (kept === 'saving' ? 'Live: sending your changes…' : kept === 'error' ? 'Live: the server can\'t be reached just now; your changes go when it can' : 'Live: everyone editing sees your changes now; they are saved on their own in a few seconds (Ctrl+S saves now)')
    : kept === 'saved' ? (autosave ? 'Unsaved changes, kept safe on the server: they are saved on their own in a few seconds (Ctrl+S saves now)' : 'Draft: your changes are kept on the server, where only you see them, until you save (Ctrl+S)')
    : kept === 'saving' ? 'Unsaved changes: keeping them on the server…'
    : kept === 'error' ? 'Unsaved changes: they could not be kept on the server just now. Save them (Ctrl+S).'
    : 'Unsaved changes');

  const newerTitle = $derived(newer
    ? `A newer version was saved${newer.by ? ` by ${newer.by}` : ''}${newer.at ? `, ${workingAge(newer.at)}` : ''}. Your draft is unchanged: Save asks whether to review it, merge it or save over it.`
    : '');

  /** metatrash.com: the space picker's anchor while it is open. */
  let picker = $state<DOMRect | null>(null);

  // A guided tour's step that isn't about the space picker or the account menu closes them
  // (0.107.0): the step after Change Space's list, or after Settings, starts clear.
  $effect(() => {
    void tourRunner.generation;
    if (!tourRunner.tour || tourRunner.folded) return;
    const point = tourRunner.finished ? '' : tourRunner.step?.point ?? '';
    const names = point.split('|').map(name => name.trim());
    untrack(() => {
      if (picker && !names.includes('spaces-list')) picker = null;
      if (accountOpen && !names.includes('settings') && !names.includes('help')) accountOpen = false;
    });
  });
  let accountOpen = $state(false);
  /** metatrash.com: the theme menu (0.36.0, the space picker's look instead of the browser's list). */
  let themeOpen = $state(false);
  let exportOpen = $state(false);
  const EXPORT_HINTS: Record<ExportFormat, string> = { docx: 'A Word document you can edit', pdf: 'Ready to print or send', html: 'One web page, pictures inside' };

  function togglePicker(event: MouseEvent) {
    accountOpen = false;
    themeOpen = false;
    picker = picker ? null : (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (picker) tourRunner.event('spaces-opened');
  }

  /**
   * Signs this browser out of every account signed in here (POST /api/v1/site/logout with the
   * session's token; Metatrash 0.137.0 signs them all out, like Google), then home.
   */
  async function signOut() {
    accountOpen = false;
    try {
      const { csrf } = await pickerSession();
      const res = await fetch('/api/v1/site/logout', { method: 'POST', headers: csrf ? { 'X-Metatrash-CSRF': csrf } : {}, credentials: 'same-origin' });
      // The browser-wide place goes; the account keeps its own, so signing in again opens it (0.107.0).
      if (res.ok) forgetPlace();
      location.href = res.ok ? '/' : '/account';
    } catch {
      location.href = '/account';
    }
  }

  // ---- Several accounts in one browser (0.95.0, Metatrash 0.137.0) -------------------------------

  /** The browser's other signed-in accounts, read each time the menu opens; null until known. */
  let others = $state<OtherAccount[] | null>(null);
  let maxAccounts = $state(5);
  /** The account being switched to or signed out, while the request is out. */
  let busy = $state('');
  let accountError = $state('');

  async function loadAccounts() {
    accountError = '';
    try {
      const found = await pickerSession();
      others = found.accounts ?? [];
      if (found.maxAccounts) maxAccounts = found.maxAccounts;
    } catch {
      others = [];
    }
  }

  /** POST /api/v1/site/accounts/<action> for one account of this browser. */
  async function accountAction(action: 'switch' | 'signout', name: string): Promise<{ signedIn: boolean; account?: string } | null> {
    busy = name;
    accountError = '';
    try {
      const { csrf } = await pickerSession();
      const res = await fetch(`/api/v1/site/accounts/${action}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-Metatrash-CSRF': csrf } : {}) },
        body: JSON.stringify({ account: name }),
      });
      if (!res.ok) {
        const problem = await res.json().catch(() => null);
        accountError = problem?.detail ?? problem?.title ?? `The site answered ${res.status}.`;
        if (res.status === 404) void loadAccounts();
        return null;
      }
      return await res.json();
    } catch {
      accountError = "Couldn't reach the site. Try again in a moment.";
      return null;
    } finally {
      busy = '';
    }
  }

  /**
   * Uses another account: the server swaps which session the pages use, then the page that
   * account had open last opens, as signing in does (Dave 2026-12-12), or the home page.
   */
  async function switchTo(name: string) {
    if (busy) return;
    const done = await accountAction('switch', name);
    if (!done) return;
    accountOpen = false;
    location.href = placeAfterSwitch(name);
  }

  /** Signs one account out of this browser; signing out the one in use hands over to the last used. */
  async function signOutOne(name: string) {
    if (busy) return;
    const done = await accountAction('signout', name);
    if (!done) return;
    if (name !== account) { void loadAccounts(); return; }
    accountOpen = false;
    location.href = done.signedIn && done.account ? placeAfterSwitch(done.account) : '/';
  }

  function closeAccount(event: PointerEvent) {
    const target = event.target as Element | null;
    if (accountOpen && !target?.closest('[data-account-menu]')) accountOpen = false;
    if (exportOpen && !target?.closest('[data-export-menu]')) exportOpen = false;
    if (themeOpen && !target?.closest('[data-theme-menu]')) themeOpen = false;
    if (workingOpen && !target?.closest('[data-working-menu]')) workingOpen = false;
  }

  const themes: { value: ThemePref; label: string; hint: string }[] = $derived([
    { value: 'system', label: 'Match system', hint: 'Follows your device' },
    { value: 'light', label: 'Light', hint: 'White pages' },
    { value: 'dark', label: 'Dark', hint: 'Light text on dark' },
    { value: 'paper', label: 'Paper', hint: 'Soft, warm pages' },
    ...(hasCustomTheme ? [{ value: 'custom' as ThemePref, label: 'Your own', hint: 'Your colours and fonts' }] : []),
  ]);

  const appWindow = backend.window;
  let maximized = $state(false);
  let menuBar = $state<ReturnType<typeof MenuBar>>();

  /** Alt+F and friends. */
  export function openMenuByKey(key: string): boolean {
    return menuBar?.openByKey(key) ?? false;
  }

  onMount(() => {
    if (!customTitleBar) return;
    let unlisten: (() => void) | undefined;
    const update = async () => { maximized = await appWindow.isMaximized(); };
    void update();
    void appWindow.onResized(update).then(fn => (unlisten = fn));
    return () => unlisten?.();
  });
</script>

<!-- The empty parts of the bar move the window (and double-click maximises it). -->
<header class="titlebar" class:custom={customTitleBar && capabilities.windows} class:web={!capabilities.menuBar} data-tauri-drag-region>
  {#if !capabilities.menuBar}
    <!-- The website: the site's own wordmark, home, instead of the app's icon and menus.
         An edition's brand may bring its own wordmark (editionTypes.ts Brand). -->
    {#if brand.wordmark}
      <a class="brand brand-mark" href="/" onclick={goingHome} aria-label="{brand.name} home"><brand.wordmark /></a>
    {:else}
      <a class="brand" href="/" onclick={goingHome}>{brand.name.toLowerCase()}<span>.</span></a>
    {/if}
  {:else if customTitleBar}
    <img class="logo" src="/app-icon.png" alt="" data-tauri-drag-region />
    <MenuBar bind:this={menuBar} menus={menu} />
  {/if}

  <div class="nav">
    <button title={backTo ? `Back to ${backTo} (Alt+Left)` : 'Back (Alt+Left)'} aria-label="Back" disabled={!backTo} onclick={onBack}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
    </button>
    <button title={forwardTo ? `Forward to ${forwardTo} (Alt+Right)` : 'Forward (Alt+Right)'} aria-label="Forward" disabled={!forwardTo} onclick={onForward}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
    </button>
  </div>

  <div class="title" data-tauri-drag-region>
    <span class="name" data-tauri-drag-region>{title}</span>
    {#if dirty}<span class="dirty" class:kept={kept === 'saved'} class:failed={kept === 'error'} title={dirtyTitle} data-tauri-drag-region>●</span>{/if}
    {#if newer}<span class="newer" title={newerTitle}>newer version</span>{/if}
    {#if live}<span class="live" title={live.length ? `Editing live with ${live.join(', ')}` : 'Editing live: anyone who opens this file with autosave on edits it with you'}>live{live.length ? ` · ${live.length === 1 ? live[0] : `${live.length} others`}` : ''}</span>{/if}
    {#if detail}<span class="detail" data-tauri-drag-region>{detail}</span>{/if}
  </div>

  <div class="tools">
    {#if sync && !onSync}
      <span class="sync {sync.tone}" title={sync.title}><span class="dot"></span>{sync.label}</span>
    {:else if sync}
      <button
        class="sync {sync.tone}"
        class:open={syncOpen}
        data-sync-chip
        title={syncOpen ? sync.title : `${sync.title}\n${sync.hint ?? 'Click for recent activity and Sync now'}`}
        aria-haspopup="dialog"
        aria-expanded={syncOpen}
        onclick={event => onSync?.(event.currentTarget.getBoundingClientRect())}
      >
        <span class="dot"></span>{sync.label}
      </button>
    {/if}
    {#if editing !== null}
      <!-- The mode button (0.65.0): a pill the size of Change Space that names the mode, so reading
           is never mistaken for editing; it was a small Edit switch before. -->
      <button
        class="mode"
        data-tour="editing"
        class:on={editing}
        aria-pressed={editing}
        title={editing ? 'Editing: changes save to the space (Ctrl+S). Click to switch to Reading.' : 'Reading: nothing here can be changed. Click to switch to Editing.'}
        onclick={() => onEditing?.(!editing)}
      >
        {#if editing}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></svg>Editing
        {:else}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></svg>Reading
        {/if}
      </button>
    {/if}
    {#if working}
      <!-- Unsaved files (0.119.0): what the server keeps for this person in all their spaces,
           and the autosave switch. -->
      <div class="working-wrap" data-working-menu>
        <button
          class="working"
          class:has={working.length > 0}
          title={working.length ? `${working.length} unsaved file${working.length === 1 ? '' : 's'}` : `Unsaved files: none. Autosave is ${autosave ? 'on' : 'off'}.`}
          aria-label="Unsaved files"
          aria-haspopup="menu"
          aria-expanded={workingOpen}
          onclick={() => { picker = null; accountOpen = false; themeOpen = false; workingOpen = !workingOpen; if (workingOpen) onWorkingMenu?.(); }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h4" /></svg>
          {#if working.length}<span class="count" class:warn={working.some(f => f.conflict)} aria-hidden="true">{working.length > 99 ? '99+' : working.length}</span>{/if}
        </button>
        {#if workingOpen}
          <div class="working-menu dropdown" role="menu" aria-label="Unsaved files" use:keepInView>
            <div class="dropdown-label">Unsaved files</div>
            {#if !working.length}
              <div class="working-none dropdown-sub">Nothing unsaved. Changes you make are kept here until they are saved.</div>
            {:else}
              <div class="working-list">
                {#each working as file (file.path)}
                  {@const where = workingWhere(file)}
                  <div class="working-row" class:current={file.path === current}>
                    <button
                      role="menuitem"
                      class="dropdown-row"
                      disabled={file.unavailable}
                      title={file.unavailable ? `${where.space} can't be opened now; you can still discard these changes.` : file.note || `Open ${where.name}`}
                      onclick={() => { workingOpen = false; onOpenWorking?.(file.path); }}
                    >
                      <span class="dropdown-tick" aria-hidden="true">
                        {#if file.conflict}<span class="red-dot"></span>{:else if file.path === current}✓{/if}
                      </span>
                      <span class="dropdown-what">
                        <span class="working-name">{where.name}</span>
                        <span class="dropdown-sub">{where.space}{where.folder ? ` / ${where.folder}` : ''} · {file.conflict ? 'needs you' : file.mode === 'draft' ? (newer && file.path === current ? 'draft · newer version saved' : 'draft') : 'saving soon'} · {workingAge(file.updatedAt)}</span>
                      </span>
                    </button>
                    <button class="working-discard" title="Discard these changes" aria-label={`Discard the changes to ${where.name}`} onclick={() => { workingOpen = false; onDiscardWorking?.(file.path); }}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                    </button>
                  </div>
                {/each}
              </div>
            {/if}
            <hr />
            <button role="menuitemcheckbox" class="dropdown-row" aria-checked={autosave} onclick={() => onAutosave?.(!autosave)}>
              <span class="dropdown-tick" aria-hidden="true">{autosave ? '✓' : ''}</span>
              <span class="dropdown-what"><span>Autosave</span><span class="dropdown-sub">{autosave ? 'Changes are saved on their own a few seconds after you stop typing' : 'Off: changes stay a private draft until you save (Ctrl+S)'}</span></span>
            </button>
          </div>
        {/if}
      </div>
    {/if}
    {#if changes !== null}
      <button
        class="changes"
        aria-pressed={changes}
        title={changes ? 'Hide changes (Ctrl+Shift+D)' : 'Show what changed since the last version (Ctrl+Shift+D)'}
        aria-label={changes ? 'Hide changes' : 'Show changes'}
        onclick={() => onChanges?.()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v8M8 8h8M8 18h8" /></svg>
      </button>
    {/if}
    <button title={finding ? 'Close find (Escape)' : 'Find in document (Ctrl+F)'} aria-label="Find in document" aria-pressed={finding} class:pressed={finding} onclick={onFind}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 4.5a6 6 0 1 1 0 12a6 6 0 0 1 0-12zM15 15l5 5" /></svg>
    </button>
    {#if !capabilities.menuBar}
      {#if onPrint}
        <button class="print" title="Print (Ctrl+P)" aria-label="Print" onclick={onPrint}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V4h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v6H7z" /></svg>
        </button>
      {/if}
      {#if onExport}
        <!-- Export as Word, PDF or HTML (0.99.0). -->
        <div class="export-wrap" data-export-menu>
          <button class="export" title="Export as Word, PDF or HTML" aria-label="Export" aria-haspopup="menu" aria-expanded={exportOpen}
            onclick={() => { picker = null; accountOpen = false; themeOpen = false; workingOpen = false; exportOpen = !exportOpen; }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6v18h12V7zM14 3v4h4M12 10v7M9 14l3 3 3-3" /></svg>
          </button>
          {#if exportOpen}
            <div class="export-menu dropdown" role="menu" aria-label="Export" use:keepInView>
              <div class="dropdown-label">Export this note as</div>
              {#each EXPORT_FORMATS as f (f.format)}
                <button role="menuitem" class="dropdown-row" onclick={() => { exportOpen = false; onExport?.(f.format); }}>
                  <span class="dropdown-tick" aria-hidden="true"></span>
                  <span class="dropdown-what"><span>{f.label}</span><span class="dropdown-sub">{EXPORT_HINTS[f.format]}</span></span>
                </button>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
      {#if onTheme}
        <div class="theme-wrap" data-theme-menu>
          <button
            class="theme"
            title={`Theme: ${themes.find(option => option.value === theme)?.label ?? ''}`}
            aria-label="Theme"
            aria-haspopup="menu"
            aria-expanded={themeOpen}
            onclick={() => { picker = null; accountOpen = false; themeOpen = !themeOpen; }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 3v18" /></svg>
          </button>
          {#if themeOpen}
            <div class="theme-menu dropdown" role="menu" aria-label="Theme" use:keepInView>
              <div class="dropdown-label">Theme</div>
              {#each themes as option (option.value)}
                <button
                  role="menuitemradio"
                  class="dropdown-row"
                  class:current={option.value === theme}
                  aria-checked={option.value === theme}
                  onclick={() => { themeOpen = false; onTheme?.(option.value); }}
                >
                  <span class="dropdown-tick" aria-hidden="true">{option.value === theme ? '✓' : ''}</span>
                  <span class="dropdown-what"><span>{option.label}</span><span class="dropdown-sub">{option.hint}</span></span>
                </button>
              {/each}
              {#if onEditTheme}
                <hr />
                <button role="menuitem" class="dropdown-row" onclick={() => { themeOpen = false; onEditTheme?.(); }}>
                  <span class="dropdown-tick menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.6-.7 1.6-1.5 0-.5-.2-.9-.5-1.2-.3-.4-.5-.8-.5-1.3 0-.9.7-1.6 1.6-1.6H16a5 5 0 0 0 5-5c0-4.1-4-7.4-9-7.4zM7.5 12.5a1 1 0 1 0 0-2a1 1 0 0 0 0 2zM10 8.5a1 1 0 1 0 0-2a1 1 0 0 0 0 2zM14.5 8.5a1 1 0 1 0 0-2a1 1 0 0 0 0 2z" /></svg></span>
                  <span class="dropdown-what"><span>{hasCustomTheme ? 'Edit your own theme…' : 'Make your own theme…'}</span><span class="dropdown-sub">Colours and fonts</span></span>
                </button>
              {/if}
            </div>
          {/if}
        </div>
      {/if}
      {#each headerAdditions as addition (addition.id)}
        <addition.component {signedIn} {account} />
      {/each}
      <button
        class="change"
        data-space-picker
        data-tour="spaces"
        title="Open another space"
        aria-haspopup="dialog"
        aria-expanded={!!picker}
        onclick={togglePicker}
      ><span class="wide">Change Space</span><span class="phone">Spaces</span></button>
      {#if signedIn}
        <div class="account" data-account-menu>
          <button
            class="who"
            title={`${account ? `Signed in as ${account}` : 'Your account'}${todo ? `\n${todoSpaces.length ? todoSpaces.map(line => line.text).join('\n') : `${todo} waiting for you`}` : ''}`}
            aria-label={todo ? `Your account, ${todo} waiting for you` : 'Your account'}
            aria-haspopup="menu"
            aria-expanded={accountOpen}
            data-tour="account"
            onclick={() => { picker = null; themeOpen = false; accountOpen = !accountOpen; if (accountOpen) { void loadAccounts(); tourRunner.event('menu-opened account'); } }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM4 20a8 8 0 0 1 16 0" /></svg>
            {#if todo}<span class="count" aria-hidden="true">{todo > 99 ? '99+' : todo}</span>{/if}
          </button>
          {#if accountOpen}
            <div class="account-menu dropdown" role="menu" use:keepInView>
              {#if account}
                <div class="signed"><span class="dropdown-sub">Signed in as</span><strong>{account}</strong></div>
              {/if}
              {#if others && others.length}
                <div class="dropdown-label">Switch account</div>
                {#each others as other (other.account)}
                  <div class="other-account">
                    <button role="menuitem" class="dropdown-row" disabled={!!busy} title={`Use ${other.account}: opens the page it was on last`} onclick={() => void switchTo(other.account)}>
                      <span class="dropdown-tick menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM4 20a8 8 0 0 1 16 0" /></svg></span>
                      <span class="dropdown-what"><span>{busy === other.account ? 'Switching…' : other.account}</span><span class="dropdown-sub">{other.email}</span></span>
                    </button>
                    <button class="signout-one" disabled={!!busy} title={`Sign out of ${other.account} in this browser`} aria-label={`Sign out of ${other.account}`} onclick={() => void signOutOne(other.account)}>Sign out</button>
                  </div>
                {/each}
              {/if}
              {#if accountError}<p class="account-error" role="alert">{accountError}</p>{/if}
              {#if others && others.length + 1 < maxAccounts}
                <a role="menuitem" class="dropdown-row" href="/login/another" title="Sign in to another account too; this one stays signed in" onclick={() => (accountOpen = false)}>
                  <span class="dropdown-tick menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M10 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM2 20a8 8 0 0 1 13-6.2M19 14v6M16 17h6" /></svg></span>
                  <span class="dropdown-what"><span>Add another account</span><span class="dropdown-sub">Stay signed in to both</span></span>
                </a>
              {:else if others}
                <div class="dropdown-row full"><span class="dropdown-tick"></span><span class="dropdown-sub">{maxAccounts} accounts signed in, the most one browser holds. Sign one out to add another.</span></div>
              {/if}
              <hr />
              {#if todo && todoSpaces.length}
                <div class="dropdown-label">Waiting for you</div>
                <div class="waiting-list">
                  {#each todoSpaces as line (line.text)}
                    {#if line.href}
                      <a role="menuitem" class="dropdown-row waiting" href={line.href} title={line.href.endsWith("#failed-runs") ? "Show what failed and why" : "Open this space"} onclick={() => (accountOpen = false)}>
                        <span class="dropdown-tick" aria-hidden="true"><span class="red-dot"></span></span><span class="dropdown-what">{line.text}</span>
                      </a>
                    {:else}
                      <div class="dropdown-row waiting here"><span class="dropdown-tick" aria-hidden="true"><span class="red-dot"></span></span><span class="dropdown-what">{line.text}</span></div>
                    {/if}
                  {/each}
                </div>
                <hr />
              {/if}
              {#if onSubmissions}
                <button role="menuitem" class="dropdown-row" onclick={() => { accountOpen = false; onSubmissions?.(); }}>
                  <span class="dropdown-tick menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 13l2.2-7.1A2 2 0 0 1 8.1 4.5h7.8a2 2 0 0 1 1.9 1.4L20 13M4 13v5a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 18v-5M4 13h4.5l1.5 2.5h4L15.5 13H20" /></svg></span>
                  <span class="dropdown-what"><span>My Submissions</span><span class="dropdown-sub">Forms you sent or started, in all your spaces</span></span>
                </button>
              {/if}
              <a role="menuitem" class="dropdown-row" data-tour="settings" href="#settings/spaces" onclick={() => (accountOpen = false)}>
                <span class="dropdown-tick menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3a1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8a1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg></span><span class="dropdown-what"><span>Settings</span><span class="dropdown-sub">Your spaces, sharing and account</span></span>
              </a>
              {#if brand.help}
                <a role="menuitem" class="dropdown-row" data-tour="help" href={brand.help.href} target={brand.help.href.startsWith('http') ? '_blank' : undefined} rel={brand.help.href.startsWith('http') ? 'noopener' : undefined} onclick={() => (accountOpen = false)}>
                  <span class="dropdown-tick menu-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01" /></svg></span><span class="dropdown-what"><span>{brand.help.label}</span><span class="dropdown-sub">{brand.help.text}</span></span>
                </a>
              {/if}
              <hr />
              {#if others && others.length}
                <button role="menuitem" class="dropdown-row" disabled={!!busy} title={`Sign out of ${account} only; ${others[0].account} takes over`} onclick={() => void signOutOne(account)}>
                  <span class="dropdown-tick"></span><span class="dropdown-what">Sign out of {account}</span>
                </button>
              {/if}
              <button role="menuitem" class="dropdown-row" onclick={() => void signOut()}>
                <span class="dropdown-tick"></span><span class="dropdown-what">{others && others.length ? 'Sign out of all accounts' : 'Sign out'}</span>
              </button>
            </div>
          {/if}
        </div>
      {:else}
        <a class="change" href="/login" title="Sign in to open your own spaces">Sign In</a>
      {/if}
    {/if}
  </div>

  {#if customTitleBar && capabilities.windows}
    <div class="controls">
      <button class="control" title="Minimize" aria-label="Minimize" onclick={() => void appWindow.minimize()}>
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 6h9" /></svg>
      </button>
      <button class="control" title={maximized ? 'Restore' : 'Maximize'} aria-label={maximized ? 'Restore' : 'Maximize'} onclick={() => void appWindow.toggleMaximize()}>
        {#if maximized}
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 3.5V1.5h7v7h-2M1.5 3.5h7v7h-7z" /></svg>
        {:else}
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 1.5h9v9h-9z" /></svg>
        {/if}
      </button>
      <button class="control close" title="Close" aria-label="Close" onclick={() => void appWindow.close()}>
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9" /></svg>
      </button>
    </div>
  {/if}
</header>

<svelte:window onpointerdown={closeAccount} onkeydown={event => { if (event.key === 'Escape' && (accountOpen || themeOpen || exportOpen)) { accountOpen = false; themeOpen = false; exportOpen = false; } }} />

{#if picker}
  <SpacePicker anchor={picker} current={space} onClose={() => (picker = null)} />
{/if}

<style>
  .titlebar {
    flex: none; display: flex; align-items: center; gap: 4px;
    height: 44px; padding: 0 10px; box-sizing: border-box; user-select: none;
    background: var(--side-bar); color: var(--side-fg); border-bottom: 1px solid var(--side-border);
    font: 13px/1.2 Inter, "Segoe UI", system-ui, sans-serif;
  }
  .titlebar.custom { padding-right: 0; }
  .logo { width: 18px; height: 18px; margin: 0 6px 0 4px; }
  .brand { margin: 0 6px 0 6px; color: var(--side-fg); font-weight: 700; font-size: 17px; letter-spacing: -.02em; text-decoration: none; }
  .brand span { color: var(--side-accent); }
  /* An edition's wordmark: an inline SVG drawn at the text wordmark's height. */
  .brand-mark { display: inline-flex; align-items: center; height: 22px; }
  .brand-mark :global(svg) { height: 100%; width: auto; display: block; }
  .nav { display: flex; gap: 2px; margin-left: 8px; }
  .title {
    flex: 1; min-width: 0; height: 100%; display: flex; align-items: center; justify-content: center; gap: 8px;
  }
  .name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dirty { color: var(--side-accent); font-size: 10px; }
  .detail { color: var(--side-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tools { display: flex; gap: 2px; margin-right: 6px; }
  button {
    display: grid; place-items: center; width: 32px; height: 32px; padding: 0;
    color: var(--side-muted); background: none; border: 0; border-radius: 6px; cursor: default;
  }
  button:hover:not(:disabled) { background: var(--side-hover); color: var(--side-fg); }
  button:disabled { opacity: .35; }
  svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .sync {
    display: flex; gap: 7px; width: auto; height: 28px; padding: 0 10px; margin-right: 4px;
    font: inherit; font-size: 12px; white-space: nowrap; border: 1px solid var(--side-border); border-radius: 14px;
  }
  .sync.open { background: var(--side-hover); color: var(--side-fg); }
  /* Green when synced, orange (pulsing) while syncing, yellow when it needs a look, red on errors. */
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #2e9d5b; }
  .sync.busy .dot { background: #f08a24; animation: pulse 1.2s ease-in-out infinite; }
  .sync.warn .dot { background: #d9b100; }
  .sync.error .dot { background: #c0392b; }
  @keyframes pulse { 50% { opacity: .3; } }
  .sync:not(button) { display: flex; align-items: center; box-sizing: border-box; color: var(--side-muted); }
  /* Reading: an outlined pill like Change Space. Editing: filled with the accent colour. */
  .mode {
    display: flex; align-items: center; gap: 6px; width: auto; min-width: 92px; height: 28px; padding: 0 12px; margin: 0 4px;
    font: inherit; font-size: 12px; font-weight: 600; white-space: nowrap; cursor: pointer;
    color: var(--side-fg); border: 1px solid var(--side-border); border-radius: 14px;
  }
  .mode svg { width: 15px; height: 15px; }
  .mode.on { color: #fff; background: var(--side-accent); border-color: var(--side-accent); }
  .mode.on:hover:not(:disabled) { color: #fff; background: var(--side-accent); filter: brightness(1.1); }
  .titlebar button.pressed { background: var(--side-hover); color: var(--side-accent); }
  .changes[aria-pressed="true"] { background: var(--side-hover); color: var(--side-accent); }
  .theme {
    position: relative; display: grid; place-items: center; width: 32px; height: 32px; color: var(--side-muted); border-radius: 6px;
  }
  .theme:hover { background: var(--side-hover); color: var(--side-fg); }
  button.theme { padding: 0; font: inherit; background: none; border: 0; cursor: pointer; }
  .theme[aria-expanded="true"] { background: var(--side-hover); color: var(--side-fg); }
  .theme-wrap { position: relative; }
  .theme-menu { position: absolute; right: 0; top: 38px; z-index: 4000; width: 250px; }
  .export-wrap { position: relative; }
  .export-menu { position: absolute; right: 0; top: 38px; z-index: 4000; width: 250px; }
  .dirty.kept { opacity: .55; }
  .dirty.failed { color: #d93025; }
  .live { font-size: 11px; padding: 0 6px; border-radius: 8px; background: #2f9e44; color: #fff; cursor: help; white-space: nowrap; }
  .newer { font-size: 11px; padding: 0 6px; border-radius: 8px; background: #f2a93b; color: #222; cursor: help; }
  .working-wrap { position: relative; }
  .working { position: relative; }
  .working[aria-expanded="true"] { background: var(--side-hover); color: var(--side-fg); }
  .working .count.warn { background: #d93025; }
  .working:not(.has) .count { display: none; }
  .working.has .count { background: var(--side-accent); }
  .working.has .count.warn { background: #d93025; }
  .working-menu { position: absolute; right: 0; top: 38px; z-index: 4000; width: min(340px, calc(100vw - 16px)); }
  .working-none { padding: 2px 10px 6px; }
  .working-list { max-height: 50vh; overflow: auto; }
  .working-row { display: flex; align-items: center; }
  .working-row > .dropdown-row { flex: 1; min-width: 0; }
  .working-row.current .working-name { font-weight: 600; }
  .working-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .working-discard { flex: none; width: 26px; height: 26px; opacity: .6; }
  .working-discard:hover { opacity: 1; }
  .working-discard svg { width: 12px; height: 12px; }
  .change {
    display: flex; align-items: center; height: 28px; padding: 0 10px; margin-left: 4px;
    color: var(--side-fg); font-size: 12px; text-decoration: none; white-space: nowrap;
    border: 1px solid var(--side-border); border-radius: 14px;
  }
  .change:hover { background: var(--side-hover); }
  button.change { width: auto; font: inherit; font-size: 12px; cursor: pointer; }
  button.change[aria-expanded="true"] { background: var(--side-hover); }
  .account { position: relative; margin-left: 2px; }
  .account-menu { position: absolute; right: 0; top: 38px; z-index: 4000; width: min(300px, calc(100vw - 16px)); }
  .signed { display: flex; flex-direction: column; gap: 2px; padding: 2px 10px 10px; margin-bottom: 4px; border-bottom: 1px solid var(--side-border); }
  .signed strong { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .waiting-list { max-height: 40vh; overflow: auto; }
  .account-menu .waiting { color: #d93025; font-weight: 600; cursor: default; }
  .account-menu a.waiting { cursor: pointer; }
  .red-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #d93025; vertical-align: 1px; }
  .account-menu div.waiting:hover { background: none; }
  /* Several accounts (0.95.0): each other account, with its own Sign out beside it. */
  .other-account { display: flex; align-items: center; gap: 4px; }
  .other-account > .dropdown-row { flex: 1; min-width: 0; }
  .signout-one {
    flex: none; height: 24px; padding: 0 8px; margin-right: 6px; font: inherit; font-size: 11px; cursor: pointer;
    color: var(--side-fg); background: none; border: 1px solid var(--side-border); border-radius: 12px;
  }
  .signout-one:hover:not(:disabled) { background: var(--side-hover); }
  .account-error { margin: 4px 10px; color: #d93025; font-size: 12px; }
  .account-menu .full { cursor: default; white-space: normal; }
  .account-menu .full:hover { background: none; }
  .who { position: relative; }
  .count {
    position: absolute; top: 2px; right: 0; min-width: 16px; height: 16px; padding: 0 4px; box-sizing: border-box;
    border-radius: 8px; background: #d93025; color: #fff; font: 700 10px/16px Inter, "Segoe UI", system-ui, sans-serif;
    text-align: center; pointer-events: none;
  }
  .phone { display: none; }
  /* A phone on the website: the title and the switches that matter, nothing else. */
  @media (max-width: 800px) {
    .web { gap: 2px; padding: 0 6px; }
    .web .brand { margin: 0 4px; font-size: 15px; }
    .web .brand-mark { height: 18px; }
    .web .nav, .web .detail, .web .print, .web .export-wrap, .web .sync { display: none; }
    .web .tools { margin-right: 0; }
    .web .mode { min-width: 0; padding: 0 8px; margin: 0 2px; }
    .web .change { padding: 0 8px; margin-left: 2px; }
    .web .wide { display: none; }
    .web .phone { display: inline; }
  }
  /* Installed as an app on a phone (0.75.0): no browser bar, and iPhones have no Back gesture there,
     so Back and Forward show. */
  @media (max-width: 800px) and (display-mode: standalone) {
    .web .nav { display: flex; margin-left: 0; }
  }
  /* Wrap website tools on small screens rather than squeeze out an edition action. */
  @media (max-width: 600px) {
    .web { height: auto; min-height: 44px; flex-wrap: wrap; padding-block: 5px; }
    .web .title { min-width: 40px; height: 32px; }
    .web .tools { margin-left: auto; flex-wrap: wrap; align-items: center; justify-content: flex-end; max-width: 100%; }
  }
  .controls { display: flex; align-self: stretch; }
  .control { width: 46px; height: 100%; border-radius: 0; color: var(--side-fg); }
  /* Icons in the account menu (0.45.0), in the tick column, muted like the picker's. */
  .menu-icon { display: grid; place-items: center; color: var(--side-muted); font-weight: 400; }
  .menu-icon svg { width: 15px; height: 15px; stroke-width: 1.7; }
  .control svg { width: 11px; height: 11px; stroke-width: 1.1; stroke-linecap: butt; stroke-linejoin: miter; }
  .control.close:hover { background: #c42b1c; color: #fff; }
</style>
