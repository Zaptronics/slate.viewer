// Importing an Obsidian vault from a zip (0.88.0, Obsidian release D; Metatrash 0.131.0 import).
//
// A space takes a vault as a zip, at most 100 MB a request (the most Cloudflare passes). A vault
// is often bigger, so the page reads the zip's directory itself and sends the files in parts: each
// part is a new zip of whole files, made by copying each file's packed bytes as they are (nothing
// is unpacked or packed again in the browser, and nothing is read into memory: the parts are Blobs
// made of slices of the chosen file). Obsidian's own folders and zip litter are left out before
// anything is sent. The server applies the same rules again (obsidian_import.go vaultSkip);
// tests/fixtures/obsidian-vault.json holds the cases both agree on.

/** What the server answers for one part (POST .../import). */
export interface VaultSkipped { path: string; why: string; reason: string }
export interface VaultImportPart { imported: number; notes: number; attachments: number; skipped: VaultSkipped[]; newState?: string }

/** One file in a zip's directory. */
export interface ZipEntry {
  /** The path as written, cleaned ('' when it can't be a path). */
  name: string;
  raw: Uint8Array;
  flags: number;
  method: number;
  time: number;
  date: number;
  crc: number;
  packed: number;
  size: number;
  /** Where its local header starts. */
  offset: number;
  isDir: boolean;
  isLink: boolean;
}

/** A part to send: the entries, packed bytes counted. */
export interface ZipBatch { entries: ZipEntry[]; bytes: number }

/** A part's zip may be at most this big (under the server's 100 MB). */
export const MAX_PART_BYTES = 95 * 1024 * 1024;
/** Parts are made up to this size; one bigger file gets a part of its own. */
export const PART_BYTES = 48 * 1024 * 1024;

/**
 * Why a path of a vault is left out (Go vaultSkip): 'obsidian' (Obsidian's settings), 'trash'
 * (Obsidian's deleted files), 'junk' (left by the computer that made the zip; not reported),
 * 'hidden' (another name starting with a dot), else ''.
 */
export function vaultSkip(path: string): string {
  const segments = path.split('/');
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const lower = segment.toLowerCase();
    if (lower === '.obsidian') return 'obsidian';
    if (lower === '.trash') return 'trash';
    if (lower === '__macosx') return 'junk';
    if (i === segments.length - 1 && (lower === '.ds_store' || lower === 'thumbs.db' || lower === 'desktop.ini' || lower.startsWith('._'))) return 'junk';
    if (segment.startsWith('.')) return 'hidden';
  }
  return '';
}

export const SKIP_REASONS: Record<string, string> = {
  obsidian: "Obsidian's own settings; Collumii doesn't use them",
  trash: "in Obsidian's trash",
  hidden: "a hidden file (its name or a folder's starts with a dot)",
};

/** A zip entry's path, cleaned, or '' when it can't be a path (Go vaultEntryName). */
export function entryName(raw: string): string {
  let name = raw.replace(/\\/g, '/');
  while (name.startsWith('./')) name = name.slice(2);
  if (name.startsWith('/') || /^[A-Za-z]:/.test(name)) return '';
  for (const segment of name.replace(/\/$/, '').split('/')) {
    if (segment === '' || segment === '.' || segment === '..') return '';
  }
  return name.normalize('NFC');
}

const u16 = (v: DataView, at: number) => v.getUint16(at, true);
const u32 = (v: DataView, at: number) => v.getUint32(at, true);

