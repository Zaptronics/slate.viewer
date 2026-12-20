// What a tour step can point at (Viewer 0.73.0). Tours name parts of the app by these names, not
// by CSS, so the Viewer can move things without breaking every tour: keep them working.
//   doc                  the open page
//   properties           the page's front matter (Properties) line
//   form-submit          the Send button of the form being filled in
//   card:<title>         the dashboard card with that title
//   heading:<text>       the heading with that text
//   row:<text>           the table row or list item (a card's too) holding that text (0.78.0)
//   panel-<id>           the side panel's button: files, search, outline, history
//   any other name       the element with data-tour="<name>"
//   a|b                  the first of them shown (0.107.0): the name box, or else the New file button

const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Drawn on the page (0.83.0). Slate keeps the editing view and the reading view of a page in the
 * document at once, one of them hidden: pointing at a card in the hidden one put the bubble in the
 * top left corner with no ring.
 */
const shown = (el: Element) => el.getClientRects().length > 0;
const all = <T extends Element>(within: ParentNode, selector: string) => [...within.querySelectorAll<T>(selector)].filter(shown);

export function findAnchor(point: string | undefined): HTMLElement | null {
  if (!point) return null;
  if (point.includes('|') && !/^(card|heading|row):/.test(point)) {
    for (const one of point.split('|')) {
      const found = findAnchor(one.trim());
      if (found) return found;
    }
    return null;
  }
  const doc = document.querySelector<HTMLElement>('[data-tour="doc"]');
  const within = doc ?? document.body;
  if (point === 'doc') return doc;
  if (point === 'properties') return all<HTMLElement>(within, '.cm-slate-front-matter')[0] ?? doc;
  if (point === 'form-submit') {
    const send = document.querySelector<HTMLElement>('#fillSubmit');
    return send && !send.hidden && send.offsetParent ? send : null;
  }
  if (point.startsWith('card:')) {
    const want = norm(point.slice(5));
    for (const title of all<HTMLElement>(within, '.slate-card-title')) {
      if (norm(title.textContent) === want) return title.closest<HTMLElement>('.slate-card') ?? title;
    }
    return null;
  }
  if (point.startsWith('heading:')) {
    const want = norm(point.slice(8));
    for (const h of all<HTMLElement>(within, 'h1, h2, h3, h4, h5, h6')) if (norm(h.textContent) === want) return h;
    return null;
  }
  if (point.startsWith('row:')) {
    const want = norm(point.slice(4));
    let found: HTMLElement | null = null;
    // The innermost match: a row of a table inside a list item wins over the item.
    for (const row of all<HTMLElement>(within, 'tr, li')) if (norm(row.textContent).includes(want)) found = row;
    return found;
  }
  if (point.startsWith('panel-')) return all<HTMLElement>(document, `[data-section="${CSS.escape(point.slice(6))}"]`)[0] ?? null;
  return all<HTMLElement>(document, `[data-tour="${CSS.escape(point)}"]`)[0] ?? null;
}
