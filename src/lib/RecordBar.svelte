<script lang="ts">
  // The bar above a workflow record (Collumii workflows, Viewer 0.54.0, Enterprise): a task file
  // in the Private space, or the record file in the owner's space, reads as the record. The bar
  // says where it is, lists the steps and the history, and offers what this person may do now:
  // fill in their section and Submit it (or Save it for later), send it back to an earlier step
  // or decline it with a note, or, for the sender before anyone else has sent theirs, cancel it.
  // Viewer 0.61.0: steps running at once show joined with "&", an acknowledgement step has an
  // Acknowledge button instead of Fill In, Send Back offers the steps the site allows, and the
  // history says when a connected app acted for someone or an approval still stands.
  // Viewer 0.74.0 (slice 6): a group's step has Take It (and Give Back once taken), a person can
  // Hand Over their step to another member and a member of the record's space can Reassign a
  // waiting step (both by username, with an optional note); steps show their group, who a stand-in
  // acts for, how many have acknowledged and who it was escalated to; a view-only record says so.
  import { formatWhen } from './history';
  import { actionText, statusText, stepState, viaText, type RecordView } from './workflows';

  interface Props {
    view: RecordView | null;
    /** The record couldn't be read, or the last action was refused: why. */
    problem: string;
    busy: boolean;
    /** The person's section is open to fill in below. */
    filling: boolean;
    onFill: () => void;
    onSave: () => void;
    onAcknowledge: () => void;
    onReturn: (to: number, note: string) => void;
    onDecline: (note: string) => void;
    onCancel: () => void;
    onClaim: () => void;
    onRelease: () => void;
    /** Hand over the reader's own step, or (a space member) reassign the waiting step, to username person. */
    onGive: (action: 'handover' | 'reassign', person: string, note: string) => void;
  }

  let { view, problem, busy, filling, onFill, onSave, onAcknowledge, onReturn, onDecline, onCancel, onClaim, onRelease, onGive }: Props = $props();

  let showHistory = $state(false);
  /** Send Back or Decline, while its note is being written. */
  let asking = $state<'return' | 'decline' | 'handover' | 'reassign' | null>(null);
  let note = $state('');
  let person = $state('');
  const giving = $derived(asking === 'handover' || asking === 'reassign');
  let to = $state(1);

  const can = (a: string) => !!view?.actions.includes(a as RecordView['actions'][number]);
  const closed = $derived(view !== null && view.status !== 'open');
  /** The reader's step now, if it is their turn. */
  const mine = $derived(view?.yourStep ? view.steps[view.yourStep - 1] : undefined);
  /** A group's step the reader may take. */
  const claimable = $derived(view?.actions.includes('claim') ? view.steps.find(s => s.state === 'current' && s.group && !s.person) : undefined);
  const turnText = $derived(claimable ? `For someone in ${claimable.group}: Take It to do ${claimable.title}.` : !view || !mine ? '' : view.kind === 'acknowledge'
    ? `Your turn: read it through, then Acknowledge (${mine.title}).`
    : `Your turn: ${mine.title}${view.approval ? ' (an approval)' : ''}.`);
  /** Where Send Back may go: what the site says, else every earlier step. */
  const backTo = $derived(view?.returnTo?.length ? view.returnTo : Array.from({ length: Math.max(0, (view?.step ?? 1) - 1) }, (_, i) => i + 1));

  function ask(kind: 'return' | 'decline' | 'handover' | 'reassign') {
    asking = kind;
    note = '';
    person = '';
    to = backTo.length ? backTo[backTo.length - 1] : 1;
  }

  function send() {
    const text = note.trim();
    if (asking === 'handover' || asking === 'reassign') {
      const who = person.trim().replace(/^@/, '');
      if (!who) return;
      onGive(asking, who, text);
      asking = null;
      return;
    }
    if (!text) return;
    if (asking === 'return') onReturn(to, text);
    else if (asking === 'decline') onDecline(text);
    asking = null;
  }
