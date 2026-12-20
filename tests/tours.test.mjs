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

test('the overlay keeps tour-only pages off the server and reads a folder once (0.81.0)', async () => {
  const { build } = await import('esbuild');
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const out = join(mkdtempSync(join(tmpdir(), 'overlay-')), 'overlay.mjs');
  await build({ stdin: { contents: "export { installDemoOverlay, startDemo, stageText, endDemo } from './overlay';", resolveDir: fileURLToPath(new URL('../src/lib/demo/', import.meta.url)), loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent' });
  const { installDemoOverlay, startDemo, stageText, endDemo } = await import(out);
  const calls = [];
  const space = { 'Records/issues/Fix 1.md': '---\nstatus: open\n---\n', 'Records/issues/Fix 2.md': '---\nstatus: fixed\n---\n', 'dashboard.md': '# Home\n' };
  const backend = {
    files: {
      read: async path => { calls.push('read ' + path); const rel = path.slice('/s/'.length); if (!(rel in space)) throw Object.assign(new Error('404'), { status: 404 }); return { path, text: space[rel], hasBom: false }; },
      write: async () => {},
      list: async (root, hidden, only) => { calls.push('list ' + (only?.prefix ?? '')); return { files: Object.keys(space).filter(f => f.startsWith(only?.prefix ?? '')) }; },
    },
    sync: {
      query: async () => { calls.push('query'); return { rows: [] }; },
      history: async file => { calls.push('history ' + file); return { space: 's', folder: '', id: 'x', entries: [{}], nextOffset: null }; },
      submit: async () => ({ ok: true }),
    },
  };
  installDemoOverlay(backend);
  startDemo('/s', 'tours/t.md');
  stageText('Records/issues/Fix 3.md', '---\nstatus: open\n---\n');
  stageText('Management/month-end/report.md', '# Report\n');
  stageText('dashboard.md', '# Home, staged\n');
  await backend.files.list('/s', false);
  calls.length = 0;
  assert.equal((await backend.sync.history('/s/Management/month-end/report.md', 10, 0)).entries.length, 0);
  assert.equal((await backend.sync.history('/s/dashboard.md', 10, 0)).entries.length, 1, 'a staged change to a real file keeps its history');
  await assert.rejects(backend.files.read('/s/Management/month-end/.metatrash.json'));
  assert.deepEqual(calls, ['history /s/dashboard.md']);
  calls.length = 0;
  const q = { source: '/Records/issues/', where: 'status=open', show: 'count' };
  await backend.sync.query('/s/dashboard.md', q);
  await backend.sync.query('/s/Management/month-end/report.md', q);
  assert.equal(calls.filter(c => c.startsWith('list')).length, 1, 'one listing for both cards');
  assert.equal(calls.filter(c => c.startsWith('read')).length, 2, 'each of the space\'s files read once');
  assert.equal(calls.filter(c => c === 'query').length, 0);
  endDemo();
});

// 0.103.0: the getting started guide the wizard writes is a page and a hands-on tour.
test('the getting started guide has a Start Tour link and a tour that waits for the visitor', async () => {
  const { gettingStartedFiles, GUIDE_PAGE, GUIDE_TOUR } = await import('../src/lib/gettingStartedGuide.ts');
  const brand = { name: 'Collumii', help: { label: 'Collumii docs', text: 'Guides', href: '/docs/' } };
  // 0.106.0: one guide, in the Private space, with its tour (it plays in the Private space's section).
  const files = gettingStartedFiles(brand, { privateSpace: true, spaceName: 'Private space' });
  assert.deepEqual(Object.keys(files), [GUIDE_PAGE, GUIDE_TOUR]);
  const page = files[GUIDE_PAGE];
  assert.match(page, /^# Welcome to your Collumii space /);
  assert.match(page, /^\[Start Tour\]\(#tour\/getting-started\)$/m);
  assert.match(page, /\[Collumii docs\]\(\/docs\/\)/);
  assert.match(page, /Private space/);
  assert.match(page, /Ctrl\+Shift\+P/);
  const own = frontMatterYaml(files[GUIDE_TOUR]);
  assert.deepEqual(own.steps.filter(s => s.panel).map(s => [s.point, s.panel]),
    [['panel-private', 'private'], ['private-new-note', 'private'], ['name-box|private-new-note', 'private'],
      ['private-new-folder', 'private'], ['name-box|private-new-folder', 'private']]);
  // tours.ts reads the same front matter (its imports don't load under node, so the fields are checked here).
  const tour = frontMatterYaml(files[GUIDE_TOUR]);
  assert.equal(tour.tour, 'getting-started');
  assert.equal(tour.reading, false);
  assert.equal(tour.characters, false);
  assert.equal(tour.start, GUIDE_PAGE);
  // 0.107.0 (Dave): what the tour has them open gets a step that rings it; Finish opens the page.
  assert.equal(tour.finish, GUIDE_PAGE);
  assert.deepEqual(tour.steps.filter(s => s.wait).map(s => s.wait),
    ['editing-on', 'naming note', 'note-created', 'naming folder', 'folder-created', 'spaces-opened', 'menu-opened account', 'settings-opened']);
  assert.deepEqual(tour.steps.filter(s => !s.wait && s.point).map(s => s.point),
    ['doc', 'panel-private', 'doc', 'spaces-list|spaces', 'settings-dialog']);
  assert.equal(tour.steps.at(-1).done, true);
  assert.equal(tour.steps.at(-1).point, undefined, 'the last step rings nothing');
  // Skip on New file or its name box goes past the note to New folder, then on to Change Space.
  assert.deepEqual(tour.steps.filter(s => s['skip-to']).map(s => [s.id, s['skip-to']]),
    [['note', 'folder'], ['name', 'folder'], ['folder', 'spaces'], ['folder-name', 'spaces']]);
  for (const s of tour.steps.filter(s => s['skip-to'])) assert.ok(tour.steps.some(t => t.id === s['skip-to']));
  assert.ok(tour.steps.find(s => s.id === 'settings-dialog').say.includes('Collumii docs'));
  // Without a help link or a Private space the words still make sense.
  const plain = gettingStartedFiles({ name: 'Metatrash' }, { privateSpace: false, spaceName: 'Team notes' });
  assert.match(plain[GUIDE_PAGE], /This is \*\*Team notes\*\*/);
  assert.doesNotMatch(plain[GUIDE_PAGE], /Private space/);
  assert.doesNotMatch(plain[GUIDE_PAGE], /docs/i);
  const plainTour = frontMatterYaml(plain[GUIDE_TOUR]);
  assert.equal(plainTour.steps.length, 14);
  assert.deepEqual(plainTour.steps.filter(s => s.panel).map(s => [s.point, s.panel]),
    [['panel-files', 'files'], ['new-note', 'files'], ['name-box|new-note', 'files'], ['new-folder', 'files'], ['name-box|new-folder', 'files']]);
});

// 0.107.0 (Dave): the space made in the wizard gets a welcome page of its own.
test('the space made in the wizard gets a welcome page about sharing', async () => {
  const { spaceWelcomeFiles } = await import('../src/lib/gettingStartedGuide.ts');
  const files = spaceWelcomeFiles({ name: 'Collumii' }, 'Team notes');
  assert.deepEqual(Object.keys(files), ['Welcome.md']);
  const page = files['Welcome.md'];
  assert.match(page, /^# Welcome to Team notes /);
  assert.match(page, /\(#settings\/spaces\)/);
  for (const level of ['Read', 'Change data', 'Edit']) assert.match(page, new RegExp(`\\*\\*${level}\\*\\*`));
  assert.match(page, /Private space has a Getting started page/);
});
