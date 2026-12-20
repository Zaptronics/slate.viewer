<script lang="ts">
  // The guided tour's bubble (Viewer 0.73.0): who speaks and what they say, pointing at the part of
  // the app the step is about, with Back, Next or the step's own button, and Exit. It never covers
  // the part it points at; on a phone it is a sheet along the bottom. An edition may draw guide
  // characters beside it (tourGuide in $edition); without one the bubble stands alone.
  import { onDestroy } from 'svelte';
  import { tourGuide } from '$edition';
  import { tourRunner as runner } from './runner.svelte';
  import { findAnchor } from './anchors';

  interface Props { narrow: boolean }
  let { narrow }: Props = $props();

  let bubble = $state<HTMLElement | null>(null);
  let target = $state<DOMRect | null>(null);
  let place = $state<{ top: number; left: number } | null>(null);
  let nudging = $state(false);
  let nudgeTimer: ReturnType<typeof setTimeout> | undefined;
  let scrolledFor = -1;
  let scrolledAt = 0;
  let settled = false;

  const step = $derived(runner.step);
  const names: Record<string, string> = { agent: 'Agent' };
  const speaker = (who: string) => names[who] ?? (who ? who[0].toUpperCase() + who.slice(1) : '');

  /** Finds the step's anchor and places the bubble beside it, out of its way. */
  function measure() {
    const current = runner.step;
    if (!runner.tour || !current || runner.folded) { target = null; place = null; return; }
    const element = runner.finished ? null : findAnchor(current.point);
    if (scrolledFor !== runner.generation) { scrolledFor = runner.generation; scrolledAt = Date.now(); settled = false; }
    if (element && !settled && Date.now() - scrolledAt < 5000) {
      // Brought into view, and kept there for a few seconds while the page settles (0.81.0): cards
      // above it fill in late and push it down. The visitor's own wheel, touch or keys end that.
      const box = element.getBoundingClientRect();
      const tall = box.height > innerHeight * 0.6;
      const inView = tall ? box.top >= 0 && box.top < innerHeight * 0.5 : box.top >= 0 && box.bottom <= innerHeight;
      if (!inView) element.scrollIntoView({ block: tall ? 'start' : 'center', behavior: 'auto' });
    }
    target = element ? element.getBoundingClientRect() : null;
    // Nothing drawn there (the page between two views): no ring, and the bubble in its corner.
    if (target && target.width === 0 && target.height === 0) target = null;
    if (narrow || !bubble) { place = null; return; }
    const w = bubble.offsetWidth || 360;
    const h = bubble.offsetHeight || 180;
    const gap = 14;
    const vw = innerWidth;
    const vh = innerHeight;
    const clampX = (x: number) => Math.max(12, Math.min(vw - w - 12, x));
    const clampY = (y: number) => Math.max(12, Math.min(vh - h - 12, y));
    if (target && target.width > vw * 0.4 && target.height > vh * 0.5 && target.width < vw * 0.9) {
      // A dialog such as Settings (0.107.0): beside it where there is room, so it stays in view.
      if (target.left - gap - w > 0) { place = { top: clampY(target.top + 24), left: target.left - gap - w }; return; }
      if (target.right + gap + w < vw) { place = { top: clampY(target.top + 24), left: target.right + gap }; return; }
    }
    if (!target || (target.width > vw * 0.6 && target.height > vh * 0.5)) {
      // Nothing to point at, or the whole page: the lower right corner.
      place = { top: vh - h - 24, left: vw - w - 24 };
      return;
    }
    // A button in the side bar (New file, New folder): beside it, not below, where the name box it
    // opens would be hidden under the bubble (0.106.0, Dave).
    if (target.right < vw * 0.4 && target.right + gap + w < vw) { place = { top: clampY(target.top), left: target.right + gap }; return; }
    if (target.bottom + gap + h < vh) place = { top: target.bottom + gap, left: clampX(target.left) };
    else if (target.top - gap - h > 0) place = { top: target.top - gap - h, left: clampX(target.left) };
    else if (target.right + gap + w < vw) place = { top: clampY(target.top), left: target.right + gap };
    else place = { top: clampY(target.top), left: clampX(target.left - gap - w) };
  }

  // The page draws after the step opens it, and cards come in later: look again for a while.
  const timer = setInterval(measure, 400);
  onDestroy(() => clearInterval(timer));
  $effect(() => {
    void [runner.generation, runner.index, runner.folded, runner.finished, narrow, bubble];
    requestAnimationFrame(measure);
  });
  // The visitor scrolling themselves: stop bringing the target back into view.
  $effect(() => {
    const mine = () => { settled = true; };
    const opts = { capture: true, passive: true };
    for (const name of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(name, mine, opts);
    return () => { for (const name of ['wheel', 'touchstart', 'keydown', 'pointerdown']) removeEventListener(name, mine, opts); };
  });
  $effect(() => {
    const onMove = () => measure();
    addEventListener('resize', onMove);
    addEventListener('scroll', onMove, true);
    return () => { removeEventListener('resize', onMove); removeEventListener('scroll', onMove, true); };
  });

  /**
   * While a step shows, only what it rings can be clicked, and the bubble (0.107.0, Dave): a click
   * anywhere else could open a menu or dialog over the tour, or close one the tour opened. Pause and
   * explore folds the tour away for anyone who wants to look around. A page that a step waits on
   * for a form keeps working, and so does the name box New file and New folder open.
   */
  function allowed(element: Element): boolean {
    if (bubble?.contains(element) || element.closest('.tour-bubble, .tour-pill')) return true;
    const current = runner.step;
    if (runner.finished || runner.busy || !current) return false;
    const anchor = findAnchor(current.point);
    if (anchor?.contains(element)) return true;
    const wait = current.wait ?? '';
    if (wait.startsWith('form-submitted') && element.closest('[data-tour="doc"]')) return true;
    if ((wait === 'note-created' || wait === 'folder-created') && element.closest('[data-tour="name-box"]')) return true;
    return false;
  }

  function nudge() {
    nudging = false;
    clearTimeout(nudgeTimer);
    requestAnimationFrame(() => { nudging = true; nudgeTimer = setTimeout(() => (nudging = false), 450); });
  }

  $effect(() => {
    const guard = (event: Event) => {
      if (!runner.tour || runner.folded) return;
      const element = event.target instanceof Element ? event.target : null;
      if (!element || allowed(element)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type === 'pointerdown') nudge();
    };
    const names = ['pointerdown', 'mousedown', 'click', 'dblclick', 'auxclick', 'contextmenu', 'dragstart'];
    const opts = { capture: true, passive: false };
    for (const name of names) addEventListener(name, guard, opts);
    return () => { for (const name of names) removeEventListener(name, guard, opts); clearTimeout(nudgeTimer); };
  });

  /** The tour changes nothing but what the visitor does themselves (the getting started tour): no demo note. */
  const staged = $derived(!!runner.tour && (runner.tour.setup.length > 0 || runner.tour.steps.some(s => s.stage.length > 0 || !!s.prefill)));

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Escape' && runner.tour && !runner.folded) { event.stopPropagation(); runner.fold(true); }
  }

  const waitHint = (wait: string | undefined) => {
    if (!wait) return '';
    if (wait.startsWith('form-submitted')) return 'Choose Send on the form to carry on.';
    if (wait.startsWith('panel-opened')) return `Open ${wait.split(' ')[1] ?? 'the panel'} on the left to carry on.`;
    if (wait === 'editing-on') return 'Switch on Editing to carry on.';
    if (wait === 'note-created') return 'Make a note to carry on.';
    if (wait === 'folder-created') return 'Make a folder to carry on.';
    if (wait === 'spaces-opened') return 'Open Change Space to carry on.';
    if (wait === 'naming note') return 'Choose New file to carry on.';
    if (wait === 'naming folder') return 'Choose New folder to carry on.';
    if (wait === 'settings-opened') return 'Choose Settings to carry on.';
    if (wait.startsWith('menu-opened')) return 'Open the menu to carry on.';
    return '';
  };
