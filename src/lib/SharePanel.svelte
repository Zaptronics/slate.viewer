<script lang="ts">
  // What sharing a space on the web shows (Viewer 0.70.0, Metatrash 0.121.0): in a space's Settings, before it goes
  // public and while it is. It counts the files and saved versions visitors can read, lists every table with what
  // visitors may do with it, and lets the owner keep History and any table to the space's members. Tables start
  // hidden: a new one is never public until the owner says so here. The choices live in the space root's
  // .metatrash.json ("public"), which only a person can change.
  import { AccountError, formatDay, publishing, type Publishing, type TableLevel } from './siteAccount';

  interface Props {
    space: string;
    /** true while the space isn't public yet: the panel then shows what going public would share. */
    preview?: boolean;
  }
  let { space, preview = false }: Props = $props();

  let data = $state<Publishing | null>(null);
  let problem = $state('');
  let notice = $state('');
  let busy = $state(false);
  let history = $state(false);
  let levels = $state<Record<string, TableLevel>>({});

  const message = (e: unknown) => (e instanceof AccountError || e instanceof Error ? e.message : String(e));
  const key = (database: string, name: string) => (database === 'main' ? name : `${database}.${name}`);
  const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

  function take(out: Publishing) {
    data = out;
    history = out.history;
    levels = Object.fromEntries(out.tables.map(t => [key(t.database, t.name), t.public]));
  }

  async function load() {
    try {
      take(await publishing.get(space));
      problem = '';
    } catch (e) {
      problem = message(e);
    }
  }
  $effect(() => { void space; data = null; notice = ''; void load(); });

  const changed = $derived(!!data && (history !== data.history || data.tables.some(t => levels[key(t.database, t.name)] !== t.public)));
  const shared = $derived(data ? data.tables.filter(t => levels[key(t.database, t.name)] !== 'hidden').length : 0);

  /** Saves the choices; the Settings dialog calls it before making the space public. Throws when it fails. */
  export async function save(): Promise<void> {
    if (!data || !changed) return;
    busy = true;
    try {
      take(await publishing.set(space, data.state, history, levels));
      notice = preview ? '' : 'Saved what visitors can see.';
      problem = '';
    } catch (e) {
      problem = message(e);
      throw e;
    } finally {
      busy = false;
    }
  }
</script>

<div class="share">
  {#if problem}<p class="error" role="alert">{problem}</p>{/if}
  {#if notice}<p class="ok" role="status">{notice}</p>{/if}
  {#if !data && !problem}
    <p class="muted">Counting what’s in the space…</p>
  {:else if data}
    <h4>{preview ? 'What visitors will be able to see' : 'What visitors can see'}</h4>
    <ul class="facts">
      <li><strong>Every file</strong>: {plural(data.files, 'file', 'files')}{#if data.virtualFiles}, {plural(data.virtualFiles, 'of them an uploaded file', 'of them uploaded files')} (pictures, PDFs and the like){/if}, as they are now and as they change.</li>
      <li>
        <label class="check">
          <input type="checkbox" bind:checked={history} disabled={busy} />
          <span><strong>History</strong>: {plural(data.commits, 'saved version', 'saved versions')}{#if data.since} since {formatDay(data.since)}{/if}, including files that were deleted or changed since.</span>
        </label>
        <span class="hint">{history ? 'Visitors can open History and read every older version.' : 'Visitors see only the files as they are now; History isn’t offered to them.'}</span>
      </li>
      <li>
        <strong>Tables</strong>:
        {#if data.tables.length === 0}
          none yet. New tables start hidden from visitors; choose here when you add some.
        {:else}
          {shared} of {plural(data.tables.length, 'table', 'tables')} shared. New tables start hidden.
        {/if}
      </li>
    </ul>
    {#each data.databases as db (db)}
      {@const tables = data.tables.filter(t => t.database === db)}
      {#if tables.length}
        <h5>{db}{#if db === 'main'}{' '}<span class="muted small">the space’s own database</span>{/if}</h5>
        <ul class="tables">
          {#each tables as t (t.name)}
            {@const k = key(t.database, t.name)}
            <li>
              <span class="mono">{t.name}</span>
              <span class="muted small">{plural(t.rows, 'row', 'rows')}</span>
              <span class="end">
                <label class="vh" for="share-{k}">What visitors may do with {t.name}</label>
                <select id="share-{k}" bind:value={levels[k]} disabled={busy}>
                  <option value="hidden">Hidden</option>
                  <option value="read">Read only</option>
                  <option value="write">Read and write</option>
                </select>
              </span>
            </li>
          {/each}
        </ul>
      {/if}
    {/each}
    {#if data.tables.length}
      <p class="hint">
        Hidden: visitors can’t see the table exists. Read only: anyone can read every row, signed in or not. Read and write:
        also lets signed-in visitors add and change rows wherever visitors may change files (the public demo space);
        elsewhere they only read. Visitors never change a table’s columns or drop it.
      </p>
    {/if}
    {#if !preview}
      <button disabled={busy || !changed} onclick={() => void save().catch(() => {})}>Save</button>
    {/if}
  {/if}
</div>

<style>
  .share { margin: 8px 0 12px; }
  h4 { margin: 8px 0 4px; }
  h5 { margin: 10px 0 2px; font-size: 13px; }
  .muted, .hint { color: var(--side-muted); }
  .hint { font-size: 12px; display: block; }
  .small { font-size: 12px; font-weight: 400; }
  .mono { font-family: Consolas, "Cascadia Mono", ui-monospace, monospace; }
  .error { color: #c0392b; }
  .ok { color: var(--side-fg); }
  .facts { margin: 4px 0 8px; padding-left: 18px; }
  .facts li { margin: 4px 0; }
  .check { display: inline-flex; gap: 6px; align-items: baseline; }
  .tables { margin: 4px 0 8px; padding: 0; list-style: none; }
  .tables li { display: flex; align-items: center; gap: 10px; padding: 4px 0; border-bottom: 1px solid var(--side-border); }
  .end { margin-left: auto; }
  .vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
