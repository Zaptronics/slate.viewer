/**
 * The open space's file list on the website, kept between refreshes (Viewer 0.52.0).
 *
 * A whole space used to be fetched 100 files a request, one request after another, on
 * every refresh: 28 requests and 3 seconds for a space of 2,787 files, after each new
 * file or folder too. Now the first listing asks for 1,000 files a page (Metatrash
 * 0.106.0; an older server refuses that, and then 100 it is), and each later refresh
 * asks only what changed since (files?since=, one small request) and applies it to the
 * kept list. The list lives in the page's memory only, never in browser storage, so
 * private file names don't stay behind on a shared computer.
 */

export interface ListedFile {
  path: string;
  virtual?: { sha256: string; size: number; type: string; textSha256?: string; source?: string; refresh?: string };
  sort?: string;
  /** A record pointer (Metatrash 0.105.0): a workflow record's task or record file, which reads as the record. */
  record?: { record: string; section?: string; form?: string };
}
export interface ListPage { state: string; files: ListedFile[]; nextCursor: string | null; removed?: string[] }
export interface ListQuery { [key: string]: string | number | undefined; limit?: number; cursor?: string; since?: string }
export interface Listed { state: string; files: Map<string, ListedFile>; truncated: boolean }

/** At most this many pages a full listing (then it says it stopped early). */
export const LIST_PAGES = 100;

/** Every file, `pages.size` a request; drops to 100 a page for a server that refuses more. */
export async function fullListing(ask: (q: ListQuery) => Promise<ListPage>, pages: { size: number }, tooLong: (error: unknown) => boolean): Promise<Listed> {
  const files = new Map<string, ListedFile>();
  let cursor: string | undefined;
  let state = '';
  let truncated = false;
  for (let page = 0; ; page++) {
    let out: ListPage;
    try {
      out = await ask({ limit: pages.size, cursor });
    } catch (error) {
      if (page > 0 || pages.size <= 100 || !tooLong(error)) throw error;
      pages.size = 100; // A server older than Metatrash 0.106.0.
      page = -1;
      continue;
    }
    state ||= out.state;
    for (const f of out.files) files.set(f.path, f);
    if (!out.nextCursor) break;
    if (page >= LIST_PAGES - 1) { truncated = true; break; }
    cursor = out.nextCursor;
  }
  return { state, files, truncated };
}

/** `kept` brought up to date with one since= request; null when only a full listing will do. */
export async function changedListing(ask: (q: ListQuery) => Promise<ListPage>, kept: Listed): Promise<Listed | null> {
  let out: ListPage;
  try {
    out = await ask({ since: kept.state });
  } catch {
    return null; // Not an earlier state of this space (say, after a restore), or a hiccup: list it all.
  }
  if (out.state === kept.state) return kept;
  const files = new Map(kept.files);
  for (const p of out.removed ?? []) files.delete(p);
  for (const f of out.files) files.set(f.path, f);
  return { state: out.state, files, truncated: kept.truncated };
}

/** The list now: changes applied to `kept` when there is a complete one, else a full listing. */
export async function keptListing(ask: (q: ListQuery) => Promise<ListPage>, kept: Listed | undefined, pages: { size: number }, tooLong: (error: unknown) => boolean): Promise<Listed> {
  return (kept && !kept.truncated && await changedListing(ask, kept)) || fullListing(ask, pages, tooLong);
}
