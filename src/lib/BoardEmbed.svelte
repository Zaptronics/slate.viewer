<script lang="ts">
  // A board drawn inside a note (0.98.0, Slate 0.39.0 ![[Board.canvas]]): the companion .canvas
  // read here, drawn with the canvas board, and saved a moment after each change. Slate mounts it
  // into the embed's box (wikiHost.canvas) and takes it away when the embed leaves the page.
  import { onDestroy, onMount } from 'svelte';
  import CanvasView from './CanvasView.svelte';

  interface Props {
    /** The board's name as the note wrote it, for messages. */
    name: string;
    editable: boolean;
    theme: string;
    files: string[];
    load: () => Promise<string>;
    save: (text: string) => Promise<void>;
    readNote: (file: string) => Promise<string | null>;
    fileUrl: (file: string) => string;
    render?: (element: HTMLElement, markdown: string) => Promise<unknown>;
    onOpenBoard: (newWindow: boolean) => void;
    onOpen: (file: string, newWindow: boolean) => void;
    onWikiLink: (name: string, newWindow: boolean) => void;
    onLink: (url: string) => void;
  }
  let { name, editable, theme, files, load, save, readNote, fileUrl, render, onOpenBoard, onOpen, onWikiLink, onLink }: Props = $props();

  let text = $state<string | null>(null);
  let problem = $state('');
  let status = $state('');
  let pending: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving: Promise<void> | null = null;

  onMount(() => {
    load().then(t => { text = t; }, error => { problem = error?.message || `Can't show ${name}.`; });
  });

  function changed(next: string) {
    text = next;
    pending = next;
    status = 'Saving…';
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), 600);
  }

  async function flush() {
    if (pending === null) return;
    if (saving) { await saving; return flush(); }
    const out = pending;
    pending = null;
    saving = save(out).then(() => { if (pending === null) status = ''; }, error => {
      status = error?.name === 'SaveConflict' ? `${name} changed somewhere else: open it full size to see the latest.` : (error?.message || `Couldn't save ${name}.`);
    }).finally(() => { saving = null; });
    await saving;
  }

  onDestroy(() => { clearTimeout(timer); void flush(); });
</script>

<div class="board-embed">
  {#if problem}
    <p class="board-problem">{problem}</p>
  {:else if text !== null}
    <CanvasView {text} {editable} {theme} {files} {readNote} {fileUrl} {render} onChange={changed} {onOpen} {onWikiLink} {onLink} embedded />
    <button type="button" class="board-open" title="Open the board full size (Ctrl+click: new window)" aria-label="Open {name} full size"
      onclick={ev => onOpenBoard(ev.ctrlKey || ev.metaKey)}>↗</button>
    {#if status}<span class="board-status" role="status">{status}</span>{/if}
  {:else}
    <p class="board-problem">Loading…</p>
  {/if}
</div>

<style>
  .board-embed { position: absolute; inset: 0; }
  .board-embed :global(.canvas-board) { z-index: 1; }
  .board-open {
    position: absolute; right: 8px; top: 8px; z-index: 6; font: inherit; padding: 2px 8px; cursor: pointer;
    border: 1px solid var(--border, #ded9e7); border-radius: 6px; background: var(--bg, #fff); color: var(--text, #222);
  }
  .board-status { position: absolute; left: 8px; bottom: 8px; z-index: 6; font-size: .8em; color: var(--text-muted, #756d7e); background: var(--bg, #fff); padding: 1px 6px; border-radius: 4px; }
  .board-problem { margin: 12px; color: var(--text-muted, #756d7e); }
</style>
