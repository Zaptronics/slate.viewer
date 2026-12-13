<script lang="ts">
  // Graph (0.98.0, Obsidian release H): the side tool with the graph around the open note (its
  // links, both ways, one or two steps out). "Open Graph View" (Ctrl+G) shows the whole folder.
  import Section from './Section.svelte';
  import GraphCanvas from './GraphCanvas.svelte';
  import { filterGraph, localGraph, type GraphInfo } from './graph';

  interface Props {
    root: string | null;
    /** The open note relative to the folder, or null. */
    current: string | null;
    load: () => Promise<GraphInfo | null>;
    /** Changes whenever the folder's files change. */
    stamp: unknown;
    onOpen: (relative: string, newWindow: boolean) => void;
    onCreate: (name: string) => void;
    onOpenView: () => void;
  }
  let { root, current, load, stamp, onOpen, onCreate, onOpenView }: Props = $props();

  let all = $state<GraphInfo | null>(null);
  let failed = $state(false);
  let depth = $state(1);
  let asked = 0;

  $effect(() => {
    void stamp;
    const r = root;
    const mine = ++asked;
    if (!r) { all = null; return; }
    load().then(got => {
      if (mine !== asked) return;
      all = got;
      failed = got === null;
    }, () => { if (mine === asked) { all = null; failed = true; } });
  });

  const shown = $derived(all && current ? localGraph(filterGraph(all, { attachments: true, missing: true, orphans: true }), current, depth) : null);
</script>

<Section title="Graph" detail={shown ? `${shown.nodes.length}` : ''} tooltip="Notes linked to and from the open note">
  {#snippet actions()}
    <button title="Two steps out" aria-label="Two steps out" aria-pressed={depth === 2} class:on={depth === 2} onclick={() => (depth = depth === 2 ? 1 : 2)}>2</button>
    <button title="Open Graph View (Ctrl+G)" aria-label="Open Graph View" onclick={onOpenView}>⤢</button>
  {/snippet}
  {#if !root}
    <p class="empty">Open a folder to see its graph.</p>
  {:else if failed}
    <p class="empty">The graph isn't available here.</p>
  {:else if !all}
    <p class="empty">Reading links…</p>
  {:else if !current}
    <p class="empty">Open a note to see its graph, or <button class="link" onclick={onOpenView}>open the whole graph</button>.</p>
  {:else if !shown || shown.nodes.length === 0}
    <p class="empty">This note has no links yet.</p>
  {:else}
    <div class="canvas"><GraphCanvas graph={shown} {current} labelZoom={0} spacing={50} {onOpen} {onCreate} /></div>
  {/if}
</Section>

<style>
  .canvas { flex: 1; min-height: 0; height: 100%; }
  .empty { margin: 8px 14px; color: var(--side-muted); }
  button { font: inherit; color: var(--side-muted); background: none; border: 0; cursor: pointer; padding: 2px 6px; border-radius: 4px; }
  button:hover { background: var(--side-hover); color: var(--side-fg); }
  button.on { color: var(--side-accent); }
  button.link { padding: 0; color: var(--side-accent); text-decoration: underline; }
</style>
