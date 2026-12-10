<script lang="ts">
  // Go to File (Ctrl+T; Ctrl+O on the website), from 0.86.0 the file finder (Obsidian release B): file names first (fuzzy,
  // nearest the open note first; aliases too), then notes whose text holds what was typed, with the
  // line. The names show at once from the folder's list; the finder's answer (Metatrash 0.129.0 on
  // the website, the folder on the desktop) replaces them a moment later. Enter on "Create" (or with
  // nothing found) makes the note.
  import { onMount } from 'svelte';
  import { basename, dirname } from './paths';
  import { fuzzyFilter } from './fuzzy';
  import { displayName } from './types';
  import type { FindResult } from './backend/types';

  interface Props {
    files: string[];
    /** The finder; null answers (an older server) keep the names from `files`. */
    find?: ((query: string) => Promise<FindResult | null>) | null;
    onPick: (relative: string, newWindow: boolean, line?: number) => void;
    /** Makes a note named as typed; absent (a read-only space) hides the Create row. */
    onCreate?: ((name: string, newWindow: boolean) => void) | null;
    onClose: () => void;
  }

  let { files, find = null, onPick, onCreate = null, onClose }: Props = $props();

  interface Row { key: string; path: string; kind: 'name' | 'alias' | 'text' | 'create'; alias?: string; line?: number; text?: string }

  let query = $state('');
  let selected = $state(0);
  let input: HTMLInputElement;
  let found = $state<{ query: string; result: FindResult } | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let asked = 0;

  const typed = $derived(query.trim());
  const rows = $derived.by((): Row[] => {
    const out: Row[] = [];
    if (found && found.query === typed && typed) {
      for (const f of found.result.names) out.push({ key: `n:${f.path}`, path: f.path, kind: f.kind === 'alias' ? 'alias' : 'name', alias: f.alias });
      for (const f of found.result.text) out.push({ key: `t:${f.path}`, path: f.path, kind: 'text', line: f.line, text: f.text });
    } else {
      for (const hit of fuzzyFilter(files, query)) out.push({ key: `n:${hit.item}`, path: hit.item, kind: 'name' });
    }
    if (typed && onCreate) {
      const exact = out.some(r => r.kind !== 'text' && displayName(basename(r.path)).toLowerCase() === typed.toLowerCase());
      if (!exact) out.push({ key: 'create', path: typed, kind: 'create' });
    }
    return out;
  });
  const firstText = $derived(rows.findIndex(r => r.kind === 'text'));

  $effect(() => {
    void typed;
    selected = 0;
    clearTimeout(timer);
    if (!typed || !find) return;
    const q = typed;
    const mine = ++asked;
    timer = setTimeout(async () => {
      try {
        const result = await find!(q);
        if (mine === asked && result) found = { query: q, result };
      } catch {
        // The names from the list stay.
      }
    }, 120);
  });
  onMount(() => () => clearTimeout(timer));

  function choose(row: Row | undefined, newWindow: boolean) {
    if (!row) {
      if (typed && onCreate) onCreate(typed, newWindow);
      return;
    }
    if (row.kind === 'create') onCreate?.(row.path, newWindow);
    else onPick(row.path, newWindow, row.kind === 'text' ? row.line : undefined);
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); }
    else if (event.key === 'ArrowDown') { event.preventDefault(); selected = Math.min(selected + 1, rows.length - 1); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); selected = Math.max(selected - 1, 0); }
    else if (event.key === 'Enter') {
      event.preventDefault();
      choose(rows[selected], event.ctrlKey || event.shiftKey);
    }
  }

  onMount(() => input.focus());
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" onclick={onClose}>
  <div class="panel" role="dialog" tabindex="-1" aria-label="Go to file" onclick={event => event.stopPropagation()}>
    <input bind:this={input} bind:value={query} placeholder="Go to file, or type what a note says…" onkeydown={onKeydown} aria-label="Find a file" />
    <ul role="listbox" aria-label="Files found">
      {#each rows as row, i (row.key)}
        {#if i === firstText}<li class="group" role="presentation">In the text</li>{/if}
        <li role="option" aria-selected={i === selected}>
          <button class:selected={i === selected} class:create={row.kind === 'create'} data-kind={row.kind} onmousemove={() => (selected = i)} onclick={event => choose(row, event.ctrlKey || event.shiftKey)}>
            {#if row.kind === 'create'}
              <strong>Create “{row.path}”</strong><span>new note</span>
            {:else}
              <b>{displayName(basename(row.path))}</b>
              {#if row.kind === 'alias'}<em>{row.alias}</em>{/if}
              {#if row.kind === 'text' && row.text}<em class="line">{row.text}</em>{/if}
              {#if row.path.includes('/')}<span>{dirname(row.path)}</span>{/if}
            {/if}
          </button>
        </li>
      {:else}
        <li class="none">No matching files</li>
      {/each}
    </ul>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 2000; background: rgb(0 0 0 / .18); }
  .panel {
    width: min(620px, calc(100% - 32px)); margin: 70px auto 0; overflow: hidden;
    background: var(--side-input); color: var(--side-fg);
    border: 1px solid var(--side-border); border-radius: 8px; box-shadow: 0 12px 40px rgb(0 0 0 / .25);
    font: 13px/1.35 Inter, "Segoe UI", system-ui, sans-serif;
  }
  input {
    box-sizing: border-box; width: 100%; padding: 10px 12px; font: inherit; font-size: 14px;
    color: inherit; background: transparent; border: 0; border-bottom: 1px solid var(--side-border); outline: none;
  }
  ul { list-style: none; margin: 0; padding: 4px; max-height: 55vh; overflow: auto; }
  button {
    display: flex; gap: 10px; align-items: baseline; width: 100%; padding: 6px 8px; text-align: left; min-width: 0;
    font: inherit; color: inherit; background: none; border: 0; border-radius: 4px; cursor: pointer;
  }
  button.selected { background: var(--side-accent-soft); }
  b { font-weight: 500; white-space: nowrap; }
  em { font-style: normal; color: var(--side-fg); opacity: .8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  em.line { flex: 1; min-width: 0; color: var(--side-muted); opacity: 1; }
  span { color: var(--side-muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-left: auto; flex: none; max-width: 40%; }
  .create strong { font-weight: 500; }
  .group { padding: 8px 8px 2px; color: var(--side-muted); font-size: 11px; text-transform: uppercase; letter-spacing: .04em; }
  .none { padding: 8px; color: var(--side-muted); }
</style>
