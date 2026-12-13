// Canvas boards (0.98.0, Obsidian release H): `.canvas` files in the open JSON Canvas format
// (jsoncanvas.org, version 1.0, the one Obsidian writes), so a vault's boards open here as they are.
// A board has cards (text, a file such as a note or picture, a web link, a group around others)
// placed freely, and lines between them. This file reads and writes the format and does the sums
// for the board view (CanvasView.svelte). Anything we don't know (keys a plugin added) is kept as
// it was. Written like Obsidian: tabs, one card or line per row, so changes diff well in History.
// No imports, so tests/canvas.test.mjs runs it in Node.

export type CanvasNodeType = 'text' | 'file' | 'link' | 'group';
export type Side = 'top' | 'right' | 'bottom' | 'left';

export interface CanvasNode {
  id: string;
  type: CanvasNodeType | string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** "1"…"6" (Obsidian's red, orange, yellow, green, cyan, purple) or "#rrggbb". */
  color?: string;
  text?: string;
  /** The file's path from the top of the vault (space), and a #heading or #^block in it. */
  file?: string;
  subpath?: string;
  url?: string;
  label?: string;
  background?: string;
  backgroundStyle?: string;
  [key: string]: unknown;
}

export interface CanvasEdge {
  id: string;
  fromNode: string;
  toNode: string;
  fromSide?: Side;
  toSide?: Side;
  fromEnd?: 'none' | 'arrow';
  toEnd?: 'none' | 'arrow';
  color?: string;
  label?: string;
  [key: string]: unknown;
}

export interface CanvasDoc {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  /** Other top-level keys, kept. */
  extra: Record<string, unknown>;
}

export class CanvasError extends Error {}

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** Reads a board. An empty file is an empty board; text that isn't a board throws CanvasError. */
export function parseCanvas(text: string): CanvasDoc {
  if (!text.trim()) return { nodes: [], edges: [], extra: {} };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new CanvasError(`This board's text isn't valid JSON (${(error as Error).message}). Fix it in View › Source.`);
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new CanvasError("This file isn't a canvas board.");
  const { nodes, edges, ...extra } = raw as Record<string, unknown>;
  const seen = new Set<string>();
  const outNodes: CanvasNode[] = [];
  for (const n of Array.isArray(nodes) ? nodes : []) {
    if (!n || typeof n !== 'object') continue;
    const node = n as Record<string, unknown>;
    const id = typeof node.id === 'string' && node.id ? node.id : newId(seen);
    if (seen.has(id)) continue;
    seen.add(id);
    outNodes.push({
      ...node,
      id,
      type: typeof node.type === 'string' ? node.type : 'text',
      x: num(node.x, 0), y: num(node.y, 0),
      width: Math.max(1, num(node.width, 250)), height: Math.max(1, num(node.height, 60)),
    } as CanvasNode);
  }
  const outEdges: CanvasEdge[] = [];
  const edgeIds = new Set<string>();
  for (const e of Array.isArray(edges) ? edges : []) {
    if (!e || typeof e !== 'object') continue;
    const edge = e as Record<string, unknown>;
    if (typeof edge.fromNode !== 'string' || typeof edge.toNode !== 'string') continue;
    const id = typeof edge.id === 'string' && edge.id ? edge.id : newId(new Set([...seen, ...edgeIds]));
    if (edgeIds.has(id)) continue;
    edgeIds.add(id);
    outEdges.push({ ...edge, id } as CanvasEdge);
  }
  return { nodes: outNodes, edges: outEdges, extra };
}

/** Writes a board like Obsidian does: tab indents, one card or line per row. */
export function stringifyCanvas(doc: CanvasDoc): string {
  const rows = (items: unknown[]) => items.map(i => `\t\t${JSON.stringify(i)}`).join(',\n');
  const parts = [
    `\t"nodes":[${doc.nodes.length ? `\n${rows(doc.nodes)}\n\t` : ''}]`,
    `\t"edges":[${doc.edges.length ? `\n${rows(doc.edges)}\n\t` : ''}]`,
    ...Object.entries(doc.extra).map(([k, v]) => `\t${JSON.stringify(k)}:${JSON.stringify(v)}`),
  ];
  return `{\n${parts.join(',\n')}\n}`;
}

/** A new id like Obsidian's: 16 hex digits, not in `taken`. */
export function newId(taken: Set<string> | { has(id: string): boolean } = new Set()): string {
  for (;;) {
    let id = '';
    for (let i = 0; i < 16; i++) id += Math.floor(Math.random() * 16).toString(16);
    if (!taken.has(id)) return id;
  }
}

export const PRESET_COLOURS: Record<string, string> = {
  '1': '#e03e3e', '2': '#e8833a', '3': '#d9a821', '4': '#3fa34d', '5': '#2b9cb3', '6': '#8a5cd8',
};
export const COLOUR_NAMES: Record<string, string> = { '1': 'Red', '2': 'Orange', '3': 'Yellow', '4': 'Green', '5': 'Cyan', '6': 'Purple' };

/** A card's or line's colour as CSS, or null for the default. Only #rgb/#rrggbb and the presets. */
export function colourOf(color: unknown): string | null {
  if (typeof color !== 'string') return null;
  if (PRESET_COLOURS[color]) return PRESET_COLOURS[color];
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color) ? color : null;
}

