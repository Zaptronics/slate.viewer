// The graph (0.98.0, Obsidian release H): every note as a dot and every link as a line, from the
// links index (Metatrash 0.141.0 GET .../graph; the desktop reads the folder, src-tauri notes.rs
// graph). This file has the parts that are only sums: the graph around one note, the filters, and
// the layout (a force simulation: links pull, dots push apart, a light pull to the middle). No
// imports, so tests/graph.test.mjs can run it in Node.

export interface GraphNode {
  /** The file's path, or "?" + lower-case name for a wiki link that finds nothing yet. */
  id: string;
  path?: string;
  name?: string;
  missing?: boolean;
  /** A Markdown note (else an attachment such as a picture, or missing). */
  note?: boolean;
  tags?: string[];
  links: number;
}
export interface GraphEdge { from: string; to: string; links: number }
export interface GraphInfo { nodes: GraphNode[]; edges: GraphEdge[]; truncated?: boolean }

export interface GraphFilter {
  /** Only dots whose name or path holds this (and the lines between them). */
  query?: string;
  /** Only notes carrying this tag (or one nested under it). */
  tag?: string;
  /** Show pictures and other files the notes link to. */
  attachments?: boolean;
  /** Show wiki links that find no note yet. */
  missing?: boolean;
  /** Show notes with no links at all. */
  orphans?: boolean;
}

/** What a dot is called: the file name without .md, or the missing link's name. */
export function nodeLabel(n: GraphNode): string {
  if (!n.path) return n.name ?? n.id.replace(/^\?/, '');
  const base = n.path.slice(n.path.lastIndexOf('/') + 1);
  return n.note ? base.replace(/\.(md|markdown|mdown|mkd)$/i, '') : base;
}

