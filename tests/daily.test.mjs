import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

// Today's note and template dates (0.87.0): the same fixtures as Metatrash's daily_test.go
// (internal/service/testdata/daily.json and template-dates.json). daily.ts is bundled first, since
// Node can't follow its extensionless import.
async function load(entry) {
  const bundled = await build({ entryPoints: [entry], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'silent' });
  return import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
}
const daily = await load('src/lib/daily.ts');
const { fillTemplate, formatTemplateDate, stripTemplateKeys, suggestedName } = await load('src/lib/templates.ts');
const dates = JSON.parse(await readFile(new URL('./fixtures/template-dates.json', import.meta.url), 'utf8'));
const fixture = JSON.parse(await readFile(new URL('./fixtures/daily.json', import.meta.url), 'utf8'));

test('date formats follow the shared fixture', () => {
  for (const c of dates.formats) assert.equal(formatTemplateDate(c.day, c.clock, c.format), c.want, `${c.day} ${c.clock} ${c.format}`);
  for (const c of dates.fills) assert.equal(fillTemplate(c.text, dates.fillValues), c.want, c.text);
  assert.equal(suggestedName('---\nnewName: "{{@today:D MMM}} at {{@now:HH:mm}}"\n---\n', { today: '2026-12-10', now: '09:05', name: '', email: '' }), '10 Dec at 09-05');
});

test('unfinished to-dos follow the shared fixture', () => {
  for (const c of fixture.todos) assert.deepEqual(daily.unfinishedTodos(c.note), c.want, JSON.stringify(c.note));
});

test('daily note text follows the shared fixture', () => {
  const values = { today: '2026-12-10', now: '09:05', name: '', email: '', title: '2026-12-10' };
  // As daily.go: the template is stripped of template-only keys, then filled in.
  for (const c of fixture.notes) {
    const own = c.template !== null;
    const base = own ? fillTemplate(stripTemplateKeys(c.template), values) : '';
    assert.deepEqual(daily.dailyText(base, values, own, c.todos), { text: c.want, carried: c.carried }, c.name);
  }
  for (const c of fixture.previous) assert.equal(daily.previousDailyNote(c.files, c.folder, c.today), c.want, JSON.stringify(c));
});

test('daily folder setting', () => {
  assert.equal(daily.dailyFolder('Daily'), 'Daily/');
  assert.equal(daily.dailyFolder('/Journal/Days/'), 'Journal/Days/');
  assert.equal(daily.dailyFolder(''), '');
  assert.equal(daily.dailyFolder('../x'), null);
  assert.equal(daily.dailyFolder('.hidden'), null);
});
