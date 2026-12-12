<script lang="ts">
  // Pins (0.94.0, Obsidian release G): the person's pinned files, folders, headings and searches,
  // in their order. A click opens one; drag to reorder; × unpins. Pin from a file's or folder's
  // right-click menu in Files, a heading's pin in Document Nav, Search's pin, or the + here (the
  // open note).
  import Section from './Section.svelte';
  import { pinDetail, pinKey, pinLabel, type Pin } from './pins';

  interface Props {
    pins: Pin[];
    /** The open document, relative to the folder, when it can be pinned. */
    current: string | null;
    onOpen: (pin: Pin, newWindow: boolean) => void;
    onUnpin: (pin: Pin) => void;
    onMove: (from: number, to: number) => void;
    onPinCurrent: () => void;
  }

  let { pins, current, onOpen, onUnpin, onMove, onPinCurrent }: Props = $props();

  const ICONS: Record<Pin['kind'], string> = {
    file: 'M7 3.5h7l4 4v13H7zM14 3.5v4h4',
    folder: 'M3.5 7.5a2 2 0 0 1 2-2h3.6l2 2h7.4a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z',
    heading: 'M6 5v14M18 5v14M6 12h12',
    search: 'M10.5 4.5a6 6 0 1 1 0 12a6 6 0 0 1 0-12zM15 15l5 5',
  };
  const currentPinned = $derived(!!current && pins.some(p => p.kind === 'file' && pinKey(p) === pinKey({ kind: 'file', path: current! })));

  let dragFrom = $state<number | null>(null);
  let dropAt = $state<number | null>(null);

  function over(event: DragEvent, index: number) {
    if (dragFrom === null) return;
    event.preventDefault();
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    dropAt = event.clientY < box.top + box.height / 2 ? index : index + 1;
  }

  function drop(event: DragEvent) {
    if (dragFrom === null || dropAt === null) return;
    event.preventDefault();
    onMove(dragFrom, dropAt);
    dragFrom = null;
    dropAt = null;
  }
</script>

<Section title="Pins" detail={pins.length ? String(pins.length) : ''} tooltip="Your pinned files, folders, headings and searches">
  {#snippet actions()}
    <button title={currentPinned ? 'This note is pinned' : 'Pin the open note'} aria-label="Pin the open note" disabled={!current || currentPinned} onclick={onPinCurrent}>+</button>
  {/snippet}
  {#if !pins.length}
    <p class="empty">Nothing pinned yet. Pin a file or folder from its right-click menu in Files, a heading from Document Nav, a search from Search, or the open note with + above.</p>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <ul class="pins" role="list" ondrop={drop} ondragover={event => { if (dragFrom !== null) event.preventDefault(); }}>
      {#each pins as pin, i (pinKey(pin))}
        <li
          class="pin"
          class:drop-before={dropAt === i}
          class:drop-after={dropAt === pins.length && i === pins.length - 1}
          draggable="true"
          ondragstart={event => { dragFrom = i; event.dataTransfer?.setData('text/plain', pinLabel(pin)); if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'; }}
          ondragend={() => { dragFrom = null; dropAt = null; }}
          ondragover={event => over(event, i)}
          data-pin={pin.kind}
        >
          <button class="open" title={pin.kind === 'search' ? `Search for ${pin.query}` : pin.path || 'The top of the folder'} onclick={event => onOpen(pin, event.ctrlKey || event.metaKey)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[pin.kind]} /></svg>
            <span class="label">{pinLabel(pin)}</span>
            {#if pinDetail(pin)}<span class="detail">{pinDetail(pin)}</span>{/if}
          </button>
          <button class="unpin" title="Unpin" aria-label="Unpin {pinLabel(pin)}" onclick={() => onUnpin(pin)}>×</button>
        </li>
      {/each}
    </ul>
  {/if}
</Section>

<style>
  .empty { margin: 10px 14px; color: var(--side-muted); font-size: 12px; line-height: 1.45; }
  .pins { list-style: none; margin: 0; padding: 4px 0; overflow: auto; flex: 1; min-height: 0; }
  .pin { position: relative; display: flex; align-items: center; padding: 0 4px 0 6px; }
  .pin:hover { background: var(--side-hover); }
  .pin.drop-before::before, .pin.drop-after::after { content: ''; position: absolute; left: 6px; right: 6px; height: 2px; background: var(--side-accent); }
  .pin.drop-before::before { top: -1px; }
  .pin.drop-after::after { bottom: -1px; }
  .open {
    flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 7px; padding: 4px 4px; border: 0; background: none;
    color: var(--side-fg); font: inherit; cursor: pointer; text-align: left;
  }
  .open svg { flex: none; align-self: center; width: 15px; height: 15px; fill: none; stroke: var(--side-muted); stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
  .label { flex: none; max-width: 70%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .detail { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--side-muted); font-size: 11px; }
  .unpin { flex: none; width: 22px; height: 22px; border: 0; border-radius: 4px; background: none; color: var(--side-muted); font-size: 15px; line-height: 1; cursor: pointer; visibility: hidden; }
  .pin:hover .unpin, .unpin:focus-visible { visibility: visible; }
  .unpin:hover { background: var(--side-hover); color: var(--side-fg); }
</style>
