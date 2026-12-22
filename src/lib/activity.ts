// What is happening in a space beyond its files (Metatrash 0.95.9 `activity`): uploads from this
// page, Docling conversions, folder action jobs and who else has the space open. The Files list
// shows it as chips on rows and a line at the top, so nobody is left waiting for files to move.

/** One item of GET .../activity. */
export interface ActivityItem {
  /** 'file' (Metatrash 0.154.0): a file whose stored copy is missing; upload it again or delete it. */
  kind: 'conversion' | 'agent' | 'presence' | 'upload' | 'file';
  /** The file (relative to the space); empty for a scheduled job or someone in no file. */
  path?: string;
  folder?: string;
  state: string;
  message: string;
  since?: string;
  ahead?: number;
  retryAt?: string;
  from?: string;
  who?: string;
  action?: string;
  /** Why a conversion failed, in a word (Metatrash 0.109.0): unreachable, busy, timeout, no_text,
   *  too_big, missing_content or error. */
  reason?: string;
  /** A failed agent run that still fails (Metatrash 0.153.0): its ID, for Try Again and Dismiss,
   *  and what to do about it in plain words. */
  job?: string;
  hint?: string;
}

/** GET/POST .../convert (Metatrash 0.109.0): how a fresh conversion of one file goes. */
export interface ConvertStatus {
  path: string;
  state: 'queued' | 'converting' | 'converted' | 'failed' | 'idle';
  message: string;
  reason?: string;
  since?: string;
}

export interface ActivityResult {
  space: string;
  /** '' when the server converts nothing, 'ready', or 'unreachable'. */
  docling?: string;
  items: ActivityItem[];
}

/** A file this page is uploading, shown as a row until the space lists it. */
export interface UploadRow {
  /** Where it goes, relative to the space. */
  path: string;
  state: 'waiting' | 'uploading' | 'storing' | 'handing' | 'failed';
  sent: number;
  total: number;
  error?: string;
  /** 'handing' (0.57.0): sent and handed to the converter; kept as "converting…" until the space
   *  lists the conversion, or until this time (ms), so the file is busy from drop to done. */
  until?: number;
}

/** States that are still under way (the rest are results). */
const RUNNING = new Set(['queued', 'converting', 'pairing', 'retrying', 'running', 'waiting', 'uploading', 'storing', 'handing']);
export const isRunning = (item: { kind: string; state: string }) => item.kind !== 'presence' && RUNNING.has(item.state);

/** How a chip looks: busy (accent), good, warn or bad. */
export type Tone = 'busy' | 'good' | 'warn' | 'bad';

export function tone(item: { kind: string; state: string }): Tone {
  switch (item.state) {
    case 'failed': return 'bad';
    case 'retrying': case 'kept': case 'skipped': return 'warn';
    case 'converted': case 'done': return 'good';
    default: return 'busy';
  }
}

