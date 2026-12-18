// A base's calendar view (0.101.0, Obsidian release L, roadmap phase 4): the notes on a month,
// week, day, year or agenda (list) calendar by a date property, repeating notes (an RRULE, as
// TaskNotes writes them) on each day they repeat. Drag a note to move its date, drag its end to
// change how long it runs, click a day to add a note on it. FullCalendar (MIT, standard plugins).
//
// The view's keys in the base (all optional):
//   start: note.date      the date property (default: start, date, scheduled or due, the first in use)
//   end: note.end         the end date (inclusive for whole days)
//   title: note.title     what an event shows (default: the note's name)
//   colorBy: note.status  a property whose value picks the colour
//   recurrence: note.recurrence   an RRULE such as FREQ=WEEKLY;BYDAY=MO (default: recurrence, if in use)
//   layout: month         month, week, day, year or agenda

import { Calendar } from 'fullcalendar';
import dayGridPlugin from 'fullcalendar/daygrid';
import timeGridPlugin from 'fullcalendar/timegrid';
import listPlugin from 'fullcalendar/list';
import multiMonthPlugin from 'fullcalendar/multimonth';
import interactionPlugin from 'fullcalendar/interaction';
import classicTheme from 'fullcalendar/themes/classic';
import 'fullcalendar/skeleton.css';
import 'fullcalendar/themes/classic/theme.css';
import 'fullcalendar/themes/classic/palette.css';
import './views.css';
import {
  addDays, colourScale, dayOf, fromLocal, isDone, occurrences, pickProperty, propertyText, ruleText, toDate, toLocal, writableName,
  type DateValue,
} from './model';
import { anyHas, askNewNote, colourLegend, resumeAsking, dateOf, el, keep, placeOf, rowsOf, textOf, valueOf, writeNote, type Scope, type ViewContext } from './shared';

const LAYOUTS: Record<string, string> = {
  month: 'dayGridMonth', week: 'timeGridWeek', day: 'timeGridDay', year: 'multiMonthYear', agenda: 'listMonth', list: 'listMonth',
};

export interface CalendarKeys {
  start: string;
  end: string;
  title: string;
  colorBy: string;
  recurrence: string;
}

/** The properties the view uses, from its keys or what the notes hold. */
export function calendarKeys(ctx: ViewContext): CalendarKeys {
  const raw = ctx.view.raw || {};
  const has = (id: string) => anyHas(ctx, id);
  return {
    start: pickProperty(raw, 'start', ['note.start', 'note.date', 'note.scheduled', 'note.due'], has),
    end: pickProperty(raw, 'end', ['note.end'], has),
    title: pickProperty(raw, 'title', [], has),
    colorBy: pickProperty(raw, 'colorBy', [], has),
    recurrence: pickProperty(raw, 'recurrence', ['note.recurrence'], has),
  };
}

interface Built {
  id: string;
  title: string;
  start: Date | string;
  end?: Date | string;
  allDay: boolean;
  editable: boolean;
  startEditable: boolean;
  durationEditable: boolean;
  color?: string;
  contrastColor?: string;
  className: string;
  extendedProps: { scope: Scope; repeat: boolean };
}

function eventsFor(ctx: ViewContext, keys: CalendarKeys, from: string, to: string, scale: ReturnType<typeof colourScale>): Built[] {
  const out: Built[] = [];
  const canMoveStart = ctx.editable && Boolean(writableName(keys.start));
  const canMoveEnd = canMoveStart && Boolean(writableName(keys.end));
  for (const scope of rowsOf(ctx)) {
    const start = dateOf(ctx, keys.start, scope);
    if (!start) continue;
    const end = keys.end ? dateOf(ctx, keys.end, scope) : null;
    const title = keys.title ? textOf(valueOf(ctx, keys.title, scope)) || scope.file.basename : scope.file.basename;
    const colour = keys.colorBy ? scale.colour(valueOf(ctx, keys.colorBy, scope)) : '';
    const done = isDone(scope.note.status);
    const rule = keys.recurrence ? ruleText(valueOf(ctx, keys.recurrence, scope)) : '';
    const length = end ? Math.max(0, end.ms - start.ms) : 0;
    const finished = new Set(((scope.row.lists?.complete_instances) || []).map(String));
    const one = (when: DateValue, repeat: boolean, index: number): Built => {
      const ends = end ? { ms: when.ms + length, hasTime: when.hasTime } : null;
      const event: Built = {
        id: `${scope.file.path}#${index}`,
        title,
        start: when.hasTime ? toLocal(when) : dayOf(when),
        allDay: !when.hasTime,
        editable: canMoveStart && !repeat,
        startEditable: canMoveStart && !repeat,
        durationEditable: canMoveEnd && !repeat,
        className: 'mt-cal-event',
        extendedProps: { scope, repeat },
      };
      // A whole-day end is the last day the note runs; the calendar wants the day after.
      if (ends && ends.ms > when.ms) event.end = when.hasTime ? toLocal(ends) : dayOf(addDays(ends, 1));
      if (colour) { event.color = colour; event.contrastColor = '#fff'; }
      if (done || finished.has(dayOf(when))) event.className += ' is-done';
      if (repeat) event.className += ' is-repeat';
      if (!canMoveStart) event.className += ' is-fixed';
      return event;
    };
    if (rule) {
      occurrences(rule, start, from, to).forEach((when, i) => out.push(one(when, true, i)));
    } else {
      out.push(one(start, false, 0));
    }
  }
  return out;
}

