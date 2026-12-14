<script lang="ts">
  // A canvas board (0.98.0, Obsidian release H): a `.canvas` file (JSON Canvas, canvas.ts) drawn
  // as cards and lines over the document area, like the CSV grid. Preview shows it; Edit lets the
  // person move, size, add, colour, connect and remove cards, and every change becomes the file's
  // text, saved like any other edit. Source (Ctrl+3) shows the JSON.
  //
  // Moving about: drag the background, the wheel scrolls, Ctrl+wheel (or a pinch) zooms.
  // In Edit: double-click the background for a new card, double-click a text card to write in it,
  // drag a card's edge dot to another card to join them, Delete removes what is picked, Ctrl+Z undoes.
  import { onMount, tick, untrack } from 'svelte';
  import {
    COLOUR_NAMES, PRESET_COLOURS, CanvasError, addNode, boardBounds, colourOf, connect, drawOrder, edgePath, facingSide,
    fileKind, moveNodes, noteSection, parseCanvas, removeItems, resizeNode, snap, stringifyCanvas, updateEdge, updateNode,
    type CanvasDoc, type CanvasNode, type Side,
  } from './canvas';

  interface Props {
    text: string;
    editable: boolean;
    /** The theme of the page (light, dark, paper), for the cards' Markdown. */
    theme: string;
    /** Files of the folder (relative), for adding note and picture cards. */
    files: string[];
    /** A file card's note text (path relative to the folder), or null when it can't be read. */
    readNote: (file: string) => Promise<string | null>;
    /** A URL a picture card can show. */
    fileUrl: (file: string) => string;
    /** Draws Markdown into a card (Slate's renderInto). */
    render?: (element: HTMLElement, markdown: string) => Promise<unknown>;
    onChange: (text: string) => void;
    onOpen: (file: string, newWindow: boolean) => void;
    onWikiLink: (name: string, newWindow: boolean) => void;
    onLink: (url: string) => void;
    /** Drawn inside a note (0.98.0): the wheel scrolls the note; Ctrl+wheel zooms the board. */
    embedded?: boolean;
  }
  let { text, editable, theme, files, readNote, fileUrl, render, onChange, onOpen, onWikiLink, onLink, embedded = false }: Props = $props();

  let doc = $state<CanvasDoc>({ nodes: [], edges: [], extra: {} });
  let problem = $state('');
  let lastText = '';
  let undo: CanvasDoc[] = [];
  let redo: CanvasDoc[] = [];
  let view = $state({ x: 0, y: 0, k: 1 });
  let fitted = false;
  let board = $state<HTMLDivElement>();
  let picked = $state<Set<string>>(new Set());
  let editingText = $state<{ id: string; value: string } | null>(null);
  let editingLabel = $state<{ id: string; kind: 'edge' | 'group'; value: string; x: number; y: number } | null>(null);
  let adding = $state<'note' | 'link' | null>(null);
  let addValue = $state('');
  let notes = $state<Record<string, string | null>>({});

  // ---- The text ---------------------------------------------------------------------------------

  $effect(() => {
    const t = text;
    untrack(() => {
      if (t === lastText) return;
      lastText = t;
      try {
        doc = parseCanvas(t);
        problem = '';
        undo = []; redo = [];
        if (!fitted) void tick().then(fit);
      } catch (error) {
        problem = error instanceof CanvasError ? error.message : String(error);
      }
    });
  });

  function commit(next: CanvasDoc) {
    undo.push(doc);
    if (undo.length > 100) undo.shift();
    redo = [];
    doc = next;
    lastText = stringifyCanvas(next);
    onChange(lastText);
  }

  function undoChange(back: boolean) {
    const from = back ? undo : redo, to = back ? redo : undo;
    const prev = from.pop();
    if (!prev) return;
    to.push(doc);
    doc = prev;
    lastText = stringifyCanvas(prev);
    onChange(lastText);
  }

  // ---- File cards' notes --------------------------------------------------------------------------

  $effect(() => {
    for (const n of doc.nodes) {
      if (n.type !== 'file' || typeof n.file !== 'string' || fileKind(n.file) !== 'note') continue;
      const f = n.file;
      if (f in untrack(() => notes)) continue;
      notes = { ...untrack(() => notes), [f]: null };
      readNote(f).then(t => { notes = { ...notes, [f]: t ?? '' }; }, () => { notes = { ...notes, [f]: '' }; });
    }
  });

  /** Puts the cursor in a box as soon as it shows (autofocus loses to the board's own focus). */
  function focusNow(element: HTMLElement) {
    requestAnimationFrame(() => {
      element.focus();
      if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) element.setSelectionRange(element.value.length, element.value.length);
    });
  }

  /** Draws a card's Markdown (Svelte action), again whenever it changes. */
  function markdown(element: HTMLElement, source: string) {
    let shown: string | null = null;
    const draw = (s: string) => {
      if (s === shown) return;
      shown = s;
      if (render) void render(element, s);
      else element.textContent = s;
    };
    draw(source);
    return { update: draw };
  }

  // ---- View -------------------------------------------------------------------------------------

  export function fit() {
    if (!board) return;
    const b = boardBounds(doc);
    const w = board.clientWidth, h = board.clientHeight;
    if (!w || !h) return;
    fitted = true;
    if (!b) { view = { x: w / 2, y: h / 2, k: 1 }; return; }
    const pad = 60;
    const k = Math.min(1, Math.max(0.1, Math.min((w - pad * 2) / b.width, (h - pad * 2) / b.height)));
    view = { k, x: w / 2 - (b.x + b.width / 2) * k, y: h / 2 - (b.y + b.height / 2) * k };
  }

  function zoomAt(f: number, mx: number, my: number) {
    const k = Math.min(3, Math.max(0.05, view.k * f));
    view = { k, x: mx - ((mx - view.x) / view.k) * k, y: my - ((my - view.y) / view.k) * k };
  }

  function zoomBy(f: number) {
    if (board) zoomAt(f, board.clientWidth / 2, board.clientHeight / 2);
  }

  function toWorld(ev: { clientX: number; clientY: number }) {
    const r = board!.getBoundingClientRect();
    return { x: (ev.clientX - r.left - view.x) / view.k, y: (ev.clientY - r.top - view.y) / view.k };
  }

  function wheel(ev: WheelEvent) {
    if (embedded && !ev.ctrlKey && !ev.metaKey) return;
    if ((ev.target as Element | null)?.closest('.card-body.scrolls') && !ev.ctrlKey && !ev.metaKey) return;
    ev.preventDefault();
    if (ev.ctrlKey || ev.metaKey) {
      const r = board!.getBoundingClientRect();
      zoomAt(Math.exp(-ev.deltaY * 0.01), ev.clientX - r.left, ev.clientY - r.top);
    } else {
      view = { ...view, x: view.x - ev.deltaX, y: view.y - ev.deltaY };
    }
  }

  // ---- Pointer: pan, move, size, join -------------------------------------------------------------

  type Drag =
    | { kind: 'pan'; x: number; y: number; moved: boolean }
    | { kind: 'move'; ids: string[]; start: { x: number; y: number }; dx: number; dy: number; moved: boolean }
    | { kind: 'size'; id: string; start: { x: number; y: number }; w: number; h: number; dw: number; dh: number }
    | { kind: 'join'; from: string; side: Side; to: { x: number; y: number } };
  let drag = $state<Drag | null>(null);

  function boardDown(ev: PointerEvent) {
    if (ev.button !== 0) return;
    if (editingText && !(ev.target as Element).closest('textarea')) { finishText(true); return; }
    if (editingText) return;
    const t = ev.target as Element;
    if (t.closest('.card, .edge-hit, .tools, .label-edit')) return;
    board!.setPointerCapture(ev.pointerId);
    drag = { kind: 'pan', x: ev.clientX, y: ev.clientY, moved: false };
  }

  function cardDown(ev: PointerEvent, n: CanvasNode) {
    if (ev.button !== 0 || editingText?.id === n.id) return;
    const t = ev.target as Element;
    if (t.closest('a, button, input, textarea, .slate-diagram, .slate-card, video, iframe')) return;
    ev.stopPropagation();
    if (ev.shiftKey) {
      const next = new Set(picked);
      if (next.has(n.id)) next.delete(n.id); else next.add(n.id);
      picked = next;
    } else if (!picked.has(n.id)) {
      picked = new Set([n.id]);
    }
    board!.setPointerCapture(ev.pointerId);
    if (!editable) { drag = { kind: 'pan', x: ev.clientX, y: ev.clientY, moved: false }; return; }
    drag = { kind: 'move', ids: [...picked], start: toWorld(ev), dx: 0, dy: 0, moved: false };
  }

  function sizeDown(ev: PointerEvent, n: CanvasNode) {
    ev.stopPropagation();
    board!.setPointerCapture(ev.pointerId);
    drag = { kind: 'size', id: n.id, start: toWorld(ev), w: n.width, h: n.height, dw: 0, dh: 0 };
  }

  function joinDown(ev: PointerEvent, n: CanvasNode, side: Side) {
    ev.stopPropagation();
    board!.setPointerCapture(ev.pointerId);
    drag = { kind: 'join', from: n.id, side, to: toWorld(ev) };
  }

  function pointerMove(ev: PointerEvent) {
    const d = drag;
    if (!d) return;
    if (d.kind === 'pan') {
      const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
      d.x = ev.clientX; d.y = ev.clientY;
      view = { ...view, x: view.x + dx, y: view.y + dy };
    } else if (d.kind === 'move') {
      const w = toWorld(ev);
      drag = { ...d, dx: snap(w.x - d.start.x), dy: snap(w.y - d.start.y), moved: d.moved || Math.hypot(w.x - d.start.x, w.y - d.start.y) > 4 };
    } else if (d.kind === 'size') {
      const w = toWorld(ev);
      drag = { ...d, dw: w.x - d.start.x, dh: w.y - d.start.y };
    } else {
      drag = { ...d, to: toWorld(ev) };
    }
  }

  function pointerUp(ev: PointerEvent) {
    const d = drag;
    drag = null;
    if (!d) return;
    if (d.kind === 'pan') {
      if (!d.moved && !(ev.target as Element).closest('.card')) { picked = new Set(); }
    } else if (d.kind === 'move') {
      if (d.moved && (d.dx || d.dy)) commit(moveNodes(doc, d.ids, d.dx, d.dy));
    } else if (d.kind === 'size') {
      if (d.dw || d.dh) commit(resizeNode(doc, d.id, d.w + d.dw, d.h + d.dh));
    } else {
      const over = (document.elementFromPoint(ev.clientX, ev.clientY) as Element | null)?.closest('.card') as HTMLElement | null;
      const to = over?.dataset.id;
      const target = to ? doc.nodes.find(n => n.id === to) : undefined;
      const from = doc.nodes.find(n => n.id === d.from);
      if (target && from && to !== d.from) {
        const made = connect(doc, d.from, to!, d.side, facingSide(target, from));
        if (made.id) { commit(made.doc); picked = new Set([made.id]); }
      }
    }
  }

  /** A card as drawn now: moved or sized by the drag in hand. */
  function shown(n: CanvasNode): CanvasNode {
    const d = drag;
    if (d?.kind === 'move' && d.moved && d.ids.includes(n.id)) return { ...n, x: n.x + d.dx, y: n.y + d.dy };
    if (d?.kind === 'move' && d.moved) {
      // Cards inside a group being moved go with it.
      for (const id of d.ids) {
        const g = doc.nodes.find(x => x.id === id);
        if (g?.type === 'group' && n.x >= g.x && n.y >= g.y && n.x + n.width <= g.x + g.width && n.y + n.height <= g.y + g.height) return { ...n, x: n.x + d.dx, y: n.y + d.dy };
      }
    }
    if (d?.kind === 'size' && d.id === n.id) return { ...n, width: Math.max(20, snap(d.w + d.dw)), height: Math.max(20, snap(d.h + d.dh)) };
    return n;
  }

  const drawn = $derived.by(() => {
    void drag;
    const nodes = drawOrder(doc).map(shown);
    return { nodes, doc: { ...doc, nodes } };
  });

  // ---- Adding and changing ------------------------------------------------------------------------

  function centre() {
    const w = board ? board.clientWidth : 800, h = board ? board.clientHeight : 600;
    return { x: snap((w / 2 - view.x) / view.k), y: snap((h / 2 - view.y) / view.k) };
  }

  function addText(at = centre()) {
    const made = addNode(doc, { type: 'text', text: '', x: snap(at.x - 125), y: snap(at.y - 30), width: 260, height: 80 });
    commit(made.doc);
    picked = new Set([made.id]);
    editingText = { id: made.id, value: '' };
  }

  function addGroup() {
    const sel = doc.nodes.filter(n => picked.has(n.id));
    const at = centre();
    const box = sel.length
      ? { x: Math.min(...sel.map(n => n.x)) - 40, y: Math.min(...sel.map(n => n.y)) - 60, r: Math.max(...sel.map(n => n.x + n.width)) + 40, b: Math.max(...sel.map(n => n.y + n.height)) + 40 }
      : { x: at.x - 200, y: at.y - 150, r: at.x + 200, b: at.y + 150 };
    const made = addNode(doc, { type: 'group', label: 'Group', x: snap(box.x), y: snap(box.y), width: snap(box.r - box.x), height: snap(box.b - box.y) });
    commit(made.doc);
    picked = new Set([made.id]);
  }

  function finishAdding() {
    const value = addValue.trim();
    const kind = adding;
    adding = null;
    addValue = '';
    if (!value || !kind) return;
    const at = centre();
    if (kind === 'link') {
      const url = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
      if (!/^https?:/i.test(url)) return;
      const made = addNode(doc, { type: 'link', url, x: at.x - 200, y: at.y - 60, width: 400, height: 120 });
      commit(made.doc);
      picked = new Set([made.id]);
    } else {
      const file = files.find(f => f.toLowerCase() === value.toLowerCase()) ?? files.find(f => f.toLowerCase() === `${value.toLowerCase()}.md`);
      if (!file) return;
      const kindOf = fileKind(file);
      const made = addNode(doc, { type: 'file', file, x: at.x - 200, y: at.y - 150, width: 400, height: kindOf === 'note' ? 400 : 300 });
      commit(made.doc);
      picked = new Set([made.id]);
    }
  }

  function setColour(color: string | undefined) {
    let next = doc;
    for (const id of picked) {
      if (next.nodes.some(n => n.id === id)) next = updateNode(next, id, { color });
      else next = updateEdge(next, id, { color });
    }
    if (next !== doc) commit(next);
  }

  function removePicked() {
    if (!picked.size) return;
    commit(removeItems(doc, [...picked]));
    picked = new Set();
  }

  function startEditing(n: CanvasNode) {
    if (!editable) return;
    if (n.type === 'text') editingText = { id: n.id, value: typeof n.text === 'string' ? n.text : '' };
    else if (n.type === 'group') editingLabel = { id: n.id, kind: 'group', value: n.label ?? '', x: n.x, y: n.y - 34 };
  }

  function finishText(keep: boolean) {
    const e = editingText;
    editingText = null;
    if (!e || !keep) return;
    const n = doc.nodes.find(x => x.id === e.id);
    if (n && n.text !== e.value) commit(updateNode(doc, e.id, { text: e.value }));
  }

  function finishLabel(keep: boolean) {
    const e = editingLabel;
    editingLabel = null;
    if (!e || !keep) return;
    const label = e.value.trim() || undefined;
    commit(e.kind === 'edge' ? updateEdge(doc, e.id, { label }) : updateNode(doc, e.id, { label }));
  }

  function edgeDouble(id: string) {
    if (!editable) return;
    const e = doc.edges.find(x => x.id === id);
    const p = e && edgePath(doc, e);
    if (e && p) editingLabel = { id, kind: 'edge', value: e.label ?? '', x: p.mid.x - 80, y: p.mid.y - 14 };
  }

  // ---- Clicks inside cards ----------------------------------------------------------------------

  function cardClick(ev: MouseEvent) {
    const t = ev.target as Element;
    const wiki = t.closest('a.wiki-link') as HTMLElement | null;
    if (wiki) {
      ev.preventDefault();
      onWikiLink(wiki.dataset.noteName || wiki.textContent || '', ev.ctrlKey || ev.metaKey);
      return;
    }
    const a = t.closest('a[href]') as HTMLAnchorElement | null;
    if (a) {
      ev.preventDefault();
      const href = a.getAttribute('href') ?? '';
      if (/^https?:/i.test(href)) onLink(href);
      else if (href && !href.startsWith('#') && !/^[a-z][a-z0-9+.-]*:/i.test(href)) onOpen(decodeURIComponent(href.split('#')[0]), ev.ctrlKey || ev.metaKey);
    }
  }

  function key(ev: KeyboardEvent) {
    if (editingText || editingLabel || adding) return;
    const ctrl = ev.ctrlKey || ev.metaKey;
    if (editable && (ev.key === 'Delete' || ev.key === 'Backspace') && picked.size) { ev.preventDefault(); removePicked(); }
    else if (editable && ctrl && !ev.shiftKey && ev.key.toLowerCase() === 'z') { ev.preventDefault(); undoChange(true); }
    else if (editable && ctrl && (ev.key.toLowerCase() === 'y' || (ev.shiftKey && ev.key.toLowerCase() === 'z'))) { ev.preventDefault(); undoChange(false); }
    else if (ctrl && ev.key.toLowerCase() === 'a') { ev.preventDefault(); picked = new Set(doc.nodes.map(n => n.id)); }
    else if (ev.key === 'Escape' && picked.size) { ev.stopPropagation(); picked = new Set(); }
  }

  const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];
  const sideAt = (n: CanvasNode, s: Side) =>
    s === 'top' ? { left: n.width / 2, top: 0 } : s === 'bottom' ? { left: n.width / 2, top: n.height } : s === 'left' ? { left: 0, top: n.height / 2 } : { left: n.width, top: n.height / 2 };
  const fileName = (f: string) => f.slice(f.lastIndexOf('/') + 1);
  const pickable = $derived(files.filter(f => !f.endsWith('.canvas') && fileKind(f) !== 'other').slice(0, 2000));

  onMount(() => {
    board?.addEventListener('wheel', wheel, { passive: false });
    const ro = new ResizeObserver(() => { if (!fitted) fit(); });
    if (board) ro.observe(board);
    return () => { board?.removeEventListener('wheel', wheel); ro.disconnect(); };
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="canvas-board slate-editor-host"
  class:editable
  data-theme={theme}
  bind:this={board}
  tabindex="0"
  role="application"
  aria-label="Canvas board"
  onpointerdown={boardDown}
  onpointermove={pointerMove}
  onpointerup={pointerUp}
  onpointercancel={() => (drag = null)}
  ondblclick={ev => { if (editable && !(ev.target as Element).closest('.card, .edge-hit, .tools')) addText(toWorld(ev)); }}
  onkeydown={key}
>
  {#if problem}
    <p class="problem">{problem}</p>
  {:else}
    <div class="world" style:transform="translate({view.x}px, {view.y}px) scale({view.k})">
      <svg class="edges" aria-hidden="true">
        <defs>
          <marker id="canvas-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
          </marker>
        </defs>
        {#each drawn.doc.edges as e (e.id)}
          {@const p = edgePath(drawn.doc, e)}
          {#if p}
            <path class="edge" class:picked={picked.has(e.id)} d={p.d} style:stroke={colourOf(e.color) ?? undefined}
              marker-end={(e.toEnd ?? 'arrow') === 'arrow' ? 'url(#canvas-arrow)' : undefined}
              marker-start={e.fromEnd === 'arrow' ? 'url(#canvas-arrow)' : undefined} />
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
            <path class="edge-hit" d={p.d}
              onpointerdown={ev => { ev.stopPropagation(); picked = ev.shiftKey ? new Set([...picked, e.id]) : new Set([e.id]); }}
              ondblclick={ev => { ev.stopPropagation(); edgeDouble(e.id); }} />
            {#if e.label}
              <text class="edge-label" x={p.mid.x} y={p.mid.y} text-anchor="middle" dominant-baseline="middle">{e.label}</text>
            {/if}
          {/if}
        {/each}
        {#if drag?.kind === 'join'}
          {@const from = doc.nodes.find(n => n.id === (drag as { from: string }).from)}
          {#if from}
            {@const s = sideAt(from, drag.side)}
            <line class="edge joining" x1={from.x + s.left} y1={from.y + s.top} x2={drag.to.x} y2={drag.to.y} />
          {/if}
        {/if}
      </svg>
      {#each drawn.nodes as n (n.id)}
        {@const colour = colourOf(n.color)}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <div class="card {n.type}" class:picked={picked.has(n.id)} data-id={n.id}
          style:left="{n.x}px" style:top="{n.y}px" style:width="{n.width}px" style:height="{n.height}px"
          style:--card-colour={colour ?? undefined}
          onpointerdown={ev => cardDown(ev, n)}
          ondblclick={ev => { ev.stopPropagation(); if (n.type === 'file' && n.file && !editable) onOpen(n.file, false); else startEditing(n); }}
          onclick={cardClick}>
          {#if n.type === 'group'}
            <div class="group-label">{n.label ?? ''}</div>
          {:else if n.type === 'text'}
            {#if editingText?.id === n.id}
              <textarea class="card-edit" use:focusNow bind:value={editingText.value}
                onpointerdown={ev => ev.stopPropagation()}
                onblur={() => finishText(true)}
                onkeydown={ev => { ev.stopPropagation(); if (ev.key === 'Escape') finishText(false); else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) finishText(true); }}></textarea>
            {:else}
              <div class="card-body scrolls preview-pane view-only" use:markdown={typeof n.text === 'string' ? n.text : ''}></div>
            {/if}
          {:else if n.type === 'file' && typeof n.file === 'string'}
            {@const kind = fileKind(n.file)}
            <div class="card-head" title={n.file}>
              <span class="name">{fileName(n.file)}{n.subpath ?? ''}</span>
              <button type="button" title="Open (Ctrl+click: new window)" aria-label="Open {fileName(n.file)}"
                onpointerdown={ev => ev.stopPropagation()}
                onclick={ev => { ev.stopPropagation(); onOpen(n.file as string, ev.ctrlKey || ev.metaKey); }}>↗</button>
            </div>
            {#if kind === 'picture' && !files.includes(n.file)}
              <p class="muted">{n.file} isn't in this folder.</p>
            {:else if kind === 'picture'}
              <div class="card-body picture"><img src={fileUrl(n.file)} alt={fileName(n.file)} draggable="false" /></div>
            {:else if kind === 'note'}
              {@const t = notes[n.file]}
              {#if t === undefined || t === null}
                <p class="muted">Reading…</p>
              {:else if t === '' && !files.includes(n.file)}
                <p class="muted">{n.file} isn't in this folder.</p>
              {:else}
                <div class="card-body scrolls preview-pane view-only" use:markdown={noteSection(t, n.subpath ?? '')}></div>
              {/if}
            {:else}
              <p class="muted">{kind === 'pdf' ? 'PDF' : kind === 'canvas' ? 'Canvas board' : 'File'}: open it to see it.</p>
            {/if}
          {:else if n.type === 'link' && typeof n.url === 'string'}
            <div class="card-head" title={n.url}>
              <span class="name">{n.url.replace(/^https?:\/\//i, '')}</span>
              {#if /^https?:/i.test(n.url)}
                <button type="button" title="Open in a new tab" aria-label="Open link"
                  onpointerdown={ev => ev.stopPropagation()}
                  onclick={ev => { ev.stopPropagation(); onLink(n.url as string); }}>↗</button>
              {/if}
            </div>
            <p class="muted link">Web page: open it to see it.</p>
          {:else}
            <p class="muted">A card Collumii doesn't draw ({n.type}).</p>
          {/if}
          {#if editable && picked.size === 1 && picked.has(n.id) && !editingText}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div class="resize" title="Drag to size" onpointerdown={ev => sizeDown(ev, n)}></div>
          {/if}
          {#if editable && n.type !== 'group' && !editingText}
            {#each SIDES as s (s)}
              {@const at = sideAt(n, s)}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div class="join {s}" title="Drag to another card to join them" style:left="{at.left}px" style:top="{at.top}px"
                onpointerdown={ev => joinDown(ev, n, s)}></div>
            {/each}
          {/if}
        </div>
      {/each}
      {#if editingLabel}
        <input class="label-edit" style:left="{editingLabel.x}px" style:top="{editingLabel.y}px" use:focusNow
          placeholder={editingLabel.kind === 'edge' ? 'Line label' : 'Group name'}
          bind:value={editingLabel.value}
          onpointerdown={ev => ev.stopPropagation()}
          onblur={() => finishLabel(true)}
          onkeydown={ev => { ev.stopPropagation(); if (ev.key === 'Enter') finishLabel(true); else if (ev.key === 'Escape') finishLabel(false); }} />
      {/if}
    </div>
    {#if doc.nodes.length === 0}
      <p class="empty">{editable ? 'An empty board. Double-click anywhere for a card, or use the buttons above.' : 'An empty board. Edit it (View › Edit, or Editing on the website) to add cards.'}</p>
    {/if}
  {/if}

  <div class="tools" role="toolbar" aria-label="Board">
    {#if editable && !problem}
      <button type="button" title="New card (or double-click the board)" onclick={() => addText()}>+ Card</button>
      <button type="button" title="A note or picture from this folder" onclick={() => { adding = 'note'; addValue = ''; }}>+ Note</button>
      <button type="button" title="A web page" onclick={() => { adding = 'link'; addValue = ''; }}>+ Link</button>
      <button type="button" title="A group around the picked cards" onclick={addGroup}>+ Group</button>
      {#if picked.size}
        <span class="sep"></span>
        {#each Object.keys(PRESET_COLOURS) as c (c)}
          <button type="button" class="swatch" style:background={PRESET_COLOURS[c]} title={COLOUR_NAMES[c]} aria-label="Colour {COLOUR_NAMES[c]}" onclick={() => setColour(c)}></button>
        {/each}
        <button type="button" title="No colour" aria-label="No colour" onclick={() => setColour(undefined)}>⊘</button>
        <button type="button" title="Remove (Delete)" aria-label="Remove" onclick={removePicked}>🗑</button>
      {/if}
      <span class="sep"></span>
    {/if}
    <button type="button" title="Zoom out" aria-label="Zoom out" onclick={() => zoomBy(1 / 1.25)}>−</button>
    <span class="zoom">{Math.round(view.k * 100)}%</span>
    <button type="button" title="Zoom in" aria-label="Zoom in" onclick={() => zoomBy(1.25)}>+</button>
    <button type="button" title="Show the whole board" aria-label="Show the whole board" onclick={fit}>⤢</button>
  </div>

  {#if adding}
    <form class="adding" onsubmit={ev => { ev.preventDefault(); finishAdding(); }}>
      <input use:focusNow list={adding === 'note' ? 'canvas-files' : undefined} placeholder={adding === 'note' ? 'Note or picture in this folder' : 'https://…'}
        bind:value={addValue} onkeydown={ev => { ev.stopPropagation(); if (ev.key === 'Escape') adding = null; }} />
      <button type="submit">Add</button>
      <button type="button" onclick={() => (adding = null)}>Cancel</button>
      {#if adding === 'note'}
        <datalist id="canvas-files">{#each pickable as f (f)}<option value={f}></option>{/each}</datalist>
      {/if}
    </form>
  {/if}
</div>

<style>
  .canvas-board {
    position: absolute; inset: 0; z-index: 4; overflow: hidden; outline: none; touch-action: none;
    background-color: var(--panel, #fbfcfd);
    background-image: radial-gradient(circle, var(--border, #ded9e7) 1px, transparent 1.2px);
    background-size: 20px 20px; cursor: grab; user-select: none;
  }
  .world { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
  .edges { position: absolute; left: 0; top: 0; width: 1px; height: 1px; overflow: visible; }
  .edge { fill: none; stroke: var(--text-muted, #756d7e); stroke-width: 2; }
  .edge.picked { stroke-width: 4; }
  .edge.joining { stroke-dasharray: 6 4; }
  .edge-hit { fill: none; stroke: transparent; stroke-width: 14; cursor: pointer; pointer-events: stroke; }
  .edge-label { font: 13px var(--font-ui, system-ui); fill: var(--text, #2e2935); paint-order: stroke; stroke: var(--panel, #fff); stroke-width: 5px; }
  .card {
    position: absolute; display: flex; flex-direction: column; border-radius: 8px; cursor: default;
    background: var(--panel, #fff); border: 2px solid var(--card-colour, var(--border-strong, #cbc3d8));
    box-shadow: 0 2px 8px rgb(0 0 0 / .06);
  }
  .card.group { background: color-mix(in srgb, var(--card-colour, var(--text-muted, #888)) 7%, transparent); box-shadow: none; z-index: 0; }
  .card:not(.group) { background: color-mix(in srgb, var(--card-colour, transparent) 9%, var(--panel, #fff)); }
  .card.picked { outline: 2px solid var(--accent, #7651b5); outline-offset: 2px; }
  .group-label { position: absolute; left: 0; bottom: 100%; margin-bottom: 4px; padding: 2px 8px; border-radius: 6px; font-size: 15px; font-weight: 600; color: var(--text); background: color-mix(in srgb, var(--card-colour, var(--text-muted, #888)) 18%, var(--panel, #fff)); white-space: nowrap; }
  .card-head { flex: none; display: flex; align-items: center; gap: 4px; padding: 3px 4px 3px 10px; border-bottom: 1px solid var(--border, #ded9e7); font-size: 13px; color: var(--text-muted); cursor: grab; }
  .card-head .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .card-head button { border: 0; background: none; color: inherit; cursor: pointer; padding: 1px 6px; border-radius: 4px; }
  .card-head button:hover { background: var(--panel-hover); color: var(--text); }
  .card-body { flex: 1; min-height: 0; overflow: auto; padding: 10px 14px !important; background: transparent !important; user-select: text; cursor: auto; }
  .card-body.picture { padding: 0 !important; display: grid; place-items: center; overflow: hidden; }
  .card-body.picture img { max-width: 100%; max-height: 100%; object-fit: contain; pointer-events: none; }
  .card-edit { flex: 1; width: 100%; resize: none; border: 0; outline: none; padding: 10px 14px; font: 14px/1.5 var(--font-editor, monospace); color: var(--text); background: var(--panel); border-radius: 6px; user-select: text; }
  .muted { margin: 10px 14px; color: var(--text-muted, #888); font-size: 13px; }
  .resize { position: absolute; right: -6px; bottom: -6px; width: 14px; height: 14px; border-radius: 3px; background: var(--accent, #7651b5); cursor: nwse-resize; }
  .join { position: absolute; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 50%; background: var(--panel); border: 2px solid var(--accent, #7651b5); cursor: crosshair; opacity: 0; transition: opacity .15s; }
  .card:hover > .join, .card.picked > .join { opacity: 1; }
  .label-edit { position: absolute; width: 160px; padding: 3px 6px; font: 13px var(--font-ui); border: 1px solid var(--accent); border-radius: 5px; background: var(--panel); color: var(--text); }
  .tools {
    position: absolute; left: 10px; top: 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 2px; max-width: calc(100% - 20px);
    padding: 3px; border: 1px solid var(--border); border-radius: 8px; background: var(--panel-muted, #f6f7f9); box-shadow: var(--shadow); cursor: default;
  }
  .tools button { border: 0; background: none; color: var(--text); cursor: pointer; padding: 3px 8px; border-radius: 5px; font: 13px var(--font-ui); }
  .tools button:hover { background: var(--panel-hover); }
  .tools .swatch { width: 18px; height: 18px; padding: 0; border-radius: 50%; margin: 0 1px; }
  .tools .sep { width: 1px; height: 18px; margin: 0 4px; background: var(--border); }
  .tools .zoom { min-width: 40px; text-align: center; font-size: 12px; color: var(--text-muted); }
  .adding { position: absolute; left: 10px; top: 52px; display: flex; gap: 4px; padding: 6px; border: 1px solid var(--border); border-radius: 8px; background: var(--panel); box-shadow: var(--shadow); }
  .adding input { width: 280px; padding: 4px 8px; font: 13px var(--font-ui); border: 1px solid var(--border); border-radius: 5px; background: var(--panel); color: var(--text); }
  .adding button { padding: 4px 10px; font: 13px var(--font-ui); border: 1px solid var(--border); border-radius: 5px; background: var(--panel-muted); color: var(--text); cursor: pointer; }
  .problem, .empty { position: absolute; left: 50%; top: 45%; transform: translate(-50%, -50%); max-width: 460px; margin: 0; text-align: center; color: var(--text-muted); }
  .problem { color: var(--danger, #b23b4a); }
</style>