function hasTag(tags: string[] | undefined, tag: string): boolean {
  const want = tag.replace(/^#/, '').toLowerCase();
  return (tags ?? []).some(t => {
    const l = t.toLowerCase();
    return l === want || l.startsWith(`${want}/`);
  });
}

/** Keeps only the edges whose ends are both in `keep`, and recounts each dot's links. */
function restrict(g: GraphInfo, keep: Set<string>): GraphInfo {
  const edges = g.edges.filter(e => keep.has(e.from) && keep.has(e.to));
  const count = new Map<string, number>();
  for (const e of edges) {
    count.set(e.from, (count.get(e.from) ?? 0) + e.links);
    count.set(e.to, (count.get(e.to) ?? 0) + e.links);
  }
  const nodes = g.nodes.filter(n => keep.has(n.id)).map(n => ({ ...n, links: count.get(n.id) ?? 0 }));
  return { nodes, edges, truncated: g.truncated };
}

/** The graph with the filter's dots only. */
export function filterGraph(g: GraphInfo, f: GraphFilter): GraphInfo {
  const q = (f.query ?? '').trim().toLowerCase();
  const tag = (f.tag ?? '').trim();
  const keep = new Set<string>();
  for (const n of g.nodes) {
    if (n.missing && !f.missing) continue;
    if (!n.missing && !n.note && !f.attachments) continue;
    if (tag && (!n.note || !hasTag(n.tags, tag))) continue;
    if (q && !nodeLabel(n).toLowerCase().includes(q) && !(n.path ?? '').toLowerCase().includes(q)) continue;
    keep.add(n.id);
  }
  let out = restrict(g, keep);
  if (!f.orphans) {
    const linked = new Set(out.nodes.filter(n => n.links > 0).map(n => n.id));
    out = restrict(out, linked);
  }
  return out;
}

/** The notes within `depth` links of `center` (either way), like Obsidian's local graph. */
export function localGraph(g: GraphInfo, center: string, depth = 1): GraphInfo {
  if (!g.nodes.some(n => n.id === center)) return { nodes: [], edges: [] };
  const near = new Map<string, Set<string>>();
  for (const e of g.edges) {
    if (!near.has(e.from)) near.set(e.from, new Set());
    if (!near.has(e.to)) near.set(e.to, new Set());
    near.get(e.from)!.add(e.to);
    near.get(e.to)!.add(e.from);
  }
  const keep = new Set([center]);
  let ring = [center];
  for (let d = 0; d < depth; d++) {
    const next: string[] = [];
    for (const id of ring) for (const o of near.get(id) ?? []) if (!keep.has(o)) { keep.add(o); next.push(o); }
    ring = next;
  }
  return restrict(g, keep);
}

// ---- Layout -----------------------------------------------------------------------------------

export interface Point { x: number; y: number; vx: number; vy: number; fixed?: boolean }

/** A seeded random number in [0, 1), so the same graph starts the same way every time. */
function seeded(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}

/**
 * The force layout. Dots keep their places across a new graph (by id), so a change doesn't throw
 * the picture about; new dots start beside a neighbour. Pushing apart only looks at nearby dots
 * (a grid of cells), so thousands of dots stay quick.
 */
export class GraphLayout {
  points = new Map<string, Point>();
  private ids: string[] = [];
  private edges: Array<[string, string, number]> = [];
  alpha = 1;

  constructor(public spacing = 60) {}

  set(g: GraphInfo): void {
    const old = this.points;
    this.points = new Map();
    this.ids = g.nodes.map(n => n.id);
    this.edges = g.edges.map(e => [e.from, e.to, e.links]);
    const near = new Map<string, string>();
    for (const e of g.edges) { if (!near.has(e.to)) near.set(e.to, e.from); if (!near.has(e.from)) near.set(e.from, e.to); }
    const n = this.ids.length;
    this.ids.forEach((id, i) => {
      const was = old.get(id);
      if (was) { this.points.set(id, was); return; }
      const by = near.get(id);
      const anchor = by ? old.get(by) : undefined;
      const a = seeded(id) * Math.PI * 2;
      if (anchor) {
        this.points.set(id, { x: anchor.x + Math.cos(a) * this.spacing, y: anchor.y + Math.sin(a) * this.spacing, vx: 0, vy: 0 });
      } else {
        // A spiral, so the first picture is already spread out.
        const r = this.spacing * Math.sqrt(i + 0.5) * 0.9;
        const t = i * 2.399963 + a * 0.1;
        this.points.set(id, { x: Math.cos(t) * r, y: Math.sin(t) * r, vx: 0, vy: 0 });
      }
    });
    this.alpha = old.size && n ? Math.max(this.alpha, 0.5) : 1;
  }

  /** One step of the simulation; false once it has settled. */
  step(): boolean {
    if (this.alpha < 0.005 || this.ids.length === 0) return false;
    const pts = this.points;
    const s = this.spacing;
    const cell = s * 2;
    const grid = new Map<string, string[]>();
    for (const id of this.ids) {
      const p = pts.get(id)!;
      const k = `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)}`;
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(id);
    }
    // Push apart (nearby cells only).
    for (const id of this.ids) {
      const p = pts.get(id)!;
      const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        for (const o of grid.get(`${cx + dx},${cy + dy}`) ?? []) {
          if (o <= id) continue;
          const q = pts.get(o)!;
          let ddx = p.x - q.x, ddy = p.y - q.y;
          let d2 = ddx * ddx + ddy * ddy;
          if (d2 < 0.01) { ddx = seeded(id + o) - 0.5; ddy = seeded(o + id) - 0.5; d2 = ddx * ddx + ddy * ddy; }
          if (d2 > cell * cell) continue;
          const f = (s * s) / d2 * 0.08 * this.alpha;
          p.vx += ddx * f; p.vy += ddy * f; q.vx -= ddx * f; q.vy -= ddy * f;
        }
      }
    }
    // Links pull together.
    for (const [a, b] of this.edges) {
      const p = pts.get(a), q = pts.get(b);
      if (!p || !q) continue;
      const ddx = q.x - p.x, ddy = q.y - p.y;
      const d = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
      const f = ((d - s) / d) * 0.06 * this.alpha;
      p.vx += ddx * f; p.vy += ddy * f; q.vx -= ddx * f; q.vy -= ddy * f;
    }
    // A light pull to the middle keeps loose groups on screen.
    for (const id of this.ids) {
      const p = pts.get(id)!;
      p.vx -= p.x * 0.004 * this.alpha;
      p.vy -= p.y * 0.004 * this.alpha;
      if (p.fixed) { p.vx = 0; p.vy = 0; continue; }
      const v = Math.hypot(p.vx, p.vy);
      const max = s * 0.5;
      if (v > max) { p.vx *= max / v; p.vy *= max / v; }
      p.x += p.vx; p.y += p.vy;
      p.vx *= 0.6; p.vy *= 0.6;
    }
    this.alpha *= 0.985;
    return true;
  }

  /** Runs the simulation for up to `steps` steps at once (tests, and a first settle). */
  settle(steps = 300): void {
    for (let i = 0; i < steps && this.step(); i++) { /* settling */ }
  }

  /** Wakes the simulation after a drag or a new graph. */
  heat(alpha = 0.3): void { this.alpha = Math.max(this.alpha, alpha); }

  /** The box around every dot. */
  bounds(): { minX: number; minY: number; maxX: number; maxY: number } | null {
    let b: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
    for (const p of this.points.values()) {
      if (!b) b = { minX: p.x, minY: p.y, maxX: p.x, maxY: p.y };
      else { b.minX = Math.min(b.minX, p.x); b.minY = Math.min(b.minY, p.y); b.maxX = Math.max(b.maxX, p.x); b.maxY = Math.max(b.maxY, p.y); }
    }
    return b;
  }
}

/** A dot's radius from its links: 4 for none, growing slowly. */
export function nodeRadius(n: GraphNode): number {
  return 4 + Math.min(10, Math.sqrt(n.links) * 1.6);
}
