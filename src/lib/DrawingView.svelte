<script lang="ts">
  // An Excalidraw drawing (0.101.0, roadmap phase 3): a .excalidraw or .excalidraw.md file drawn
  // with the Excalidraw editor over the document area (like a canvas board), or inside a note
  // (![[Sketch.excalidraw]], DrawingEmbed). Preview shows it; Edit draws; every real change becomes
  // the file's text, saved like any other edit. Source (Ctrl+3) shows the text. The editor is big:
  // it loads (excalidrawHost.ts) only when a drawing is shown.
  import { onDestroy, onMount, untrack } from 'svelte';
  import {
    DrawingError, dataUrlBytes, embeddedLinkName, parseDrawing, pictureExtension, pictureMime, writeDrawing,
    type DrawingNote, type DrawingScene,
  } from './excalidraw';
  import type { DrawingHandle } from './excalidrawHost';
  // Before the editor's chunk loads: Excalidraw reads where its fonts are as it starts.
  import './excalidrawAssets';

  interface Props {
    /** The file's path (its name decides the format). */
    path: string;
    text: string;
    editable: boolean;
    theme: string;
    onChange: (text: string) => void;
    /** An element's link: [[note]] or an address. */
    onLink: (link: string, newWindow: boolean) => void;
    /** A picture a .excalidraw.md links ([[Pasted image.png]]) as a data: address, or null. */
    loadPicture?: (name: string) => Promise<string | null>;
    /** Saves a picture pasted into a .excalidraw.md beside it; gives the name to link, or null to keep it inside. */
    savePicture?: (suggested: string, mime: string, bytes: Uint8Array) => Promise<string | null>;
    embedded?: boolean;
  }
  let { path, text, editable, theme, onChange, onLink, loadPicture, savePicture, embedded = false }: Props = $props();

  let host = $state<HTMLDivElement>();
  let problem = $state('');
  let loading = $state(true);
  let handle: DrawingHandle | null = null;
  let note: DrawingNote | null = null;
  let lastText = '';
  /** Pictures already saved beside a .excalidraw.md: file id to link name. */
  const linked = new Map<string, string>();
  let destroyed = false;

  const mode = (t: string): 'light' | 'dark' => (t === 'dark' ? 'dark' : 'light');

  function read(t: string): DrawingScene | null {
    try {
      const parsed = parseDrawing(t, path);
      note = parsed.note;
      problem = '';
      return parsed.scene;
    } catch (error) {
      problem = error instanceof DrawingError ? error.message : String(error);
      return null;
    }
  }

  /** Pictures a .excalidraw.md links, read as data: addresses for Excalidraw. */
  async function linkedPictures(): Promise<Record<string, Record<string, unknown>>> {
    const out: Record<string, Record<string, unknown>> = {};
    if (!note || !loadPicture) return out;
    for (const [id, link] of note.embedded) {
      const name = embeddedLinkName(link);
      if (!name) continue;
      const mime = pictureMime(name);
      if (!mime) continue;
      const dataURL = await loadPicture(name).catch(() => null);
      if (dataURL) out[id] = { id, mimeType: mime, dataURL, created: Date.now() };
    }
    return out;
  }

  async function changed(scene: DrawingScene) {
    if (note && savePicture) {
      // New pictures in a .excalidraw.md go beside it as files, linked like Obsidian's.
      for (const [id, file] of Object.entries(scene.files)) {
        if (note.embedded.has(id) || linked.has(id) || typeof file.dataURL !== 'string') continue;
        const data = dataUrlBytes(file.dataURL);
        const ext = data ? pictureExtension(data.mime) : '';
        if (!data || !ext) continue;
        const name = await savePicture(`Pasted image ${id.slice(0, 8)}.${ext}`, data.mime, data.bytes).catch(() => null);
        if (name) linked.set(id, name);
      }
    }
    const next = writeDrawing(scene, note, linked);
    lastText = next;
    onChange(next);
  }

  let starting = false;
  /** Loads the editor (once) and shows `scene` in it. */
  function start(scene: DrawingScene) {
    if (handle || starting) return;
    starting = true;
    void import('./excalidrawHost').then(({ mountDrawing }) => {
      starting = false;
      if (destroyed || !host) return;
      // The text may have changed while the editor loaded: show the newest.
      const newest = read(lastText) ?? scene;
      handle = mountDrawing(host, {
        scene: newest,
        editable,
        theme: mode(theme),
        embedded,
        loadFiles: linkedPictures,
        onChange: s => void changed(s),
        onLink,
      });
      loading = false;
    }, error => { starting = false; problem = `The drawing editor didn't load: ${error?.message || error}`; loading = false; });
  }

  onMount(() => {
    lastText = text;
    const scene = read(text);
    if (scene) start(scene);
    else loading = false;
  });

  // The file changed (Source, another person, an agent): show it.
  $effect(() => {
    const t = text;
    untrack(() => {
      if (t === lastText) return;
      lastText = t;
      const scene = read(t);
      if (!scene) return;
      if (handle) handle.update(scene);
      else start(scene);
    });
  });
  $effect(() => { const e = editable; untrack(() => handle?.setEditable(e)); });
  $effect(() => { const t = mode(theme); untrack(() => handle?.setTheme(t)); });

  onDestroy(() => { destroyed = true; handle?.destroy(); handle = null; });
</script>

<div class="drawing" class:embedded>
  {#if problem}
    <p class="drawing-problem" role="alert">{problem}</p>
  {:else if loading}
    <p class="drawing-problem">Loading the drawing…</p>
  {/if}
  <div class="drawing-host" bind:this={host} class:hidden={!!problem}></div>
</div>

<style>
  .drawing { position: absolute; inset: 0; z-index: 4; background: var(--bg, #fff); }
  .drawing.embedded { z-index: 1; }
  .drawing-host { position: absolute; inset: 0; }
  .drawing-host.hidden { display: none; }
  .drawing-problem { position: relative; z-index: 2; margin: 16px; color: var(--text-muted, #756d7e); }
  /* Excalidraw's own look stays its own; only its font for the menus follows the app. */
  .drawing :global(.excalidraw) { --ui-font: var(--font-ui, system-ui, sans-serif); }
</style>