</script>

<div class="bar" class:closed class:yours={!!turnText} role="status">
  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2.5h7l3 3v8H3z M10 2.5v3h3 M5.5 8.5l1.7 1.7 3.3-3.4" /></svg>
  <div class="text">
    {#if view}
      <b>{view.title}</b>
      <span class:done={view.status === 'done'} class:ask={!!turnText}>
        {turnText || statusText(view) + '.'}
      </span>
      <ol class="steps">
        {#each view.steps as s, i}
          <li class="step {s.state}" class:parallel={s.parallel} title={(s.parallel ? 'At the same time as the step before. ' : '') + (s.person ?? s.group ?? '') + (s.escalated ? `, escalated to ${s.escalated}` : '')}>
            {#if s.parallel}<span class="with" aria-label="at the same time as">&amp;</span>{/if}<span class="n">{i + 1}</span> {s.title}{#if s.person}<span class="who">{s.person}{#if s.for}{' '}for {s.for}{/if}</span>{:else if s.group}<span class="who">{s.group}</span>{/if}{#if s.escalated}<span class="who">(escalated to {s.escalated})</span>{/if}<span class="state">· {stepState(s)}</span>
          </li>
        {/each}
      </ol>
      {#if view.viewOnly}<div class="only">This record can be read in Collumii only: it can't be copied, printed or read by apps.</div>{/if}
      {#if showHistory}
        <ul class="history">
          {#each view.history as e}
            <li><span class="when">{formatWhen(e.at)}</span> {e.by}{viaText(e.via)} {actionText(e.action)} (step {e.step}){#if e.note}: <q>{e.note}</q>{/if}</li>
          {/each}
        </ul>
      {/if}
      {#if asking}
        <div class="ask-note">
          {#if giving}
            <label>{asking === 'handover' ? 'Hand over to' : 'Give the step to'}
              <input type="text" bind:value={person} placeholder="their username" maxlength="64" autocomplete="off" />
            </label>
          {/if}
          {#if asking === 'return'}
            <label>Send back to
              <select bind:value={to}>
                {#each backTo as n}<option value={n}>{n}. {view.steps[n - 1]?.title ?? ''}</option>{/each}
              </select>
            </label>
          {/if}
          <textarea rows="2" bind:value={note} placeholder={giving ? 'A note for them (optional)' : asking === 'return' ? 'What should they change?' : 'Why is it declined?'}></textarea>
          <div class="row">
            <button class="primary" disabled={busy || (giving ? !person.trim() : !note.trim())} onclick={send}>{asking === 'return' ? 'Send Back' : asking === 'decline' ? 'Decline' : asking === 'handover' ? 'Hand Over' : 'Reassign'}</button>
            <button onclick={() => (asking = null)}>Keep It</button>
          </div>
        </div>
      {/if}
    {:else if problem}
      <span class="error">{problem}</span>
    {:else}
      <span>Reading the record…</span>
    {/if}
    {#if view && problem}<div class="error">{problem}</div>{/if}
  </div>
  {#if view}
    <div class="buttons">
      {#if can('claim')}
        <button class="primary" disabled={busy} onclick={onClaim} title="Take this step for yourself: the rest of the group then leave it to you">Take It</button>
      {/if}
      {#if view.yours && !filling}
        <button class="primary" disabled={busy} onclick={onFill} title="Fill in your section of this record">Fill In</button>
      {/if}
      {#if can('acknowledge')}
        <button class="primary" disabled={busy} onclick={onAcknowledge} title="Confirm you have read this record">Acknowledge</button>
      {/if}
      {#if view.yours && filling && can('save')}
        <button disabled={busy} onclick={onSave} title="Keep your answers in the record without sending them on">Save</button>
      {/if}
      {#if can('return') && !asking}
        <button disabled={busy} onclick={() => ask('return')} title="Send it back to an earlier step, with a note">Send Back</button>
      {/if}
      {#if can('decline') && !asking}
        <button disabled={busy} onclick={() => ask('decline')} title="End the record as declined, with a note">Decline</button>
      {/if}
      {#if can('handover') && !asking && mine && !mine.agent}
        <button disabled={busy} onclick={() => ask('handover')} title="Give your step to another person of the organisation">Hand Over</button>
      {/if}
      {#if can('release') && !asking}
        <button disabled={busy} onclick={onRelease} title="Give this step back to the group, for someone else to take">Give Back</button>
      {/if}
      {#if can('reassign') && !asking}
        <button disabled={busy} onclick={() => ask('reassign')} title="Give the waiting step to someone else">Reassign</button>
      {/if}
      {#if can('cancel')}
        <button disabled={busy} onclick={onCancel} title="Withdraw your request: nobody needs to do anything more">Cancel Request</button>
      {/if}
      <button onclick={() => (showHistory = !showHistory)} aria-pressed={showHistory}>History</button>
    </div>
  {/if}
</div>

<style>
  .bar {
    display: flex; align-items: flex-start; gap: 10px; padding: 7px 14px;
    font: 13px/1.4 Inter, "Segoe UI", system-ui, sans-serif;
    color: var(--side-fg); background: var(--side-bg); border-bottom: 1px solid var(--side-border);
  }
  .bar.yours { background: var(--side-accent-soft); }
  svg { flex: none; width: 18px; height: 18px; margin-top: 1px; fill: none; stroke: var(--side-accent); stroke-width: 1.2; stroke-linejoin: round; stroke-linecap: round; }
  .text { flex: 1; min-width: 0; }
  .text span { color: var(--side-muted); }
  .text .done { color: var(--side-accent); }
  .text .ask { color: var(--side-fg); font-weight: 600; }
  .error { color: #c0392b; }
  .steps { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 4px 0 0; padding: 0; list-style: none; }
  .step { color: var(--side-muted); }
  .step .n { display: inline-block; min-width: 16px; height: 16px; border-radius: 8px; text-align: center; font-size: 11px; line-height: 16px; background: var(--side-input); border: 1px solid var(--side-border); }
  .step.done .n { color: #fff; background: var(--side-accent); border-color: var(--side-accent); }
  .step.current { color: var(--side-fg); font-weight: 600; }
  .step.current .n { border-color: var(--side-accent); color: var(--side-accent); }
  .step.parallel { margin-left: -8px; }
  .step .with { margin-right: 5px; color: var(--side-muted); font-weight: 400; }
  .only { margin-top: 4px; color: var(--side-muted); font-style: italic; }
  .ask-note input { font: inherit; color: inherit; background: var(--side-input); border: 1px solid var(--side-border); border-radius: 6px; padding: 4px 6px; margin-left: 6px; }
  .history { margin: 6px 0 0; padding-left: 18px; color: var(--side-muted); }
  .history .when { color: var(--side-fg); }
  .ask-note { margin-top: 6px; display: flex; flex-direction: column; gap: 6px; max-width: 520px; }
  .ask-note textarea, .ask-note select { font: inherit; color: inherit; background: var(--side-input); border: 1px solid var(--side-border); border-radius: 6px; padding: 4px 6px; }
  .row { display: flex; gap: 8px; }
  /* The buttons are a row of their own above the title and steps (0.78.0), so many buttons never squeeze the text. */
  .bar { flex-wrap: wrap; }
  .buttons { order: -1; flex: 1 0 100%; display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-start; }
  .step .who, .step .state { margin-left: 0.4em; }
  button {
    flex: none; padding: 4px 12px; font: inherit; color: inherit; cursor: pointer;
    background: var(--side-input); border: 1px solid var(--side-border); border-radius: 6px;
  }
  button:hover { background: var(--side-hover); }
  button:disabled { opacity: 0.6; cursor: default; }
  button.primary { color: #fff; background: var(--side-accent); border-color: var(--side-accent); }
  :global([data-theme="dark"]) .bar button.primary { color: #1d1a22; }
</style>
