<script lang="ts">
  // Page preview (0.86.0, Obsidian release B): resting the pointer on a [[wiki link]] or a link to
  // another note in the folder shows the start of that note (from its heading when the link names
  // one) in a small card. Only text: nothing in the note runs or loads.
  //
  // 0.99.0: the card never catches the pointer. It used to stay open while the pointer was on it, so
  // it covered the lines under the link and their links could not be reached. Now the pointer goes
  // straight through it to whatever is underneath, and the card closes as soon as the pointer leaves
  // the link, on any click, on Escape and on scrolling. Clicking the link itself opens the note.
  import { previewLines, type PreviewLine } from './hover';

  interface Props {
    /** Where the link is on screen. */
    at: { left: number; top: number; bottom: number };
    title: string;
    /** The note's text, or null while it loads; '' when it can't be read. */
    text: string | null;
    anchor?: string;
  }

  let { at, title, text, anchor = '' }: Props = $props();

  const lines = $derived<PreviewLine[]>(text ? previewLines(text, anchor) : []);
  const width = 380;
  const left = $derived(Math.max(8, Math.min(at.left, window.innerWidth - width - 8)));
  const below = $derived(at.bottom + 260 < window.innerHeight || at.top < 280);
</script>

<div
  class="hover-preview"
  role="tooltip"
  style:left="{left}px"
  style:top={below ? `${at.bottom + 6}px` : undefined}
  style:bottom={below ? undefined : `${window.innerHeight - at.top + 6}px`}
  style:width="{width}px"
>
  <div class="title">{title}</div>
  {#if text === null}
    <p class="muted">Loading…</p>
  {:else if text === ''}
    <p class="muted">This note can't be shown.</p>
  {:else if lines.length === 0}
    <p class="muted">An empty note.</p>
  {:else}
    {#each lines as line, i (i)}
      {#if line.kind === 'heading'}<p class="heading h{line.level}">{line.text}</p>
      {:else if line.kind === 'item'}<p class="item">• {line.text}</p>
      {:else if line.kind === 'gap'}<div class="gap"></div>
      {:else}<p>{line.text}</p>{/if}
    {/each}
  {/if}
</div>

<style>
  .hover-preview {
    position: fixed; z-index: 1500; max-height: 260px; overflow: hidden; box-sizing: border-box; padding: 10px 14px 12px;
    background: var(--side-input); color: var(--side-fg); border: 1px solid var(--side-border); border-radius: 8px;
    box-shadow: 0 10px 30px rgb(0 0 0 / .22); pointer-events: none;
    font: 13px/1.45 Inter, "Segoe UI", system-ui, sans-serif;
    mask-image: linear-gradient(to bottom, #000 80%, transparent);
  }
  .title { font-size: 11px; color: var(--side-muted); margin-bottom: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  p { margin: 0 0 2px; overflow-wrap: anywhere; }
  .heading { font-weight: 650; margin-top: 4px; }
  .h1 { font-size: 16px; }
  .h2 { font-size: 14.5px; }
  .item { padding-left: 6px; }
  .gap { height: 6px; }
  .muted { color: var(--side-muted); }
</style>
