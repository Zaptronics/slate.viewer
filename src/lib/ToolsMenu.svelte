<script lang="ts">
  // More tools (0.94.0): every tool, whether its icon is on a bar or not. Click a name to show or
  // hide the tool; tick "Icon" to keep its icon on a bar (the last icon can't go); Left, Right and
  // Bottom move it to that edge's bar. Icons can also be dragged along a bar or to another edge.
  import { onMount } from 'svelte';
  import type { SectionId, SectionState } from './prefs';
  import { canHide, DOCKS, type Dock, type ToolLayout } from './toolLayout';
  import { TOOL_INFO } from './toolInfo';

  interface Props {
    at: { x: number; y: number };
    layout: ToolLayout;
    available: SectionId[];
    sections: SectionState;
    /** The Private space's own name (the website). */
    privateName?: string | null;
    onToggle: (id: SectionId) => void;
    onHide: (id: SectionId, hide: boolean) => void;
    onDock: (id: SectionId, dock: Dock) => void;
    onReset: () => void;
    onClose: () => void;
  }

  let { at, layout, available, sections, privateName = null, onToggle, onHide, onDock, onReset, onClose }: Props = $props();

  let panel = $state<HTMLElement>();
  let pos = $state({ left: 0, top: 0 });
  const tools = $derived(layout.order.filter(id => available.includes(id)));
  const DOCK_LABEL: Record<Dock, string> = { left: 'Left', right: 'Right', bottom: 'Bottom' };

  function place() {
    const w = panel?.offsetWidth ?? 320;
    const h = panel?.offsetHeight ?? 360;
    pos = { left: Math.max(8, Math.min(at.x, window.innerWidth - w - 8)), top: Math.max(8, Math.min(at.y, window.innerHeight - h - 8)) };
  }

  onMount(() => {
    place();
    panel?.querySelector<HTMLElement>('button')?.focus();
    const away = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (panel && !panel.contains(target) && !target?.closest('[data-more-tools]')) onClose();
    };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); onClose(); } };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', key, true);
    };
  });
</script>

<div class="tools-menu" role="dialog" aria-label="More tools" bind:this={panel} style:left="{pos.left}px" style:top="{pos.top}px">
  <div class="head">Tools</div>
  {#each tools as id (id)}
    {@const info = TOOL_INFO[id]}
    {@const hidden = layout.hidden.includes(id)}
    <div class="row" data-tool={id}>
      <button class="name" class:on={sections[id]} title="{sections[id] ? 'Hide' : 'Show'} {info.label}{info.keys ? ` (${info.keys})` : ''}" onclick={() => onToggle(id)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={info.icon} /></svg>
        <span>{id === 'private' && privateName ? privateName : info.label}</span>
      </button>
      <label class="icon" title={hidden ? 'Put its icon on a bar' : canHide(layout, id, available) ? 'Take its icon off the bar (it stays here)' : 'At least one icon stays on a bar'}>
        <input type="checkbox" checked={!hidden} disabled={!hidden && !canHide(layout, id, available)} onchange={event => onHide(id, !(event.currentTarget as HTMLInputElement).checked)} />
        Icon
      </label>
      <span class="docks" role="group" aria-label="Where {info.label} goes">
        {#each DOCKS as dock (dock)}
          <button class="dock" class:here={layout.dock[id] === dock} aria-pressed={layout.dock[id] === dock} title="Put {info.label} on the {dock}" onclick={() => onDock(id, dock)}>{DOCK_LABEL[dock]}</button>
        {/each}
      </span>
    </div>
  {/each}
  <div class="foot">
    <span>Drag icons to reorder them, or to another edge.</span>
    <button class="reset" onclick={onReset}>Reset</button>
  </div>
</div>

<style>
  .tools-menu {
    position: fixed; z-index: 4000; width: 360px; max-width: calc(100vw - 16px); padding: 6px 0;
    background: var(--side-bg); color: var(--side-fg); border: 1px solid var(--side-border); border-radius: 8px;
    box-shadow: 0 8px 28px rgba(0, 0, 0, .18); font: 13px/1.3 Inter, "Segoe UI", system-ui, sans-serif;
  }
  .head { padding: 4px 12px 6px; color: var(--side-muted); font-size: 11px; text-transform: uppercase; letter-spacing: .06em; }
  .row { display: flex; align-items: center; gap: 8px; padding: 2px 8px 2px 6px; }
  .name {
    flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; padding: 5px 6px; border: 0; border-radius: 6px;
    background: none; color: var(--side-fg); font: inherit; cursor: pointer; text-align: left;
  }
  .name:hover { background: var(--side-hover); }
  .name.on { color: var(--side-accent); font-weight: 600; }
  .name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .icon { display: flex; align-items: center; gap: 4px; color: var(--side-muted); font-size: 12px; }
  .docks { display: inline-flex; border: 1px solid var(--side-border); border-radius: 6px; overflow: hidden; }
  .dock { padding: 2px 6px; border: 0; background: none; color: var(--side-muted); font: inherit; font-size: 11px; cursor: pointer; }
  .dock + .dock { border-left: 1px solid var(--side-border); }
  .dock:hover { background: var(--side-hover); color: var(--side-fg); }
  .dock.here { background: var(--side-accent-soft, #ece6fb); color: var(--side-fg); font-weight: 600; }
  .foot { display: flex; align-items: center; gap: 8px; margin-top: 6px; padding: 6px 12px 2px; border-top: 1px solid var(--side-border); color: var(--side-muted); font-size: 11px; }
  .foot span { flex: 1; }
  .reset { padding: 3px 9px; border: 1px solid var(--side-border); border-radius: 6px; background: var(--side-input, none); color: var(--side-fg); font: inherit; cursor: pointer; }
  .reset:hover { background: var(--side-hover); }
  svg { flex: none; width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
</style>
