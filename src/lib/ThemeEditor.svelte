<script lang="ts">
  // Your own theme (0.99.0, Obsidian release I): colours and fonts on top of Light, Dark or Paper.
  // Every change shows at once on the page behind (onPreview); Save keeps it, Cancel puts back what
  // was there. The theme itself is drawn by lib/theme.ts.
  import { onMount, tick } from 'svelte';
  import {
    BASES, BASE_COLOURS, FONTS, READING_WIDTH_MAX, READING_WIDTH_MIN, TEXT_SIZE_MAX, TEXT_SIZE_MIN,
    readTheme, type CustomTheme, type ThemeBase,
  } from './theme';

  interface Props {
    /** The theme kept so far, or null for none yet. */
    start: CustomTheme | null;
    /** The look showing now (Light, Dark or Paper), where a first theme starts. */
    showing: ThemeBase;
    onPreview: (theme: CustomTheme) => void;
    onSave: (theme: CustomTheme) => void;
    onCancel: () => void;
  }

  let { start, showing, onPreview, onSave, onCancel }: Props = $props();

  let theme = $state<CustomTheme>({ base: 'light' });
  let dialog = $state<HTMLDivElement>();
  let copied = $state('');
  let pasting = $state(false);
  let pasted = $state('');
  let pasteProblem = $state('');

  onMount(() => {
    theme = readTheme(start) ?? { base: showing };
    onPreview(theme);
    void tick().then(() => dialog?.querySelector<HTMLElement>('input, select, button')?.focus());
  });

  const colours = $derived(BASE_COLOURS[theme.base]);
  const COLOUR_FIELDS: { key: 'accent' | 'background' | 'text' | 'sidebar'; label: string; hint: string }[] = [
    { key: 'accent', label: 'Accent', hint: 'Links, buttons and the current row' },
    { key: 'background', label: 'Page', hint: 'Behind the text you read and write' },
    { key: 'text', label: 'Text', hint: 'The words on the page and in the sidebar' },
    { key: 'sidebar', label: 'Sidebar', hint: 'Tool panels, menus and the title bar' },
  ];
  const FONT_FIELDS: { key: 'bodyFont' | 'headingFont' | 'codeFont'; label: string }[] = [
    { key: 'bodyFont', label: 'Reading text' },
    { key: 'headingFont', label: 'Headings' },
    { key: 'codeFont', label: 'Code and Source view' },
  ];
  const WIDTHS = [
    { value: 0, label: 'Full width' },
    { value: 640, label: 'Narrow (640 px)' },
    { value: 760, label: 'Readable (760 px)' },
    { value: 900, label: 'Wide (900 px)' },
    { value: 1100, label: 'Very wide (1100 px)' },
  ];
  // Line and paragraph spacing (0.99.1, Dave 2026-12-17: just these two; anything finer is CSS).
  const LINE_HEIGHTS = [
    { value: 1.3, label: 'Tight' },
    { value: 1.5, label: 'Snug' },
    { value: 0, label: 'Normal' },
    { value: 1.9, label: 'Relaxed' },
    { value: 2.2, label: 'Loose' },
  ];
  const PARAGRAPH_SPACINGS = [
    { value: 0.4, label: 'Close' },
    { value: 0, label: 'Normal' },
    { value: 1.5, label: 'Roomy' },
    { value: 2, label: 'Wide' },
    { value: 3, label: 'Very wide' },
  ];
  const nearest = (list: { value: number }[], got: number | undefined) =>
    got === undefined ? 0 : list.filter(o => o.value).reduce((best, o) => Math.abs(o.value - got) < Math.abs(best.value - got) ? o : best).value;

  /** Changes one setting; undefined (or '') takes it back to the base's own. */
  function change<K extends keyof CustomTheme>(key: K, value: CustomTheme[K] | undefined | '') {
    const next: CustomTheme = { ...theme };
    if (value === undefined || value === '' || value === 0) delete next[key];
    else next[key] = value as CustomTheme[K];
    theme = readTheme(next) ?? theme;
    onPreview(theme);
  }

  function fontChoice(key: 'bodyFont' | 'headingFont' | 'codeFont'): string {
    const value = theme[key] ?? '';
    return value.startsWith('custom:') ? 'custom' : value;
  }

  function chooseFont(key: 'bodyFont' | 'headingFont' | 'codeFont', choice: string) {
    if (choice === 'custom') change(key, theme[key]?.startsWith('custom:') ? theme[key] : 'custom:Arial');
    else change(key, choice);
  }

  async function copyTheme() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(theme, null, 2));
      copied = 'Copied. Paste it into someone else\'s theme editor to share it.';
    } catch {
      copied = 'The browser would not copy it.';
    }
  }

  function usePasted() {
    let value: unknown;
    try { value = JSON.parse(pasted); } catch { value = null; }
    const got = readTheme(value);
    if (!got) { pasteProblem = 'That isn\'t a theme. Copy one with Copy Theme and paste all of it.'; return; }
    theme = got;
    pasting = false;
    pasted = '';
    pasteProblem = '';
    onPreview(theme);
  }

  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCancel(); }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onkeydown={keydown}>
  <div class="theme-editor" role="dialog" aria-modal="true" aria-label="Your own theme" bind:this={dialog}>
    <h2>Your own theme</h2>
    <p class="lead">Pick colours and fonts. The page behind changes as you go, so you can see how it looks.</p>

    <fieldset class="bases">
      <legend>Start from</legend>
      {#each BASES as option (option.value)}
        <label class:on={theme.base === option.value}>
          <input type="radio" name="theme-base" value={option.value} checked={theme.base === option.value}
            onchange={() => change('base', option.value)} />
          {option.label}
        </label>
      {/each}
    </fieldset>

    <div class="group">Colours</div>
    {#each COLOUR_FIELDS as field (field.key)}
      <div class="row">
        <label for="theme-{field.key}"><span>{field.label}</span><span class="hint">{field.hint}</span></label>
        <input id="theme-{field.key}" type="color" value={theme[field.key] ?? colours[field.key]}
          oninput={event => change(field.key, (event.currentTarget as HTMLInputElement).value)} />
        <button type="button" class="reset" disabled={!theme[field.key]} title="Back to {BASES.find(b => b.value === theme.base)?.label}'s own"
          onclick={() => change(field.key, undefined)}>Reset</button>
      </div>
    {/each}

    <div class="group">Fonts</div>
    {#each FONT_FIELDS as field (field.key)}
      <div class="row">
        <label for="theme-{field.key}"><span>{field.label}</span></label>
        <select id="theme-{field.key}" value={fontChoice(field.key)} onchange={event => chooseFont(field.key, (event.currentTarget as HTMLSelectElement).value)}>
          <option value="">The theme's own</option>
          {#each FONTS as f (f.key)}<option value={f.key}>{f.label}</option>{/each}
          <option value="custom">A font on this computer…</option>
        </select>
      </div>
      {#if fontChoice(field.key) === 'custom'}
        <div class="row sub">
          <label for="theme-{field.key}-name"><span class="hint">Font name, as your computer calls it</span></label>
          <input id="theme-{field.key}-name" type="text" maxlength="48" spellcheck="false" value={theme[field.key]?.slice(7) ?? ''}
            onchange={event => change(field.key, `custom:${(event.currentTarget as HTMLInputElement).value.trim()}`)} />
        </div>
      {/if}
    {/each}

    <div class="row">
      <label for="theme-size"><span>Text size</span><span class="hint">{theme.textSize ?? 16} px</span></label>
      <input id="theme-size" type="range" min={TEXT_SIZE_MIN} max={TEXT_SIZE_MAX} step="1" value={theme.textSize ?? 16}
        oninput={event => { const v = Number((event.currentTarget as HTMLInputElement).value); change('textSize', v === 16 ? undefined : v); }} />
    </div>
    <div class="row">
      <label for="theme-width"><span>Line length</span><span class="hint">How wide the text may run</span></label>
      <select id="theme-width" value={WIDTHS.some(w => w.value === (theme.readingWidth ?? 0)) ? (theme.readingWidth ?? 0) : 760}
        onchange={event => change('readingWidth', Number((event.currentTarget as HTMLSelectElement).value) || undefined)}>
        {#each WIDTHS as w (w.value)}<option value={w.value}>{w.label}</option>{/each}
      </select>
    </div>
    <div class="row">
      <label for="theme-line-height"><span>Line spacing</span><span class="hint">Space between the lines of a paragraph</span></label>
      <select id="theme-line-height" value={nearest(LINE_HEIGHTS, theme.lineHeight)}
        onchange={event => change('lineHeight', Number((event.currentTarget as HTMLSelectElement).value) || undefined)}>
        {#each LINE_HEIGHTS as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
      </select>
    </div>
    <div class="row">
      <label for="theme-paragraph-spacing"><span>Paragraph spacing</span><span class="hint">Space between paragraphs</span></label>
      <select id="theme-paragraph-spacing" value={nearest(PARAGRAPH_SPACINGS, theme.paragraphSpacing)}
        onchange={event => change('paragraphSpacing', Number((event.currentTarget as HTMLSelectElement).value) || undefined)}>
        {#each PARAGRAPH_SPACINGS as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
      </select>
    </div>
    <p class="note">Fonts come from your own computer: one it doesn't have falls back to the next alike. Widths run from {READING_WIDTH_MIN} to {READING_WIDTH_MAX} px.</p>

    {#if pasting}
      <div class="paste">
        <textarea rows="4" spellcheck="false" placeholder="Paste a theme copied with Copy Theme" bind:value={pasted} aria-label="Theme to paste"></textarea>
        {#if pasteProblem}<p class="problem" role="alert">{pasteProblem}</p>{/if}
        <div class="buttons">
          <button type="button" onclick={() => { pasting = false; pasteProblem = ''; }}>Back</button>
          <button type="button" class="primary" disabled={!pasted.trim()} onclick={usePasted}>Use This Theme</button>
        </div>
      </div>
    {/if}
    {#if copied}<p class="note" role="status">{copied}</p>{/if}

    <div class="buttons">
      <button type="button" class="left" onclick={() => void copyTheme()}>Copy Theme</button>
      <button type="button" class="left" onclick={() => { pasting = true; copied = ''; }}>Paste Theme…</button>
      <button type="button" class="left" onclick={() => { theme = { base: theme.base }; onPreview(theme); }}>Reset All</button>
      <span class="gap"></span>
      <button type="button" onclick={onCancel}>Cancel</button>
      <button type="button" class="primary" onclick={() => onSave(theme)}>Save</button>
    </div>
  </div>
</div>

<style>
  /* Docked to the right so the page it changes stays in view. */
  .backdrop { position: fixed; inset: 0; z-index: 1600; display: flex; justify-content: flex-end; align-items: flex-start; pointer-events: none; }
  .theme-editor {
    pointer-events: auto; width: min(400px, calc(100vw - 24px)); max-height: calc(100vh - 80px); overflow-y: auto;
    margin: 56px 12px 12px; box-sizing: border-box; padding: 16px 18px 14px; border-radius: 10px;
    background: var(--side-input); color: var(--side-fg); border: 1px solid var(--side-border); box-shadow: 0 14px 44px rgb(0 0 0 / .28);
    font: 13px/1.4 Inter, "Segoe UI", system-ui, sans-serif;
  }
  h2 { margin: 0 0 4px; font-size: 15px; }
  .lead { margin: 0 0 12px; color: var(--side-muted); }
  fieldset { margin: 0 0 10px; padding: 0; border: 0; display: flex; gap: 6px; flex-wrap: wrap; }
  legend { padding: 0 0 6px; font-weight: 600; }
  .bases label { display: flex; align-items: center; gap: 6px; padding: 5px 10px; border: 1px solid var(--side-border); border-radius: 6px; cursor: pointer; }
  .bases label.on { border-color: var(--side-accent); background: var(--side-accent-soft); }
  .bases input { margin: 0; accent-color: var(--side-accent); }
  .group { margin: 12px 0 4px; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: var(--side-muted); }
  .row { display: flex; align-items: center; gap: 8px; padding: 4px 0; }
  .row.sub { padding-top: 0; }
  .row label { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .hint { color: var(--side-muted); font-size: 11.5px; }
  input[type="color"] { width: 44px; height: 28px; padding: 2px; border: 1px solid var(--side-border); border-radius: 6px; background: var(--side-bg); cursor: pointer; }
  select, input[type="text"] { flex: 0 0 190px; min-width: 0; padding: 5px 6px; font: inherit; color: inherit; background: var(--side-bg); border: 1px solid var(--side-border); border-radius: 6px; }
  input[type="range"] { flex: 0 0 190px; accent-color: var(--side-accent); }
  textarea { width: 100%; box-sizing: border-box; padding: 6px; font: 12px/1.4 ui-monospace, Consolas, monospace; color: inherit; background: var(--side-bg); border: 1px solid var(--side-border); border-radius: 6px; resize: vertical; }
  button { padding: 5px 12px; font: inherit; color: inherit; background: var(--side-bg); border: 1px solid var(--side-border); border-radius: 6px; cursor: pointer; }
  button:hover:not(:disabled) { background: var(--side-hover); }
  button:disabled { opacity: .45; cursor: default; }
  button.reset { padding: 4px 8px; font-size: 12px; }
  button.primary { background: var(--side-accent); border-color: var(--side-accent); color: #fff; }
  .buttons { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; align-items: center; }
  .buttons .gap { flex: 1; }
  .note { margin: 6px 0 0; color: var(--side-muted); font-size: 12px; }
  .problem { margin: 6px 0 0; color: #c0392b; }
  .paste { margin-top: 10px; }
  @media (max-width: 800px) {
    .backdrop { align-items: flex-end; }
    .theme-editor { margin: 0; width: 100%; max-height: 70vh; border-radius: 12px 12px 0 0; }
    select, input[type="text"], input[type="range"] { flex-basis: 150px; }
  }
</style>
