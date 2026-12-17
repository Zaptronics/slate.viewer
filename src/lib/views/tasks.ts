// A base's tasks view (0.101.0, Obsidian release L, roadmap phase 5): notes as tasks, with the
// properties TaskNotes uses (status, priority, due, scheduled, recurrence, complete_instances,
// completedDate) and an assignee. Lists them as Overdue, Today, Next 7 days, Later, No date and
// Done (or by the view's group), ticks them off (a repeating task moves on to its next date), and
// changes due dates and priorities in place. "Add a task" makes a note in the base's folder.
//
// The view's keys in the base (all optional): due, scheduled, status, priority, assignee,
// recurrence (property ids, default note.<same name>).

import './views.css';
import {
  BUCKETS, DONE_STATUSES, TASK_NAMES, bucketOf, describeRule, isDone, pickProperty, priorityRank, propertyText, ruleText, tickChange, toDate, today,
  writableName, dayOf, type Bucket, type TaskNames,
} from './model';
import { anyHas, button, el, placeOf, rowsOf, textOf, valueOf, writeNote, type Scope, type ViewContext } from './shared';

interface TaskKeys {
  due: string;
  scheduled: string;
  status: string;
  priority: string;
  assignee: string;
  recurrence: string;
}

function taskKeys(ctx: ViewContext): TaskKeys {
  const raw = ctx.view.raw || {};
  const has = (id: string) => anyHas(ctx, id);
  return {
    due: pickProperty(raw, 'due', ['note.due'], () => true),
    scheduled: pickProperty(raw, 'scheduled', ['note.scheduled'], has),
    status: pickProperty(raw, 'status', ['note.status'], () => true),
    priority: pickProperty(raw, 'priority', ['note.priority'], has),
    assignee: pickProperty(raw, 'assignee', ['note.assignee', 'note.assigned', 'note.owner'], has),
    recurrence: pickProperty(raw, 'recurrence', ['note.recurrence'], has),
  };
}

const PRIORITIES = ['high', 'medium', 'normal', 'low'];

export function draw(body: HTMLElement, ctx: ViewContext): void {
  const keys = taskKeys(ctx);
  const place = placeOf(ctx, 'tasks');
  const now = today();
  const box = el('div', 'mt-view mt-tasks');
  body.append(box);
  const statusChoices = keys.status ? ctx.choices(keys.status) : [];
  const doneStatus = statusChoices.find(c => isDone(c)) || 'done';
  const openStatus = statusChoices.find(c => /^(open|to ?do|not started|new|backlog)$/i.test(c)) || 'open';
  const names: TaskNames = {
    ...TASK_NAMES,
    status: writableName(keys.status) || TASK_NAMES.status,
    due: writableName(keys.due) || TASK_NAMES.due,
    scheduled: writableName(keys.scheduled) || TASK_NAMES.scheduled,
  };

  // Add a task: a name and, if given, a due date.
  if (ctx.createNote) {
    const form = el('form', 'mt-tasks-add');
    const name = el('input');
    name.type = 'text';
    name.placeholder = 'Add a task';
    name.setAttribute('aria-label', 'New task');
    const due = el('input');
    due.type = 'date';
    due.setAttribute('aria-label', 'Due');
    const add = el('button', '', 'Add');
    add.type = 'submit';
    form.append(name, due, add);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const text = name.value.trim();
      if (!text) return;
      const properties: Record<string, unknown> = { [names.status]: openStatus };
      if (due.value) properties[names.due] = due.value;
      name.value = '';
      await ctx.createNote?.(text, properties);
    });
    box.append(form);
  }

  const sorted = !(Array.isArray(ctx.view.sort) && ctx.view.sort.length);
  const whenOf = (scope: Scope) => toDate(valueOf(ctx, keys.due, scope)) || (keys.scheduled ? toDate(valueOf(ctx, keys.scheduled, scope)) : null);
  const order = (rows: Scope[]) => (sorted ? [...rows].sort((a, b) => {
    const da = whenOf(a), db = whenOf(b);
    if (da && db && da.ms !== db.ms) return da.ms - db.ms;
    if (Boolean(da) !== Boolean(db)) return da ? -1 : 1;
    return priorityRank(valueOf(ctx, keys.priority, a)) - priorityRank(valueOf(ctx, keys.priority, b));
  }) : rows);

  const grouped = Boolean(ctx.view.groupBy?.property);
  const lists: { key: string; label: string; rows: Scope[]; closed: boolean }[] = grouped
    ? ctx.result.groups.map(g => ({ key: `g:${g.label}`, label: g.label || '(none)', rows: order(g.rows), closed: false }))
    : (() => {
      const by = new Map<Bucket, Scope[]>();
      for (const scope of rowsOf(ctx)) {
        const bucket = bucketOf(whenOf(scope), isDone(valueOf(ctx, keys.status, scope), DONE_STATUSES), now);
        if (!by.has(bucket)) by.set(bucket, []);
        by.get(bucket)!.push(scope);
      }
      return BUCKETS.filter(b => by.has(b.key)).map(b => ({ key: b.key, label: b.label, rows: order(by.get(b.key)!), closed: b.key === 'done' }));
    })();

  if (!lists.length) {
    box.append(el('div', 'slate-card-message', 'No tasks yet.'));
    return;
  }
  for (const list of lists) {
    const section = el('details', `mt-tasks-group is-${list.key.replace(/[^a-z0-9-]/gi, '')}`);
    const open = place[list.key] as boolean | undefined;
    section.open = open ?? !list.closed;
    section.addEventListener('toggle', () => { place[list.key] = section.open; });
    const head = el('summary', 'mt-tasks-head');
    head.append(el('span', '', list.label), el('span', 'mt-tasks-count', String(list.rows.length)));
    section.append(head);
    const ul = el('ul', 'mt-tasks-list');
    for (const scope of list.rows) ul.append(taskRow(ctx, keys, names, scope, now, doneStatus, openStatus));
    section.append(ul);
    box.append(section);
  }
}

