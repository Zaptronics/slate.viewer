// Dashboard cards (Slate 0.24.0, Metatrash 0.99.0). A dashboard is a Markdown file whose ```card
// blocks Slate draws; Slate asks this host for each card's data. The server computes it with the
// person's own access: the site API on the website, mtsync on the desktop. Paths in a card are
// relative to the dashboard (a leading / is the top of the space).

import { backend } from './backend';
import { basename, dirname, joinPath } from './paths';
import { changeNoteProperties, newNotePath, oneAtATime } from './lens';
import type { SlateCardHost, SlateCardQuery, SlateCardQueryResult, SlateNoticeStatus, SlatePropertyInfo, SlatePropertyValue, SlateProperties } from '../../public/slate/slate-editor';

export type { SlateCardQuery as CardQuery, SlateCardQueryResult as CardQueryResult, SlateNoticeStatus as NoticeStatus };

/** Whether `text` has any ```card block, so pages without one never ask for anything. */
export const hasCards = (text: string) => /^\s{0,3}(`{3,}|~{3,})\s*(card|base)\s*$/im.test(text) || /!\[\[[^\]\n]+\.base(\|[^\]\n]*)?\]\]/i.test(text);

export interface CardHostContext {
  /** The open dashboard (a full path), or null. */
  dashboard(): string | null;
  /** The open folder or space (a full path), or null. */
  root(): string | null;
  /** Who is looking, for @me and form defaults; undefined until known. */
  person(): { name: string; email: string } | undefined;
  /** Opens a file of the space (relative to root) in this window. */
  open(relative: string): void;
  /** A lens changed this note (a full path): the app refreshes what it shows of it. */
  changed?(full: string): void;
  /** The open note is a template: "Use for a Folder…" (0.93.0) asks which folder uses it. */
  useTemplate?(): void;
  /** Where an Obsidian base's folders start in the space (0.98.0): "/" or "/Vault/". */
  baseRoot?(): string;
  /** The address of a picture a base's card shows (0.100.0): a file of the space by name, or "". */
  pictureUrl?(name: string): string;
  /** Whether notes may be made and changed here (0.100.0): false for someone who may only read. Since
   *  0.102.0 this is data only: editors and members who change data only may change notes while reading. */
  canWrite?(): boolean;
  /** Whether a base's own setup (views, columns, filters, card order) is kept (0.102.0): the page,
   *  which needs Editing. */
  canEditPage?(): boolean;
}

/** A card's file as a full path, refused when it would leave the open folder. */
function resolve(ctx: CardHostContext, source: string): string {
  const dashboard = ctx.dashboard();
  const root = ctx.root();
  if (!dashboard || !root) throw new Error('Open the dashboard from its space to see this card.');
  const trimmed = source.trim();
  const full = trimmed.startsWith('/') ? joinPath(root, trimmed.slice(1)) : joinPath(dirname(dashboard), trimmed);
  const base = root.replace(/[\\/]+$/, '').replace(/\\/g, '/').toLowerCase() + '/';
  if (!full.replace(/\\/g, '/').toLowerCase().startsWith(base)) throw new Error(`${source} is outside this space.`);
  return full;
}

const samePath = (a: string, b: string) => a.replace(/\\/g, '/').toLowerCase() === b.replace(/\\/g, '/').toLowerCase();

/** A row's file (a path in the space, as the query answered it) as a full path inside the open folder. */
function rowFile(ctx: CardHostContext, file: string): string {
  const root = ctx.root();
  if (!root) throw new Error('Open the dashboard from its space to change notes.');
  const full = joinPath(root, file);
  const base = root.replace(/[\\/]+$/, '').replace(/\\/g, '/').toLowerCase() + '/';
  if (!full.replace(/\\/g, '/').toLowerCase().startsWith(base) || !/\.md$/i.test(full)) throw new Error(`${file} is not a note of this space.`);
  return full;
}

/** Slate's own front matter rewrite (Slate 0.36.0), so the panel and a lens change a note the same way. */
function slateProperties(): SlateProperties {
  const helpers = (globalThis as unknown as { SlateMarkdownEditor?: { properties?: SlateProperties } }).SlateMarkdownEditor?.properties;
  if (!helpers) throw new Error('This Slate can’t change properties: it needs Slate 0.36.0.');
  return helpers;
}

/** The host Slate's cards ask: setCardHost(cardHost(...)) while a dashboard is open. */
export function cardHost(ctx: CardHostContext): SlateCardHost {
  const sync = backend.sync;
  return {
    get person() { return ctx.person(); },
    baseRoot: () => ctx.baseRoot?.() ?? '/',
    async query(query: SlateCardQuery): Promise<SlateCardQueryResult> {
      const dashboard = ctx.dashboard();
      if (!dashboard || !ctx.root()) throw new Error('Open the dashboard from its space to see this card.');
      if (!sync.query) throw new Error('Cards need a space.');
      return sync.query(dashboard, query);
    },
    async read(source: string) {
      return { text: (await backend.files.read(resolve(ctx, source))).text };
    },
    async notices(sources: string[]): Promise<SlateNoticeStatus[]> {
      if (!sync.notices) throw new Error('Notices need a space.');
      const files = sources.map(s => resolve(ctx, s));
      const answer = await sync.notices(files);
      // Slate matches them up by the paths it gave.
      return answer.map((n, i) => ({ ...n, path: sources[i] ?? n.path }));
    },
    async acknowledge(source: string, blob: string) {
      if (!sync.notice) throw new Error('Notices need a space.');
      await sync.notice(resolve(ctx, source), blob);
    },
    async submit(source: string, answers: Record<string, unknown>) {
      const sent = await sync.submit(resolve(ctx, source), answers, null, null);
      if (sent.ok) return sent.receipt;
      if (sent.error.fields?.length) return { problems: sent.error.fields, message: sent.error.message };
      throw new Error(sent.error.message || 'The form could not be sent.');
    },
    open(relative: string) {
      ctx.open(relative);
    },
    ...(ctx.useTemplate ? { useTemplate: () => ctx.useTemplate!() } : {}),
    // Data and the page apart (0.102.0, Slate 0.43.0): notes may change while the page can't.
    ...(ctx.canWrite ? { canWrite: () => ctx.canWrite!() } : {}),
    ...(ctx.canEditPage ? { canEditPage: () => ctx.canEditPage!() } : {}),
    // Typed properties (0.89.0, Slate 0.36.0, Metatrash 0.132.0): for the open note's panel ('./')
    // and a lens grid's folder.
    async properties(source: string): Promise<SlatePropertyInfo | null> {
      if (!sync.properties || !ctx.dashboard() || !ctx.root()) return null;
      return sync.properties(resolve(ctx, source));
    },
    // Changes to one note go one after another (0.93.0): quick clicks on a lens used to save
    // from the same reading and the second was refused as "changed on the server".
    // A base's "+ New note" and a Kanban column's "+ New" (0.100.0, Slate 0.41.0): `name`.md in the
    // base's folder (a space path such as "/Jobs/") with the properties the view gives it.
    async createNote(folder: string, name: string, properties: Record<string, SlatePropertyValue>) {
      if (ctx.canWrite && !ctx.canWrite()) throw new Error('You can read this space but not change it.');
      const root = ctx.root();
      if (!root) throw new Error('Open the lens from its space to add notes.');
      const full = newNotePath(root, folder, name);
      // The server makes it (Metatrash 0.148.0): also for someone who changes data only.
      if (sync.changeData) {
        try {
          const made = await sync.changeData({ folder: dirname(full), name: basename(full), properties });
          const at = joinPath(root, made.path);
          ctx.changed?.(at);
          return at;
        } catch (error) {
          if (!(error instanceof Error && error.name === 'DataRouteMissing')) throw error;
        }
      }
      const there = await backend.files.read(full).then(() => true, () => false);
      if (there) throw new Error(`There is already a note called ${name} there.`);
      const text = slateProperties().set('', properties, []);
      await backend.files.write(full, text.endsWith('\n') ? text : `${text}\n`, false);
      ctx.changed?.(full);
      return full;
    },
    pictureUrl(name: string) {
      return ctx.pictureUrl?.(name) ?? '';
    },
    async setProperties(file: string, set: Record<string, SlatePropertyValue>, remove?: string[]) {
      const full = rowFile(ctx, file);
      const open = ctx.dashboard();
      if (open && samePath(open, full)) throw new Error('This note is open here: change its properties in its own Properties panel.');
      // The server changes only these keys on the note as it is now (Metatrash 0.148.0).
      if (sync.changeData) {
        try {
          await oneAtATime(full, () => sync.changeData!({ note: full, set, remove: remove ?? [] }));
          ctx.changed?.(full);
          return;
        } catch (error) {
          if (!(error instanceof Error && error.name === 'DataRouteMissing')) throw error;
        }
      }
      await oneAtATime(full, () => changeNoteProperties(full, set, remove ?? [], {
        read: path => backend.files.read(path),
        write: (path, text, hasBom) => backend.files.write(path, text, hasBom),
        recheck: backend.capabilities.kind === 'desktop',
      }, slateProperties()));
      ctx.changed?.(full);
    },
  };
}
