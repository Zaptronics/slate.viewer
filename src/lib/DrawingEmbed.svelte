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

  // Full screen (0.101.2): the drawing over the whole window, with a Close button always in the same
  // place (and Escape), then back into the note. The box moves to the page's end while it is big, so
  // no scrolling or clipping box of the note holds it in.
  let box = $state<HTMLDivElement>();
  let expanded = $state(false);
  let home: { parent: Node; next: Node | null } | null = null;

  function setExpanded(on: boolean) {
    if (!box || on === expanded) return;
    if (on) {
      home = { parent: box.parentNode!, next: box.nextSibling };
      document.body.append(box);
      window.addEventListener('keydown', onKey, true);
    } else {
      if (home && home.parent.isConnected) home.parent.insertBefore(box, home.next);
      else box.remove();
      home = null;
      window.removeEventListener('keydown', onKey, true);
    }
    expanded = on;
  }

  function onKey(event: KeyboardEvent) {
    // Escape closes, unless Excalidraw is using it (a menu, a text being typed).
    if (event.key !== 'Escape' || !expanded) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('textarea, input, [role=dialog], .dropdown-menu')) return;
    event.preventDefault();
    event.stopPropagation();
    setExpanded(false);
  }

  onDestroy(() => {
    if (expanded) { window.removeEventListener('keydown', onKey, true); box?.remove(); }
    void flush();
  });
</script>

<div class="drawing-embed" class:expanded bind:this={box} data-theme={theme}>
  {#if problem}
    <p class="drawing-embed-problem">{problem}</p>
  {:else if text !== null}
    <DrawingView {path} {text} {editable} {theme} onChange={changed} {onLink} {loadPicture} {savePicture} embedded={!expanded} />
    <div class="drawing-actions">
      {#if status}<span class="drawing-status" role="status">{status}</span>{/if}
      {#if expanded}
        <button type="button" class="drawing-action" title="Back to the note (Esc)" aria-label="Close full screen" onclick={() => setExpanded(false)}>✕ Close</button>
      {:else}
        <button type="button" class="drawing-action" title="Full screen" aria-label="Show {name} full screen" onclick={() => setExpanded(true)}>⤢</button>
        <button type="button" class="drawing-action" title="Open the drawing's own page (Ctrl+click: new window)" aria-label="Open {name} on its own page"
          onclick={ev => onOpenDrawing(ev.ctrlKey || ev.metaKey)}>↗</button>
      {/if}
    </div>
  {:else}
    <p class="drawing-embed-problem">Loading…</p>
  {/if}
</div>

<style>
  .drawing-embed { position: absolute; inset: 0; }
  .drawing-embed.expanded { position: fixed; inset: 0; z-index: 2000; background: var(--bg, #fff); }
  /* One place for the drawing's own buttons, small or full screen: bottom right, beside Excalidraw's
     help button (its menu stays top left, its zoom bottom left). */
  .drawing-actions { position: absolute; bottom: 16px; right: 64px; z-index: 6; display: flex; gap: 6px; }
  .drawing-action {
    font: inherit; font-size: 14px; line-height: 1; min-width: 36px; height: 36px; padding: 0 10px; cursor: pointer;
    border: 1px solid var(--border, #ded9e7); border-radius: 8px; background: var(--bg, #fff); color: var(--text, #222);
    box-shadow: 0 1px 3px rgba(0, 0, 0, .12);
  }
  .drawing-action:hover { background: var(--panel-hover, #f3f1f6); }
  .drawing-status { align-self: center; font-size: .8em; color: var(--text-muted, #756d7e); background: var(--bg, #fff); padding: 1px 6px; border-radius: 4px; }
  .drawing-embed-problem { margin: 12px; color: var(--text-muted, #756d7e); }
</style>
