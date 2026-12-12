<script lang="ts">
  import type { SectionId, SectionState } from './prefs';
  import type { Dock } from './toolLayout';
  import { TOOL_INFO } from './toolInfo';

  interface Props {
    sections: SectionState;
    /** The tools with an icon on this bar, in order (0.94.0: the person arranges them). */
    tools: SectionId[];
    /** Which edge this bar is on: left (the main bar), right, or bottom (laid out across). */
    side?: Dock;
    /** Show names next to the icons (the left and right bars). */
    expanded: boolean;
    onToggle: (id: SectionId) => void;
    /** The left bar's Show names / Hide names button. */
    onToggleExpanded?: () => void;
    /**
     * The person's Private space (the website): its own section, beside the open space (0.55.0).
     * `dot` says a workflow task there is new or changed. Null hides it.
     */
    privateSpace?: { name: string; dot?: boolean } | null;
    /** More tools (0.94.0): opens the tools menu at the point given; right-clicking a bar does too. */
    onToolsMenu?: (at: { x: number; y: number }) => void;
    /** A tool dropped on this bar, before `before` (null: at the end). */
    onDropTool?: (id: SectionId, dock: Dock, before: SectionId | null) => void;
    /** A tool is being dragged (its id), or no longer (null): the other edges show where it can go. */
    onDragTool?: (id: SectionId | null) => void;
    /** A tool is being dragged somewhere: this bar shows as a place to drop it even when empty. */
    dropping?: boolean;
  }

  let {
    sections, tools, side = 'left', expanded, onToggle, onToggleExpanded, privateSpace = null,
    onToolsMenu, onDropTool, onDragTool, dropping = false,
  }: Props = $props();

  const TOOL_TYPE = 'application/x-slate-tool';
  const items = $derived(tools.map(id => (id === 'private' && privateSpace ? { ...TOOL_INFO[id], label: privateSpace.name } : TOOL_INFO[id])));
  const across = $derived(side === 'bottom');

  let nav = $state<HTMLElement>();
  /** Where a dragged tool would land: before this tool, or at the end ('') of the bar. */
  let dropBefore = $state<SectionId | '' | null>(null);

  function startDrag(event: DragEvent, id: SectionId) {
    if (!event.dataTransfer) return;
    event.dataTransfer.setData(TOOL_TYPE, id);
    event.dataTransfer.setData('text/plain', TOOL_INFO[id].label);
    event.dataTransfer.effectAllowed = 'move';
    onDragTool?.(id);
  }

  function isTool(event: DragEvent): boolean {
    return !!event.dataTransfer && [...event.dataTransfer.types].includes(TOOL_TYPE);
  }

  /** The tool under the pointer whose first half it is over, or '' past the last. */
  function placeAt(event: DragEvent): SectionId | '' {
    const buttons = [...(nav?.querySelectorAll<HTMLElement>('[data-section]') ?? [])];
    for (const button of buttons) {
      const box = button.getBoundingClientRect();
      const middle = across ? box.left + box.width / 2 : box.top + box.height / 2;
      if ((across ? event.clientX : event.clientY) < middle) return button.dataset.section as SectionId;
    }
    return '';
  }

  function onDragOver(event: DragEvent) {
    if (!isTool(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    dropBefore = placeAt(event);
  }

  function onDrop(event: DragEvent) {
    if (!isTool(event)) return;
    event.preventDefault();
    const id = event.dataTransfer!.getData(TOOL_TYPE) as SectionId;
    const before = placeAt(event);
    dropBefore = null;
    onDragTool?.(null);
    if (id) onDropTool?.(id, side, before || null);
  }

  function onContextMenu(event: MouseEvent) {
    if (!onToolsMenu) return;
    event.preventDefault();
    onToolsMenu({ x: event.clientX, y: event.clientY });
  }

  function openMore(event: MouseEvent) {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    onToolsMenu?.(across ? { x: box.left, y: box.top } : side === 'right' ? { x: box.left, y: box.top } : { x: box.right, y: box.top });
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<nav
  bind:this={nav}
  class="activity side-{side}"
  class:expanded={expanded && !across}
  class:dropping
  class:over={dropBefore !== null}
  aria-label={side === 'left' ? 'Sidebar sections' : side === 'right' ? 'Right tools' : 'Bottom tools'}
  data-dock={side}
  oncontextmenu={onContextMenu}
  ondragover={onDragOver}
  ondragleave={event => { if (!nav?.contains(event.relatedTarget as Node)) dropBefore = null; }}
  ondrop={onDrop}
>
  {#each items as item (item.id)}
    <button
      class="item"
      data-section={item.id}
      class:on={sections[item.id]}
      class:drop-before={dropBefore === item.id}
      aria-pressed={sections[item.id]}
      title="{sections[item.id] ? 'Hide' : 'Show'} {item.label}{item.keys ? ` (${item.keys})` : ''}. Drag to move it."
      draggable={!!onDropTool}
      ondragstart={event => startDrag(event, item.id)}
      ondragend={() => { dropBefore = null; onDragTool?.(null); }}
      onclick={() => onToggle(item.id)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.icon} /></svg>
      <!-- A red dot: a workflow task in the Private space is new or changed (Collumii workflows). -->
      {#if item.id === 'private' && privateSpace?.dot}<i class="dot" aria-label="New tasks"></i>{/if}
      {#if expanded && !across}<span>{item.label}</span>{:else if across}<span class="across-label">{item.label}</span>{/if}
    </button>
  {/each}
  {#if dropBefore === ''}<i class="drop-end" aria-hidden="true"></i>{/if}
  {#if dropping && !items.length}<span class="drop-hint">Drop a tool here</span>{/if}

  {#if onToolsMenu}
    <button class="item more" class:grow={side !== 'left'} title="More tools: show, hide and move tools" aria-label="More tools" data-more-tools onclick={openMore}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h.01M12 12h.01M18 12h.01" /></svg>
      {#if expanded && !across}<span>More tools</span>{/if}
    </button>
  {/if}
  {#if onToggleExpanded}
    <button
      class="item"
      class:grow={!onToolsMenu}
      title={expanded ? 'Hide names' : 'Show names'}
      aria-label={expanded ? 'Hide names' : 'Show names'}
      onclick={onToggleExpanded}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={expanded ? 'M14 7l-5 5 5 5M19 7l-5 5 5 5' : 'M10 7l5 5-5 5M5 7l5 5-5 5'} />
      </svg>
      {#if expanded}<span>Collapse</span>{/if}
    </button>
  {/if}
</nav>

<style>
  .activity {
    position: relative; display: flex; flex-direction: column; flex: none; width: 44px; height: 100%; padding-top: 4px; box-sizing: border-box;
    background: var(--side-bar); border-right: 1px solid var(--side-border);
    font: 13px/1.2 Inter, "Segoe UI", system-ui, sans-serif;
  }
  .activity.side-right { border-right: 0; border-left: 1px solid var(--side-border); }
  .activity.side-bottom {
    flex-direction: row; width: 100%; height: 34px; padding: 0 6px; align-items: stretch;
    border-right: 0; border-top: 1px solid var(--side-border);
  }
  .activity.expanded { width: 150px; }
  .activity.dropping { outline: 2px dashed var(--side-accent-soft, #c9b8f0); outline-offset: -3px; }
  .activity.over { background: var(--side-accent-soft, #ece6fb); }
  .item {
    position: relative; display: flex; align-items: center; gap: 10px; height: 40px; padding: 0 11px;
    font: inherit; color: var(--side-muted); background: none; border: 0; cursor: pointer; text-align: left; white-space: nowrap;
  }
  .side-bottom .item { height: 100%; gap: 6px; padding: 0 10px; }
  .across-label { font-size: 12px; }
  .dot { position: absolute; left: 26px; top: 8px; width: 8px; height: 8px; border-radius: 50%; background: #d93025; box-shadow: 0 0 0 2px var(--side-bg, #fff); }
  .item:hover { color: var(--side-fg); background: var(--side-hover); }
  .item.on { color: var(--side-accent); }
  .item.on::before {
    content: ''; position: absolute; left: 0; top: 7px; bottom: 7px; width: 3px; border-radius: 0 2px 2px 0;
    background: var(--side-accent);
  }
  .side-right .item.on::before { left: auto; right: 0; border-radius: 2px 0 0 2px; }
  .side-bottom .item.on::before { top: 0; bottom: auto; left: 8px; right: 8px; width: auto; height: 3px; border-radius: 0 0 2px 2px; }
  .item.on span { color: var(--side-fg); font-weight: 600; }
  .item.drop-before::after { content: ''; position: absolute; left: 6px; right: 6px; top: -1px; height: 2px; background: var(--side-accent); }
  .side-bottom .item.drop-before::after { left: -1px; right: auto; top: 6px; bottom: 6px; width: 2px; height: auto; }
  .drop-end { display: block; height: 2px; margin: 0 6px; background: var(--side-accent); }
  .side-bottom .drop-end { width: 2px; height: auto; margin: 6px 0; }
  .drop-hint { padding: 8px 6px; color: var(--side-muted); font-size: 11px; writing-mode: vertical-rl; }
  .side-bottom .drop-hint { writing-mode: horizontal-tb; align-self: center; }
  .grow { margin-top: auto; margin-bottom: 6px; }
  .side-bottom .grow { margin: 0 0 0 auto; }
  .more + .item { margin-bottom: 6px; }
  .more.grow + .item { margin-top: 0; }
  .activity:not(.side-bottom) .more:not(.grow) { margin-top: auto; }
  svg {
    flex: none; width: 22px; height: 22px;
    fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round;
  }
  .more svg { stroke-width: 3; }
  .side-bottom svg { width: 18px; height: 18px; }
  span { overflow: hidden; text-overflow: ellipsis; }
</style>
