// Files dropped from the computer, folders included (small bugs item 25, Viewer 0.66.0).
//
// A drop's `files` list has only what was dropped at the top: a dropped folder is one unreadable
// placeholder named after it, so its upload failed and nothing inside it was sent. The drop's
// `items` give each top-level thing as a file system entry, and a folder's entries can be walked.
// The entries must be taken while the drop event runs (the browser empties `items` afterwards), so
// `readDrop` takes them at once and walks them afterwards.

/** One file to upload: `path` is where it goes, relative to the folder it was dropped on. */
export type DroppedFile = { file: File; path: string };

/** What upload functions take: plain files (from a picker) or dropped ones with their sub-paths. */
export type UploadItem = File | DroppedFile;

export const asDropped = (item: UploadItem): DroppedFile => (item instanceof File ? { file: item, path: item.name } : item);

/** Names a computer keeps beside files, never worth uploading. */
const SKIPPED = /^(\.ds_store|thumbs\.db|desktop\.ini|\._.*)$/i;

/** The files of a drop, folders walked. Call it in the drop handler before anything awaits. */
export function readDrop(data: DataTransfer | null): Promise<DroppedFile[]> {
  if (!data) return Promise.resolve([]);
  const entries: FileSystemEntry[] = [];
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind !== 'file') continue;
    const entry = item.webkitGetAsEntry?.();
    if (entry) entries.push(entry);
  }
  const plain = Array.from(data.files ?? []);
  // A browser without entries (or a drop without items): the top-level files as before.
  if (!entries.length) return Promise.resolve(plain.filter(f => !SKIPPED.test(f.name)).map(f => ({ file: f, path: f.name })));
  return walk(entries, '');
}

async function walk(entries: FileSystemEntry[], prefix: string): Promise<DroppedFile[]> {
  const out: DroppedFile[] = [];
  for (const entry of entries) {
    if (SKIPPED.test(entry.name)) continue;
    const path = prefix + entry.name;
    if (entry.isFile) {
      const file = await new Promise<File | null>(resolve => (entry as FileSystemFileEntry).file(resolve, () => resolve(null)));
      if (file) out.push({ file, path });
    } else if (entry.isDirectory) {
      out.push(...(await walk(await readAll(entry as FileSystemDirectoryEntry), `${path}/`)));
    }
  }
  return out;
}

/** A folder's entries: readEntries gives them in batches (100 in Chrome) until it gives none. */
async function readAll(dir: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = dir.createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>(resolve => reader.readEntries(resolve, () => resolve([])));
    if (!batch.length) return all;
    all.push(...batch);
  }
}
