<script lang="ts">
  // Settings → General → Settings: workflow tasks (Viewer 0.74.0, forms slice 6, Collumii Enterprise). Whether
  // workflow emails come (a new task, reminders, escalations; never the answers), and Away: until a day, new tasks
  // of an organisation go to someone else, who does them "for" this person. Shown only where the site runs
  // workflows and the person belongs to an organisation that does.
  import { onMount } from 'svelte';
  import type { AccountError, Notice } from './siteAccount';
  import { fetchWorkflowSettings, setWorkflowSettings, type WorkflowSettings } from './workflows';

  let { busy, run }: { busy: boolean; run: (work: () => Promise<Notice>, after?: (n: Notice) => void | Promise<void>) => Promise<void> } = $props();
  let s = $state<WorkflowSettings | null>(null);
  let hidden = $state(true);
  let until = $state<Record<string, string>>({});
  let delegate = $state<Record<string, string>>({});

  onMount(async () => {
    try {
      s = await fetchWorkflowSettings();
      hidden = !s.orgs.length && !s.away.length;
    } catch (error) {
      // 404: a site without workflows. Anything else: leave the section out rather than half show it.
      if ((error as AccountError).status !== 404) console.warn('workflow settings', error);
    }
  });

  const awayOf = (org: string) => s?.away.find(a => a.org === org);
  const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const today = new Date().toISOString().slice(0, 10);
  function change(body: Parameters<typeof setWorkflowSettings>[0], notice: string) {
    void run(async () => { s = await setWorkflowSettings(body); return { notice }; });
  }
</script>

{#if !hidden && s}
  <h3>Workflow tasks</h3>
  <p class="hint">Kept with your account, in every browser.</p>
  <label class="check">
    <input type="checkbox" checked={s.email} disabled={busy} onchange={event => change({ email: (event.currentTarget as HTMLInputElement).checked }, 'Saved.')} />
    <span>Email me about workflow tasks<span class="hint">When a task lands in your Private space, as reminders, and when one is passed to you. The answers stay in Collumii.</span></span>
  </label>
  {#each s.orgs as o (o.org)}
    {@const a = awayOf(o.org)}
    <div class="away">
      <b>Away from {o.orgName || o.org}</b>
      {#if a}
        <p>Until {day(a.until)}, your new tasks go to @{a.delegate}, who does them for you.</p>
        <button disabled={busy} onclick={() => change({ away: { org: o.org, until: '', delegate: '' } }, 'You’re back: new tasks come to you.')}>I’m Back</button>
      {:else}
        <p class="hint">While you’re away, your new tasks there go to someone else. Tasks you already have stay with you.</p>
        <form class="row" onsubmit={event => { event.preventDefault(); change({ away: { org: o.org, until: until[o.org] ?? '', delegate: (delegate[o.org] ?? '').trim().replace(/^@/, '') } }, 'Away is set.'); }}>
          <label>Until <input type="date" min={today} value={until[o.org] ?? ''} oninput={event => (until = { ...until, [o.org]: (event.currentTarget as HTMLInputElement).value })} required /></label>
          <label>send them to <input type="text" placeholder="username" maxlength="64" autocomplete="off" value={delegate[o.org] ?? ''} oninput={event => (delegate = { ...delegate, [o.org]: (event.currentTarget as HTMLInputElement).value })} required /></label>
          <button type="submit" disabled={busy}>Set Away</button>
        </form>
      {/if}
    </div>
  {/each}
{/if}

<style>
  /* As Settings' own checkboxes (its styles don't reach this component): the help on its own line. */
  .check { display: flex; align-items: flex-start; gap: 8px; margin: 0 0 12px; cursor: pointer; }
  .check input { margin-top: 2px; }
  .hint { display: block; font-size: 12px; color: var(--side-muted); }
  .away { margin: 10px 0; }
  .away p { margin: 4px 0; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  input[type='date'], input[type='text'] { font: inherit; color: inherit; background: var(--side-input); border: 1px solid var(--side-border); border-radius: 6px; padding: 4px 6px; }
</style>
