<script lang="ts">
  // Tags (0.86.0, Obsidian release B): every #tag in the folder's notes (and front matter tags:),
  // nested by / like Obsidian's (#area/home under #area), with how many notes carry each. A click
  // searches for the tag (tag:name, which finds nested ones too).
  import Section from './Section.svelte';
  import type { TagCount } from './backend/types';

  interface Props {
    root: string | null;
    load: () => Promise<TagCount[] | null>;
    /** Changes whenever the folder's files change. */
    stamp: unknown;
    onPick: (tag: string) => void;
  }

  let { root, load, stamp, onPick }: Props = $props();

  let tags = $state<TagCount[] | null>(null);
  let failed = $state(false);
  let filter = $state('');
  let open = $state(new Set<string>());
  let asked = 0;

  $effect(() => {
    void stamp;
    const r = root;
    const mine = ++asked;
    if (!r) { tags = null; return; }
    load().then(got => {
      if (mine !== asked) return;
      tags = got;
      failed = got === null;
    }, () => { if (mine === asked) { tags = null; failed = true; } });
  });

  interface Node { name: string; full: string; count: number; total: number; children: Node[] }

  const tree = $derived.by(() => {
    const top: Node = { name: '', full: '', count: 0, total: 0, children: [] };
    const f = filter.trim().toLowerCase().replace(/^#/, '');
    for (const t of tags ?? []) {
      if (f && !t.tag.toLowerCase().includes(f)) continue;
      let node = top;
      const parts = t.tag.split('/');
      parts.forEach((part, i) => {
        const full = parts.slice(0, i + 1).join('/');
        let child = node.children.find(c => c.full.toLowerCase() === full.toLowerCase());
        if (!child) { child = { name: part, full, count: 0, total: 0, children: [] }; node.children.push(child); }
        child.total += t.count;
        if (i === parts.length - 1) child.count += t.count;
        node = child;
      });
    }
    const sort = (nodes: Node[]) => { nodes.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })); nodes.forEach(n => sort(n.children)); };
    sort(top.children);
    return top.children;
  });

  function toggle(full: string) {
    const next = new Set(open);
    if (next.has(full)) next.delete(full); else next.add(full);
    open = next;
  }
</script>

{#snippet branch(nodes: Node[], depth: number)}
  {#each nodes as node (node.full)}
    <div class="row" style:padding-left="{8 + depth * 14}px">
      {#if node.children.length}
        <button class="twisty" aria-label={open.has(node.full) || filter ? 'Fold' : 'Unfold'} aria-expanded={open.has(node.full) || !!filter} onclick={() => toggle(node.full)}>{open.has(node.full) || filter ? '▾' : '▸'}</button>
      {:else}<span class="twisty"></span>{/if}
      <button class="tag" title="Search for #{node.full}" onclick={() => onPick(node.full)}>#{node.name}</button>
      <span class="count">{node.total}</span>
    </div>
    {#if node.children.length && (open.has(node.full) || filter)}{@render branch(node.children, depth + 1)}{/if}
  {/each}
{/snippet}

<Section title="Tags" detail={tags ? `${tags.length}` : ''} tooltip="Tags in this folder's notes">
  {#if !root}
    <p class="empty">Open a folder to see its tags.</p>
  {:else if failed}
    <p class="empty">Tags aren't available here.</p>
  {:else if !tags}
    <p class="empty">Reading tags…</p>
  {:else}
    <div class="filter"><input class="field" bind:value={filter} placeholder="Filter tags" aria-label="Filter tags" /></div>
    <div class="scroll">
      {#if tree.length === 0}<p class="empty">{filter ? 'No tags match.' : 'No #tags in these notes yet.'}</p>{/if}
      {@render branch(tree, 0)}
    </div>
  {/if}
</Section>

<style>
  .filter { flex: none; padding: 8px 10px 4px; }
  .field {
    box-sizing: border-box; width: 100%; padding: 5px 8px; font: inherit; color: var(--side-fg); background: var(--side-input);
    border: 1px solid var(--side-border); border-radius: 5px; outline: none;
  }
  .field:focus { border-color: var(--side-accent); }
  .scroll { flex: 1; overflow: auto; padding: 2px 0 12px; }
  .row { display: flex; align-items: center; gap: 2px; padding-right: 10px; }
  .row:hover { background: var(--side-hover); }
  button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; padding: 3px 0; }
  .twisty { flex: none; width: 14px; color: var(--side-muted); font-size: 10px; text-align: center; }
  .tag { flex: 1; min-width: 0; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--side-accent); }
  .count { flex: none; color: var(--side-muted); font-size: 11px; }
  .empty { margin: 8px 14px; color: var(--side-muted); }
</style>