/** What a moved event writes: its start, and its end when the view has one. */
export function movedDates(keys: CalendarKeys, start: Date, end: Date | null, allDay: boolean, hadEnd: boolean): Record<string, string> {
  const set: Record<string, string> = {};
  const startName = writableName(keys.start);
  if (!startName) return set;
  const s = fromLocal(start, allDay);
  set[startName] = propertyText(s);
  const endName = writableName(keys.end);
  if (endName && (end || hadEnd)) {
    const e = end ? fromLocal(end, allDay) : s;
    set[endName] = propertyText(allDay && end ? addDays(e, -1) : e);
  }
  return set;
}

export function draw(body: HTMLElement, ctx: ViewContext): void {
  const keys = calendarKeys(ctx);
  const box = el('div', 'mt-view mt-calendar');
  body.append(box);
  if (!keys.start) {
    box.append(el('div', 'slate-card-message', 'This calendar needs a date: add start: note.<date property> to the view, or give the notes a date, start, scheduled or due property.'));
    return;
  }
  const place = placeOf(ctx, 'calendar');
  const scale = colourScale(rowsOf(ctx).map(scope => (keys.colorBy ? valueOf(ctx, keys.colorBy, scope) : null)));
  const legend = colourLegend(ctx, keys.colorBy, scale.entries);
  const layout = LAYOUTS[String(ctx.view.raw?.layout || '').toLowerCase()] || 'dayGridMonth';
  const holder = el('div', 'mt-calendar-box');
  box.append(holder);
  const later = (work: () => void) => window.setTimeout(work, 0);
  const calendar = new Calendar(holder, {
    plugins: [classicTheme, dayGridPlugin, timeGridPlugin, listPlugin, multiMonthPlugin, interactionPlugin],
    initialView: (place.view as string) || layout,
    initialDate: (place.date as string) || undefined,
    headerToolbar: { start: 'prev,next today', center: 'title', end: 'dayGridMonth,timeGridWeek,timeGridDay,multiMonthYear,listMonth' },
    buttonText: { listMonth: 'agenda', multiMonthYear: 'year' } as Record<string, string>,
    height: 'auto',
    firstDay: 1,
    nowIndicator: true,
    dayMaxEvents: true,
    editable: ctx.editable,
    eventDisplay: 'block',
    // A short bar is dragged, not its text selected (0.101.2); a repeating note says why it stays.
    eventDidMount: (info: { el: HTMLElement; event: { extendedProps: { repeat: boolean } } }) => {
      if (info.event.extendedProps.repeat) info.el.title = 'A repeating note: open it to change when it repeats.';
      else if (!ctx.editable) info.el.title = 'Turn editing on to move notes.';
    },
    events: (info: { start: Date; end: Date }, success: (events: Built[]) => void) => {
      success(eventsFor(ctx, keys, dayOf(fromLocal(info.start, true)), dayOf(fromLocal(info.end, true)), scale));
    },
    datesSet: (info: { view: { type: string } }) => {
      place.view = info.view.type;
      place.date = dayOf(fromLocal(calendar.getDate(), true));
    },
    eventClick: (info: { event: { extendedProps: { scope: Scope } }; jsEvent: MouseEvent }) => {
      info.jsEvent.preventDefault();
      ctx.openFile(info.event.extendedProps.scope.file.path);
    },
    eventDrop: (info: MovedInfo) => moved(info),
    eventResize: (info: MovedInfo) => moved(info),
    dateClick: (info: { date: Date; allDay: boolean }) => {
      const name = writableName(keys.start);
      if (!ctx.createNote || !name) return;
      const when = fromLocal(info.date, info.allDay);
      askNewNote(ctx, box, `New note on ${propertyText(when).replace('T', ' ')}:`, { [name]: propertyText(when) }, place);
    },
  } as never);
  type MovedInfo = { event: { start: Date | null; end: Date | null; allDay: boolean; extendedProps: { scope: Scope } }; oldEvent: { end: Date | null }; revert(): void };
  function moved(info: MovedInfo) {
    const { scope } = info.event.extendedProps;
    if (!info.event.start) { info.revert(); return; }
    const hadEnd = Boolean(keys.end && toDate(valueOf(ctx, keys.end, scope)));
    const set = movedDates(keys, info.event.start, info.event.end, info.event.allDay, hadEnd);
    if (!Object.keys(set).length) { info.revert(); return; }
    later(() => void writeNote(ctx, scope, set));
  }
  calendar.render();
  if (legend) box.append(legend);
  resumeAsking(ctx, box, place);
  keep(holder, () => calendar.destroy());
}
