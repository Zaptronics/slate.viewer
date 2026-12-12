<script lang="ts">
  // The command palette (Ctrl+Shift+P, 0.87.0, Obsidian release C): every menu command and the
  // palette-only ones (Today's note, Insert Template, background commands), fuzzy-matched as you
  // type, recently used first. Each row shows its key; the keyboard button beside it sets your own
  // hotkey (press the keys, Backspace to remove it, Escape to leave it). Also used as a plain picker
  // (Insert Template), without hotkeys.
  import { onMount, tick } from 'svelte';
  import { eventKeys, hotkeyProblem, rankCommands, type Command } from './commands';

  interface Props {
    commands: Command[];
    /** The person's hotkeys by command id; absent for a picker without hotkeys. */
    hotkeys?: Record<string, string> | null;
    recent?: string[];
    web?: boolean;
    placeholder?: string;
    label?: string;
    empty?: string;
    onRun: (command: Command) => void;
    onSetHotkey?: (id: string, keys: string | null) => void;
    onClose: () => void;
    /** A row made from what is typed, first (0.94.0: the name of a note to make). */
    typed?: ((query: string) => Command | null) | null;
    /** Text the box starts with, selected. */
    initial?: string;
  }

  let {
    commands, hotkeys = null, recent = [], web = false, placeholder = 'Type a command…', label = 'Command palette',
    empty = 'No matching commands', onRun, onSetHotkey, onClose, typed = null, initial = '',
  }: Props = $props();

  let query = $state('');
  let selected = $state(0);
  let input: HTMLInputElement;
  let list = $state<HTMLUListElement>();
  /** The command whose hotkey is being recorded, and what went wrong with the last try. */
  let recording = $state<string | null>(null);
  let problem = $state('');

  const rows = $derived.by(() => {
    const ranked = rankCommands(commands, query, recent);
    const own = typed && query.trim() ? typed(query.trim()) : null;
    return own ? [own, ...ranked] : ranked;
  });
  const keysOf = (c: Command) => hotkeys?.[c.id] ?? c.keys ?? '';
  const takenBy = (keys: string, id: string) => commands.find(c => c.id !== id && (hotkeys?.[c.id] === keys || (!hotkeys?.[c.id] && c.keys === keys)));

  $effect(() => {
    void query;
    selected = 0;
  });

  async function keepInView() {
    await tick();
    list?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }

  function choose(row: Command | undefined) {
    if (row) onRun(row);
  }

  async function record(id: string) {
    recording = id;
    problem = '';
    await tick();
    list?.querySelector<HTMLElement>('.recording')?.focus();
  }

  function onRecordKeydown(event: KeyboardEvent, command: Command) {
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') { recording = null; problem = ''; input.focus(); return; }
    if ((event.key === 'Backspace' || event.key === 'Delete') && !event.ctrlKey && !event.altKey) {
      onSetHotkey?.(command.id, null);
      recording = null;
      problem = '';
      input.focus();
      return;
    }
    const keys = eventKeys(event);
    if (!keys) return;
    const why = hotkeyProblem(keys, web);
    if (why) { problem = why; return; }
    const other = takenBy(keys, command.id);
    onSetHotkey?.(command.id, keys);
    problem = other ? `${keys} was ${other.title}'s: it now runs ${command.title}.` : '';
    recording = null;
    input.focus();
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); }
    else if (event.key === 'ArrowDown') { event.preventDefault(); selected = Math.min(selected + 1, rows.length - 1); void keepInView(); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); selected = Math.max(selected - 1, 0); void keepInView(); }
    else if (event.key === 'Enter') { event.preventDefault(); choose(rows[selected]); }
  }

  onMount(() => {
    if (initial) query = initial;
    input.focus();
    if (initial) void tick().then(() => input.select());
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" onclick={onClose}>
  <div class="panel" role="dialog" tabindex="-1" aria-label={label} onclick={event => event.stopPropagation()}>
    <input bind:this={input} bind:value={query} {placeholder} onkeydown={onKeydown} aria-label={label} spellcheck="false" />
    {#if problem}<p class="problem" role="status">{problem}</p>{/if}
    <ul role="listbox" aria-label={label} bind:this={list}>
      {#each rows as row, i (row.id)}
        <li role="option" aria-selected={i === selected} class:selected={i === selected} onmousemove={() => (selected = i)}>
          <button class="run" onclick={() => choose(row)}>
            <b>{row.title}</b>
            {#if row.group}<span class="group">{row.group}</span>{/if}
          </button>
          {#if recording === row.id}
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <kbd class="recording" tabindex="0" aria-label="Press the new keys" onkeydown={event => onRecordKeydown(event, row)} onblur={() => { if (recording === row.id) recording = null; }}>Press keys… (Backspace removes, Escape keeps)</kbd>
          {:else if keysOf(row)}
            <kbd class:own={!!hotkeys?.[row.id]} title={hotkeys?.[row.id] ? 'Your own hotkey' : 'Built in'}>{keysOf(row)}</kbd>
          {/if}
          {#if hotkeys && onSetHotkey && recording !== row.id}
            <button class="set" title="Set a hotkey" aria-label={`Set a hotkey for ${row.title}`} onclick={() => void record(row.id)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" /></svg>
            </button>
          {/if}
        </li>
      {:else}
        <li class="none">{empty}</li>
      {/each}
    </ul>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 2000; background: rgb(0 0 0 / .18); }
  .panel {
    width: min(620px, calc(100% - 32px)); margin: 70px auto 0; overflow: hidden;
    background: var(--side-input); color: var(--side-fg);
    border: 1px solid var(--side-border); border-radius: 8px; box-shadow: 0 12px 40px rgb(0 0 0 / .25);
    font: 13px/1.35 Inter, "Segoe UI", system-ui, sans-serif;
  }
  input {
    box-sizing: border-box; width: 100%; padding: 10px 12px; font: inherit; font-size: 14px;
    color: inherit; background: transparent; border: 0; border-bottom: 1px solid var(--side-border); outline: none;
  }
  .problem { margin: 0; padding: 6px 12px; font-size: 12px; color: #b3261e; border-bottom: 1px solid var(--side-border); }
  ul { list-style: none; margin: 0; padding: 4px; max-height: 55vh; overflow: auto; }
  li { display: flex; align-items: center; gap: 6px; border-radius: 4px; }
  li.selected { background: var(--side-accent-soft); }
  .run {
    flex: 1; display: flex; gap: 10px; align-items: baseline; min-width: 0; padding: 6px 8px; text-align: left;
    font: inherit; color: inherit; background: none; border: 0; cursor: pointer;
  }
  b { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .group { color: var(--side-muted); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  kbd {
    flex: none; padding: 1px 6px; font: 11px/1.6 Inter, "Segoe UI", system-ui, sans-serif; color: var(--side-muted);
    border: 1px solid var(--side-border); border-radius: 4px; white-space: nowrap;
  }
  kbd.own { color: var(--side-accent); border-color: var(--side-accent); }
  kbd.recording { color: var(--side-fg); border-color: var(--side-accent); outline: none; }
  .set {
    flex: none; display: grid; place-items: center; width: 26px; height: 26px; margin-right: 2px; padding: 0;
    color: var(--side-muted); background: none; border: 0; border-radius: 4px; cursor: pointer; opacity: 0;
  }
  li:hover .set, li.selected .set, .set:focus-visible { opacity: 1; }
  .set:hover { background: var(--side-hover); color: var(--side-fg); }
  svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .none { padding: 8px; color: var(--side-muted); }
</style>