/** Snaps to the board's 20-point grid, as Obsidian does. */
export const snap = (v: number, grid = 20) => Math.round(v / grid) * grid;

export function nodeById(doc: CanvasDoc, id: string): CanvasNode | undefined {
  return doc.nodes.find(n => n.id === id);
}

/** Where a line leaves a card: the middle of the side (or the side facing the other card). */
export function anchor(n: CanvasNode, side: Side): { x: number; y: number } {
  switch (side) {
    case 'top': return { x: n.x + n.width / 2, y: n.y };
    case 'bottom': return { x: n.x + n.width / 2, y: n.y + n.height };
    case 'left': return { x: n.x, y: n.y + n.height / 2 };
    default: return { x: n.x + n.width, y: n.y + n.height / 2 };
  }
}

/** The side of `from` that faces `to`. */
export function facingSide(from: CanvasNode, to: CanvasNode): Side {
  const dx = to.x + to.width / 2 - (from.x + from.width / 2);
  const dy = to.y + to.height / 2 - (from.y + from.height / 2);
  if (Math.abs(dx) * from.height > Math.abs(dy) * from.width) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'bottom' : 'top';
}

const SIDE_VECTOR: Record<Side, [number, number]> = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };

/** The line's path (SVG "d"): a curve leaving and entering square to the sides, and its middle. */
export function edgePath(doc: CanvasDoc, e: CanvasEdge): { d: string; mid: { x: number; y: number }; end: { x: number; y: number; angle: number }; start: { x: number; y: number; angle: number } } | null {
  const a = nodeById(doc, e.fromNode), b = nodeById(doc, e.toNode);
  if (!a || !b) return null;
  const fs = e.fromSide ?? facingSide(a, b), ts = e.toSide ?? facingSide(b, a);
  const p = anchor(a, fs), q = anchor(b, ts);
  const dist = Math.hypot(q.x - p.x, q.y - p.y);
  const pull = Math.max(30, Math.min(150, dist * 0.4));
  const c1 = { x: p.x + SIDE_VECTOR[fs][0] * pull, y: p.y + SIDE_VECTOR[fs][1] * pull };
  const c2 = { x: q.x + SIDE_VECTOR[ts][0] * pull, y: q.y + SIDE_VECTOR[ts][1] * pull };
  const at = (t: number) => {
    const u = 1 - t;
    return {
      x: u * u * u * p.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * q.x,
      y: u * u * u * p.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * q.y,
    };
  };
  return {
    d: `M${p.x},${p.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${q.x},${q.y}`,
    mid: at(0.5),
    end: { ...q, angle: Math.atan2(q.y - c2.y, q.x - c2.x) },
    start: { ...p, angle: Math.atan2(p.y - c1.y, p.x - c1.x) },
  };
}

