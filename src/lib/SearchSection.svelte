<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { basename } from './paths';
  import Section from './Section.svelte';
  import { displayName, isNewWindowClick, type OpenOptions, type SearchMatch } from './types';
  import { searchModePref, setSearchModePref, type SearchMode } from './prefs';

  interface Props {
    root: string | null;
    query: string;
    /** `inPrivate`: the result is in the Private space, not the open space (0.55.0). */
    onOpen: (relative: string, options: OpenOptions, inPrivate: boolean) => void;
    onSearch: (query: string, rank: boolean) => Promise<{ matches: SearchMatch[]; truncated: boolean }>;
    /** Pins the search in the box to the Pins tool (0.94.0). */
    /** Pin or unpin this search; `exact`: the Exact switch is on (0.97.1). */
    onPin?: (query: string, exact: boolean) => void;
    isPinned?: (query: string, exact: boolean) => boolean;
  }

  let { root, query = $bindable(), onOpen, onSearch, onPin, isPinned }: Props = $props();

  let results = $state<SearchMatch[]>([]);
  let resultsTruncated = $state(false);
  let searching = $state(false);
  let searchedFor = $state('');
  let searchInput = $state<HTMLInputElement>();
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  // Best matches by word, or every line with the exact text; remembered on this machine.
  let mode = $state<SearchMode>(searchModePref());
  let searchedMode = $state<SearchMode>('best');

  function setMode(next: SearchMode) {
    if (next === mode) return;
    mode = next;
    setSearchModePref(next);
    clearTimeout(searchTimer);
    void runSearch();
  }

  export async function focus() {
    await tick();
    searchInput?.focus();
    searchInput?.select();
  }

  /** Puts `text` in the box and searches for it straight away (Find in Folder from the document):
   *  the exact text, since it was picked from a note. */
  export async function searchFor(text: string) {
    query = text;
    mode = 'exact';
    clearTimeout(searchTimer);
    await tick();
    await runSearch();
  }

  /** Best matches for `text` straight away: a #tag clicked in a note searches `tag:name` (0.86.0). */
  export async function searchBest(text: string) {
    query = text;
    if (mode !== 'best') { mode = 'best'; setSearchModePref('best'); }
    clearTimeout(searchTimer);
    await tick();
    await runSearch();
  }

  function scheduleSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 250);
  }

  async function runSearch() {
    const q = query.trim();
    if (!q || !root) { results = []; searchedFor = ''; return; }
    const asked = mode;
    searching = true;
    try {
      const found = await onSearch(q, asked === 'best');
      if (q !== query.trim() || asked !== mode) return; // a newer search is on its way
      results = found.matches;
      resultsTruncated = found.truncated;
      searchedFor = q;
      searchedMode = asked;
    } finally {
      searching = false;
    }
  }

  // Search again when the folder changes, or when the section comes back with a query in it.
  $effect(() => {
    void root;
    untrack(() => void runSearch());
  });
  onMount(() => () => clearTimeout(searchTimer));

  // Results grouped by file, in the order they were found.
  const grouped = $derived.by(() => {
    const groups: { key: string; path: string; inPrivate: boolean; matches: SearchMatch[] }[] = [];
    for (const match of results) {
      const last = groups.at(-1);
      const inPrivate = !!match.inPrivate;
      if (last?.path === match.path && last.inPrivate === inPrivate) last.matches.push(match);
      else groups.push({ key: `${inPrivate ? 'p' : 'o'}:${match.path}`, path: match.path, inPrivate, matches: [match] });
    }
    return groups;
  });

  /** The line in pieces, `hit` marking the text (exact) or the start of each word matching one
   *  of the query's words (best matches). */
  function highlight(text: string, q: string, best: boolean): { text: string; hit: boolean }[] {
    if (!best) {
      const i = text.toLowerCase().indexOf(q.toLowerCase());
      if (i < 0) return [{ text, hit: false }];
      return [{ text: text.slice(0, i), hit: false }, { text: text.slice(i, i + q.length), hit: true }, { text: text.slice(i + q.length), hit: false }];
    }
    // path:, file: and tag: narrow the notes (Metatrash 0.129.0); only the other words are marked.
    const words = withoutOperators(q).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    const parts: { text: string; hit: boolean }[] = [];
    let last = 0;
    for (const m of text.matchAll(/[\p{L}\p{N}]+/gu)) {
      const low = m[0].toLowerCase();
      const w = words.filter(w => low.startsWith(w)).sort((a, b) => b.length - a.length)[0];
      if (!w) continue;
      const start = m.index!;
      // Mark as many letters as the word has (lower-casing keeps the length for most text).
      const end = start + Math.min(m[0].length, w.length);
      parts.push({ text: text.slice(last, start), hit: false }, { text: text.slice(start, end), hit: true });
      last = end;
    }
    parts.push({ text: text.slice(last), hit: false });
    return parts;
  }

  function withoutOperators(q: string): string {
    return q.replace(/(^|\s)(path|file|tag):("[^"]*"|\S+)/gi, ' ');
  }

  // The term an opened note highlights: the exact text, or the first word for best matches (a
  // quoted phrase whole; a search of only operators highlights nothing).
  const findTerm = $derived.by(() => {
    if (searchedMode !== 'best') return searchedFor;
    const rest = withoutOperators(searchedFor);
    const phrase = /"([^"]+)"/.exec(rest)?.[1];
    return phrase ?? rest.match(/[\p{L}\p{N}]+/u)?.[0] ?? '';
  });
</script>

