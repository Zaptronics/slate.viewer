/**
 * Follows one pointer drag (panel resizers) and makes sure it always ends.
 *
 * A drag used to end only on `pointerup` at the handle. When the button was let go outside the
 * window, over a frame, or the browser cancelled the pointer, that event never came, so the
 * divider stayed stuck to the mouse. Now the drag also ends on `pointercancel`, on losing pointer
 * capture, when the window loses focus, and on any move with no button held.
 */
export function trackDrag(event: PointerEvent, onMove: (e: PointerEvent) => void, onEnd: () => void): void {
  const handle = event.currentTarget as HTMLElement;
  try { handle.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', finish);
    handle.removeEventListener('pointercancel', finish);
    handle.removeEventListener('lostpointercapture', finish);
    window.removeEventListener('pointerup', finish, true);
    window.removeEventListener('blur', finish);
    try { if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId); } catch { /* ignore */ }
    onEnd();
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.buttons === 0) { finish(); return; }
    onMove(e);
  };
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', finish);
  handle.addEventListener('pointercancel', finish);
  handle.addEventListener('lostpointercapture', finish);
  window.addEventListener('pointerup', finish, true);
  window.addEventListener('blur', finish);
}