async function bytesOf(blob: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

/** Reads a zip's directory. Zips over 4 GB (Zip64) and split zips are refused. */
export async function readZipDirectory(zip: Blob): Promise<ZipEntry[]> {
  const tailSize = Math.min(zip.size, 22 + 0xffff);
  const tail = await bytesOf(zip, zip.size - tailSize, zip.size);
  let end = -1;
  for (let i = tailSize - 22; i >= 0; i--) {
    if (u32(tail, i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error("This isn't a zip file, or it is damaged.");
  const disk = u16(tail, end + 4), count = u16(tail, end + 10), size = u32(tail, end + 12), start = u32(tail, end + 16);
  if (disk !== 0) throw new Error("Split zips can't be imported: make one zip of the vault.");
  if (count === 0xffff || size === 0xffffffff || start === 0xffffffff) {
    throw new Error('Zips over 4 GB (or with over 65,535 files) can\'t be imported: zip the vault in parts, a few folders at a time.');
  }
  const dir = await bytesOf(zip, start, start + size);
  const entries: ZipEntry[] = [];
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  let at = 0;
  for (let n = 0; n < count; n++) {
    if (at + 46 > dir.byteLength || u32(dir, at) !== 0x02014b50) throw new Error('The zip is damaged: its list of files is broken.');
    const flags = u16(dir, at + 8);
    const nameLength = u16(dir, at + 28), extraLength = u16(dir, at + 30), commentLength = u16(dir, at + 32);
    const raw = new Uint8Array(dir.buffer, dir.byteOffset + at + 46, nameLength).slice();
    let text = '';
    try { text = utf8.decode(raw); } catch { text = ''; }
    const packed = u32(dir, at + 20), unpacked = u32(dir, at + 24), offset = u32(dir, at + 42);
    if (packed === 0xffffffff || unpacked === 0xffffffff || offset === 0xffffffff) {
      throw new Error('Zips over 4 GB can\'t be imported: zip the vault in parts, a few folders at a time.');
    }
    const external = u32(dir, at + 38);
    const unixMode = external >>> 16;
    entries.push({
      name: text ? entryName(text) : '',
      raw,
      flags,
      method: u16(dir, at + 10),
      time: u16(dir, at + 12),
      date: u16(dir, at + 14),
      crc: u32(dir, at + 16),
      packed,
      size: unpacked,
      offset,
      isDir: text.endsWith('/') || text.endsWith('\\'),
      isLink: (unixMode & 0o170000) === 0o120000,
    });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/**
 * Where the vault goes inside the chosen folder: '' when every file is in one top folder (the
 * vault's own folder, which then comes along), else the zip's name without .zip, so a zip of a
 * vault's contents doesn't spill into the folder.
 */
export function vaultPrefix(entries: ZipEntry[], zipName: string): string {
  const files = entries.filter(e => !e.isDir && e.name && vaultSkip(e.name) !== 'junk');
  const tops = new Set(files.map(e => (e.name.includes('/') ? e.name.slice(0, e.name.indexOf('/')) : '')));
  if (files.length > 0 && tops.size === 1 && !tops.has('')) return '';
  const stem = zipName.replace(/\.zip$/i, '').replace(/[\\/:*?"<>|]/g, '-').trim() || 'Obsidian vault';
  return `${stem}/`;
}

/**
 * The files to send, in parts, and the ones left out before sending (paths with the prefix, as
 * the server names them). Junk is dropped without a word.
 */
export function planParts(entries: ZipEntry[], prefix: string, partBytes = PART_BYTES): { parts: ZipBatch[]; skipped: VaultSkipped[] } {
  const skipped: VaultSkipped[] = [];
  const parts: ZipBatch[] = [];
  let part: ZipBatch = { entries: [], bytes: 0 };
  for (const e of entries) {
    if (e.isDir) continue;
    if (!e.name) {
      skipped.push({ path: new TextDecoder().decode(e.raw), why: 'name', reason: 'not a name a file can have here' });
      continue;
    }
    const why = vaultSkip(e.name);
    if (why === 'junk') continue;
    const path = prefix + e.name;
    if (why) { skipped.push({ path, why, reason: SKIP_REASONS[why] }); continue; }
    if (e.isLink) { skipped.push({ path, why: 'type', reason: 'a link or special file, not an ordinary file' }); continue; }
    if (e.flags & 1) { skipped.push({ path, why: 'type', reason: 'encrypted in the zip; unzip it and zip it again without a password' }); continue; }
    if (e.method !== 0 && e.method !== 8) { skipped.push({ path, why: 'type', reason: "packed in a way the server can't unpack; zip it again with the usual settings" }); continue; }
    const cost = e.packed + 2 * (46 + new TextEncoder().encode(path).length);
    if (e.size > 100 * 1024 * 1024 || cost > MAX_PART_BYTES) {
      skipped.push({ path, why: 'size', reason: 'over 100 MB, the most one file may be' });
      continue;
    }
    if (part.entries.length > 0 && (part.bytes + cost > partBytes || part.entries.length >= 2000)) {
      parts.push(part);
      part = { entries: [], bytes: 0 };
    }
    part.entries.push(e);
    part.bytes += cost;
  }
  if (part.entries.length) parts.push(part);
  return { parts, skipped };
}

/** The packed bytes of an entry, found from its local header. */
async function packedSlice(zip: Blob, e: ZipEntry): Promise<Blob> {
  const header = await bytesOf(zip, e.offset, e.offset + 30);
  if (header.byteLength < 30 || u32(header, 0) !== 0x04034b50) throw new Error(`The zip is damaged at ${e.name}.`);
  const start = e.offset + 30 + u16(header, 26) + u16(header, 28);
  return zip.slice(start, start + e.packed);
}

/** A zip holding `entries` of `zip` under `prefix`, their packed bytes copied as they are. */
export async function buildPartZip(zip: Blob, entries: ZipEntry[], prefix: string): Promise<Blob> {
  const pieces: BlobPart[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = new TextEncoder().encode(prefix + e.name);
    // Bit 11: the name is UTF-8. Bit 3 (sizes after the data) is cleared: the sizes are known.
    const flags = (e.flags & ~0x0008 & ~0x0001) | 0x0800;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, flags, true);
    local.setUint16(8, e.method, true);
    local.setUint16(10, e.time, true);
    local.setUint16(12, e.date, true);
    local.setUint32(14, e.crc, true);
    local.setUint32(18, e.packed, true);
    local.setUint32(22, e.size, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    pieces.push(local.buffer, name as Uint8Array<ArrayBuffer>, await packedSlice(zip, e));
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, flags, true);
    c.setUint16(10, e.method, true);
    c.setUint16(12, e.time, true);
    c.setUint16(14, e.date, true);
    c.setUint32(16, e.crc, true);
    c.setUint32(20, e.packed, true);
    c.setUint32(24, e.size, true);
    c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    const row = new Uint8Array(new ArrayBuffer(46 + name.length));
    row.set(new Uint8Array(c.buffer), 0);
    row.set(name, 46);
    central.push(row);
    offset += 30 + name.length + e.packed;
  }
  const centralSize = central.reduce((n, r) => n + r.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...pieces, ...central, end.buffer], { type: 'application/zip' });
}

/** What a whole import came to. */
export interface VaultImportTotal { folder: string; imported: number; notes: number; attachments: number; skipped: VaultSkipped[]; parts: number }

/**
 * Imports the vault in `zip` into `folder` ('' or ending in /): reads its directory, sends it in
 * parts with `send`, and adds up the answers. `progress` hears (part, parts, sent bytes, all bytes).
 * Returns the folder the vault landed in (relative, ending in / or '') and the totals.
 */
export async function importVaultZip(
  zip: File,
  folder: string,
  send: (part: Blob, progress: (sent: number) => void) => Promise<VaultImportPart>,
  progress: (part: number, parts: number, sent: number, total: number) => void,
  partBytes = PART_BYTES,
): Promise<VaultImportTotal> {
  const entries = await readZipDirectory(zip);
  const prefix = vaultPrefix(entries, zip.name);
  const { parts, skipped } = planParts(entries, prefix, partBytes);
  const total: VaultImportTotal = { folder: folder + (prefix || topFolder(entries)), imported: 0, notes: 0, attachments: 0, skipped, parts: parts.length };
  const all = parts.reduce((n, p) => n + p.bytes, 0);
  let done = 0;
  for (let i = 0; i < parts.length; i++) {
    const body = await buildPartZip(zip, parts[i].entries, prefix);
    progress(i + 1, parts.length, done, all);
    const answer = await send(body, sent => progress(i + 1, parts.length, done + Math.min(sent, parts[i].bytes), all));
    done += parts[i].bytes;
    total.imported += answer.imported;
    total.notes += answer.notes;
    total.attachments += answer.attachments;
    total.skipped.push(...answer.skipped);
  }
  progress(parts.length, parts.length, all, all);
  total.skipped.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return total;
}

/** The one top folder every file is in ('Vault/'), or ''. */
function topFolder(entries: ZipEntry[]): string {
  const first = entries.find(e => !e.isDir && e.name && vaultSkip(e.name) !== 'junk' && e.name.includes('/'));
  return first ? `${first.name.slice(0, first.name.indexOf('/'))}/` : '';
}
