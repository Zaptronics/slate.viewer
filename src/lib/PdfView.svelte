<script lang="ts">
  // A PDF shown read-only in the document area (Viewer 0.67.0), drawn with pdf.js from the file's
  // bytes: nothing in the PDF runs (no scripts, no forms, no links followed), and it works the
  // same on the website, where the server sends PDFs only as downloads, and in the desktop app.
  import { onDestroy, tick } from 'svelte';
  import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';

  interface Props {
    /** Where its bytes are: the site's ?raw address, or the desktop app's asset address. */
    url: string;
    name: string;
    size: number | null;
    /** Opens it with the computer's own app (desktop) or downloads it (website). */
    onExternal: () => void;
    externalLabel: string;
    onClose: () => void;
  }
  let { url, name, size, onExternal, externalLabel, onClose }: Props = $props();

  let view = $state<HTMLElement | null>(null);
  let pagesBox = $state<HTMLElement | null>(null);
  let pages = $state(0);
  let problem = $state('');
  let loading = $state(true);
  /** 0 fits the width; otherwise a zoom factor. */
  let zoom = $state(0);
  let doc: PDFDocumentProxy | null = null;
  let loaded = 0;
  let observer: IntersectionObserver | null = null;
  const drawn = new Map<number, number>();
  /** The scale the last page was drawn at, where Zoom In and Out start from when fitting. */
  let lastScale = 1;
  const tasks = new Map<number, RenderTask>();

  const sizeLabel = (n: number) => n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
  const zoomLabel = $derived(zoom === 0 ? 'Fit width' : `${Math.round(zoom * 100)}%`);

  async function load(address: string) {
    const ticket = ++loaded;
    close();
    loading = true; problem = ''; pages = 0;
    try {
      const [pdfjs, worker] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const response = await fetch(address, { credentials: 'same-origin' });
      if (!response.ok) throw new Error(response.status === 404 ? 'The file is not there any more.' : `The file could not be read (${response.status}).`);
      const data = new Uint8Array(await response.arrayBuffer());
      const opened = await pdfjs.getDocument({ data, enableXfa: false }).promise;
      if (ticket !== loaded) { void opened.loadingTask.destroy(); return; }
      doc = opened;
      pages = opened.numPages;
      loading = false;
      await tick();
      watchPages();
      view?.focus();
    } catch (error) {
      if (ticket !== loaded) return;
      loading = false;
      const text = error instanceof Error ? error.message : String(error);
      problem = /password/i.test(text) ? 'This PDF has a password, so it can only be opened in your own PDF app.'
        : /Invalid PDF|corrupt|structure/i.test(text) ? 'This file is not a PDF that can be shown here.'
        : text;
    }
  }

  function close() {
    observer?.disconnect();
    observer = null;
    for (const t of tasks.values()) t.cancel();
    tasks.clear();
    drawn.clear();
    if (doc) { void doc.loadingTask.destroy(); doc = null; }
  }

  /** Draws the pages near the screen, at the width the area has now. */
  function watchPages() {
    observer?.disconnect();
    if (!pagesBox) return;
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) void draw(Number((entry.target as HTMLElement).dataset.page));
    }, { root: view?.querySelector('.pdf-scroll') ?? null, rootMargin: '600px 0px' });
    for (const box of pagesBox.querySelectorAll<HTMLElement>('.pdf-page')) observer.observe(box);
  }

  function scaleFor(width: number): number {
    if (zoom !== 0) return zoom;
    const room = (pagesBox?.clientWidth ?? 800) - 32;
    return Math.max(0.25, Math.min(4, room / width));
  }

  async function draw(number: number) {
    const current = doc;
    if (!current || !pagesBox) return;
    const box = pagesBox.querySelector<HTMLElement>(`.pdf-page[data-page="${number}"]`);
    if (!box) return;
    const page = await current.getPage(number);
    const base = page.getViewport({ scale: 1 });
    const scale = scaleFor(base.width);
    if (drawn.get(number) === scale || current !== doc) return;
    drawn.set(number, scale);
    lastScale = scale;
    tasks.get(number)?.cancel();
    const viewport = page.getViewport({ scale });
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width * ratio);
    canvas.height = Math.floor(viewport.height * ratio);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;
    box.style.width = canvas.style.width;
    box.style.height = canvas.style.height;
    const context = canvas.getContext('2d');
    if (!context) return;
    const task = page.render({ canvas, canvasContext: context, viewport, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined });
    tasks.set(number, task);
    try {
      await task.promise;
      if (current === doc) box.replaceChildren(canvas);
    } catch {
      drawn.delete(number);
    } finally {
      if (tasks.get(number) === task) tasks.delete(number);
    }
  }

  /** Zoom changed or the area was resized: draw the visible pages again at the new size. */
  function redraw() {
    drawn.clear();
    watchPages();
  }

  function setZoom(next: number) {
    zoom = next;
    redraw();
  }
  const zoomIn = () => setZoom(Math.min(4, (zoom || lastScale) * 1.25));
  const zoomOut = () => setZoom(Math.max(0.25, (zoom || lastScale) / 1.25));

  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  function onResize() {
    if (zoom !== 0) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(redraw, 150);
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') { event.stopPropagation(); onClose(); return; }
    if ((event.ctrlKey || event.metaKey) && (event.key === '=' || event.key === '+')) { event.preventDefault(); zoomIn(); }
    else if ((event.ctrlKey || event.metaKey) && event.key === '-') { event.preventDefault(); zoomOut(); }
    else if ((event.ctrlKey || event.metaKey) && event.key === '0') { event.preventDefault(); setZoom(0); }
  }

  $effect(() => { void load(url); });
  onDestroy(() => { loaded += 1; close(); clearTimeout(resizeTimer); });
