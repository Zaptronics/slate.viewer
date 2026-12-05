// Dropped folders (small bugs item 25): readDrop walks them and keeps each file's sub-path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readDrop, asDropped } from '../src/lib/dropped.ts';

class FakeFile { constructor(name) { this.name = name; } }
globalThis.File ??= FakeFile;

const file = name => ({ name, isFile: true, isDirectory: false, file: ok => ok(new File([], name)) });
const folder = (name, children, batch = 2) => ({
  name, isFile: false, isDirectory: true,
  createReader() {
    let at = 0;
    return { readEntries(ok) { const part = children.slice(at, at + batch); at += batch; setTimeout(() => ok(part)); } };
  },
});
const drop = entries => ({ items: entries.map(e => ({ kind: 'file', webkitGetAsEntry: () => e })), files: entries.map(e => new File([], e.name)) });

test('a dropped folder gives every file inside it, with sub-paths', async () => {
  const got = await readDrop(drop([
    file('loose.pdf'),
    folder('photos', [file('a.jpg'), file('.DS_Store'), folder('2026', [file('b.jpg'), file('c.jpg'), file('Thumbs.db')]), file('d.jpg')]),
  ]));
  assert.deepEqual(got.map(d => d.path), ['loose.pdf', 'photos/a.jpg', 'photos/2026/b.jpg', 'photos/2026/c.jpg', 'photos/d.jpg']);
  assert.equal(got[1].file.name, 'a.jpg');
});

test('without entries the top-level files are used, as before', async () => {
  const got = await readDrop({ items: [], files: [new File([], 'x.txt')] });
  assert.deepEqual(got.map(d => d.path), ['x.txt']);
  assert.deepEqual(await readDrop(null), []);
});

test('plain files from a picker upload by name', () => {
  assert.deepEqual(asDropped(new File([], 'p.png')).path, 'p.png');
});
