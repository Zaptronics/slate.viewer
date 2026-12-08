import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYaml, frontMatterYaml } from '../src/lib/demo/yaml.ts';
import { csvSource, markdownSource, markdownRowValues, resolveSource, runQuery, matchPattern } from '../src/lib/demo/query.ts';

// 0.72.0: tours are YAML front matter; staged cards are answered in the browser like Metatrash would.

test('a tour reads as nested steps, flow maps and lists, and quoted text', () => {
  const front = frontMatterYaml(`---
tour: wobbly
cast: [wendy, agent]
setup:
  - remove-rows: Records/invoices.csv
    where: job=Job 2043
steps:
  - id: hook
    say: "It's a plank: over a pond."
    cameo: { who: bill, say: "Covered?" }
    prefill:
      work: [Inspected both ends, Re-seated]
      minutes: 45
    stage:
      - append: Records/invoices.csv
        text: "INV7035,\\"Northshore Golf Club\\",{{today+14}}"
      - write: Management/month-end/{{month}} report.md
        from: tours/staged/a.md
  - id: done
    done: true
    links:
      - [See it, Records/a b.md]
---
body`);
  assert.deepEqual(front.cast, ['wendy', 'agent']);
  assert.deepEqual(front.setup, [{ 'remove-rows': 'Records/invoices.csv', where: 'job=Job 2043' }]);
  const [hook, done] = front.steps;
  assert.equal(hook.say, "It's a plank: over a pond.");
  assert.deepEqual(hook.cameo, { who: 'bill', say: 'Covered?' });
  assert.deepEqual(hook.prefill, { work: ['Inspected both ends', 'Re-seated'], minutes: '45' });
  assert.equal(hook.stage[0].text, 'INV7035,"Northshore Golf Club",{{today+14}}');
  assert.equal(hook.stage[1].write, 'Management/month-end/{{month}} report.md');
  assert.equal(done.done, true);
  assert.deepEqual(done.links, [['See it', 'Records/a b.md']]);
  assert.deepEqual(parseYaml('a:\n- x\n- y'), { a: ['x', 'y'] });
});

const invoices = `ref,job,company,kind,amount,status,paid_date,month
INV1,Job 1,"Apex, Ltd",deposit,875,overdue,,2026-12
INV2,Job 1,"Apex, Ltd",deposit,875,sent,,2026-12
INV3,Job 2,Cafe,balance,100,paid,2026-11-05,2026-11
`;

test('csv cards: where, sum, group and sort as Metatrash answers them', () => {
  const src = csvSource(invoices, 'Records/invoices.csv');
  const today = '2026-12-07';
  const owed = runQuery(src, { source: '/Records/invoices.csv', where: 'status=sent|overdue', measure: 'sum amount', today }, '');
  assert.equal(owed.count, 2);
  assert.equal(owed.value, 1750);
  const groups = runQuery(src, { source: 'x.csv', group: 'kind', measure: 'sum amount', today }, '');
  assert.deepEqual(groups.groups, [{ group: 'deposit', count: 2, value: 1750 }, { group: 'balance', count: 1, value: 100 }]);
  const rows = runQuery(src, { source: 'x.csv', where: 'paid_date>=2026-11-01', columns: 'ref, company', today }, '');
  assert.deepEqual(rows.rows, [{ file: 'Records/invoices.csv', line: 4, values: { ref: 'INV3', company: 'Cafe' } }]);
  const sorted = runQuery(src, { source: 'x.csv', sort: '-ref', limit: 2, today }, '');
  assert.deepEqual(sorted.rows.map(r => r.values.ref), ['INV3', 'INV2']);
  assert.equal(sorted.truncated, true);
});

test('folder cards read front matter, filed copies answers and lists', () => {
  const copy = '---\nform: gb-drawing-approval\nsubmittedAt: 2026-12-05T09:30:00Z\nanswers:\n  job: "Job 2043"\n  work: ["a", "b"]\n---\nbody';
  assert.deepEqual(markdownRowValues(copy).job, ['Job 2043']);
  assert.deepEqual(markdownRowValues(copy).work, ['a', 'b']);
  const src = markdownSource([
    { path: 'Records/jobs/Job 2.md', text: '---\nref: Job 2\nowner: phil\npromised_date: 2026-12-11\n---\n' },
    { path: 'Records/jobs/Job 1.md', text: '---\nref: Job 1\nowner: phil\n---\n' },
  ], 'folder');
  assert.deepEqual(src.fields.slice(0, 2), ['name', 'file']);
  const promised = runQuery(src, { source: '/Records/jobs/', where: 'owner=phil; promised_date', today: '2026-12-07' }, '');
  assert.deepEqual(promised.rows.map(r => r.values.ref), ['Job 2']);
});

test('sources resolve like Metatrash', () => {
  assert.deepEqual(resolveSource('People/bill more.md', '/Records/invoices.csv'), { path: 'Records/invoices.csv', kind: 'csv' });
  assert.deepEqual(resolveSource('Accounts/dashboard.md', 'budget.csv'), { path: 'Accounts/budget.csv', kind: 'csv' });
  assert.deepEqual(resolveSource('People/x.md', '/Engineering/approvals/'), { path: 'Engineering/approvals/', kind: 'folder' });
  assert.equal(matchPattern('guides/**/*.md', 'guides/a/b/c.md'), true);
  assert.equal(matchPattern('forms/*.md', 'forms/a/b.md'), false);
});

test('{{form.<form id>.field}} reads that form, so a later form does not hide it (0.78.0)', async () => {
  // tours.ts and overlay.ts import without extensions (as Vite does): bundle them for node first.
  const { build } = await import('esbuild');
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const out = join(mkdtempSync(join(tmpdir(), 'tours-')), 'demo.mjs');
  await build({ stdin: { contents: "export * from './tours'; export { startDemo, setDemoForm, endDemo } from './overlay';", resolveDir: (await import('node:url')).fileURLToPath(new URL('../src/lib/demo/', import.meta.url)), loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent' });
  const { startDemo, setDemoForm, endDemo, fill } = await import(out);
  startDemo('/space', 'tours/t.md');
  setDemoForm({ name: 'Doris', details: 'wobbly' }, 'gb-problem');
  setDemoForm({ reference: 'Fix 4010', name: '' }, 'gb-service-visit');
  assert.equal(fill('Dear {{form.gb-problem.name|Customer}},'), 'Dear Doris,');
  assert.equal(fill('{{form.reference}}'), 'Fix 4010');
  assert.equal(fill('Dear {{form.name|Customer}},'), 'Dear Customer,');
  assert.equal(fill('{{form.gb-other.name|Someone}}'), 'Someone');
  endDemo();
});
