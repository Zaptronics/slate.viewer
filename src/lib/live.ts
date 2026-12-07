// Live editing on the website (Metatrash 0.123.0, Slate 0.32.0; step 3 of the autosave and live
// editing design). With autosave on, everyone editing a file shares one copy on the server, which
// puts every change in order. This link carries the open document's changes to the server and
// everyone else's back, and shows where the others' cursors are:
//
//   - pull: a long request for the changes after the version this editor has (the server answers
//     when there are some, when people move, or after 25 seconds); Slate applies them and moves
//     its own unsent changes over them.
//   - push: this editor's unsent changes, on the version it has. When others came first the
//     server refuses them; the next pull brings theirs and the changes go again.
//   - cursor: where this editor's cursor is, once a second when it moves.
//
// The server stores each change before it answers and commits on the autosave timer, so nothing
// here is kept in the page.

import type { LiveFiles, LivePerson, LiveState } from './backend/types';
import type { SlateEditorApi } from '../../public/slate/slate-editor';

export interface LiveStatus {
  /** 'saving' while changes are on their way, 'saved' when the server has them all, 'error' when it can't be reached. */
  state: 'saving' | 'saved' | 'error';
  /** The server has changes not yet committed. */
  pending: boolean;
  conflict: boolean;
  note: string;
  /** The others editing it. */
  people: LivePerson[];
}

export interface LiveHandlers {
  status(status: LiveStatus): void;
  /** The document ended on the server: 'moved:<path>', 'deleted' or 'idle'. */
  closed(reason: string): void;
  /** This editor fell too far behind (or the server restarted without its changes): join again. */
  resync(): void;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export class LiveLink {
  private stopped = false;
  private seen = '';
  private pullAbort: AbortController | null = null;
  private pushing: Promise<void> | null = null;
  private pushTimer: ReturnType<typeof setTimeout> | undefined;
  private cursorTimer: ReturnType<typeof setInterval> | undefined;
  /** Sent and taken, waiting for the pull to bring them back: the version they reach. */
  private confirmAt = 0;
  private again = false;
  private failures = 0;
  private lastCursor = '';
  private current: LiveStatus;
  private readonly api: LiveFiles;
  private readonly editor: SlateEditorApi;
  private readonly on: LiveHandlers;
  readonly path: string;
  readonly clientID: string;

  // Plain fields, not constructor parameter properties, so tests run it with --experimental-strip-types.
  constructor(api: LiveFiles, editor: SlateEditorApi, path: string, clientID: string, first: LiveState, on: LiveHandlers) {
    this.api = api;
    this.editor = editor;
    this.path = path;
    this.clientID = clientID;
    this.on = on;
    this.current = { state: 'saved', pending: first.pending, conflict: !!first.conflict, note: first.note ?? '', people: this.others(first.people) };
  }

  get status(): LiveStatus {
    return this.current;
  }

  start() {
    this.on.status(this.current);
    void this.pullLoop();
    this.cursorTimer = setInterval(() => void this.sendCursor(), 1000);
  }

  /** The person changed the text: send it in a moment. */
  changed() {
    if (this.stopped) return;
    if (this.unsent()) this.report({ state: 'saving' });
    clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => void this.push(), 150);
  }

  /** Sends what is unsent and waits until the server has it all (at most `ms`). True when it does. */
  async flush(ms = 5000): Promise<boolean> {
    const until = Date.now() + ms;
    while (!this.stopped && Date.now() < until) {
      if (!this.unsent() && !this.confirmAt && !this.pushing) return true;
      void this.push();
      await sleep(100);
    }
    return !this.unsent();
  }

  /** Commits now (Ctrl+S), after the server has every change. */
  async commit(): Promise<boolean> {
    if (!(await this.flush())) return false;
    const out = await this.api.commit(this.path);
    this.apply(out);
    return true;
  }

  async resolve(choice: 'ours' | 'theirs') {
    this.apply(await this.api.resolve(this.path, choice));
  }

