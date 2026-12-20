// Plays a guided tour (Viewer 0.73.0): one step at a time, in a bubble over the app
// (TourBubble.svelte). The app gives it a TourHost to open pages and panels; the app tells it what
// the visitor did (a form sent, a panel opened) with event(). Steps that wait for the visitor
// move on when the matching event arrives; others have a Next button.

import { demoSession, demoStagedOnly, endDemo, setDemoFolded, setDemoStep, startDemo } from './overlay';
import { fill, parseTour, runStage, tourFiles, type Tour, type TourStep } from './tours';

export interface TourHost {
  /** The open space's folder (a full path), or null. */
  root(): string | null;
  /** The open space's files, relative to root. */
  files(): string[];
  read(rel: string): Promise<string>;
  /** Opens a file of the space (relative to root), at its top: a tour never picks up an old scroll place. */
  open(rel: string): Promise<void>;
  /** The open file, relative to root, or null. */
  current(): string | null;
  /** Shows the page for reading (Preview); answers the mode it was in when that was another (0.78.0). */
  reading(): Promise<string | null>;
  /** Puts the mode the visitor had before the tour back. */
  restoreMode(mode: string): Promise<void>;
  /** Opens a side panel: files, search, outline or history. */
  panel(id: string): void;
  /** Reads the open page and the file list again after staged changes. */
  reload(): Promise<void>;
  /** Puts answers in a form (relative path) before it opens. */
  prefill(rel: string, answers: Record<string, string | string[]>, note: string): void;
  /**
   * Does what a skipped step waited for, when the app can (0.107.0, Dave): Skip on "switch on
   * Editing" switches it on, as the rest of a hands-on tour needs it.
   */
  perform?(wait: string): void;
}

class TourRunner {
  tour = $state<Tour | null>(null);
  index = $state(0);
  /** The bubble is folded away (Explore Freely); the tour keeps its place. */
  folded = $state(false);
  /** The last step was done: the closing card shows. */
  finished = $state(false);
  busy = $state(false);
  problem = $state('');
  /** Bumped on every step change, so the bubble finds its anchor again. */
  generation = $state(0);
  private host: TourHost | null = null;
  /** The mode (Edit, Source) the visitor was in when the tour started: back at Exit. */
  private returnMode: string | null = null;

  get step(): TourStep | null { return this.tour?.steps[this.index] ?? null; }
  get count(): number { return this.tour?.steps.length ?? 0; }

  /** #tour/<id>[/<step>]: starts the tour, or picks up where this tab left it. */
  async start(host: TourHost, id: string, stepId?: string) {
    this.host = host;
    const root = host.root();
    if (!root) { this.problem = 'A tour plays in a space. Open the space first.'; return; }
    let tour: Tour;
    try { tour = await this.find(id); } catch (error) { this.problem = (error as Error).message; this.tour = null; return; }
    const running = demoSession();
    const same = running && running.tour === tour.file && running.root.toLowerCase() === root.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    this.tour = tour;
    this.problem = '';
    this.folded = false;
    this.finished = false;
    const wanted = stepId ? tour.steps.findIndex(s => s.id === stepId) : -1;
    if (same && wanted < 0) {
      await this.enter(running.step, false);
      return;
    }
    startDemo(root, tour.file);
    if (tour.reading) this.returnMode = (await host.reading()) ?? this.returnMode;
    this.busy = true;
    try { await runStage(tour.setup); } catch (error) { this.problem = `The tour couldn't set up: ${(error as Error).message}`; }
    finally { this.busy = false; }
    if (tour.start && wanted <= 0) await host.open(tour.start);
    await this.enter(Math.max(0, wanted), true);
  }

  /** After a reload or opening the space again: the tour this tab was playing carries on. */
  async resume(host: TourHost) {
    this.host = host;
    const running = demoSession();
    const root = host.root();
    if (!running || !root || this.tour) return;
    if (running.root.toLowerCase() !== root.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()) return;
    try {
      this.tour = parseTour(running.tour, await host.read(running.tour));
    } catch {
      endDemo();
      return;
    }
    this.index = Math.min(running.step, this.tour.steps.length - 1);
    this.folded = !!running.folded;
    // Back on the step's own page (0.78.0): a reload after Back, or a page left meanwhile, would
    // otherwise show this step's bubble over some other page.
    if (this.folded) this.generation++;
    else await this.enter(this.index, false);
  }