</script>

<svelte:window onresize={onResize} />

<div class="pdf-view" bind:this={view} role="dialog" aria-label="PDF {name}" tabindex="0" onkeydown={onKeydown}>
  <div class="pdf-bar">
    <span class="pdf-name" title={name}>{name}</span>
    {#if size !== null}<span class="pdf-meta">{sizeLabel(size)}</span>{/if}
    {#if pages}<span class="pdf-meta">{pages} {pages === 1 ? 'page' : 'pages'}</span>{/if}
    <span class="pdf-meta">Read only</span>
    <span class="pdf-actions">
      <button type="button" title="Zoom out (Ctrl+-)" aria-label="Zoom out" onclick={zoomOut} disabled={!pages}>−</button>
      <button type="button" class="pdf-zoom" title="Fit the width (Ctrl+0)" onclick={() => setZoom(0)} disabled={!pages}>{zoomLabel}</button>
      <button type="button" title="Zoom in (Ctrl+=)" aria-label="Zoom in" onclick={zoomIn} disabled={!pages}>+</button>
      <button type="button" title="Ctrl+click a file in Files does the same" onclick={onExternal}>{externalLabel}</button>
      <button type="button" class="pdf-close" aria-label="Close PDF" title="Close (Esc)" onclick={onClose}>×</button>
    </span>
  </div>
  <div class="pdf-scroll">
    {#if loading}
      <p class="pdf-note">Opening {name}…</p>
    {:else if problem}
      <p class="pdf-note">{problem} <button type="button" class="pdf-link" onclick={onExternal}>{externalLabel}</button></p>
    {/if}
    <div class="pdf-pages" bind:this={pagesBox}>
      {#each { length: pages } as _, i (i)}
        <div class="pdf-page" data-page={i + 1} aria-label="Page {i + 1}"></div>
      {/each}
    </div>
  </div>
</div>

<style>
  .pdf-view {
    position: absolute; inset: 0; z-index: 5; display: flex; flex-direction: column;
    background: var(--side-bg); color: var(--side-fg); font: 13px/1.35 Inter, "Segoe UI", system-ui, sans-serif; outline: none;
  }
  .pdf-bar {
    flex: none; display: flex; align-items: center; gap: 10px; padding: 7px 10px 7px 14px; min-width: 0;
    border-bottom: 1px solid var(--side-border);
  }
  .pdf-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .pdf-meta { color: var(--side-muted); flex: none; }
  .pdf-actions { margin-left: auto; display: flex; align-items: center; gap: 6px; flex: none; }
  .pdf-actions button {
    font: inherit; color: var(--side-fg); background: var(--side-input); border: 1px solid var(--side-border);
    border-radius: 6px; padding: 3px 9px; cursor: pointer;
  }
  .pdf-actions button:hover:not(:disabled) { background: var(--side-hover); }
  .pdf-actions button:disabled { opacity: .5; cursor: default; }
  .pdf-actions .pdf-zoom { min-width: 74px; }
  .pdf-actions .pdf-close { font-size: 16px; line-height: 1; padding: 2px 8px; }
  .pdf-scroll { flex: 1; min-height: 0; overflow: auto; }
  .pdf-pages { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 16px; min-width: min-content; }
  .pdf-page { width: min(100%, 816px); aspect-ratio: 8.5 / 11; background: #fff; box-shadow: 0 1px 6px rgba(0, 0, 0, .18); flex: none; }
  .pdf-page :global(canvas) { display: block; }
  .pdf-note { margin: 24px; color: var(--side-muted); }
  .pdf-link { font: inherit; color: var(--accent, #3b82f6); background: none; border: 0; padding: 0; cursor: pointer; text-decoration: underline; }
</style>
