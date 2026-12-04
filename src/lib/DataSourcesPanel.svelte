<script lang="ts">
  // A space's Data sources page in Settings (Viewer 0.63.0, Metatrash 0.112.0): its databases and their
  // tables. main is always there; the owner adds and removes others. A table a person made is locked:
  // agents may change its rows but not its columns, and can't rename or drop it, until it is released here.
  import { AccountError, databases, formatBytes, type SpaceDatabases } from './siteAccount';

  interface Props { space: string }
  let { space }: Props = $props();

  let data = $state<SpaceDatabases | null>(null);
  let problem = $state('');
  let notice = $state('');
  let busy = $state(false);
  let newName = $state('');
  let removing = $state('');

  const message = (e: unknown) => (e instanceof AccountError || e instanceof Error ? e.message : String(e));

  async function load() {
    try {
      data = await databases.list(space);
      problem = '';
    } catch (e) {
      problem = message(e);
    }
  }
  $effect(() => { void space; data = null; void load(); });

  async function act(work: () => Promise<unknown>, done: string) {
    if (busy) return;
    busy = true;
    notice = '';
    try {
      const answer = await work();
      if (answer && typeof answer === 'object' && 'databases' in answer) data = answer as SpaceDatabases;
      else await load();
      notice = done;
      problem = '';
    } catch (e) {
      problem = message(e);
    } finally {
      busy = false;
    }
  }

  const add = () => {
    const name = newName.trim();
    if (!name) return;
    void act(() => databases.add(space, name), `Added the ${name} database.`).then(() => { if (!problem) newName = ''; });
  };
</script>

{#if problem}<p class="error" role="alert">{problem}</p>{/if}
{#if notice}<p class="ok" role="status">{notice}</p>{/if}
{#if !data && !problem}
  <p class="muted">Loading…</p>
{:else if data}
  <p class="muted">
    Each database holds tables that people and connected agents fill with SQL (<code>execute_sql</code>), and that dashboards
    and agents read like the space’s CSV files and form folders. Databases count toward the space’s storage. Tables a person
    makes are locked: agents can change their rows but not their columns, and can’t rename or drop them, until you release them here.
  </p>
  {#if data.off}
    <p class="warning" role="note">This space’s organisation has turned databases off. Their tables are kept but can’t be read or changed, and no database can be added. The space’s files can still be read as data sources.</p>
  {:else if data.agentReadOnly || data.agentNoSchema || (data.maxBytes && data.maxBytes < 1 << 30)}
    <p class="hint" role="note">
      Your organisation’s rules:
      {#if data.agentReadOnly}agents can read these databases but not change them.{:else if data.agentNoSchema}agents can change rows but not create, change or drop tables.{/if}
      {#if data.maxBytes && data.maxBytes < 1 << 30}Each database can hold up to {formatBytes(data.maxBytes)}.{/if}
    </p>
  {/if}
  {#each data.databases as db (db.name)}
    <h3>{db.name}{#if db.name === 'main'}{' '}<span class="muted small">the space’s own database</span>{/if}</h3>
    <p class="hint">{db.tables.length} {db.tables.length === 1 ? 'table' : 'tables'}{#if db.bytes}, {formatBytes(db.bytes)}{/if}{#if db.name !== 'main'}. Read its tables as <code>{db.name}.<em>table</em></code>.{/if}</p>
    {#if db.tables.length}
      <ul class="tables">
        {#each db.tables as t (t.name)}
          <li>
            <span class="mono">{t.name}</span>
            <span class="muted small">{t.createdBy === 'person' ? 'made by a person' : t.createdBy === 'agent' ? 'made by an agent' : ''}</span>
            <span class="end">
              {#if t.locked}
                <span class="pill" title="Agents can change its rows, not its columns, and can’t drop it">locked</span>
                <button disabled={busy} onclick={() => void act(() => databases.lock(space, db.name, t.name, false), `Agents can now change ${t.name}’s columns and drop it.`)}>Release</button>
              {:else}
                <button disabled={busy} onclick={() => void act(() => databases.lock(space, db.name, t.name, true), `${t.name} is locked against agents.`)}>Lock</button>
              {/if}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
    {#if db.name !== 'main'}
      {#if removing === db.name}
        <div class="warning" role="note">
          <p><strong>Remove {db.name}?</strong> Its tables and every row in them are deleted for good. Databases aren’t part of the space’s history, so this can’t be undone.</p>
          <button class="primary" disabled={busy} onclick={() => { removing = ''; void act(() => databases.remove(space, db.name), `Removed the ${db.name} database.`); }}>Yes, remove {db.name}</button>
          <button disabled={busy} onclick={() => (removing = '')}>Cancel</button>
        </div>
      {:else}
        <button disabled={busy} onclick={() => (removing = db.name)}>Remove {db.name}…</button>
      {/if}
    {/if}
  {/each}

  <h3>Add a database</h3>
  {#if data.off}
    <p class="muted">Databases are turned off for this space.</p>
  {:else if data.databases.length >= data.max}
    <p class="muted">This space has {data.max} databases, the most it can have.</p>
  {:else}
    <form class="row" onsubmit={event => { event.preventDefault(); add(); }}>
      <label class="vh" for="settings-new-database">Database name</label>
      <input id="settings-new-database" bind:value={newName} maxlength="32" placeholder="sales" autocomplete="off" pattern="[a-z][a-z0-9_]*" />
      <button type="submit" disabled={busy || !newName.trim()}>Add</button>
    </form>
    <p class="hint">Lower-case letters, digits and _, starting with a letter. Agents write to it by naming it in <code>execute_sql</code>’s <code>database</code>.</p>
  {/if}
{/if}


<style>
  .muted, .hint { color: var(--side-muted); }
  .hint { font-size: 12px; }
  .small { font-size: 12px; font-weight: 400; }
  .mono, code { font-family: Consolas, "Cascadia Mono", ui-monospace, monospace; }
  .error { color: #c0392b; }
  .ok { color: var(--side-fg); }
  .tables { margin: 4px 0 10px; padding: 0; list-style: none; }
  .tables li { display: flex; align-items: center; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--side-border); }
  .end { display: flex; align-items: center; gap: 8px; margin-left: auto; }
  .pill { padding: 1px 8px; border-radius: 10px; font-size: 11px; background: var(--side-accent-soft); }
  .row { display: flex; gap: 8px; align-items: center; }
  .warning { margin: 8px 0; padding: 10px 12px; border-radius: 8px; border: 1px solid #c0392b; }
  .warning p { margin: 0 0 8px; }
  .vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
