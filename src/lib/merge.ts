/**
 * Three-way merge of whole lines (Viewer 0.69.0, autosave step 2): a private draft and the newer
 * version saved meanwhile, both started from the same base. A change made on only one side is
 * taken; the same change on both sides is taken once; a place changed differently on both sides
 * (or changes touching each other) is a clash, which keeps the draft's lines there.
 */

export interface MergeResult {
  /** The merged text (the draft's lines where they clash). */
  text: string;
  /** How many places clash. */
  clashes: number;
  /** 1-based line numbers in `text` where each clash starts. */
  clashLines: number[];
}

interface Hunk { start: number; end: number; lines: string[] }

/** Lines with their endings, so joining gives the text back exactly. */
function splitLines(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

/** Most lines compared pairwise in the middle of a diff before giving up. */
const MAX_CELLS = 4_000_000;

/** What `other` changed in `base`, as replaced base ranges; null when too big to compare. */
function hunks(base: string[], other: string[]): Hunk[] | null {
  let pre = 0;
  while (pre < base.length && pre < other.length && base[pre] === other[pre]) pre++;
  let suf = 0;
  while (suf < base.length - pre && suf < other.length - pre && base[base.length - 1 - suf] === other[other.length - 1 - suf]) suf++;
  const a = base.slice(pre, base.length - suf);
  const b = other.slice(pre, other.length - suf);
  if (!a.length && !b.length) return [];
  if (a.length * b.length > MAX_CELLS) return null;
  // Longest common subsequence, filled from the end.
  const w = b.length + 1;
  const lcs = new Uint32Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i * w + j] = a[i] === b[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    }
  }
  const out: Hunk[] = [];
  let i = 0, j = 0;
  let open: Hunk | null = null;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      if (open) { out.push(open); open = null; }
      i++; j++;
    } else if (j < b.length && (i >= a.length || lcs[i * w + j + 1] >= lcs[(i + 1) * w + j])) {
      open ??= { start: pre + i, end: pre + i, lines: [] };
      open.lines.push(b[j++]);
    } else {
      open ??= { start: pre + i, end: pre + i, lines: [] };
      open.end = pre + ++i;
    }
  }
  if (open) out.push(open);
  return out;
}

/** The base range [start, end) as one side has it, with that side's hunks inside it applied. */
function sideOf(base: string[], start: number, end: number, side: Hunk[]): string[] {
  const out: string[] = [];
  let at = start;
  for (const h of side) {
    out.push(...base.slice(at, h.start), ...h.lines);
    at = h.end;
  }
  out.push(...base.slice(at, end));
  return out;
}

/** Merges `mine` and `theirs`, both edited from `base`. Null when the texts are too big to compare. */
export function merge3(base: string, mine: string, theirs: string): MergeResult | null {
  const b = splitLines(base);
  const m = hunks(b, splitLines(mine));
  const t = hunks(b, splitLines(theirs));
  if (!m || !t) return null;
  const all = [...m.map(h => ({ h, mine: true })), ...t.map(h => ({ h, mine: false }))]
    .sort((x, y) => x.h.start - y.h.start || x.h.end - y.h.end);
  const out: string[] = [];
  const clashLines: number[] = [];
  let at = 0;
  let k = 0;
  while (k < all.length) {
    // A group: hunks whose base ranges overlap or touch (touching counts, as in Git).
    let start = all[k].h.start, end = all[k].h.end;
    const mineIn: Hunk[] = [], theirsIn: Hunk[] = [];
    while (k < all.length && (all[k].h.start <= end || (mineIn.length + theirsIn.length === 0))) {
      const { h, mine: isMine } = all[k];
      (isMine ? mineIn : theirsIn).push(h);
      end = Math.max(end, h.end);
      start = Math.min(start, h.start);
      k++;
    }
    out.push(...b.slice(at, start));
    const ours = sideOf(b, start, end, mineIn);
    if (!theirsIn.length) out.push(...ours);
    else if (!mineIn.length) out.push(...sideOf(b, start, end, theirsIn));
    else {
      const theirLines = sideOf(b, start, end, theirsIn);
      if (ours.join('') !== theirLines.join('')) clashLines.push(out.length + 1);
      out.push(...ours);
    }
    at = end;
  }
  out.push(...b.slice(at));
  return { text: out.join(''), clashes: clashLines.length, clashLines };
}
