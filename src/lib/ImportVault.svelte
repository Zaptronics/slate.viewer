<script lang="ts">
  // Import Obsidian Vault (0.88.0, Obsidian release D): pick a vault's zip and send it to the open
  // space, into the folder Files shows (Metatrash 0.131.0 import). A big zip goes in parts
  // (vaultZip.ts). When it is done the page writes the report note and opens it (App.svelte).
  import { onMount, tick } from 'svelte';
  import { importVaultZip, type VaultImportPart, type VaultImportTotal } from './vaultZip';

  interface Props {
    /** Where the vault goes, as the person reads it ("Notes/", or "the top of the space"). */
    folderLabel: string;
    /** Relative folder ("" or ending in /). */
    folder: string;
    send: (part: Blob, progress: (sent: number) => void) => Promise<VaultImportPart>;
    onDone: (total: VaultImportTotal, zipName: string) => void;
    onCancel: () => void;
  }
  let { folderLabel, folder, send, onDone, onCancel }: Props = $props();

  let file = $state<File | null>(null);
  let busy = $state(false);
  let error = $state('');
  let status = $state('');
  let percent = $state(0);
  let sheet = $state<HTMLDivElement>();

  onMount(() => void tick().then(() => (sheet?.querySelector('input') as HTMLElement | null)?.focus()));

  const mb = (n: number) => `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;

  async function start() {
    if (!file || busy) return;
    busy = true;
    error = '';
    status = 'Reading the zip…';
    try {
      const total = await importVaultZip(file, folder, send, (part, parts, sent, all) => {
        percent = all ? Math.round((sent / all) * 100) : 100;
        status = parts > 1 ? `Sending part ${part} of ${parts}: ${mb(sent)} of ${mb(all)}` : `Sending ${mb(sent)} of ${mb(all)}`;
      });
      status = 'Checking the vault…';
      onDone(total, file.name);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      busy = false;
      status = '';
    }
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!busy) onCancel(); }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" onclick={() => !busy && onCancel()} onkeydown={onKeydown}>
  <div class="sheet" bind:this={sheet} role="dialog" aria-modal="true" aria-labelledby="import-title" tabindex="-1" onclick={event => event.stopPropagation()}>
    <h2 id="import-title">Import an Obsidian vault</h2>
    <p class="muted">
      Zip your vault folder (in Windows: right-click it, then Compress to ZIP file; on a Mac: Compress) and pick the zip here.
      Everything keeps its name and folder. Obsidian's own settings and trash stay behind, and nothing already in
      {folderLabel} is replaced.
    </p>
    <label for="import-zip">The vault's zip</label>
    <input id="import-zip" type="file" accept=".zip,application/zip" disabled={busy}
      onchange={event => { file = (event.currentTarget as HTMLInputElement).files?.[0] ?? null; error = ''; }} />
    <p class="muted into">Goes into <strong>{folderLabel}</strong>{file ? `, ${mb(file.size)}` : ''}.</p>
    {#if status}
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent}><div style:width={`${percent}%`}></div></div>
      <p class="muted" aria-live="polite">{status}</p>
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <div class="foot">
      <button disabled={busy} onclick={onCancel}>Cancel</button>
      <button class="primary" disabled={!file || busy} onclick={() => void start()}>Import</button>
    </div>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 3200; display: grid; place-items: center; background: rgb(0 0 0 / .28); }
  .sheet {
    box-sizing: border-box; width: min(460px, calc(100vw - 24px)); padding: 18px 20px 14px; outline: none;
    background: var(--side-input); color: var(--side-fg); border: 1px solid var(--side-border); border-radius: 10px;
    box-shadow: 0 16px 50px rgb(0 0 0 / .3); font: 13px/1.45 Inter, "Segoe UI", system-ui, sans-serif;
  }
  h2 { margin: 0 0 6px; font-size: 16px; }
  p { margin: 0 0 12px; }
  .muted { color: var(--side-muted); }
  .into { margin-top: 6px; }
  .error { color: #c0392b; }
  :global([data-theme="dark"]) .error { color: #ff8a7a; }
  label { display: block; margin-bottom: 4px; }
  input { width: 100%; font: inherit; color: inherit; }
  .progress { height: 6px; margin: 0 0 6px; background: var(--side-bg); border: 1px solid var(--side-border); border-radius: 4px; overflow: hidden; }
  .progress div { height: 100%; background: var(--side-accent); transition: width .2s; }
  button {
    padding: 6px 14px; font: inherit; color: inherit; background: var(--side-bg);
    border: 1px solid var(--side-border); border-radius: 6px; cursor: pointer;
  }
  button:hover:not(:disabled) { background: var(--side-hover); }
  button:disabled { opacity: .55; cursor: default; }
  button.primary { color: #fff; background: var(--side-accent); border-color: var(--side-accent); }
  :global([data-theme="dark"]) button.primary { color: #1d1a22; }
  .foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
</style>