  /** The page step `i` happens on: its own, else the last one an earlier step opened, else the start. */
  private pageFor(i: number): string | null {
    const tour = this.tour;
    if (!tour) return null;
    for (let j = i; j >= 0; j--) {
      const step = tour.steps[j];
      if (step.open) return fill(step.open);
      if (j < i && step.thenOpen) return fill(step.thenOpen);
    }
    return tour.start ? fill(tour.start) : null;
  }

  private async find(id: string): Promise<Tour> {
    const host = this.host!;
    const files = tourFiles(host.files());
    if (!files.length) throw new Error('This space has no tours. A tour is a file in its tours/ folder.');
    const wanted = id.toLowerCase();
    // The file named like the id first, then every tour's own id.
    const byName = files.find(f => f.slice(6, -3).toLowerCase() === wanted || f.slice(6, -3).toLowerCase().replace(/\s+/g, '-') === wanted);
    for (const file of byName ? [byName, ...files.filter(f => f !== byName)] : files) {
      try {
        const tour = parseTour(file, await host.read(file));
        if (tour.id.toLowerCase() === wanted || file === byName) return tour;
      } catch { /* not a tour, or a broken one: look on */ }
    }
    throw new Error(`This space has no tour called ${id}.`);
  }

  /** Shows step `i`: stages a step that doesn't wait, fills in its form, opens its page and panel. */
  private async enter(i: number, fresh: boolean) {
    const tour = this.tour;
    const host = this.host;
    if (!tour || !host) return;
    this.index = Math.max(0, Math.min(i, tour.steps.length - 1));
    setDemoStep(this.index);
    const step = tour.steps[this.index];
    this.busy = true;
    try {
      if (fresh && !step.wait && step.stage.length) await runStage(step.stage);
      if (tour.reading) await host.reading();
      // A hands-on tour (reading: false) goes to a page only when the step names one: the note the
      // visitor just made stays open for the next step.
      const page = tour.reading || step.open ? this.pageFor(this.index) : null;
      const here = host.current()?.toLowerCase() ?? null;
      // Coming back to a step (Back, Resume, a reload) leaves its page alone when it is already open,
      // so a form being filled in keeps what the visitor typed.
      const move = !!page && (fresh && !!step.open || here !== page.toLowerCase());
      if (move && step.prefill && step.open) {
        const answers = Object.fromEntries(Object.entries(step.prefill).map(([k, v]) => [k, Array.isArray(v) ? v.map(x => fill(x)) : fill(v)]));
        host.prefill(fill(step.open), answers, 'Filled in for the tour. Change anything you like, then choose Send.');
      }
      if (move) await host.open(page!);
      else if (fresh && !step.wait && step.stage.length) await host.reload();
      if (step.panel) host.panel(step.panel);
    } catch (error) {
      this.problem = (error as Error).message;
    } finally {
      this.busy = false;
      this.generation++;
    }
  }

  /** Next (or Skip): the step's own changes happen if it was waiting for them, then the next step. */
  async next() {
    const tour = this.tour;
    const step = this.step;
    if (!tour || !step || this.busy) return;
    this.problem = '';
    if (step.done || this.index >= tour.steps.length - 1) {
      // A plain tour's last step says all there is (0.108.0, Dave): Finish ends it there, without
      // the closing card, which repeats it to offer Start Again, a next tour or links.
      if (!tour.characters && !tour.next && !step.links.length) { await this.finish(); return; }
      this.finished = true;
      this.generation++;
      return;
    }
    this.busy = true;
    try {
      if (step.wait && step.stage.length) await runStage(step.stage);
      if (step.thenOpen) await this.host?.open(fill(step.thenOpen));
      else if (step.wait && step.stage.length) await this.host?.reload();
    } catch (error) {
      this.problem = (error as Error).message;
    } finally {
      this.busy = false;
    }
    await this.enter(this.index + 1, true);
  }