</script>

<svelte:window onkeydown={onKey} />

{#if runner.tour && runner.folded}
  <button class="tour-pill" type="button" onclick={() => runner.fold(false)}>Guided tour: {runner.tour.title} · Resume</button>
{:else if runner.tour && step}
  {#if target && !runner.finished}
    <div class="tour-ring" aria-hidden="true" style:top="{target.top - 6}px" style:left="{target.left - 6}px" style:width="{target.width + 12}px" style:height="{target.height + 12}px"></div>
  {/if}
  <div
    class="tour-bubble"
    class:sheet={narrow}
    class:nudge={nudging}
    bind:this={bubble}
    role="dialog"
    aria-label="Guided tour: {runner.tour.title}"
    style:top={place ? `${place.top}px` : null}
    style:left={place ? `${place.left}px` : null}
  >
    {#if tourGuide && runner.tour.characters}
      {@const Guide = tourGuide.component}
      <div class="tour-guide"><Guide who={runner.finished ? step.who : step.who} cameo={runner.finished ? undefined : step.cameo?.who} finished={runner.finished} cast={runner.tour.cast} /></div>
    {/if}
    <div class="tour-head">
      <span class="tour-title">{runner.tour.title}</span>
      <span class="tour-count">{runner.finished ? 'Done' : `${runner.index + 1} of ${runner.count}`}</span>
    </div>
    {#if runner.finished}
      <p class="tour-line">{#if runner.tour.characters}<strong>{speaker(step.who)}:</strong> {/if}{step.say}</p>
      {#if step.links.length}
        <ul class="tour-links">
          {#each step.links as link (link.path)}
            <li><button type="button" class="link" onclick={() => runner.openLink(link.path)}>{link.label}</button></li>
          {/each}
        </ul>
      {/if}
      {#if runner.tour.next}
        <div class="tour-buttons">
          <button type="button" class="primary" onclick={() => runner.startNext()}>Next: {runner.tour.next.title} →</button>
        </div>
      {/if}
      <div class="tour-buttons">
        <button type="button" onclick={() => runner.restart()}>Start Again</button>
        <button type="button" onclick={() => runner.fold(true)}>Pause and explore</button>
        <button type="button" class:primary={!runner.tour.next} onclick={() => runner.finish()}>Finish</button>
      </div>
    {:else}
      <p class="tour-line">{#if runner.tour.characters}<strong>{speaker(step.who)}:</strong> {/if}{step.say}</p>
      {#if step.cameo}
        <p class="tour-line cameo"><strong>{speaker(step.cameo.who)}:</strong> {step.cameo.say}</p>
      {/if}
      {#if runner.problem}<p class="tour-problem" role="alert">{runner.problem}</p>{/if}
      {#if waitHint(step.wait)}<p class="tour-hint">{waitHint(step.wait)}</p>{/if}
      <div class="tour-buttons">
        <button type="button" disabled={runner.index === 0 || runner.busy} onclick={() => runner.back()}>Back</button>
        {#if step.action}
          <button type="button" class="primary" disabled={runner.busy} onclick={() => runner.act()}>{step.action}</button>
        {:else if step.wait}
          <button type="button" disabled={runner.busy} onclick={() => runner.next()} title="Do this step for me and carry on">Skip</button>
        {:else}
          <button type="button" class="primary" disabled={runner.busy} onclick={() => runner.next()}>{step.done || runner.index === runner.count - 1 ? 'Finish' : 'Next'}</button>
        {/if}
        <span class="spacer"></span>
        <button type="button" class="quiet" onclick={() => runner.fold(true)} title="Hide the guide and click anything; Resume brings you back to this step">Pause and explore</button>
        <button type="button" class="quiet" onclick={() => runner.exit()} title="End the demo and forget its changes">Exit</button>
      </div>
    {/if}
    {#if staged}<p class="tour-note">Demo: what you do here is kept in this tab only and saved for nobody.</p>{/if}
  </div>
{:else if runner.problem}
  <div class="tour-bubble error" role="alert">
    <p class="tour-line">{runner.problem}</p>
    <div class="tour-buttons"><button type="button" onclick={() => (runner.problem = '')}>Close</button></div>
  </div>
{/if}

<style>
  .tour-bubble {
    position: fixed;
    right: 24px;
    bottom: 24px;
    z-index: 5001;
    width: min(380px, calc(100vw - 24px));
    box-sizing: border-box;
    padding: 14px 16px 10px;
    border-radius: 12px;
    background: var(--bg, #fff);
    color: var(--fg, #1f2328);
    border: 1px solid var(--border, #d0d7de);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
    font-size: 14px;
    line-height: 1.45;
  }
  .tour-bubble[style*='top'] { right: auto; bottom: auto; }
  .tour-bubble.sheet {
    left: 0 !important;
    right: 0;
    top: auto !important;
    bottom: 0;
    width: 100%;
    border-radius: 14px 14px 0 0;
  }
  .tour-guide { margin: -4px 0 6px; }
  .tour-head { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; opacity: 0.75; margin-bottom: 6px; }
  .tour-title { font-weight: 600; }
  .tour-line { margin: 0 0 8px; }
  .tour-line.cameo { padding-left: 10px; border-left: 3px solid var(--accent, #0969da); }
  .tour-hint { margin: 0 0 8px; font-size: 13px; opacity: 0.8; }
  .tour-problem { margin: 0 0 8px; color: #cf222e; font-size: 13px; }
  .tour-links { margin: 0 0 8px; padding-left: 18px; }
  .tour-buttons { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .tour-buttons .spacer { flex: 1; }
  .tour-buttons button { font: inherit; font-size: 13px; padding: 4px 10px; border-radius: 6px; border: 1px solid var(--border, #d0d7de); background: transparent; color: inherit; cursor: pointer; }
  .tour-buttons button.primary { background: var(--accent, #0969da); border-color: var(--accent, #0969da); color: #fff; }
  .tour-buttons button.quiet { border-color: transparent; opacity: 0.8; }
  .tour-buttons button:disabled { opacity: 0.45; cursor: default; }
  button.link { border: 0; padding: 0; background: none; color: var(--accent, #0969da); text-decoration: underline; cursor: pointer; font: inherit; }
  .tour-note { margin: 8px 0 0; font-size: 11px; opacity: 0.6; }
  .tour-ring {
    position: fixed;
    z-index: 5000;
    pointer-events: none;
    border-radius: 8px;
    box-shadow: 0 0 0 3px var(--accent, #0969da), 0 0 0 9999px rgba(0, 0, 0, 0.08);
    transition: top 0.25s, left 0.25s, width 0.25s, height 0.25s;
  }
  .tour-pill {
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 5001;
    font: inherit;
    font-size: 13px;
    padding: 6px 12px;
    border-radius: 999px;
    border: 1px solid var(--accent, #0969da);
    background: var(--bg, #fff);
    color: var(--accent, #0969da);
    cursor: pointer;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.15);
  }
  /* A click the tour held back: the bubble gives a little shake to say where to look. */
  .tour-bubble.nudge { animation: tour-nudge 0.4s ease; }
  @keyframes tour-nudge {
    0%, 100% { transform: translateX(0); }
    20% { transform: translateX(-6px); }
    40% { transform: translateX(6px); }
    60% { transform: translateX(-4px); }
    80% { transform: translateX(3px); }
  }
  @media (prefers-reduced-motion: reduce) {
    .tour-ring { transition: none; }
    .tour-bubble.nudge { animation: none; outline: 2px solid var(--accent, #0969da); }
  }
</style>