/** The box around every card, or null for an empty board. */
export function boardBounds(doc: CanvasDoc): { x: number; y: number; width: number; height: number } | null {
  if (!doc.nodes.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const n of doc.nodes) {
    minX = Math.min(minX, n.x); minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width); maxY = Math.max(maxY, n.y + n.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Cards drawn back to front: groups first (biggest first), then the rest in file order. */
export function drawOrder(doc: CanvasDoc): CanvasNode[] {
  const groups = doc.nodes.filter(n => n.type === 'group').sort((a, b) => b.width * b.height - a.width * a.height);
  return [...groups, ...doc.nodes.filter(n => n.type !== 'group')];
}

/** The cards wholly inside a group (they move with it). */
export function insideGroup(doc: CanvasDoc, group: CanvasNode): CanvasNode[] {
  return doc.nodes.filter(n => n.id !== group.id && n.x >= group.x && n.y >= group.y && n.x + n.width <= group.x + group.width && n.y + n.height <= group.y + group.height);
}

// ---- Changes (each returns a new board; the old one is untouched, for undo) -------------------

const clone = (doc: CanvasDoc): CanvasDoc => ({ nodes: doc.nodes.map(n => ({ ...n })), edges: doc.edges.map(e => ({ ...e })), extra: doc.extra });

export function addNode(doc: CanvasDoc, node: Omit<CanvasNode, 'id'> & { id?: string }): { doc: CanvasDoc; id: string } {
  const out = clone(doc);
  const id = node.id ?? newId(new Set([...doc.nodes.map(n => n.id), ...doc.edges.map(e => e.id)]));
  out.nodes.push({ ...node, id } as CanvasNode);
  return { doc: out, id };
}

/** Moves cards by (dx, dy), snapped; a moved group takes the cards inside it along. */
export function moveNodes(doc: CanvasDoc, ids: string[], dx: number, dy: number, grid = 20): CanvasDoc {
  const out = clone(doc);
  const moving = new Set(ids);
  for (const id of ids) {
    const g = nodeById(doc, id);
    if (g?.type === 'group') for (const n of insideGroup(doc, g)) moving.add(n.id);
  }
  const sx = grid ? snap(dx, grid) : dx, sy = grid ? snap(dy, grid) : dy;
  for (const n of out.nodes) if (moving.has(n.id)) { n.x += sx; n.y += sy; }
  return out;
}

export function resizeNode(doc: CanvasDoc, id: string, width: number, height: number, grid = 20): CanvasDoc {
  const out = clone(doc);
  const n = nodeById(out, id);
  if (n) {
    n.width = Math.max(grid || 20, grid ? snap(width, grid) : width);
    n.height = Math.max(grid || 20, grid ? snap(height, grid) : height);
  }
  return out;
}

export function updateNode(doc: CanvasDoc, id: string, change: Partial<CanvasNode>): CanvasDoc {
  const out = clone(doc);
  const n = nodeById(out, id);
  if (n) {
    Object.assign(n, change);
    for (const [k, v] of Object.entries(change)) if (v === undefined) delete n[k];
  }
  return out;
}

export function updateEdge(doc: CanvasDoc, id: string, change: Partial<CanvasEdge>): CanvasDoc {
  const out = clone(doc);
  const e = out.edges.find(x => x.id === id);
  if (e) {
    Object.assign(e, change);
    for (const [k, v] of Object.entries(change)) if (v === undefined) delete e[k];
  }
  return out;
}

/** Removes cards (and their lines) and lines. */
export function removeItems(doc: CanvasDoc, ids: string[]): CanvasDoc {
  const gone = new Set(ids);
  return {
    nodes: doc.nodes.filter(n => !gone.has(n.id)).map(n => ({ ...n })),
    edges: doc.edges.filter(e => !gone.has(e.id) && !gone.has(e.fromNode) && !gone.has(e.toNode)).map(e => ({ ...e })),
    extra: doc.extra,
  };
}

/** Adds a line from one card to another (arrow at the end, as Obsidian draws them). */
export function connect(doc: CanvasDoc, from: string, to: string, fromSide?: Side, toSide?: Side): { doc: CanvasDoc; id: string | null } {
  if (from === to || !nodeById(doc, from) || !nodeById(doc, to)) return { doc, id: null };
  const out = clone(doc);
  const id = newId(new Set([...doc.nodes.map(n => n.id), ...doc.edges.map(e => e.id)]));
  const edge: CanvasEdge = { id, fromNode: from, toNode: to };
  if (fromSide) edge.fromSide = fromSide;
  if (toSide) edge.toSide = toSide;
  out.edges.push(edge);
  return { doc: out, id };
}

/** A file card's kind, by its name. */
export function fileKind(file: string): 'note' | 'picture' | 'pdf' | 'canvas' | 'other' {
  const lower = file.toLowerCase();
  if (/\.(md|markdown|mdown|mkd)$/.test(lower)) return 'note';
  if (/\.(png|jpe?g|gif|webp|svg|bmp|avif)$/.test(lower)) return 'picture';
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.canvas')) return 'canvas';
  return 'other';
}

/** The part of a note a file card shows: from its #heading (to the next heading as big), or all. */
export function noteSection(text: string, subpath = ''): string {
  const want = subpath.replace(/^#/, '').trim();
  if (!want || want.startsWith('^')) return text;
  const lines = text.split('\n');
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  let start = -1, level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(lines[i]);
    if (m && norm(m[2]) === norm(want)) { start = i; level = m[1].length; break; }
  }
  if (start < 0) return text;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const m = /^(#{1,6})\s/.exec(lines[i]);
    if (m && m[1].length <= level) { end = i; break; }
  }
  return lines.slice(start, end).join('\n');
}
