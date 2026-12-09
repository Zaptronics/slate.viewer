<script lang="ts">
  import type { SectionId, SectionState } from './prefs';

  interface Props {
    sections: SectionState;
    /** Show names next to the icons. */
    expanded: boolean;
    onToggle: (id: SectionId) => void;
    onToggleExpanded: () => void;
    /**
     * The person's Private space (the website): its own section, beside the open space (0.55.0).
     * `dot` says a workflow task there is new or changed. Null hides it.
     */
    privateSpace?: { name: string; dot?: boolean } | null;
    /** A visitor of a space shared on the web that keeps its History to its members (Metatrash 0.121.0). */
    hideHistory?: boolean;
  }

  let { sections, expanded, onToggle, onToggleExpanded, privateSpace = null, hideHistory = false }: Props = $props();

  const lockIcon = 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13zM12 14.5v2';

  const all: { id: SectionId; label: string; keys: string; icon: string }[] = [
    {
      id: 'files',
      label: 'Files',
      keys: 'Ctrl+Shift+E',
      icon: 'M3.5 7.5a2 2 0 0 1 2-2h3.6l2 2h7.4a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z',
    },
    { id: 'private', label: 'Private space', keys: '', icon: lockIcon },
    {
      id: 'search',
      label: 'Search',
      keys: 'Ctrl+Shift+F',
      icon: 'M10.5 4.5a6 6 0 1 1 0 12a6 6 0 0 1 0-12zM15 15l5 5',
    },
    {
      id: 'links',
      label: 'Links',
      keys: 'Ctrl+Shift+L',
      icon: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    },
    {
      id: 'tags',
      label: 'Tags',
      keys: 'Ctrl+Shift+G',
      icon: 'M4 12.5V5a1 1 0 0 1 1-1h7.5l7.5 7.5-8.5 8.5zM8.5 8.5h.01',
    },
    {
      id: 'outline',
      label: 'Document Nav',
      keys: 'Ctrl+Shift+O',
      icon: 'M4 6h2M9 6h11M6.5 12h2M11.5 12h8.5M6.5 18h2M11.5 18h8.5',
    },
    {
      id: 'history',
      label: 'History',
      keys: 'Ctrl+Shift+H',
      icon: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v3h3M12 8v4.2l2.8 1.8',
    },
  ];
  const items = $derived(all
    .filter(item => item.id !== 'private' || privateSpace)
    .filter(item => item.id !== 'history' || !hideHistory)
    .map(item => (item.id === 'private' && privateSpace ? { ...item, label: privateSpace.name } : item)));
</script>

<nav class="activity" class:expanded aria-label="Sidebar sections">
  {#each items as item (item.id)}
    <button
      class="item"
      data-section={item.id}
      class:on={sections[item.id]}
      aria-pressed={sections[item.id]}
      title="{sections[item.id] ? 'Hide' : 'Show'} {item.label}{item.keys ? ` (${item.keys})` : ''}"
      onclick={() => onToggle(item.id)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.icon} /></svg>
      <!-- A red dot: a workflow task in the Private space is new or changed (Collumii workflows). -->
      {#if item.id === 'private' && privateSpace?.dot}<i class="dot" aria-label="New tasks"></i>{/if}
      {#if expanded}<span>{item.label}</span>{/if}
    </button>
  {/each}

  <button
    class="item grow"
    title={expanded ? 'Hide names' : 'Show names'}
    aria-label={expanded ? 'Hide names' : 'Show names'}
    onclick={onToggleExpanded}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={expanded ? 'M14 7l-5 5 5 5M19 7l-5 5 5 5' : 'M10 7l5 5-5 5M5 7l5 5-5 5'} />
    </svg>
    {#if expanded}<span>Collapse</span>{/if}
  </button>
</nav>

<style>
  .activity {
    display: flex; flex-direction: column; flex: none; width: 44px; height: 100%; padding-top: 4px; box-sizing: border-box;
    background: var(--side-bar); border-right: 1px solid var(--side-border);
    font: 13px/1.2 Inter, "Segoe UI", system-ui, sans-serif;
  }
  .activity.expanded { width: 150px; }
  .item {
    position: relative; display: flex; align-items: center; gap: 10px; height: 40px; padding: 0 11px;
    font: inherit; color: var(--side-muted); background: none; border: 0; cursor: pointer; text-align: left; white-space: nowrap;
  }
  .dot { position: absolute; left: 26px; top: 8px; width: 8px; height: 8px; border-radius: 50%; background: #d93025; box-shadow: 0 0 0 2px var(--side-bg, #fff); }
  .item:hover { color: var(--side-fg); background: var(--side-hover); }
  .item.on { color: var(--side-accent); }
  .item.on::before {
    content: ''; position: absolute; left: 0; top: 7px; bottom: 7px; width: 3px; border-radius: 0 2px 2px 0;
    background: var(--side-accent);
  }
  .item.on span { color: var(--side-fg); font-weight: 600; }
  .grow { margin-top: auto; margin-bottom: 6px; }
  svg {
    flex: none; width: 22px; height: 22px;
    fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round;
  }
  span { overflow: hidden; text-overflow: ellipsis; }
</style>