/** "0:42", "3:05", "1:02:10" since an RFC 3339 time. */
export function elapsed(since: string | undefined, now: number): string {
  if (!since) return '';
  const total = Math.max(0, Math.floor((now - Date.parse(since)) / 1000));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** The chip's words. */
export function chipLabel(item: ActivityItem, now: number): string {
  if (item.kind === 'upload') {
    switch (item.state) {
      case 'waiting': return 'waiting to upload';
      case 'uploading': return `uploading ${item.message}`;
      case 'storing': return 'storing…';
      case 'handing': return 'converting…';
      default: return 'upload failed';
    }
  }
  if (item.kind === 'conversion') {
    switch (item.state) {
      case 'queued': return item.ahead ? `queued (${item.ahead} ahead)` : 'queued';
      case 'converting': return item.since ? `converting ${elapsed(item.since, now)}` : 'converting…';
      case 'handing': return 'converting…';
      case 'pairing': return 'moving…';
      case 'failed': return 'not converted';
      case 'retrying': return 'converter busy';
      case 'kept': return 'kept as is';
      case 'converted': return '✓ converted';
    }
  }
  if (item.kind === 'file' && item.state === 'failed') return 'copy missing';
  if (item.kind === 'agent') {
    switch (item.state) {
      case 'queued': return 'agent waiting';
      case 'running': return `agent ${elapsed(item.since, now)}`;
      case 'done': return '✓ agent done';
      case 'failed': return 'agent failed';
      case 'skipped': return 'agent skipped';
    }
  }
  return item.state;
}

/** Hover text: the server's message, plus when a failed or busy file is tried again. */
export function chipTitle(item: ActivityItem): string {
  let text = item.message;
  if (item.retryAt) {
    const at = new Date(item.retryAt);
    if (!Number.isNaN(at.getTime())) text += ` Next try: ${at.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.`;
  }
  return text;
}

/** "AB" for a person's chip. */
export function initials(name: string): string {
  const parts = name.replace(/[@._-]+/g, ' ').trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

/** An upload row as an activity item, so rows and the summary treat both alike. */
export function uploadItem(row: UploadRow): ActivityItem {
  const percent = row.total ? Math.floor((row.sent / row.total) * 100) : 0;
  const message = row.state === 'uploading' ? `${percent}%`
    : row.state === 'failed' ? `Couldn't upload: ${row.error ?? 'unknown error'}. Click to dismiss.`
    : row.state === 'storing' ? 'Sent. The space is storing it and reading its text.'
    : row.state === 'handing' ? 'Stored. Handed to the converter, which makes its Markdown.'
    : 'Waiting for the uploads before it.';
  return { kind: 'upload', path: row.path, state: row.state, message };
}

/** The line at the top of Files: what is running, what failed, who is here. */
export function summary(items: ActivityItem[], now: number): string[] {
  const parts: string[] = [];
  const count = (pred: (i: ActivityItem) => boolean) => items.filter(pred).length;
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const uploading = count(i => i.kind === 'upload' && i.state !== 'failed' && i.state !== 'handing');
  if (uploading) parts.push(`Uploading ${plural(uploading, 'file')}`);
  const converting = items.find(i => i.kind === 'conversion' && i.state === 'converting');
  const waiting = count(i => i.kind === 'conversion' && (i.state === 'queued' || i.state === 'pairing' || i.state === 'retrying'));
  if (converting) parts.push(`Converting ${converting.path?.split('/').pop()} ${elapsed(converting.since, now)}${waiting ? `, ${waiting} more` : ''}`);
  else if (waiting) parts.push(`${plural(waiting, 'file')} to convert`);
  else {
    const handing = items.find(i => i.state === 'handing');
    if (handing) parts.push(`Converting ${handing.path?.split('/').pop()}…`);
  }
  const agents = count(i => i.kind === 'agent' && (i.state === 'running' || i.state === 'queued'));
  if (agents) parts.push(`${plural(agents, 'agent job')} running`);
  return parts;
}

/** What failed, in words: the line at the top of Files shows it as a button that lists them (0.51.0). */
export function failedLabel(items: ActivityItem[]): string {
  const failed = items.filter(i => i.state === 'failed');
  if (!failed.length) return '';
  const n = failed.length;
  const of = (kind: string) => failed.every(i => i.kind === kind);
  if (of('conversion')) return n === 1 ? "1 file couldn't be converted" : `${n} files couldn't be converted`;
  if (of('agent')) return n === 1 ? '1 agent run failed' : `${n} agent runs failed`;
  if (of('upload')) return n === 1 ? "1 upload didn't finish" : `${n} uploads didn't finish`;
  if (of('file')) return n === 1 ? '1 file is missing its stored copy' : `${n} files are missing their stored copies`;
  return n === 1 ? '1 problem' : `${n} problems`;
}

/** Where a failed item is (relative to the space): its file, else its folder. */
export const failedWhere = (item: ActivityItem) => item.path || item.folder || '';

/** Types Docling converts (Metatrash 0.95.8): Convert to Markdown asks for a fresh conversion of these. */
export const DOCLING_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

/**
 * Pictures (Metatrash 0.115.0): never converted on upload, but Convert to Markdown asks for a fresh
 * conversion of them where the server's converter reads pictures, then pairs them like a PDF.
 */
export const PICTURE_TYPES = new Set(['image/jpeg', 'image/png', 'image/tiff']);

/** Whether a dropped file's name is one Docling converts, before the space has said its type. */
export const doclingName = (name: string) => /\.(pdf|docx|pptx|xlsx)$/i.test(name);

/**
 * A failed conversion in plain words (0.57.0): what went wrong and what to try, for the pop-up
 * shown to the person who uploaded the file or asked to convert it.
 */
export function conversionFailure(name: string, reason: string | undefined, detail: string): string {
  switch (reason) {
    case 'unreachable':
      return `${name} couldn't be converted to Markdown: the converter isn't answering just now.\n\nTry Convert to Markdown again in a few minutes. Agents read its plain text meanwhile.`;
    case 'busy':
      return `${name} couldn't be converted to Markdown: the converter was busy.\n\nIt's tried again by itself in a few minutes, or use Convert to Markdown later.`;
    case 'timeout':
      return `${name} took too long to convert to Markdown. Long files with many pages, or scanned pages, can.\n\nTry again later, or split it into smaller files. Agents read its plain text meanwhile.`;
    case 'no_text':
      return `No text could be read from ${name}, so it wasn't converted to Markdown. It may be scanned pages (pictures of text).\n\nIf it's a scan, try a copy that has its text in it (one made with OCR).`;
    case 'too_big':
      return `${name} is bigger than the converter takes, so it wasn't converted to Markdown.\n\nTry a smaller copy, or split it into parts.`;
    case 'missing_content':
      return `${name}'s stored content couldn't be fetched, so it wasn't converted to Markdown.\n\nUpload the file again, then convert it.`;
  }
  return `${name} couldn't be converted to Markdown.${detail ? `\n\n${detail}` : ''}\n\nTry Convert to Markdown again later. Agents read its plain text meanwhile.`;
}
