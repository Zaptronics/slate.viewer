// Plays a guided tour (Viewer 0.72.0): one step at a time, in a bubble over the app
// (TourBubble.svelte). The app gives it a TourHost to open pages and panels; the app tells it what
// the visitor did (a form sent, a panel opened) with event(). Steps that wait for the visitor
// move on when the matching event arrives; others have a Next button.

import { demoSession, endDemo, setDemoStep, startDemo } from './overlay';
import { fill, parseTour, runStage, tourFiles, type Tour, type TourStep } from './tours';

export interface TourHost {
  /** The open space's folder (a full path), or null. */
  root(): string | null;
  /** The open space's files, relative to root. */
  files(): string[];
  read(rel: string): Promise<string>;
  /** Opens a file of the space (relative to root). */
  open(rel: string): Promise<void>;
  /** Opens a side panel: files, search, outline or history. */
  panel(id: string): void;
  /** Reads the open page and the file list again after staged changes. */
  reload(): Promise<void>;
  /** Puts answers in a form (relative path) before it opens. */
  prefill(rel: string, answers: Record<string, string | string[]>, note: string): void;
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
    this.generation++;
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
      if (step.prefill && step.open) {
        const answers = Object.fromEntries(Object.entries(step.prefill).map(([k, v]) => [k, Array.isArray(v) ? v.map(x => fill(x)) : fill(v)]));
        host.prefill(fill(step.open), answers, 'Filled in for the tour. Change anything you like, then choose Send.');
      }
      if (step.open) await host.open(fill(step.open));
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

  /** Back: shows the step before. What happened in later steps stays as it is. */
  async back() {
    if (this.busy || this.index === 0) return;
    this.finished = false;
    await this.enter(this.index - 1, false);
  }

  /** Something the visitor did, such as "form-submitted gb-problem" or "panel-opened history". */
  event(name: string) {
    const step = this.step;
    if (!step?.wait || this.busy || this.finished || this.folded && step.wait === 'action') return;
    if (step.wait.trim().toLowerCase() === name.trim().toLowerCase()) void this.next();
  }

  /** The action button in the bubble. */
  act() { this.event('action'); }

  fold(folded: boolean) {
    this.folded = folded;
    this.generation++;
  }

  /** Ends the tour; `clear` forgets the staged changes too (the default when leaving). */
  async exit() {
    this.tour = null;
    this.finished = false;
    this.folded = false;
    endDemo();
    await this.host?.reload();
  }

  async restart() {
    const tour = this.tour;
    const host = this.host;
    if (!tour || !host) return;
    endDemo();
    await this.start(host, tour.id);
  }

  async openLink(rel: string) { await this.host?.open(rel); }
}

export const tourRunner = new TourRunner();
