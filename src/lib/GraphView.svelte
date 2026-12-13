<script lang="ts">
  // Graph View (0.98.0, Obsidian release H; Ctrl+G): the whole folder's notes and links, over the
  // page. Search lights matching notes; filters keep one folder or one #tag, and show or hide
  // pictures and other files, notes not made yet, and notes with no links. Escape closes it.
  import { onMount } from 'svelte';
  import GraphCanvas from './GraphCanvas.svelte';
  import { filterGraph, nodeLabel, type GraphInfo } from './graph';

  interface Props {
    /** Asks for the graph inside a folder ("" = everything). */
    load: (prefix: string) => Promise<GraphInfo | null>;
    /** Folders to offer, relative ("" first). */
    folders: string[];
    /** The open note, ringed. */
    current: string | null;
    onOpen: (relative: string, newWindow: boolean) => void;
    onCreate: (name: string) => void;
    onClose: () => void;
  }
  let { load, folders, current, onOpen, onCreate, onClose }: Props = $props();

  let all = $state<GraphInfo | null>(null);
  let failed = $state(false);
  let folder = $state('');
  let tag = $state('');
  let query = $state('');
  let attachments = $state(false);
  let missing = $state(false);
  let orphans = $state(true);
  let canvasView = $state<GraphCanvas>();
  let asked = 0;

  $effect(() => {
    const f = folder;
    const mine = ++asked;
    load(f).then(got => {
      if (mine !== asked) return;
      all = got;
      failed = got === null;
    }, () => { if (mine === asked) { all = null; failed = true; } });
  });

  const shown = $derived(all ? filterGraph(all, { tag, attachments, missing, orphans }) : null);
  const tags = $derived([...new Set((all?.nodes ?? []).flatMap(n => n.tags ?? []).map(t => t.toLowerCase()))].sort());

  /** Enter in the search box opens the best lit note: a name starting with the words, else holding them. */
  function openFound() {
    const q = query.trim().toLowerCase();
    if (!q || !shown) return;
    const found = shown.nodes.filter(n => n.path && nodeLabel(n).toLowerCase().includes(q));
    const best = found.find(n => nodeLabel(n).toLowerCase().startsWith(q)) ?? found[0];
    if (best?.path) { onOpen(best.path, false); onClose(); }
  }

  function key(ev: KeyboardEvent) {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); onClose(); }
  }
  onMount(() => {
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  });
</script>

<div class="backdrop" role="presentation">
  <div class="sheet" role="dialog" aria-modal="true" aria-label="Graph View">
    <div class="bar">
      <h2>Graph</h2>
      <input class="field search" type="search" placeholder="Light up notes…" aria-label="Light up notes" title="Enter opens the first one" bind:value={query}
        onkeydown={ev => { if (ev.key === 'Enter') { ev.preventDefault(); openFound(); } }} />
      <select class="field" aria-label="Folder" bind:value={folder}>
        {#each folders as f (f)}<option value={f}>{f ? f.replace(/\/$/, '') : 'Every folder'}</option>{/each}
      </select>
      <select class="field" aria-label="Tag" bind:value={tag}>
        <option value="">Every tag</option>
        {#each tags as t (t)}<option value={t}>#{t}</option>{/each}
      </select>
      <label><input type="checkbox" bind:checked={attachments} /> Files</label>
      <label><input type="checkbox" bind:checked={missing} /> Not made yet</label>
      <label><input type="checkbox" bind:checked={orphans} /> No links</label>
      <span class="grow"></span>
      <button title="Zoom out" aria-label="Zoom out" onclick={() => canvasView?.zoomBy(1 / 1.3)}>−</button>
      <button title="Zoom in" aria-label="Zoom in" onclick={() => canvasView?.zoomBy(1.3)}>+</button>
      <button title="Show everything" aria-label="Show everything" onclick={() => canvasView?.fit()}>⤢</button>
      <button class="close" title="Close (Escape)" aria-label="Close" onclick={onClose}>✕</button>
    </div>
    <div class="body">
      {#if failed}
        <p class="empty">The graph isn't available here.</p>
      {:else if !shown}
        <p class="empty">Reading links…</p>
      {:else if shown.nodes.length === 0}
        <p class="empty">No notes to show. Try ticking No links, or another folder or tag.</p>
      {:else}
        <GraphCanvas bind:this={canvasView} graph={shown} {current} highlight={query}
          onOpen={(p, w) => { onOpen(p, w); if (!w) onClose(); }}
          onCreate={name => { onCreate(name); onClose(); }} />
        <p class="count">{shown.nodes.length} notes and files, {shown.edges.length} links{all?.truncated ? ' (the most linked 5,000 only)' : ''}</p>
      {/if}
    </div>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 3100; display: grid; place-items: center; background: rgb(0 0 0 / .28); }
  .sheet {
    box-sizing: border-box; display: flex; flex-direction: column; width: calc(100vw - 48px); height: calc(100vh - 48px);
    background: var(--side-bg); color: var(--side-fg); border: 1px solid var(--side-border); border-radius: 10px;
    box-shadow: 0 16px 50px rgb(0 0 0 / .3); font: 13px/1.45 Inter, "Segoe UI", system-ui, sans-serif; overflow: hidden;
  }
  .bar { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 10px; border-bottom: 1px solid var(--side-border); }
  h2 { margin: 0 6px 0 4px; font-size: 14px; }
  .field { padding: 4px 8px; font: inherit; color: var(--side-fg); background: var(--side-input); border: 1px solid var(--side-border); border-radius: 5px; }
  .search { width: 180px; }
  label { display: flex; align-items: center; gap: 4px; color: var(--side-muted); white-space: nowrap; }
  .grow { flex: 1; }
  button { font: inherit; font-size: 15px; color: var(--side-muted); background: none; border: 0; cursor: pointer; padding: 2px 8px; border-radius: 4px; }
  button:hover { background: var(--side-hover); color: var(--side-fg); }
  .body { position: relative; flex: 1; min-height: 0; }
  .empty { margin: 16px; color: var(--side-muted); }
  .count { position: absolute; right: 10px; bottom: 6px; margin: 0; font-size: 11px; color: var(--side-muted); pointer-events: none; }
  @media (max-width: 700px) { .sheet { width: 100vw; height: 100vh; border-radius: 0; } }
</style>
