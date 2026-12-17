<script lang="ts">
  // A drawing inside a note (0.101.0, Slate 0.42.0 ![[Sketch.excalidraw]]): the drawing file read
  // here, drawn with DrawingView, and saved a moment after each change, like a canvas board in a note.
  import { onDestroy, onMount } from 'svelte';
  import DrawingView from './DrawingView.svelte';

  interface Props {
    /** The drawing's name as the note wrote it, for messages. */
    name: string;
    /** The drawing file's path. */
    path: string;
    editable: boolean;
    theme: string;
    load: () => Promise<string>;
    save: (text: string) => Promise<void>;
    loadPicture?: (name: string) => Promise<string | null>;
    savePicture?: (suggested: string, mime: string, bytes: Uint8Array) => Promise<string | null>;
    onOpenDrawing: (newWindow: boolean) => void;
    onLink: (link: string, newWindow: boolean) => void;
  }
  let { name, path, editable, theme, load, save, loadPicture, savePicture, onOpenDrawing, onLink }: Props = $props();

  let text = $state<string | null>(null);
  let problem = $state('');
  let status = $state('');
  let pending: string | null = null;
  let saving: Promise<void> | null = null;

  onMount(() => {
    load().then(t => { text = t; }, error => { problem = error?.message || `Can't show ${name}.`; });
  });

  function changed(next: string) {
    text = next;
    pending = next;
    status = 'Saving…';
    void flush();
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

  onDestroy(() => { void flush(); });
</script>

<div class="drawing-embed">
  {#if problem}
    <p class="drawing-embed-problem">{problem}</p>
  {:else if text !== null}
    <DrawingView {path} {text} {editable} {theme} onChange={changed} {onLink} {loadPicture} {savePicture} embedded />
    <button type="button" class="drawing-open" title="Open the drawing full size (Ctrl+click: new window)" aria-label="Open {name} full size"
      onclick={ev => onOpenDrawing(ev.ctrlKey || ev.metaKey)}>↗</button>
    {#if status}<span class="drawing-status" role="status">{status}</span>{/if}
  {:else}
    <p class="drawing-embed-problem">Loading…</p>
  {/if}
</div>

<style>
  .drawing-embed { position: absolute; inset: 0; }
  .drawing-open {
    position: absolute; right: 8px; bottom: 8px; z-index: 6; font: inherit; padding: 2px 8px; cursor: pointer;
    border: 1px solid var(--border, #ded9e7); border-radius: 6px; background: var(--bg, #fff); color: var(--text, #222);
  }
  .drawing-status { position: absolute; left: 8px; bottom: 8px; z-index: 6; font-size: .8em; color: var(--text-muted, #756d7e); background: var(--bg, #fff); padding: 1px 6px; border-radius: 4px; }
  .drawing-embed-problem { margin: 12px; color: var(--text-muted, #756d7e); }
</style>
