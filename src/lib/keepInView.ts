// Keeps a drop-down menu inside the window (0.99.0). Menus hang from the button that opens them,
// lined up on its right edge; on a phone the top bar wraps and that button can sit near the left,
// so the menu went half off the screen. This slides it sideways back in, and when it is taller
// than the room below, it scrolls inside instead of running off the bottom.

const MARGIN = 8;

/** The sideways shift (px) that brings a box from `left` to `right` inside `0..width`. */
export function shiftIntoView(left: number, right: number, width: number, margin = MARGIN): number {
  let dx = 0;
  if (right > width - margin) dx = width - margin - right;
  // Too wide for the window: its left edge wins, so its start (the title, the first row) shows.
  if (left + dx < margin) dx = margin - left;
  return Math.round(dx);
}

/** Svelte action: `<div use:keepInView>`. */
export function keepInView(node: HTMLElement) {
  const fit = () => {
    node.style.translate = '';
    node.style.maxHeight = '';
    const box = node.getBoundingClientRect();
    const dx = shiftIntoView(box.left, box.right, document.documentElement.clientWidth);
    if (dx) node.style.translate = `${dx}px 0`;
    const room = window.innerHeight - MARGIN - box.top;
    if (box.bottom > window.innerHeight - MARGIN && room > 80) {
      node.style.maxHeight = `${Math.floor(room)}px`;
      node.style.overflowY = 'auto';
    }
  };
  fit();
  // Rows can arrive after it opens (the unsaved files list, other accounts): fit again then.
  const watch = new ResizeObserver(fit);
  watch.observe(node);
  window.addEventListener('resize', fit);
  return { destroy() { watch.disconnect(); window.removeEventListener('resize', fit); } };
}