  /**
   * Skip on a step that waits for the visitor (0.107.0): the app does it when it can (Editing on),
   * and a step naming `skip-to` goes on there, past steps that only follow from this one.
   */
  async skip() {
    const tour = this.tour;
    const step = this.step;
    if (!tour || !step || this.busy) return;
    const at = this.index;
    if (step.wait) this.host?.perform?.(step.wait);
    // Doing it was the step's own event, which has moved the tour on already.
    if (this.index !== at || this.step !== step) return;
    const to = step.skipTo ? tour.steps.findIndex(s => s.id === step.skipTo) : -1;
    if (to <= this.index) { await this.next(); return; }
    this.problem = '';
    if (step.stage.length) {
      this.busy = true;
      try { await runStage(step.stage); await this.host?.reload(); }
      catch (error) { this.problem = (error as Error).message; }
      finally { this.busy = false; }
    }
    await this.enter(to, true);
  }

  /** Back: shows the step before. What happened in later steps stays as it is. */
  async back() {
    if (this.busy || this.index === 0) return;
    this.finished = false;
    await this.enter(this.index - 1, false);
  }

  /**
   * Something the visitor did, such as "form-submitted gb-problem" or "panel-opened history"; and
   * since 0.103.0 "editing-on", "note-created", "folder-created", "spaces-opened" and
   * "menu-opened account".
   */
  event(name: string) {
    const step = this.step;
    if (!step?.wait || this.busy || this.finished || this.folded && step.wait === 'action') return;
    if (step.wait.trim().toLowerCase() === name.trim().toLowerCase()) void this.next();
  }

  /** The action button in the bubble. */
  act() { this.event('action'); }

  /** Explore Freely folds the bubble away; Resume takes the visitor back to the step's page (0.78.0). */
  async fold(folded: boolean) {
    this.folded = folded;
    setDemoFolded(folded);
    if (folded) this.generation++;
    else await this.enter(this.index, false);
  }

  /** The browser's Back or Forward while a tour shows (0.78.0): the visitor left it, so it folds away. */
  navigatedAway() {
    if (this.tour && !this.folded && !this.busy) void this.fold(true);
  }

  /**
   * Ends the tour and forgets what it staged. The page shown is read once more as the space has it;
   * a page that existed only in this tab gives way to `then`, else the tour's start page (0.81.0).
   */
  async exit(then?: string) {
    const tour = this.tour;
    const host = this.host;
    const leave = !!host && demoStagedOnly(host.current());
    this.busy = true;
    try {
      this.tour = null;
      this.finished = false;
      this.folded = false;
      endDemo();
      const page = then ?? (leave && tour?.start ? fill(tour.start) : undefined);
      if (page) await host?.open(page);
      else await host?.reload();
      const mode = this.returnMode;
      this.returnMode = null;
      if (mode) await host?.restoreMode(mode);
    } finally {
      this.busy = false;
    }
  }

  /** Finish: ends the tour and opens its `finish` page, when it names one (0.78.0). */
  async finish() {
    const page = this.tour?.finish;
    await this.exit(page ? fill(page) : undefined);
  }

  /** The closing card's next tour (0.78.0): this one's changes go, the next one starts fresh. */
  async startNext() {
    const next = this.tour?.next;
    const host = this.host;
    if (!next || !host) return;
    // Busy while the old tour's changes go, so the page isn't read again only to be left (0.81.0).
    this.busy = true;
    endDemo();
    this.tour = null;
    this.busy = false;
    await this.start(host, next.tour);
  }

  async restart() {
    const tour = this.tour;
    const host = this.host;
    if (!tour || !host) return;
    this.busy = true;
    endDemo();
    this.busy = false;
    await this.start(host, tour.id);
  }

  async openLink(rel: string) { await this.host?.open(rel); }
}

export const tourRunner = new TourRunner();