<Section title="Search">
  {#if !root}
    <p class="empty">Open a folder to search its notes.</p>
  {:else}
    <div class="search">
      <input
        class="field"
        bind:this={searchInput}
        bind:value={query}
        placeholder={mode === 'best' ? 'Words, "a phrase", tag:, path:, file:' : 'Search notes for exact text'}
        oninput={scheduleSearch}
        onkeydown={event => { if (event.key === 'Enter') { clearTimeout(searchTimer); void runSearch(); } }}
      />
      <button
        class="mode"
        role="switch"
        aria-checked={mode === 'exact'}
        class:on={mode === 'exact'}
        title={mode === 'exact' ? 'Exact text is on: every line holding the exact text. Click for best matches by words.' : 'Best matches by words, in any order, best first. "Quotes" keep words together; tag:name, path:folder and file:name narrow the notes. Click to search for the exact text.'}
        onclick={() => setMode(mode === 'exact' ? 'best' : 'exact')}
      ><span class="track"><span class="knob"></span></span>Exact</button>
      <!-- Pins the search typed here (0.94.0); beside the box since 0.96.0 (the title bar is for the tool's own actions). -->
      {#if onPin}
        {@const on = !!query.trim() && (isPinned?.(query, mode === 'exact') ?? false)}
        <button class="pin" class:on title={on ? 'Unpin this search' : 'Pin this search (Pins)'} aria-label={on ? 'Unpin this search' : 'Pin this search'} aria-pressed={on} disabled={!query.trim()} onclick={() => onPin(query.trim(), mode === 'exact')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-1 5 3 3v2H7v-2l3-3zM12 14v6" /></svg>
        </button>
      {/if}
    </div>
    <div class="scroll">
      {#if searching && results.length === 0}
        <p class="empty">Searching…</p>
      {:else if searchedFor && results.length === 0}
        <p class="empty">No matches for “{searchedFor}”.</p>
      {/if}
      {#each grouped as group (group.key)}
        <button class="row result-file" title={group.inPrivate ? `${group.path} (Private space)` : group.path} onclick={event => onOpen(group.path, { newWindow: isNewWindowClick(event), find: findTerm, line: group.matches.find(m => m.line > 0)?.line }, group.inPrivate)}>
          <!-- A padlock: in the Private space. No mark: in the open space (Dave, 0.55.0). -->
          {#if group.inPrivate}<svg class="lock" viewBox="0 0 24 24" aria-label="Private space"><path d="M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13zM12 14.5v2" /></svg>{/if}{displayName(basename(group.path))}<span class="where">{group.path}</span>
        </button>
        {#each group.matches.filter(m => m.line > 0) as match (match.line)}
          {@const parts = highlight(match.text, searchedFor, searchedMode === 'best')}
          <button class="row result-line" onclick={event => onOpen(group.path, { newWindow: isNewWindowClick(event), find: findTerm, line: match.line }, group.inPrivate)}>
            <span class="line">{match.line}</span>{#each parts as part, i (i)}{#if part.hit}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}
          </button>
        {/each}
      {/each}
      {#if resultsTruncated}
        <p class="empty">{searchedMode === 'best' ? `Showing the best ${grouped.length} notes.` : `Showing the first ${results.length} matches.`}</p>
      {/if}
    </div>
  {/if}
</Section>

<style>
  .scroll { flex: 1; overflow: auto; padding: 2px 0 12px; }
  .search { flex: none; display: flex; gap: 6px; align-items: center; padding: 8px 10px 4px; }
  button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
  .field {
    box-sizing: border-box; flex: 1; min-width: 0; padding: 5px 8px;
    font: inherit; color: var(--side-fg); background: var(--side-input);
    border: 1px solid var(--side-border); border-radius: 5px; outline: none;
  }
  .field:focus { border-color: var(--side-accent); }
  .mode { flex: none; display: flex; align-items: center; gap: 5px; padding: 2px 2px; font-size: 11px; color: var(--side-muted); }
  .mode:hover, .mode.on { color: var(--side-fg); }
  .track { position: relative; width: 22px; height: 12px; border-radius: 6px; background: var(--side-border); transition: background .15s; }
  .knob { position: absolute; top: 2px; left: 2px; width: 8px; height: 8px; border-radius: 50%; background: var(--side-input); transition: left .15s; }
  .mode.on .track { background: var(--side-accent); }
  .mode.on .knob { left: 12px; }
  .mode:focus-visible { outline: 1px solid var(--side-accent); border-radius: 4px; }
  .pin { flex: none; display: flex; padding: 3px; border-radius: 4px; color: var(--side-muted); }
  .pin svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
  .pin:hover:not(:disabled), .pin.on { color: var(--side-fg); background: var(--side-hover); }
  .pin.on svg { fill: currentColor; }
  .pin:disabled { opacity: .4; cursor: default; }
  .pin:focus-visible { outline: 1px solid var(--side-accent); }
  .row {
    display: block; width: 100%; text-align: left; padding: 3px 10px;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .row:hover { background: var(--side-hover); }
  .result-file { margin-top: 6px; font-weight: 600; }
  .lock { width: 13px; height: 13px; margin-right: 4px; vertical-align: -2px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; color: var(--side-muted); }
  .where { display: block; font-weight: 400; font-size: 11px; color: var(--side-muted); overflow: hidden; text-overflow: ellipsis; }
  .result-line { padding-left: 18px; color: var(--side-muted); font-size: 12px; }
  .line { display: inline-block; min-width: 26px; color: var(--side-muted); opacity: .7; }
  mark { background: var(--side-mark); color: var(--side-fg); border-radius: 2px; }
  .empty { margin: 8px 14px; color: var(--side-muted); }
</style>
