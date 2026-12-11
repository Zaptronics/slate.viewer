<script lang="ts">
  // The bar above a note converted from an upload (0.91.0, Obsidian release E): it says what the
  // note was converted from, and offers the Converted / Original switch and Convert Again. The
  // note's front matter (original:, converter:, converted:, hash:) says where it came from
  // (src/lib/converted.ts, Metatrash 0.134.0).
  interface Props {
    /** The original's file name. */
    name: string;
    /** What it is: PDF, Word file, picture… */
    kind: string;
    /** The original is in the space and can be opened. */
    canOpen: boolean;
    /** Convert Again is offered (the website, with a server that converts). */
    canConvert: boolean;
    busy: boolean;
    onOriginal: () => void;
    onConvertAgain: () => void;
  }
  let { name, kind, canOpen, canConvert, busy, onOriginal, onConvertAgain }: Props = $props();
</script>

<div class="converted-bar" role="region" aria-label="Converted note">
  <span class="what">Converted from the {kind} <b title={name}>{name}</b>{#if !canOpen}, which isn't in the space any more{/if}.</span>
  <span class="switch" role="group" aria-label="Show">
    <button type="button" class="on" aria-pressed="true" disabled>Converted</button>
    <button type="button" aria-pressed="false" disabled={!canOpen} onclick={onOriginal} title="Show {name}">Original</button>
  </span>
  {#if canConvert}
    <button type="button" class="again" disabled={busy || !canOpen} onclick={onConvertAgain}
      title="Convert {name} again and replace this note's text. History keeps the old text.">{busy ? 'Converting…' : 'Convert Again'}</button>
  {/if}
</div>

<style>
  .converted-bar {
    display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 6px 14px;
    border-bottom: 1px solid var(--side-border); background: var(--side-bg); color: var(--side-fg);
    font: 13px/1.35 Inter, "Segoe UI", system-ui, sans-serif;
  }
  .what { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; color: var(--side-muted); }
  .what b { color: var(--side-fg); font-weight: 600; }
  .switch { display: inline-flex; border: 1px solid var(--side-border); border-radius: 6px; overflow: hidden; flex: none; }
  .switch button { font: inherit; border: 0; padding: 3px 10px; background: var(--side-input); color: var(--side-fg); cursor: pointer; }
  .switch button + button { border-left: 1px solid var(--side-border); }
  .switch button.on { background: var(--accent, #3b82f6); color: #fff; cursor: default; opacity: 1; }
  .switch button:disabled:not(.on) { opacity: .5; cursor: default; }
  .switch button:hover:not(:disabled) { background: var(--side-hover); }
  .again {
    font: inherit; color: var(--side-fg); background: var(--side-input); border: 1px solid var(--side-border);
    border-radius: 6px; padding: 3px 10px; cursor: pointer; flex: none;
  }
  .again:hover:not(:disabled) { background: var(--side-hover); }
  .again:disabled { opacity: .6; cursor: default; }
</style>
