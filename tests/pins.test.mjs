import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNT_PINS_LIMIT, addPinsAt, readAccountPins, withPlacePins, dropPinned, isPinned, movePin, movePinned, pinDetail, pinKey, pinLabel, togglePin } from '../src/lib/pins.ts';

test('pins: one of each, toggled', () => {
  let pins = [];
  pins = togglePin(pins, { kind: 'file', path: 'Jobs/Fix pump.md' });
  pins = togglePin(pins, { kind: 'folder', path: 'Jobs' });
  pins = togglePin(pins, { kind: 'heading', path: 'Jobs/Fix pump.md', heading: 'Parts' });
  pins = togglePin(pins, { kind: 'search', query: 'boiler' });
  assert.equal(pins.length, 4);
  assert.ok(isPinned(pins, { kind: 'file', path: 'jobs/fix pump.md' }), 'case-blind');
  assert.ok(isPinned(pins, { kind: 'search', query: ' Boiler ' }));
  pins = togglePin(pins, { kind: 'folder', path: 'Jobs/' });
  assert.equal(pins.length, 3, 'unpinned');
  assert.notEqual(pinKey({ kind: 'file', path: 'Jobs' }), pinKey({ kind: 'folder', path: 'Jobs' }));
});

test('pins: labels and details', () => {
  assert.equal(pinLabel({ kind: 'file', path: 'Jobs/Fix pump.md' }), 'Fix pump');
  assert.equal(pinDetail({ kind: 'file', path: 'Jobs/Fix pump.md' }), 'Jobs');
  assert.equal(pinLabel({ kind: 'folder', path: '' }), 'Top of the folder');
  assert.equal(pinLabel({ kind: 'heading', path: 'a.md', heading: 'Plan' }), 'Plan');
  assert.equal(pinDetail({ kind: 'heading', path: 'Notes/a.md', heading: 'Plan' }), 'Notes/a');
  assert.equal(pinDetail({ kind: 'search', query: 'x' }), 'Search');
});

test('pins: reorder, follow a move, drop on delete', () => {
  const a = { kind: 'file', path: 'A.md' }, b = { kind: 'folder', path: 'Jobs' }, c = { kind: 'file', path: 'Jobs/x.md' }, d = { kind: 'search', query: 'q' };
  assert.deepEqual(movePin([a, b, c, d], 0, 4), [b, c, d, a]);
  assert.deepEqual(movePin([a, b, c, d], 3, 0), [d, a, b, c]);
  assert.deepEqual(movePin([a, b, c, d], 0, 2), [b, a, c, d]);
  const moved = movePinned([a, b, c, d], 'Jobs', 'Work/Jobs');
  assert.deepEqual(moved.map(p => p.path), ['A.md', 'Work/Jobs', 'Work/Jobs/x.md', undefined]);
  assert.deepEqual(dropPinned([a, b, c, d], 'jobs').map(p => p.kind), ['file', 'search']);
});

test('pins: dragged from Files land where dropped, once each (0.96.1)', () => {
  const a = { kind: 'file', path: 'A.md' }, b = { kind: 'file', path: 'B.md' }, c = { kind: 'folder', path: 'Jobs' };
  let pins = [a, b];
  pins = addPinsAt(pins, [c, { kind: 'file', path: 'a.md' }], 1);
  assert.deepEqual(pins.map(p => p.path), ['A.md', 'Jobs', 'B.md'], 'inserted at 1; A already pinned stays put');
  assert.equal(addPinsAt(pins, [b], 0), pins, 'nothing new: unchanged');
  const full = Array.from({ length: 200 }, (_, i) => ({ kind: 'file', path: `n${i}.md` }));
  assert.equal(addPinsAt(full, [c], 0).length, 200, 'never pushes an older pin out');
  assert.equal(addPinsAt(full, [c], 0)[0].path, 'n0.md');
});

test('pins: an exact search is its own pin (0.97.1)', () => {
  let pins = togglePin([], { kind: 'search', query: 'boiler' });
  pins = togglePin(pins, { kind: 'search', query: 'boiler', exact: true });
  assert.equal(pins.length, 2);
  assert.ok(isPinned(pins, { kind: 'search', query: 'Boiler', exact: true }));
  assert.equal(pinDetail(pins[1]), 'Exact search');
  assert.equal(pinDetail(pins[0]), 'Search');
});

test('pins: kept with the account, trimmed to fit (0.97.1)', () => {
  const a = { kind: 'file', path: 'A.md' };
  let all = withPlacePins({}, 'spaces/x/one', [a], 1);
  all = withPlacePins(all, 'spaces/x/two', [{ kind: 'search', query: 'pump', exact: true }], 2);
  const back = readAccountPins(JSON.parse(JSON.stringify(all)));
  assert.deepEqual(back['spaces/x/one'].pins, [a]);
  assert.equal(back['spaces/x/two'].pins[0].exact, true);
  assert.deepEqual(Object.keys(withPlacePins(all, 'spaces/x/one', [], 3)), ['spaces/x/two'], 'empty list taken out');
  const long = Array.from({ length: 200 }, (_, i) => ({ kind: 'file', path: `Some folder/with a rather long name indeed/and another level/note number ${i}.md` }));
  const fitted = withPlacePins(all, 'spaces/x/three', long, 4);
  assert.ok(new TextEncoder().encode(JSON.stringify(fitted)).length <= ACCOUNT_PINS_LIMIT);
  assert.ok(!fitted['spaces/x/one'] && !fitted['spaces/x/two'], 'older places go first');
  assert.ok(fitted['spaces/x/three'].pins.length > 100 && fitted['spaces/x/three'].pins.length < 200);
  assert.equal(fitted['spaces/x/three'].pins[0].path, long[0].path, 'keeps the first pins');
  assert.deepEqual(readAccountPins(null), {});
  assert.deepEqual(readAccountPins({ p: { at: 1, pins: [{ kind: 'nope' }] } }).p.pins, []);
});
