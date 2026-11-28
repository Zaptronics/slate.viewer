import test from 'node:test';
import assert from 'node:assert/strict';
import { fullListing, changedListing, keptListing, LIST_PAGES } from '../src/lib/backend/listing.ts';

// 0.52.0: a space is listed 1,000 files a page, then kept and refreshed with since=.
const names = n => Array.from({ length: n }, (_, i) => ({ path: `f${String(i).padStart(5, '0')}.md` }));
function server(all, { max = 1000, state = 's1' } = {}) {
  const asked = [];
  const ask = async q => {
    asked.push(q);
    if (q.limit > max) { const e = new Error(`limit must be 1..${max}.`); e.tooLong = true; throw e; }
    const from = q.cursor ? Number(q.cursor) : 0;
    const files = all.slice(from, from + q.limit);
    const next = from + q.limit < all.length ? String(from + q.limit) : null;
    return { state, files, nextCursor: next };
  };
  return { ask, asked };
}
const tooLong = e => !!e?.tooLong;

test('a space of 2,787 files takes 3 requests', async () => {
  const s = server(names(2787));
  const out = await fullListing(s.ask, { size: 1000 }, tooLong);
  assert.equal(out.files.size, 2787);
  assert.equal(out.truncated, false);
  assert.equal(out.state, 's1');
  assert.deepEqual(s.asked.map(q => q.limit), [1000, 1000, 1000]);
});

test('an older server that allows 100 a page still lists everything', async () => {
  const s = server(names(250), { max: 100 });
  const pages = { size: 1000 };
  const out = await fullListing(s.ask, pages, tooLong);
  assert.equal(out.files.size, 250);
  assert.equal(pages.size, 100);
  assert.deepEqual(s.asked.map(q => q.limit), [1000, 100, 100, 100]);
});

test('other errors are not retried', async () => {
  const ask = async () => { throw new Error('The site answered 503.'); };
  await assert.rejects(fullListing(ask, { size: 1000 }, tooLong), /503/);
});

test('a listing stops after LIST_PAGES pages', async () => {
  const s = server(names(LIST_PAGES * 10 + 5), { max: 10 });
  const out = await fullListing(s.ask, { size: 10 }, tooLong);
  assert.equal(out.truncated, true);
  assert.equal(out.files.size, LIST_PAGES * 10);
});

test('changes apply to the kept list', async () => {
  const kept = { state: 's1', files: new Map(names(3).map(f => [f.path, f])), truncated: false };
  const asked = [];
  const ask = async q => { asked.push(q); return { state: 's2', files: [{ path: 'new/AGENTS.md' }, { path: 'f00001.md', virtual: { sha256: 'x', size: 1, type: 'image/png' } }], nextCursor: null, removed: ['f00000.md'] }; };
  const out = await changedListing(ask, kept);
  assert.deepEqual(asked, [{ since: 's1' }]);
  assert.equal(out.state, 's2');
  assert.deepEqual([...out.files.keys()].sort(), ['f00001.md', 'f00002.md', 'new/AGENTS.md']);
  assert.equal(out.files.get('f00001.md').virtual.type, 'image/png');
  assert.equal(kept.files.size, 3, 'the kept list is not changed in place');
});

test('nothing changed keeps the same list', async () => {
  const kept = { state: 's1', files: new Map(), truncated: false };
  assert.equal(await changedListing(async () => ({ state: 's1', files: [], nextCursor: null }), kept), kept);
});

test('a refused since= lists in full', async () => {
  const kept = { state: 'gone', files: new Map(), truncated: false };
  const all = names(5);
  const ask = async q => { if (q.since) throw new Error('not found'); return { state: 's9', files: all, nextCursor: null }; };
  const out = await keptListing(ask, kept, { size: 1000 }, tooLong);
  assert.equal(out.state, 's9');
  assert.equal(out.files.size, 5);
});

test('a list that stopped early is listed in full again', async () => {
  const kept = { state: 's1', files: new Map(), truncated: true };
  const s = server(names(2));
  const out = await keptListing(s.ask, kept, { size: 1000 }, tooLong);
  assert.equal(out.files.size, 2);
  assert.equal(s.asked[0].since, undefined);
});
