// Base views (0.101.0): dates, repeating, tasks, bars and charts. Run: npm run test:views
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addDays, barDates, bucketOf, categoryOf, chartData, colourFor, colourIndex, colourScale, PALETTE, day, dayOf, describeRule, escapeHtml, fromLocal, isDone, linkNames,
  nextOccurrence, numberOf, occurrences, pickProperty, priorityRank, progressOf, propertyId, propertyText, ruleText, summaryOf, tickChange, toDate,
  writableName,
} from '../src/lib/views/model.ts';

test('dates from base values and texts', () => {
  assert.deepEqual(toDate('2026-12-20'), { ms: Date.UTC(2026, 11, 20), hasTime: false });
  assert.deepEqual(toDate({ ms: 5, hasTime: false }), { ms: 5, hasTime: false });
  assert.equal(toDate('2026-12-20T09:30').hasTime, true);
  assert.equal(propertyText(toDate('2026-12-20T09:30')), '2026-12-20T09:30');
  assert.equal(propertyText(toDate('2026-12-20 09:30')), '2026-12-20T09:30');
  assert.equal(toDate('soon'), null);
  assert.equal(toDate(['2026-01-02']).ms, Date.UTC(2026, 0, 2));
  assert.equal(dayOf(addDays(day('2026-12-31'), 1)), '2027-01-01');
  assert.equal(propertyText(fromLocal(new Date(2026, 11, 20, 0, 0), true)), '2026-12-20');
  assert.equal(propertyText(fromLocal(new Date(2026, 11, 20, 14, 5), false)), '2026-12-20T14:05');
});

test('property ids from view keys', () => {
  assert.equal(propertyId('due'), 'note.due');
  assert.equal(propertyId('note.due'), 'note.due');
  assert.equal(propertyId('file.mtime'), 'file.mtime');
  assert.equal(writableName('note.due'), 'due');
  assert.equal(writableName('formula.x'), '');
  assert.equal(pickProperty({}, 'start', ['note.start', 'note.due'], id => id === 'note.due'), 'note.due');
  assert.equal(pickProperty({ start: 'when' }, 'start', ['note.due'], () => true), 'note.when');
});

