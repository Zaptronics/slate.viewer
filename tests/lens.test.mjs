import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

// Lenses and typed properties (0.89.0, Obsidian release F): the lens note, its columns, the guarded
// write, and the shared fixture's template cases (Metatrash internal/service/testdata/properties.json).
async function load(entry) {
  const bundled = await build({ entryPoints: [entry], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'silent' });
  return import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
}
const lens = await load('src/lib/lens.ts');
const templates = await load('src/lib/templates.ts');
const fixture = JSON.parse(await readFile(new URL('./fixtures/properties.json', import.meta.url), 'utf8'));

test('fixture: a new file from a template leaves the properties: block out', () => {
  for (const c of fixture.strip) assert.equal(templates.stripTemplateKeys(c.in), c.want);
});

test('fixture: from-template text has no properties block and its fill-ins', () => {
  const tpl = fixture.strip[0].in;
  const text = templates.newFileText(tpl, { today: '2026-12-11', now: '09:00', name: 'Pat', email: 'pat@example.com', title: 'Job' });
  assert.ok(!text.includes('properties:') && !text.includes('choice open'));
});

test('lens place: beside the folder, never inside it', () => {
  assert.deepEqual(lens.lensPlace('Jobs'), { path: 'Jobs lens.md', source: 'Jobs/', title: 'Jobs lens' });
  assert.deepEqual(lens.lensPlace('Work/Jobs/'), { path: 'Work/Jobs lens.md', source: 'Jobs/', title: 'Jobs lens' });
  assert.deepEqual(lens.lensPlace(''), { path: 'Lens.md', source: './', title: 'Lens' });
});

test('lens columns: name, declared, then most used; no repeats, settings or commas', () => {
  const info = {
    declared: [{ name: 'status' }, { name: 'due' }, { name: 'properties' }],
    used: [{ name: 'tags', count: 2 }, { name: 'Status', count: 9 }, { name: 'a, b', count: 8 }, { name: 'hours', count: 5 }, { name: 'x1', count: 1 }, { name: 'x2', count: 1 }, { name: 'x3', count: 1 }],
  };
  assert.deepEqual(lens.lensColumns(info), ['name', 'status', 'due', 'hours', 'tags', 'x1', 'x2']);
  assert.deepEqual(lens.lensColumns(null), ['name']);
});

