<script lang="ts">
  // Settings > a space > Storage & history (0.91.0, Obsidian release E; Metatrash 0.134.0): what the
  // space takes up, split into its files as they are now, their history (older versions and deleted
  // files) and its databases; and, for its owner (or whoever manages it for the owner, such as an
  // organisation's admin), wiping the history before a date. The files stay as they are; earlier
  // versions and files deleted before then are gone for good. The wipe runs on the server.
  import { onDestroy } from 'svelte';
  import { AccountError, formatBytes, spaceHistory, type UsageSplit, type WipeStatus } from './siteAccount';

  interface Props {
    /** owner/slug. */
    space: string;
    name: string;
  }
  let { space, name }: Props = $props();

  let usage = $state<UsageSplit | null>(null);
  let usageError = $state('');
  let wipe = $state<WipeStatus | null>(null);
  let wipeError = $state('');
  let before = $state('');
  let sure = $state(false);
  let asking = $state(false);
  let busy = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let alive = true;

  const today = new Date().toISOString().slice(0, 10);
  const share = (n: number) => (usage && usage.total ? `${Math.max(n ? 1 : 0, Math.round((n / usage.total) * 100))}%` : '0%');
  const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');

  async function loadUsage() {
    try {
      usage = await spaceHistory.usage(space);
      usageError = '';
    } catch (error) {
      usageError = error instanceof Error ? error.message : String(error);
    }
  }

  async function poll() {
    clearTimeout(timer);
    try {
      wipe = await spaceHistory.wipeStatus(space);
    } catch (error) {
      // An older server, or not the owner: the wipe part says so when used.
      if (error instanceof AccountError && error.status === 403) wipe = null;
      return;
    }
    if (wipe.running && alive) timer = setTimeout(() => void poll(), 2000);
    else if (wipe.finished) void loadUsage();
  }

  async function startWipe() {
    busy = true;
    wipeError = '';
    try {
      wipe = await spaceHistory.wipe(space, before);
      asking = false;
      sure = false;
      timer = setTimeout(() => void poll(), 1500);
    } catch (error) {
      wipeError = error instanceof Error ? error.message : String(error);
    } finally {
      busy = false;
    }
  }

  $effect(() => {
    void space;
    usage = null; wipe = null; asking = false; sure = false;
    void loadUsage();
    void poll();
  });
  onDestroy(() => { alive = false; clearTimeout(timer); });
</script>

<h3>Storage</h3>
{#if usageError}
  <p class="error" role="alert">{usageError}</p>
{:else if !usage}
  <p class="muted">Measuring {name}…</p>
{:else}
  <p>{name} takes up <strong>{formatBytes(usage.total)}</strong>.</p>
  <div class="bar" role="img" aria-label="Files now {formatBytes(usage.current)}, history {formatBytes(usage.history)}, databases {formatBytes(usage.databases)}">
    <span class="now" style:width={share(usage.current)}></span>
    <span class="history" style:width={share(usage.history)}></span>
    <span class="db" style:width={share(usage.databases)}></span>
  </div>
  <ul class="legend">
    <li><span class="dot now"></span>Files as they are now: <strong>{formatBytes(usage.current)}</strong></li>
    <li><span class="dot history"></span>History (earlier versions and deleted files): <strong>{formatBytes(usage.history)}</strong></li>
    <li><span class="dot db"></span>Databases: <strong>{formatBytes(usage.databases)}</strong></li>
  </ul>
  {#if usage.measured}<p class="hint">Measured {new Date(usage.measured).toLocaleString()}. Collumii keeps every version of every file, so history only grows until it is wiped.</p>{/if}
{/if}

<h3>Wipe history</h3>
<p class="muted">Wiping keeps every file exactly as it is now, and lets go of the history before a date: the earlier versions of files, and files deleted before then. It makes the space smaller, and nobody can open that history afterwards. History from the date on stays as it is.</p>
{#if wipe?.running}
  <p role="status">Wiping {name}’s history{wipe.before ? ` before ${day(wipe.before)}` : ''}… This can take a minute.</p>
{:else}
  {#if wipe?.finished}
    {#if wipe.error}
      <p class="error" role="alert">{wipe.error}</p>
    {:else if wipe.commitsBefore === wipe.commitsAfter}
      <p role="status">There was nothing to wipe{wipe.before ? ` before ${day(wipe.before)}` : ''}.</p>
    {:else}
      <p role="status">Done {day(wipe.finished)}: History went from {wipe.commitsBefore} changes to {wipe.commitsAfter}.</p>
    {/if}
  {/if}
  {#if !asking}
    <button type="button" onclick={() => { asking = true; wipeError = ''; }}>Wipe history…</button>
  {:else}
    <div class="warning" role="note">
      <form class="row" onsubmit={event => event.preventDefault()}>
        <label for="wipe-before">Wipe the history before</label>
        <input id="wipe-before" type="date" bind:value={before} max={today} />
        {#if before}<button type="button" onclick={() => (before = '')}>All of it</button>{/if}
      </form>
      <p class="hint">{before ? `Versions saved before ${day(before + 'T00:00:00Z')} (UTC) go, and so do files deleted before then.` : 'Leave the date empty to wipe all of it up to now: History starts again from today, with the files as they are.'}</p>
      <label class="check"><input type="checkbox" bind:checked={sure} /> I understand this can’t be undone here.</label>
      {#if wipeError}<p class="error" role="alert">{wipeError}</p>{/if}
      <div class="actions">
        <button class="primary danger" disabled={!sure || busy} onclick={() => void startWipe()}>{busy ? 'Starting…' : before ? 'Wipe history before then' : 'Wipe all history'}</button>
        <button type="button" disabled={busy} onclick={() => { asking = false; sure = false; }}>Cancel</button>
      </div>
    </div>
  {/if}
{/if}

<style>
  .bar { display: flex; height: 12px; border-radius: 6px; overflow: hidden; background: var(--side-input, #eee); margin: 8px 0; max-width: 460px; }
  .bar span { display: block; height: 100%; }
  .now { background: #3b82f6; }
  .history { background: #f59e0b; }
  .db { background: #10b981; }
  .legend { list-style: none; padding: 0; margin: 0 0 6px; }
  .legend li { margin: 2px 0; }
  .dot { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }
  .check { display: block; margin: 8px 0; }
  .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  h3 { margin: 22px 0 8px; font-size: 13px; font-weight: 700; }
  .muted, .hint { color: var(--side-muted); }
  .hint { font-size: 12px; }
  .error { color: #c0392b; }
  :global([data-theme="dark"]) .error { color: #ff8a7a; }
  .warning { margin: 8px 0; padding: 10px 12px; border: 1px solid #d9a33b; border-radius: 8px; background: rgb(217 163 59 / .1); }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; }
  input { box-sizing: border-box; padding: 6px 8px; font: inherit; color: inherit; background: var(--side-bg); border: 1px solid var(--side-border); border-radius: 6px; }
  input[type="checkbox"] { padding: 0; }
  button {
    display: inline-block; padding: 6px 12px; font: inherit; color: inherit; white-space: nowrap;
    background: var(--side-bg); border: 1px solid var(--side-border); border-radius: 6px; cursor: pointer;
  }
  button:hover:not(:disabled) { background: var(--side-hover); }
  button:disabled { opacity: .5; cursor: default; }
  .danger { color: #fff; background: #c0392b; border-color: #c0392b; }
  .danger:hover:not(:disabled) { background: #a93226; }
</style>
