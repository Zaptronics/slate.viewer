// Collumii workflows (Viewer 0.54.0, Company 0.96.84, Enterprise): a form split into sections
// that people complete in turn. The sender fills in the first section of a template whose front
// matter names a workflow file; each person then gets a task file (a record pointer) in their
// Private space, and opening it shows the record bar with their section to fill in.
// The site's account routes /api/v1/site/account/workflows/<action>, each a POST.
import { accountPost } from './siteAccount';
import type { SlateFormAnswers } from '../../public/slate/slate-editor';

export interface RecordStep { section: string; title: string; person?: string; state: 'waiting' | 'open' | 'draft' | 'done' | 'current' }
export interface RecordEvent { at: string; by: string; action: string; step: number; note?: string }

/** What the reader may see of a record, and what they may do now. */
export interface RecordView {
  record: string;
  title: string;
  form: string;
  version: number;
  status: 'open' | 'done' | 'declined' | 'cancelled';
  revision: number;
  /** The current step, from 1. */
  step: number;
  steps: RecordStep[];
  markdown: string;
  /** The reader's section to fill in now, with the template and their saved draft. */
  yours?: string;
  template?: string;
  draft?: SlateFormAnswers;
  earlier?: Record<string, unknown>;
  actions: ('save' | 'submit' | 'return' | 'decline' | 'cancel')[];
  history: RecordEvent[];
  member?: boolean;
  recordPath?: string;
}

export interface WorkflowTask { record: string; spaceID: string; path: string; status: string; yourTurn: boolean; unread: boolean; updated: string }

export function publishWorkflow(space: string, path: string): Promise<{ version: number; title: string; steps: number }> {
  return accountPost('workflows/publish', { space, path });
}

export function startWorkflow(space: string, path: string, answers: SlateFormAnswers): Promise<{ record: string; revision: number; taskPath?: string }> {
  return accountPost('workflows/start', { space, path, answers });
}

export function fetchRecord(record: string): Promise<RecordView> {
  return accountPost('workflows/record', { record });
}

export function stepRecord(record: string, action: string, revision: number, extra: { answers?: SlateFormAnswers; note?: string; to?: number } = {}): Promise<RecordView> {
  return accountPost('workflows/step', { record, action, revision, ...extra });
}

export async function fetchTasks(): Promise<WorkflowTask[]> {
  return (await accountPost<{ tasks: WorkflowTask[] }>('workflows/tasks', {})).tasks;
}

/** A step's state in a few words. */
export function stepState(s: RecordStep): string {
  switch (s.state) {
    case 'done': return 'done';
    case 'current': return 'in progress';
    case 'draft': case 'open': return 'to do again';
    default: return 'waiting';
  }
}

export function statusText(v: Pick<RecordView, 'status' | 'step' | 'steps'>): string {
  switch (v.status) {
    case 'done': return 'Finished';
    case 'declined': return 'Declined';
    case 'cancelled': return 'Cancelled';
  }
  const s = v.steps[v.step - 1];
  return s ? `Waiting for ${s.title}${s.person ? ` (${s.person})` : ''}` : 'Open';
}

const ACTION_WORDS: Record<string, string> = { submit: 'sent on', save: 'saved a draft', return: 'sent it back', decline: 'declined', cancel: 'cancelled' };
export function actionText(a: string): string { return ACTION_WORDS[a] ?? a; }
