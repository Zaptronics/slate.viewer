<script lang="ts">
  // Draws a graph (0.98.0, Obsidian release H) on a <canvas>: dots for notes, lines for links.
  // Drag the background to move about, the wheel to zoom, drag a dot to place it. Hovering a dot
  // lights it and its neighbours and names them; a click opens the note (Ctrl+click: a new window
  // on the desktop), and a dot for a missing note creates it. The layout is graph.ts.
  import { onMount } from 'svelte';
  import { GraphLayout, nodeLabel, nodeRadius, type GraphInfo, type GraphNode } from './graph';

  interface Props {
    graph: GraphInfo;
    /** The open note's id: drawn ringed. */
    current?: string | null;
    /** Dots whose name holds this are lit (the full view's search box). */
    highlight?: string;
    /** Names always shown from this zoom up (the side panel shows them sooner). */
    labelZoom?: number;
    spacing?: number;
    onOpen: (path: string, newWindow: boolean) => void;
    onCreate?: (name: string) => void;
  }
  let { graph, current = null, highlight = '', labelZoom = 0.9, spacing = 60, onOpen, onCreate }: Props = $props();

  let canvas = $state<HTMLCanvasElement>();
  let box = $state<HTMLDivElement>();
  const layout = new GraphLayout(60);
  let view = { x: 0, y: 0, k: 1 };
  let hover: GraphNode | null = $state(null);
  let byId = new Map<string, GraphNode>();
  let neighbours = new Map<string, Set<string>>();
  let frame = 0;
  let fitted = false;
  let colours = { dot: '#6b5ca5', line: 'rgba(120,120,140,.35)', text: '#333', muted: '#999', accent: '#6b5ca5', bg: '#fff' };

  $effect(() => {
    layout.spacing = spacing;
    layout.set(graph);
    byId = new Map(graph.nodes.map(n => [n.id, n]));
    neighbours = new Map();
    for (const e of graph.edges) {
      if (!neighbours.has(e.from)) neighbours.set(e.from, new Set());
      if (!neighbours.has(e.to)) neighbours.set(e.to, new Set());
      neighbours.get(e.from)!.add(e.to);
      neighbours.get(e.to)!.add(e.from);
    }
    if (hover && !byId.has(hover.id)) hover = null;
    fitted = false;
    // Settle most of the way at once, so the first picture is calm.
    layout.settle(graph.nodes.length > 1500 ? 40 : 120);
    wake();
  });

  $effect(() => { void current; void highlight; wake(); });

  function readColours() {
    if (!box) return;
    const css = getComputedStyle(box);
    const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    colours = {
      dot: v('--side-accent', colours.dot),
      accent: v('--side-accent', colours.accent),
      line: v('--side-border', colours.line),
      text: v('--side-fg', colours.text),
      muted: v('--side-muted', colours.muted),
      bg: v('--side-bg', colours.bg),
    };
  }

  function wake() {
    if (!frame && typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(tick);
  }

  function tick() {
    frame = 0;
    const moving = layout.step();
    if (!fitted) fit();
    draw();
    if (moving || dragging) wake();
  }

  /** Zooms to show every dot. */
  export function fit() {
    if (!canvas) return;
    const b = layout.bounds();
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!b || !w || !h) return;
    const pad = 40;
    const k = Math.min(2, Math.max(0.05, Math.min((w - pad * 2) / Math.max(1, b.maxX - b.minX), (h - pad * 2) / Math.max(1, b.maxY - b.minY))));
    view = { k, x: w / 2 - ((b.minX + b.maxX) / 2) * k, y: h / 2 - ((b.minY + b.maxY) / 2) * k };
    fitted = true;
  }

  function draw() {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.translate(view.x, view.y);
    ctx.scale(view.k, view.k);
    const lit = hover ? new Set([hover.id, ...(neighbours.get(hover.id) ?? [])]) : null;
    const q = highlight.trim().toLowerCase();
    // Lines.
    ctx.lineWidth = 1 / view.k;
    for (const e of graph.edges) {
      const a = layout.points.get(e.from), b = layout.points.get(e.to);
      if (!a || !b) continue;
      const on = lit && (e.from === hover!.id || e.to === hover!.id);
      ctx.globalAlpha = lit && !on ? 0.15 : on ? 0.9 : 0.55;
      ctx.strokeStyle = on ? colours.accent : colours.line;
      ctx.lineWidth = (on ? 2 : 1 + Math.min(2, (e.links - 1) * 0.5)) / view.k;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // Dots.
    for (const n of graph.nodes) {
      const p = layout.points.get(n.id);
      if (!p) continue;
      const r = nodeRadius(n);
      const dim = (lit && !lit.has(n.id)) || (q && !nodeLabel(n).toLowerCase().includes(q));
      ctx.globalAlpha = dim ? 0.2 : 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      if (n.missing) {
        ctx.lineWidth = 1.5 / view.k;
        ctx.strokeStyle = colours.muted;
        ctx.setLineDash([3 / view.k, 2 / view.k]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = n.note ? colours.dot : colours.muted;
        ctx.fill();
      }
      if (n.id === current) {
        ctx.lineWidth = 2.5 / view.k;
        ctx.strokeStyle = colours.text;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 3 / view.k + 1, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Names: all from labelZoom up, else only the lit ones and the open note.
    ctx.font = `${12 / view.k}px Inter, "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const n of graph.nodes) {
      const p = layout.points.get(n.id);
      if (!p) continue;
      const show = view.k >= labelZoom || n.id === current || (lit && lit.has(n.id)) || (q && nodeLabel(n).toLowerCase().includes(q));
      if (!show) continue;
      const dim = lit && !lit.has(n.id);
      ctx.globalAlpha = dim ? 0.25 : 1;
      ctx.fillStyle = n.missing ? colours.muted : colours.text;
      ctx.fillText(nodeLabel(n), p.x, p.y + nodeRadius(n) + 3 / view.k);
    }
    ctx.globalAlpha = 1;
  }

  // ---- Pointer --------------------------------------------------------------------------------

  let dragging: { id: string | null; x: number; y: number; moved: boolean; startX: number; startY: number } | null = null;

  function toWorld(ev: { clientX: number; clientY: number }) {
    const r = canvas!.getBoundingClientRect();
    return { x: (ev.clientX - r.left - view.x) / view.k, y: (ev.clientY - r.top - view.y) / view.k };
  }

  function nodeAt(ev: { clientX: number; clientY: number }): GraphNode | null {
    const w = toWorld(ev);
    let best: GraphNode | null = null;
    let bestD = Infinity;
    for (const n of graph.nodes) {
      const p = layout.points.get(n.id);
      if (!p) continue;
      const d = Math.hypot(p.x - w.x, p.y - w.y);
      const hit = nodeRadius(n) + 4 / view.k;
      if (d <= hit && d < bestD) { best = n; bestD = d; }
    }
    return best;
  }

  function down(ev: PointerEvent) {
    if (ev.button !== 0) return;
    canvas!.setPointerCapture(ev.pointerId);
    const n = nodeAt(ev);
    dragging = { id: n?.id ?? null, x: ev.clientX, y: ev.clientY, moved: false, startX: ev.clientX, startY: ev.clientY };
    if (n) { layout.points.get(n.id)!.fixed = true; }
  }

  function move(ev: PointerEvent) {
    if (!dragging) {
      const n = nodeAt(ev);
      if (n?.id !== hover?.id) { hover = n; wake(); }
      canvas!.style.cursor = n ? 'pointer' : 'grab';
      return;
    }
    const dx = ev.clientX - dragging.x, dy = ev.clientY - dragging.y;
    dragging.x = ev.clientX; dragging.y = ev.clientY;
    if (Math.hypot(ev.clientX - dragging.startX, ev.clientY - dragging.startY) > 3) dragging.moved = true;
    if (dragging.id) {
      const p = layout.points.get(dragging.id);
      if (p) { const w = toWorld(ev); p.x = w.x; p.y = w.y; layout.heat(0.2); }
    } else {
      view = { ...view, x: view.x + dx, y: view.y + dy };
      canvas!.style.cursor = 'grabbing';
    }
    wake();
  }

  function up(ev: PointerEvent) {
    const d = dragging;
    dragging = null;
    if (!d) return;
    if (d.id) { const p = layout.points.get(d.id); if (p) p.fixed = false; }
    if (!d.moved && d.id) {
      const n = byId.get(d.id);
      if (n?.path) onOpen(n.path, ev.ctrlKey || ev.metaKey);
      else if (n?.missing && onCreate) onCreate(n.name ?? n.id.slice(1));
    }
    wake();
  }

  function wheel(ev: WheelEvent) {
    ev.preventDefault();
    const r = canvas!.getBoundingClientRect();
    const mx = ev.clientX - r.left, my = ev.clientY - r.top;
    const k = Math.min(6, Math.max(0.03, view.k * Math.exp(-ev.deltaY * 0.0015)));
    view = { k, x: mx - ((mx - view.x) / view.k) * k, y: my - ((my - view.y) / view.k) * k };
    wake();
  }

  export function zoomBy(f: number) {
    if (!canvas) return;
    const mx = canvas.clientWidth / 2, my = canvas.clientHeight / 2;
    const k = Math.min(6, Math.max(0.03, view.k * f));
    view = { k, x: mx - ((mx - view.x) / view.k) * k, y: my - ((my - view.y) / view.k) * k };
    wake();
  }

  onMount(() => {
    readColours();
    const ro = new ResizeObserver(() => { fitted = false; wake(); });
    if (box) ro.observe(box);
    const theme = new MutationObserver(() => { readColours(); wake(); });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    canvas?.addEventListener('wheel', wheel, { passive: false });
    wake();
    return () => { ro.disconnect(); theme.disconnect(); canvas?.removeEventListener('wheel', wheel); if (frame) cancelAnimationFrame(frame); };
  });
</script>

<div class="graph" bind:this={box}>
  <canvas
    bind:this={canvas}
    aria-label="Graph of notes and links"
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={() => (dragging = null)}
    onpointerleave={() => { if (!dragging && hover) { hover = null; wake(); } }}
  ></canvas>
  {#if hover}
    <div class="tip">{hover.missing ? `${nodeLabel(hover)} (no note yet${onCreate ? ': click to create' : ''})` : hover.path}</div>
  {/if}
</div>

<style>
  .graph { position: relative; width: 100%; height: 100%; min-height: 120px; overflow: hidden; }
  canvas { display: block; width: 100%; height: 100%; cursor: grab; touch-action: none; }
  .tip {
    position: absolute; left: 8px; bottom: 8px; max-width: calc(100% - 16px); padding: 3px 8px; pointer-events: none;
    font-size: 11px; color: var(--side-fg); background: var(--side-input); border: 1px solid var(--side-border); border-radius: 5px;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
</style>
