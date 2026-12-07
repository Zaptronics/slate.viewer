// Collumii workflows (Viewer 0.54.0, Company 0.96.84, Enterprise): a form split into sections
// that people complete in turn. The sender fills in the first section of a template whose front
// matter names a workflow file; each person then gets a task file (a record pointer) in their
// Private space, and opening it shows the record bar with their section to fill in.
// Viewer 0.61.0 (Company 0.96.93): steps can run alongside the one before (a stage), a step can be
// an acknowledgement (read and confirm, no section) or an agent's (a folder action works it, with a
// person to hand over to), and an approval whose person saw nothing change stays kept.
// Viewer 0.74.0 (forms slice 6): a step can go to an Entra group (one person claims it, or a number
// of them acknowledge it), a person can hand their step to another member and a space member can
// reassign a waiting step, people can be away with a stand-in, steps escalate, and a record can be
// "view in Collumii only". Settings has workflow email and Away; organisations can stop copies
// into Private spaces (the copy guard).
// The site's account routes /api/v1/site/account/workflows/<action>, each a POST.
import { accountPost } from './siteAccount';
import type { SlateFormAnswers } from '../../public/slate/slate-editor';

export interface RecordStep {
  section?: string;
  title: string;
  /** '' fills in a section; 'acknowledge' reads the record and confirms it. */
  kind?: '' | 'acknowledge';
  /** Runs at the same time as the step before it. */
  parallel?: boolean;
  approval?: boolean;
  /** The folder action that works this step, when an agent does. */
  agent?: string;
  person?: string;
  state: 'waiting' | 'open' | 'draft' | 'done' | 'current';
  /** Slice 6: the group a step goes to, the away person a stand-in does it for ("@sam"), a group
   * acknowledgement's count so far and how many it needs, and who it was escalated to. */
  group?: string;
  for?: string;
  acked?: number;
  need?: number;
  escalated?: string;
}
/** via: set ('an app') when a connected app acted for the person; an agent's own step reads as by 'agent <name>'. */
export interface RecordEvent { at: string; by: string; via?: string; action: string; step: number; note?: string }

/** What the reader may see of a record, and what they may do now. */
export interface RecordView {
  record: string;
  title: string;
  form: string;
  version: number;
  status: 'open' | 'done' | 'declined' | 'cancelled';
  revision: number;
  /** The first step of the current stage, from 1, and the stage's steps still to do. */
  step: number;
  current?: number[];
  steps: RecordStep[];
  markdown: string;
  /** The reader's step now (from 1), its kind, and whether it approves. */
  yourStep?: number;
  kind?: '' | 'acknowledge';
  approval?: boolean;
  /** The reader's section to fill in now, with the template and their saved draft. */
  yours?: string;
  template?: string;
  draft?: SlateFormAnswers;
  earlier?: Record<string, unknown>;
  actions: ('save' | 'submit' | 'acknowledge' | 'return' | 'decline' | 'cancel' | 'handover' | 'claim' | 'release' | 'reassign')[];
  /** The steps a Send Back may go to (from 1). */
  returnTo?: number[];
  history: RecordEvent[];
  member?: boolean;
  recordPath?: string;
  /** "View in Collumii only": no copying, printing or saving a copy (slice 6). */
  viewOnly?: boolean;
}

export interface WorkflowTask { record: string; title?: string; spaceID: string; path: string; status: string; yourTurn: boolean; unread: boolean; updated: string }

export function publishWorkflow(space: string, path: string): Promise<{ version: number; title: string; steps: number }> {
  return accountPost('workflows/publish', { space, path });
}

export function startWorkflow(space: string, path: string, answers: SlateFormAnswers): Promise<{ record: string; revision: number; taskPath?: string }> {
  return accountPost('workflows/start', { space, path, answers });
}

export function fetchRecord(record: string): Promise<RecordView> {
  return accountPost('workflows/record', { record });
}

export function stepRecord(record: string, action: string, revision: number, extra: { answers?: SlateFormAnswers; note?: string; to?: number; at?: number; person?: string } = {}): Promise<RecordView> {
  return accountPost('workflows/step', { record, action, revision, ...extra });
}

export async function fetchTasks(): Promise<WorkflowTask[]> {
  return (await accountPost<{ tasks: WorkflowTask[] }>('workflows/tasks', {})).tasks;
}

/** A person's workflow settings (slice 6): workflow email, and their Away settings per organisation. */
export interface WorkflowAway { org: string; orgName?: string; until: string; delegate: string }
export interface WorkflowSettings { email: boolean; away: WorkflowAway[]; orgs: { org: string; orgName?: string }[] }

export function fetchWorkflowSettings(): Promise<WorkflowSettings> {
  return accountPost('workflows/settings', {});
}

/** email turns workflow emails on or off; away sets (until YYYY-MM-DD) or ends (until '') an Away setting. */
export function setWorkflowSettings(change: { email?: boolean; away?: { org: string; until: string; delegate: string } }): Promise<WorkflowSettings> {
  return accountPost('workflows/settings-set', change);
}

/** Whether the files of space (owner/slug) may be copied into a Private space: its organisation's copy guard. */
export function copyCheck(space: string): Promise<{ blocked: boolean; message?: string }> {
  return accountPost('workflows/copy-check', { space });
}

/** Notes a copy the guard stopped in the organisation's activity log. */
export function copyRefused(space: string, path: string): Promise<unknown> {
  return accountPost('workflows/copy-refused', { space, path });
}

/** A step's state in a few words. */
export function stepState(s: RecordStep): string {
  switch (s.state) {
    case 'done': return s.kind === 'acknowledge' ? 'acknowledged' : 'done';
    case 'current':
      if (s.need) return `${s.acked ?? 0} of ${s.need} acknowledged`;
      if (s.group && !s.person) return `waiting for someone in ${s.group}`;
      return 'in progress';
    case 'draft': case 'open': return 'to look at again';
    default: return 'waiting';
  }
}

export function statusText(v: Pick<RecordView, 'status' | 'step' | 'steps' | 'current'>): string {
  switch (v.status) {
    case 'done': return 'Finished';
    case 'declined': return 'Declined';
    case 'cancelled': return 'Cancelled';
  }
  const now = (v.current?.length ? v.current : [v.step]).map(n => v.steps[n - 1]).filter(Boolean);
  if (!now.length) return 'Open';
  const names = now.map(s => `${s.title}${s.person ? ` (${s.person}${s.for ? ` for ${s.for}` : ''})` : s.group ? ` (${s.group})` : ''}`);
  return `Waiting for ${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]}`;
}

const ACTION_WORDS: Record<string, string> = {
  submit: 'sent on', save: 'saved a draft', acknowledge: 'acknowledged', return: 'sent it back', decline: 'declined',
  cancel: 'cancelled', handover: 'handed it over', kept: 'still stands (nothing they saw changed)',
  claim: 'took it', release: 'gave it back to the group', reassign: 'gave it to someone else', escalated: 'had it escalated to them',
};
export function actionText(a: string): string { return ACTION_WORDS[a] ?? a; }

/** Who acted for the person, in a few words: nothing for the person themselves. */
export function viaText(via?: string): string {
  return via ? ` through ${via}` : '';
}