function taskRow(ctx: ViewContext, keys: TaskKeys, names: TaskNames, scope: Scope, now: string, doneStatus: string, openStatus: string): HTMLElement {
  const li = el('li', 'mt-task');
  const status = valueOf(ctx, keys.status, scope);
  const done = isDone(status);
  const due = toDate(valueOf(ctx, keys.due, scope));
  const scheduled = keys.scheduled ? toDate(valueOf(ctx, keys.scheduled, scope)) : null;
  const rule = keys.recurrence ? ruleText(valueOf(ctx, keys.recurrence, scope)) : '';
  if (done) li.classList.add('is-done');

  const tick = el('input');
  tick.type = 'checkbox';
  tick.checked = done;
  tick.disabled = !ctx.editable;
  tick.setAttribute('aria-label', done ? `Mark ${scope.file.basename} not done` : `Mark ${scope.file.basename} done`);
  tick.addEventListener('change', () => {
    const instances = (scope.row.lists?.[TASK_NAMES.instances] || []).map(String);
    const change = tickChange({ status, due, scheduled, recurrence: rule, completeInstances: instances }, tick.checked, now, names, doneStatus, openStatus);
    void writeNote(ctx, scope, change.set, change.remove);
  });
  li.append(tick);

  const title = button(scope.file.basename, 'mt-task-title', () => ctx.openFile(scope.file.path), `Open ${scope.file.basename}`);
  li.append(title);

  const chips = el('span', 'mt-task-chips');
  // Due: a date box when it can be changed.
  const dueName = writableName(keys.due);
  if (ctx.editable && dueName && !rule) {
    const input = el('input', `mt-task-date${due && !done && dayOf(due) < now ? ' is-late' : ''}`);
    input.type = 'date';
    input.value = due ? dayOf(due) : '';
    input.title = 'Due';
    input.setAttribute('aria-label', `Due date of ${scope.file.basename}`);
    input.addEventListener('change', () => {
      void writeNote(ctx, scope, input.value ? { [dueName]: input.value } : {}, input.value ? [] : [dueName]);
    });
    chips.append(input);
  } else if (due) {
    chips.append(el('span', `mt-chip${!done && dayOf(due) < now ? ' is-late' : ''}`, propertyText(due).replace('T', ' ')));
  }
  if (scheduled && (!due || dayOf(scheduled) !== dayOf(due))) chips.append(el('span', 'mt-chip is-soft', `⏱ ${propertyText(scheduled).replace('T', ' ')}`));
  if (rule) {
    const r = el('span', 'mt-chip is-soft', '↻');
    r.title = describeRule(rule);
    r.setAttribute('aria-label', `Repeats: ${describeRule(rule)}`);
    chips.append(r);
  }
  // Priority: a choice when it can be changed.
  if (keys.priority) {
    const priority = textOf(valueOf(ctx, keys.priority, scope));
    const name = writableName(keys.priority);
    if (ctx.editable && name) {
      const choices = [...new Set([...ctx.choices(keys.priority), ...PRIORITIES])];
      const s = el('select', `mt-task-priority is-p${priorityRank(priority)}`);
      s.setAttribute('aria-label', `Priority of ${scope.file.basename}`);
      for (const c of ['', ...choices]) {
        const o = el('option', '', c || '–');
        o.value = c;
        s.append(o);
      }
      s.value = priority;
      s.addEventListener('change', () => void writeNote(ctx, scope, s.value ? { [name]: s.value } : {}, s.value ? [] : [name]));
      chips.append(s);
    } else if (priority) {
      chips.append(el('span', `mt-chip is-p${priorityRank(priority)}`, priority));
    }
  }
  if (keys.assignee) {
    const who = textOf(valueOf(ctx, keys.assignee, scope)).replace(/\[+|\]+/g, '').split('|').pop()!.trim();
    if (who) chips.append(el('span', 'mt-chip is-person', who));
  }
  li.append(chips);
  return li;
}
