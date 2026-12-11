<script lang="ts">
  // A PDF shown read-only in the document area (Viewer 0.67.0), drawn with pdf.js from the file's
  // bytes: nothing in the PDF runs (no scripts, no forms, no links followed), and it works the
  // same on the website, where the server sends PDFs only as downloads, and in the desktop app.
  // 0.91.0 (Obsidian release E): Search (Ctrl+F) finds words in its text and marks them, a link
  // ending #page=N opens it at that page, Copy Page Link copies a Markdown link to the page shown,
  // and Converted switches to the note made from it.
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
    /** The page to open at (1 = the first); 0 for the top. */
    page?: number;
    /** Shows the note converted from this PDF; absent when there is none. */
    onConverted?: () => void;
    /** Markdown linking to page n; absent where a link can't be made (a file outside a space). */
    pageLink?: (n: number) => string;
  }
  let { url, name, size, onExternal, externalLabel, onClose, page = 0, onConverted, pageLink }: Props = $props();

  /** The page at the top of the view now. */
  let current = $state(1);
  let copied = $state(false);
  // Search: each page's text, read as asked; the matches' pages; the page shown last.
  let searching = $state(false);
  let query = $state('');
  let searchBox = $state<HTMLInputElement | null>(null);
  let found = $state<number[]>([]);
  let foundAt = $state(-1);
  let searched = $state('');
  let reading = $state(false);
  const texts = new Map<number, { text: string; items: { str: string; transform: number[]; width: number; height: number }[] }>();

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
      if (page > 1 && page <= pages) goTo(page);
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
    texts.clear();
    found = []; foundAt = -1; searched = '';
    if (doc) { void doc.loadingTask.destroy(); doc = null; }
  }

  function goTo(n: number) {
    const box = pagesBox?.querySelector<HTMLElement>(`.pdf-page[data-page="${n}"]`);
    box?.scrollIntoView({ block: 'start' });
    current = n;
  }

  /** Which page is at the top of the view. */
  function onScroll(event: Event) {
    const scroller = event.currentTarget as HTMLElement;
    const top = scroller.getBoundingClientRect().top + 40;
    for (const box of pagesBox?.querySelectorAll<HTMLElement>('.pdf-page') ?? []) {
      const r = box.getBoundingClientRect();
      if (r.bottom > top) { current = Number(box.dataset.page); return; }
    }
  }

  async function copyPageLink() {
    if (!pageLink) return;
    try {
      await navigator.clipboard.writeText(pageLink(current));
      copied = true;
      setTimeout(() => (copied = false), 1500);
    } catch { /* the clipboard refused; nothing to undo */ }
  }

  async function pageText(n: number) {
    const known = texts.get(n);
    if (known) return known;
    const current = doc;
    if (!current) return { text: '', items: [] };
    const content = await (await current.getPage(n)).getTextContent();
    const items = content.items.filter((i): i is typeof i & { str: string; transform: number[]; width: number; height: number } => 'str' in i);
    const read = { text: items.map(i => i.str).join(' ').toLowerCase(), items };
    if (current === doc) texts.set(n, read);
    return read;
  }

  function openSearch() {
    searching = true;
    void tick().then(() => { searchBox?.focus(); searchBox?.select(); });
  }

  /** Finds the query's pages (all of them, once per query) and shows the next one after the page shown. */
  async function searchNext(back = false) {
    const q = query.trim().toLowerCase();
    if (!q || !doc) return;
    if (q !== searched) {
      reading = true;
      const hits: number[] = [];
      const ticket = loaded;
      for (let n = 1; n <= pages; n++) {
        if ((await pageText(n)).text.includes(q)) hits.push(n);
        if (ticket !== loaded) return;
      }
      reading = false;
      found = hits; searched = q; foundAt = -1;
      redraw();
    }
    if (!found.length) return;
    let next: number;
    if (foundAt < 0) next = Math.max(0, found.findIndex(n => n >= current));
    else next = (foundAt + (back ? found.length - 1 : 1)) % found.length;
    foundAt = next;
    goTo(found[next]);
  }

  function closeSearch() {
    searching = false;
    query = ''; searched = ''; found = []; foundAt = -1;
    for (const mark of pagesBox?.querySelectorAll('.pdf-mark') ?? []) mark.remove();
    view?.focus();
  }

  /** Marks the words matching the search on a drawn page. */
  async function markPage(n: number, box: HTMLElement, viewport: { convertToViewportPoint(x: number, y: number): number[] }) {
    for (const mark of box.querySelectorAll('.pdf-mark')) mark.remove();
    const q = searched;
    if (!q || !found.includes(n)) return;
    const { items } = await pageText(n);
    for (const item of items) {
      if (!item.str.toLowerCase().includes(q)) continue;
      const [x, y] = [item.transform[4], item.transform[5]];
      const h = item.height || Math.hypot(item.transform[2], item.transform[3]);
      const [x1, y1] = viewport.convertToViewportPoint(x, y);
      const [x2, y2] = viewport.convertToViewportPoint(x + item.width, y + h);
      const mark = document.createElement('div');
      mark.className = 'pdf-mark';
      mark.style.left = `${Math.min(x1, x2)}px`;
      mark.style.top = `${Math.min(y1, y2)}px`;
      mark.style.width = `${Math.abs(x2 - x1)}px`;
      mark.style.height = `${Math.abs(y2 - y1)}px`;
      box.append(mark);
    }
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
      if (current === doc) {
        box.replaceChildren(canvas);
        if (searched) void markPage(number, box, viewport);
      }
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
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') { event.preventDefault(); event.stopPropagation(); openSearch(); return; }
    if (event.key === 'Escape') { event.stopPropagation(); if (searching) closeSearch(); else onClose(); return; }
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
      {#if onConverted}
        <span class="pdf-switch" role="group" aria-label="Show">
          <button type="button" aria-pressed="false" onclick={onConverted} title="Show the note converted from {name}">Converted</button>
          <button type="button" class="on" aria-pressed="true" disabled>Original</button>
        </span>
      {/if}
      <button type="button" title="Search the text (Ctrl+F)" onclick={openSearch} disabled={!pages}>Search</button>
      {#if pageLink}
        <button type="button" title="Copy a Markdown link to page {current}: paste it in a note" onclick={() => void copyPageLink()} disabled={!pages}>{copied ? 'Copied' : 'Copy Page Link'}</button>
      {/if}
      <button type="button" title="Zoom out (Ctrl+-)" aria-label="Zoom out" onclick={zoomOut} disabled={!pages}>−</button>
      <button type="button" class="pdf-zoom" title="Fit the width (Ctrl+0)" onclick={() => setZoom(0)} disabled={!pages}>{zoomLabel}</button>
      <button type="button" title="Zoom in (Ctrl+=)" aria-label="Zoom in" onclick={zoomIn} disabled={!pages}>+</button>
      <button type="button" title="Ctrl+click a file in Files does the same" onclick={onExternal}>{externalLabel}</button>
      <button type="button" class="pdf-close" aria-label="Close PDF" title="Close (Esc)" onclick={onClose}>×</button>
    </span>
  </div>
  {#if searching}
    <div class="pdf-search">
      <input bind:this={searchBox} bind:value={query} placeholder="Search {name}" aria-label="Search the PDF"
        onkeydown={event => {
          if (event.key === 'Enter') { event.preventDefault(); void searchNext(event.shiftKey); }
          else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeSearch(); }
        }} />
      <span class="pdf-meta" aria-live="polite">{reading ? 'Reading…' : searched && searched === query.trim().toLowerCase() ? (found.length ? `Page ${found[foundAt] ?? found[0]}: ${foundAt + 1 || 1} of ${found.length} ${found.length === 1 ? 'page' : 'pages'}` : 'Not found') : 'Enter finds'}</span>
      <button type="button" title="Previous (Shift+Enter)" aria-label="Previous match" onclick={() => void searchNext(true)} disabled={!found.length}>↑</button>
      <button type="button" title="Next (Enter)" aria-label="Next match" onclick={() => void searchNext()}>↓</button>
      <button type="button" aria-label="Close search" title="Close (Esc)" onclick={closeSearch}>×</button>
    </div>
  {/if}
  <div class="pdf-scroll" onscroll={onScroll}>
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
  .pdf-page { position: relative; }
  .pdf-page :global(.pdf-mark) { position: absolute; background: rgba(255, 213, 0, .45); mix-blend-mode: multiply; pointer-events: none; border-radius: 2px; }
  .pdf-search { flex: none; display: flex; align-items: center; gap: 6px; padding: 6px 10px 6px 14px; border-bottom: 1px solid var(--side-border); }
  .pdf-search input { font: inherit; color: var(--side-fg); background: var(--side-input); border: 1px solid var(--side-border); border-radius: 6px; padding: 3px 8px; width: min(320px, 50%); }
  .pdf-search button { font: inherit; color: var(--side-fg); background: var(--side-input); border: 1px solid var(--side-border); border-radius: 6px; padding: 2px 8px; cursor: pointer; }
  .pdf-search button:disabled { opacity: .5; cursor: default; }
  .pdf-switch { display: inline-flex; border: 1px solid var(--side-border); border-radius: 6px; overflow: hidden; }
  .pdf-actions .pdf-switch button { border: 0; border-radius: 0; }
  .pdf-actions .pdf-switch button + button { border-left: 1px solid var(--side-border); }
  .pdf-actions .pdf-switch button.on { background: var(--accent, #3b82f6); color: #fff; opacity: 1; }
  .pdf-link { font: inherit; color: var(--accent, #3b82f6); background: none; border: 0; padding: 0; cursor: pointer; text-decoration: underline; }
</style>
