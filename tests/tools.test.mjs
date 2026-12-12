import test from 'node:test';
import assert from 'node:assert/strict';
import { canHide, defaultLayout, moveTool, normaliseLayout, setToolHidden, toolsOn, TOOL_IDS } from '../src/lib/toolLayout.ts';

const all = TOOL_IDS;

test('normaliseLayout keeps what is known and adds what is new', () => {
  const l = normaliseLayout({ order: ['search', 'bogus', 'files', 'search'], dock: { search: 'right', files: 'up' }, hidden: ['tags', 'nope'] });
  assert.deepEqual(l.order.slice(0, 2), ['search', 'files']);
  assert.equal(l.order.length, all.length);
  assert.equal(l.dock.search, 'right');
  assert.equal(l.dock.files, 'left');
  assert.deepEqual(l.hidden, ['tags']);
  assert.deepEqual(normaliseLayout('junk'), defaultLayout());
  // Every icon hidden: the first comes back.
  assert.ok(!normaliseLayout({ hidden: all }).hidden.includes('files'));
});

test('moveTool reorders within a bar and moves between bars', () => {
  let l = defaultLayout();
  l = moveTool(l, 'outline', 'left', 'files');
  assert.deepEqual(toolsOn(l, 'left', all).slice(0, 2), ['outline', 'files']);
  l = moveTool(l, 'search', 'right', null);
  l = moveTool(l, 'tags', 'right', null);
  assert.deepEqual(toolsOn(l, 'right', all), ['search', 'tags']);
  l = moveTool(l, 'tags', 'right', 'search');
  assert.deepEqual(toolsOn(l, 'right', all), ['tags', 'search']);
  l = moveTool(l, 'history', 'bottom', null);
  assert.deepEqual(toolsOn(l, 'bottom', all), ['history']);
  assert.ok(!toolsOn(l, 'left', all).includes('search'));
  // Moving a hidden tool shows it again.
  l = setToolHidden(l, 'links', true, all);
  assert.ok(!toolsOn(l, 'left', all).includes('links'));
  l = moveTool(l, 'links', 'bottom', null);
  assert.deepEqual(toolsOn(l, 'bottom', all), ['history', 'links']);
});

test('the last icon is never hidden', () => {
  const few = ['files', 'search'];
  let l = defaultLayout();
  l = setToolHidden(l, 'files', true, few);
  assert.ok(l.hidden.includes('files'));
  assert.equal(canHide(l, 'search', few), false);
  const same = setToolHidden(l, 'search', true, few);
  assert.equal(same, l, 'refused');
  assert.ok(canHide(l, 'files', few), 'an already hidden one can stay hidden');
  l = setToolHidden(l, 'files', false, few);
  assert.ok(!l.hidden.includes('files'));
});
