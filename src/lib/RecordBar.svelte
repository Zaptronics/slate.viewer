<script lang="ts">
  // The bar above a workflow record (Collumii workflows, Viewer 0.54.0, Enterprise): a task file
  // in the Private space, or the record file in the owner's space, reads as the record. The bar
  // says where it is, lists the steps and the history, and offers what this person may do now:
  // fill in their section and Submit it (or Save it for later), send it back to an earlier step
  // or decline it with a note, or, for the sender before anyone else has sent theirs, cancel it.
  import { formatWhen } from './history';
  import { actionText, statusText, stepState, type RecordView } from './workflows';

  interface Props {
    view: RecordView | null;
    /** The record couldn't be read, or the last action was refused: why. */
    problem: string;
    busy: boolean;
    /** The person's section is open to fill in below. */
    filling: boolean;
    onFill: () => void;
    onSave: () => void;
    onReturn: (to: number, note: string) => void;
    onDecline: (note: string) => void;
    onCancel: () => void;
  }

  let { view, problem, busy, filling, onFill, onSave, onReturn, onDecline, onCancel }: Props = $props();

  let showHistory = $state(false);
  /** Send Back or Decline, while its note is being written. */
  let asking = $state<'return' | 'decline' | null>(null);
  let note = $state('');
  let to = $state(1);

  const can = (a: string) => !!view?.actions.includes(a as RecordView['actions'][number]);
  const closed = $derived(view !== null && view.status !== 'open');

  function ask(kind: 'return' | 'decline') {
    asking = kind;
    note = '';
    to = Math.max(1, (view?.step ?? 2) - 1);
  }

  function send() {
    const text = note.trim();
    if (!text) return;
    if (asking === 'return') onReturn(to, text);
    else if (asking === 'decline') onDecline(text);
    asking = null;
  }
</script>

<div class="bar" class:closed class:yours={!!view?.yours} role="status">
  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2.5h7l3 3v8H3z M10 2.5v3h3 M5.5 8.5l1.7 1.7 3.3-3.4" /></svg>
  <div class="text">
    {#if view}
      <b>{view.title}</b>
      <span class:done={view.status === 'done'} class:ask={!!view.yours}>
        {view.yours ? `Your turn: ${view.steps[view.step - 1]?.title ?? ''}.` : statusText(view) + '.'}
      </span>
      <ol class="steps">
        {#each view.steps as s, i}
          <li class="step {s.state}" title={s.person ?? ''}>
            <span class="n">{i + 1}</span> {s.title}{#if s.person}<span class="who"> {s.person}</span>{/if}<span class="state"> · {stepState(s)}</span>
          </li>
        {/each}
      </ol>
      {#if showHistory}
        <ul class="history">
          {#each view.history as e}
            <li><span class="when">{formatWhen(e.at)}</span> {e.by} {actionText(e.action)} (step {e.step}){#if e.note}: <q>{e.note}</q>{/if}</li>
          {/each}
        </ul>
      {/if}
      {#if asking}
        <div class="ask-note">
          {#if asking === 'return'}
            <label>Send back to
              <select bind:value={to}>
                {#each view.steps.slice(0, view.step - 1) as s, i}<option value={i + 1}>{i + 1}. {s.title}</option>{/each}
              </select>
            </label>
          {/if}
          <textarea rows="2" bind:value={note} placeholder={asking === 'return' ? 'What should they change?' : 'Why is it declined?'}></textarea>
          <div class="row">
            <button class="primary" disabled={busy || !note.trim()} onclick={send}>{asking === 'return' ? 'Send Back' : 'Decline'}</button>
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
      {#if view.yours && !filling}
        <button class="primary" disabled={busy} onclick={onFill} title="Fill in your section of this record">Fill In</button>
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
  .history { margin: 6px 0 0; padding-left: 18px; color: var(--side-muted); }
  .history .when { color: var(--side-fg); }
  .ask-note { margin-top: 6px; display: flex; flex-direction: column; gap: 6px; max-width: 520px; }
  .ask-note textarea, .ask-note select { font: inherit; color: inherit; background: var(--side-input); border: 1px solid var(--side-border); border-radius: 6px; padding: 4px 6px; }
  .row { display: flex; gap: 8px; }
  .buttons { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
  button {
    flex: none; padding: 4px 12px; font: inherit; color: inherit; cursor: pointer;
    background: var(--side-input); border: 1px solid var(--side-border); border-radius: 6px;
  }
  button:hover { background: var(--side-hover); }
  button:disabled { opacity: 0.6; cursor: default; }
  button.primary { color: #fff; background: var(--side-accent); border-color: var(--side-accent); }
  :global([data-theme="dark"]) .bar button.primary { color: #1d1a22; }
</style>