test('lens text: an Obsidian base over the folder (0.100.0)', () => {
  const text = lens.lensText('Work/Jobs', { declared: [{ name: 'status' }], used: [{ name: 'due', count: 3 }] });
  assert.match(text, /^# Jobs lens\n/);
  const base = text.slice(text.indexOf('```base\n') + 8, text.lastIndexOf('```'));
  assert.equal(base, 'filters:\n  and:\n    - file.inFolder("Work/Jobs")\nviews:\n  - type: table\n    name: Jobs\n    order:\n      - file.name\n      - note.status\n      - note.due\n');
  assert.doesNotMatch(lens.lensText('', null), /filters:/, 'the top of the space: every note');
  assert.match(lens.lensText('Vault/Jobs', null, 'Work: jobs', '/Vault/'), /file\.inFolder\("Jobs"\)\nviews:\n  - type: table\n    name: "Work: jobs"\n/, 'folders from where the vault starts; a name that needs quotes');
});

test('newNotePath: a base\'s new note in its folder, never outside or hidden', () => {
  assert.equal(lens.newNotePath('/s', '/Jobs/', 'Fix roof'), '/s/Jobs/Fix roof.md');
  assert.equal(lens.newNotePath('/s/', '/', 'A.md'), '/s/A.md');
  assert.equal(lens.newNotePath('C:\\Notes', '/Work/Jobs/', 'B'), 'C:\\Notes\\Work\\Jobs\\B.md');
  for (const [folder, name] of [['/../x/', 'a'], ['/.obsidian/', 'a'], ['/', 'a/b'], ['/', '.hidden'], ['/', ' '], ['/', 'a:b']]) {
    assert.throws(() => lens.newNotePath('/s', folder, name));
  }
});

test('changeNoteProperties: writes the rewrite, keeps the BOM, skips no-ops, refuses a changed note', async () => {
  const files = new Map([['/s/Jobs/a.md', { text: '---\nstatus: open\n---\n# A\n', hasBom: true }]]);
  const writes = [];
  let reads = 0;
  const io = recheck => ({
    read: async p => { reads++; return { ...files.get(p) }; },
    write: async (p, text, hasBom) => { writes.push([p, text, hasBom]); files.set(p, { text, hasBom }); },
    recheck,
  });
  const helpers = { set: (text, set) => Object.entries(set).reduce((t, [k, v]) => t.replace(new RegExp(`^${k}: .*$`, 'm'), `${k}: ${v}`), text) };
  assert.equal(await lens.changeNoteProperties('/s/Jobs/a.md', { status: 'done' }, [], io(false), helpers), true);
  assert.deepEqual(writes, [['/s/Jobs/a.md', '---\nstatus: done\n---\n# A\n', true]]);
  assert.equal(await lens.changeNoteProperties('/s/Jobs/a.md', { status: 'done' }, [], io(true), helpers), false, 'no change, no write');
  assert.equal(writes.length, 1);
  // The desktop reads again before writing: a note changed meanwhile gets the change made again
  // on its newer text once (0.93.0); changing again during that second try is refused.
  const racing = io(true);
  const read = racing.read;
  let n = 0;
  racing.read = async p => (++n === 2 ? { text: 'changed', hasBom: false } : read(p));
  assert.equal(await lens.changeNoteProperties('/s/Jobs/a.md', { status: 'open' }, [], racing, helpers), true);
  assert.equal(writes.length, 2);
  assert.equal(files.get('/s/Jobs/a.md').text, '---\nstatus: open\n---\n# A\n');
  const busy = io(true);
  const busyRead = busy.read;
  let m = 0;
  busy.read = async p => (++m % 2 === 0 ? { text: 'changed', hasBom: false } : busyRead(p));
  await assert.rejects(lens.changeNoteProperties('/s/Jobs/a.md', { status: 'done' }, [], busy, helpers), /changed while/);
  assert.equal(writes.length, 2);
  // The website's refused save (a 409 from ifInState) is retried the same way.
  let refusals = 1;
  const web = io(false);
  const webWrite = web.write;
  web.write = async (p, text, hasBom) => {
    if (refusals-- > 0) { const e = new Error('a.md changed on the server while you were editing.'); e.name = 'SaveConflict'; throw e; }
    return webWrite(p, text, hasBom);
  };
  assert.equal(await lens.changeNoteProperties('/s/Jobs/a.md', { status: 'done' }, [], web, helpers), true);
  assert.equal(writes.length, 3);
  assert.ok(reads > 0);
});

test('oneAtATime: changes to one note wait for each other, other notes do not', async () => {
  const order = [];
  let release;
  const gate = new Promise(r => { release = r; });
  const a1 = lens.oneAtATime('/s/Jobs/A.md', async () => { order.push('a1 start'); await gate; order.push('a1 end'); throw new Error('a1 failed'); });
  const a2 = lens.oneAtATime('/s/jobs/a.md', async () => { order.push('a2'); return 2; });
  const b = lens.oneAtATime('/s/Jobs/b.md', async () => { order.push('b'); return 'b'; });
  assert.equal(await b, 'b');
  assert.deepEqual(order, ['a1 start', 'b'], 'b runs at once; a2 waits for a1 (same note, any case)');
  release();
  await assert.rejects(a1, /a1 failed/);
  assert.equal(await a2, 2, 'a2 still runs after a1 failed');
  assert.deepEqual(order, ['a1 start', 'b', 'a1 end', 'a2']);
});