test('repeating rules (TaskNotes RRULE, words)', () => {
  assert.equal(ruleText('DTSTART:20260105;FREQ=WEEKLY;BYDAY=MO'), 'FREQ=WEEKLY;BYDAY=MO');
  assert.equal(ruleText('RRULE:FREQ=DAILY;INTERVAL=2'), 'FREQ=DAILY;INTERVAL=2');
  assert.equal(ruleText('weekly'), 'FREQ=WEEKLY');
  assert.equal(ruleText('whenever'), '');
  const mondays = occurrences('FREQ=WEEKLY;BYDAY=MO', day('2026-12-07'), '2026-12-01', '2026-12-31');
  assert.deepEqual(mondays.map(dayOf), ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
  const timed = occurrences('FREQ=DAILY', toDate('2026-12-20T09:30'), '2026-12-20', '2026-12-21');
  assert.deepEqual(timed.map(propertyText), ['2026-12-20T09:30', '2026-12-21T09:30']);
  assert.equal(dayOf(nextOccurrence('FREQ=MONTHLY', day('2026-01-31'), day('2026-01-31'))), '2026-03-31');
  assert.match(describeRule('FREQ=WEEKLY;BYDAY=MO'), /^Every week on Monday/);
});

test('tasks: done, priority, buckets, ticking', () => {
  assert.equal(isDone('Done'), true);
  assert.equal(isDone('open'), false);
  assert.ok(priorityRank('high') < priorityRank('low'));
  assert.ok(priorityRank('') > priorityRank('low'));
  assert.equal(bucketOf(day('2026-12-10'), false, '2026-12-17'), 'overdue');
  assert.equal(bucketOf(day('2026-12-17'), false, '2026-12-17'), 'today');
  assert.equal(bucketOf(day('2026-12-24'), false, '2026-12-17'), 'week');
  assert.equal(bucketOf(day('2026-12-25'), false, '2026-12-17'), 'later');
  assert.equal(bucketOf(null, false, '2026-12-17'), 'none');
  assert.equal(bucketOf(day('2026-12-10'), true, '2026-12-17'), 'done');
  const plain = { status: 'open', due: day('2026-12-20'), scheduled: null, recurrence: '', completeInstances: [] };
  assert.deepEqual(tickChange(plain, true, '2026-12-17'), { set: { status: 'done', completedDate: '2026-12-17' }, remove: [] });
  assert.deepEqual(tickChange(plain, false, '2026-12-17'), { set: { status: 'open' }, remove: ['completedDate'] });
  const weekly = { status: 'open', due: day('2026-12-14'), scheduled: day('2026-12-14'), recurrence: 'FREQ=WEEKLY', completeInstances: ['2026-12-07'] };
  assert.deepEqual(tickChange(weekly, true, '2026-12-17'), { set: { complete_instances: ['2026-12-07', '2026-12-14'], scheduled: '2026-12-21', due: '2026-12-21' }, remove: [] });
});

test('bars: links, progress, dates', () => {
  assert.deepEqual(linkNames(['[[Fix pump]]', 'Jobs/Gate.md', '[[Paint|the fence]]']), ['Fix pump', 'Gate', 'Paint']);
  assert.deepEqual(linkNames('[[A]], [[B]]'), ['A', 'B']);
  assert.equal(progressOf('40%'), 40);
  assert.equal(progressOf(0.4), 40);
  assert.equal(progressOf('0.4'), 40);
  assert.equal(progressOf(250), 100);
  assert.equal(progressOf('x'), 0);
  assert.deepEqual(barDates(day('2026-12-10'), null), { start: '2026-12-10', end: '2026-12-10' });
  assert.deepEqual(barDates(day('2026-12-10'), day('2026-12-01')), { start: '2026-12-10', end: '2026-12-10' });
});

test('charts: categories, summaries, series', () => {
  assert.equal(numberOf('$1,200'), 1200);
  assert.equal(numberOf(''), null);
  assert.equal(categoryOf({ ms: Date.UTC(2026, 11, 20), hasTime: false }, 'month'), '2026-12');
  assert.equal(categoryOf('2026-12-20', 'year'), '2026');
  assert.equal(categoryOf(''), '(none)');
  assert.equal(summaryOf('avg'), 'average');
  const data = chartData([
    { label: 'Dave', points: [{ x: '2026-02', y: 2 }, { x: '2026-01', y: 3 }, { x: '2026-01', y: 1 }] },
    { label: 'Neil', points: [{ x: '2026-02', y: 5 }] },
  ], 'sum');
  assert.deepEqual(data.labels, ['2026-01', '2026-02']);
  assert.deepEqual(data.series, [{ label: 'Dave', values: [4, 2] }, { label: 'Neil', values: [0, 5] }]);
  assert.deepEqual(chartData([{ label: 'n', points: [{ x: 'b', y: null }, { x: 'a', y: null }, { x: 'b', y: null }] }], 'count').series[0].values, [2, 1]);
  assert.deepEqual(chartData([{ label: 'n', points: [{ x: 'a', y: 1 }, { x: 'a', y: 4 }] }], 'average').series[0].values, [2.5]);
});

test('colours and escaping', () => {
  assert.equal(colourFor('Done'), colourFor('done'));
  assert.equal(colourFor(''), '');
  assert.ok(colourIndex('Doing') >= 0);
  assert.equal(escapeHtml('<b>"x" & \'y\'</b>'), '&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;');
});

test('business templates: names, dates and the files to write', async () => {
  const { fillTemplateText, templateFiles, templateFolderProblem, templateFolders } = await import('../src/lib/businessTemplates.ts');
  const now = new Date(2026, 11, 30);
  assert.equal(fillTemplateText('{{folder}} on {{today}}, due {{today+3}}, was {{today-31}}', 'Jobs', now), 'Jobs on 2026-12-30, due 2027-01-02, was 2026-11-29');
  assert.equal(templateFolderProblem(''), 'The folder needs a name.');
  assert.ok(templateFolderProblem('a/b'));
  assert.equal(templateFolderProblem('Jobs'), null);
  const files = templateFiles({ id: 'x', name: 'X', description: '', folder: 'Jobs', files: { 'Jobs.base': 'views: []', 'Examples/Fix pump.md': 'due: {{today}}', 'AGENTS.md': '# {{folder}}' } }, 'Work', 'Clients', now);
  assert.deepEqual(files.map(f => f.path), ['Clients/Work/AGENTS.md', 'Clients/Work/Jobs.base', 'Clients/Work/Examples/Fix pump.md']);
  assert.equal(files[0].text, '# Work');
  assert.equal(templateFiles({ id: 'x', name: 'X', description: '', folder: 'J', files: { 'J.base': 'file.inFolder("{{path}}")' } }, 'Work', 'Clients', now)[0].text, 'file.inFolder("Clients/Work")');
  assert.deepEqual(templateFolders(files.map(f => f.path)), ['Clients', 'Clients/Work', 'Clients/Work/Examples']);
  const set = templateFiles({ id: 'x', name: 'X', description: '', folder: 'Jobs', files: { 'AGENTS.md': '#' }, settings: { templates: ['Templates/Job.md'], defaultTemplate: 'Templates/Job.md' } }, 'Jobs', '', now, '.mt.json');
  assert.deepEqual(JSON.parse(set.find(f => f.path === 'Jobs/.mt.json').text), { templates: ['Templates/Job.md'], defaultTemplate: 'Templates/Job.md' });
});

test('colours: each value its own, links as names, charts name links (0.101.2)', () => {
  const scale = colourScale(['[[Sam]]', '[[Jo]]', 'Alex', '[[Sam]]', '', null]);
  assert.deepEqual(scale.entries.map(e => e.label), ['Alex', 'Jo', 'Sam']);
  assert.equal(new Set(scale.entries.map(e => e.colour)).size, 3, 'no two values share a colour');
  assert.equal(scale.colour('Sam'), scale.colour('[[Sam]]'));
  assert.equal(scale.index('Alex'), 0);
  assert.equal(scale.colour(''), '');
  assert.equal(scale.entries[1].colour, PALETTE[1]);
  assert.equal(categoryOf('[[Mere Thompson]]'), 'Mere Thompson');
  assert.equal(categoryOf(['[[Kauri School|the school]]']), 'Kauri School');
});