  /** Stops: sends what is left (briefly), ends Slate's collab and tells the server this editor left. */
  async stop(send = true) {
    if (this.stopped) return;
    if (send) await this.flush(3000);
    this.stopped = true;
    clearTimeout(this.pushTimer);
    clearInterval(this.cursorTimer);
    this.pullAbort?.abort();
    this.editor.stopCollab();
    this.api.leave(this.path, this.clientID).catch(() => {});
  }

  get running() {
    return !this.stopped;
  }

  private unsent(): boolean {
    return this.editor.getSendableUpdates().updates.length > 0;
  }

  private others(people: LivePerson[]): LivePerson[] {
    return (people ?? []).filter(person => person.clientID !== this.clientID);
  }

  private report(change: Partial<LiveStatus>) {
    this.current = { ...this.current, ...change };
    this.on.status(this.current);
  }

  private apply(state: LiveState) {
    this.report({ pending: state.pending, conflict: !!state.conflict, note: state.note ?? '', people: this.others(state.people) });
  }

  private async push(): Promise<void> {
    if (this.stopped) return;
    if (this.pushing || this.confirmAt) {
      this.again = true;
      return this.pushing ?? undefined;
    }
    this.pushing = (async () => {
      const { version, updates } = this.editor.getSendableUpdates();
      if (!updates.length) return;
      this.report({ state: 'saving' });
      try {
        const [anchor, head] = this.editor.getSourceSelection();
        const out = await this.api.push(this.path, this.clientID, version, updates.map(update => update.changes), { version: version + updates.length, anchor, head });
        this.failures = 0;
        this.confirmAt = version + updates.length;
        this.apply(out);
      } catch (error) {
        const name = (error as Error).name;
        if (name === 'VersionMismatch') {
          // Others came first: the pull brings theirs, then these go again.
          this.again = true;
        } else if (name === 'Resync') {
          this.stopped = true;
          this.on.resync();
        } else {
          this.failures += 1;
          this.report({ state: 'error' });
          setTimeout(() => void this.push(), Math.min(30_000, 1000 * 2 ** Math.min(this.failures, 5)));
        }
      }
    })().finally(() => { this.pushing = null; });
    return this.pushing;
  }

  private async pullLoop() {
    while (!this.stopped) {
      const { version } = this.editor.getSendableUpdates();
      this.pullAbort = new AbortController();
      let state: LiveState;
      try {
        state = await this.api.pull(this.path, this.clientID, version, this.seen, this.pullAbort.signal);
      } catch (error) {
        if (this.stopped) return;
        if ((error as Error).name === 'Resync') {
          this.stopped = true;
          this.on.resync();
          return;
        }
        this.failures += 1;
        this.report({ state: 'error' });
        await sleep(Math.min(30_000, 1000 * 2 ** Math.min(this.failures, 5)));
        continue;
      }
      if (this.stopped) return;
      this.failures = 0;
      if (state.updates?.length) await this.editor.receiveUpdates(state.updates.map(update => ({ clientID: update.clientID, changes: update.changes })));
      this.seen = state.seen;
      const synced = this.editor.getSendableUpdates().version;
      if (this.confirmAt && synced >= this.confirmAt) this.confirmAt = 0;
      const people = this.others(state.people);
      this.editor.setRemoteCursors(people.map(person => ({ clientID: person.clientID, name: person.name, anchor: person.anchor, head: person.head })));
      this.apply(state);
      if (state.closed) {
        this.stopped = true;
        clearInterval(this.cursorTimer);
        this.editor.stopCollab();
        this.on.closed(state.closed);
        return;
      }
      if (!this.confirmAt && (this.again || this.unsent())) {
        this.again = false;
        void this.push();
      }
      if (!this.unsent() && !this.confirmAt && this.current.state !== 'saved') this.report({ state: 'saved' });
    }
  }

  private async sendCursor() {
    if (this.stopped || this.pushing || document.hidden) return;
    const [anchor, head] = this.editor.getSourceSelection();
    const version = this.editor.getSendableUpdates().version;
    const key = `${anchor}:${head}:${version}`;
    if (key === this.lastCursor) return;
    this.lastCursor = key;
    try {
      await this.api.cursor(this.path, this.clientID, { version, anchor, head });
    } catch {
      this.lastCursor = '';
    }
  }
}
