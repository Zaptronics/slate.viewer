// The base view types Slate Viewer adds to Slate's bases (0.101.0, Obsidian release L): calendar
// (with an agenda layout), tasks, timeline, gantt and chart. Each is a lazy chunk, loaded the first
// time a base shows that view, so notes without them load nothing more.

import type { ViewContext } from './shared';

type ViewModule = { draw(body: HTMLElement, ctx: ViewContext): void };

const VIEWS: Record<string, { label: string; load: () => Promise<ViewModule> }> = {
  calendar: { label: 'Calendar', load: () => import('./calendar') },
  tasks: { label: 'Tasks', load: () => import('./tasks') },
  timeline: { label: 'Timeline', load: () => import('./timeline') },
  gantt: { label: 'Gantt', load: () => import('./gantt') },
  chart: { label: 'Chart', load: () => import('./chart') },
};

const loaded = new Map<string, ViewModule>();

export const VIEW_TYPES = Object.keys(VIEWS);

/** Registers the views with Slate (once Slate is on the page); false when Slate can't take them. */
export function registerViews(): boolean {
  const bases = (window as unknown as { SlateMarkdownEditor?: { bases?: { registerView(type: string, view: { label: string; draw(body: HTMLElement, ctx: unknown): void }): void } } }).SlateMarkdownEditor?.bases;
  if (!bases?.registerView) return false;
  for (const [type, { label, load }] of Object.entries(VIEWS)) {
    bases.registerView(type, {
      label,
      draw(body, ctx) {
        const module = loaded.get(type);
        if (module) {
          module.draw(body, ctx as ViewContext);
          (ctx as ViewContext).fitWidth?.();
          return;
        }
        const wait = document.createElement('div');
        wait.className = 'slate-card-message';
        wait.textContent = 'Loading…';
        body.replaceChildren(wait);
        load().then(m => {
          loaded.set(type, m);
          if (!body.isConnected) return;
          body.replaceChildren();
          try {
            m.draw(body, ctx as ViewContext);
            (ctx as ViewContext).fitWidth?.();
          } catch (error) {
            wait.textContent = error instanceof Error ? error.message : String(error);
            wait.classList.add('is-error');
            body.replaceChildren(wait);
          }
        }, error => {
          wait.textContent = `This view couldn’t load: ${error instanceof Error ? error.message : String(error)}`;
          wait.classList.add('is-error');
        });
      },
    });
  }
  return true;
}

/** Paints the bases on the page again (0.101.2): the website switched between reading and editing. */
export function repaintBases(): void {
  const bases = (window as unknown as { SlateMarkdownEditor?: { bases?: { repaint?(root: Element): void } } }).SlateMarkdownEditor?.bases;
  bases?.repaint?.(document.body);
}
