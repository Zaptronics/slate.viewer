import test from 'node:test';
import assert from 'node:assert/strict';
import { groupSpaces } from '../src/lib/siteSpaces.ts';

// 0.62.1: the docs space is under Help only, never in Recent or Visited.
test('the docs space stays out of Recent and Visited', () => {
  const session = {
    signedIn: true,
    docs: '/docs/',
    docsSpace: 'dave-zap/collumii',
    spaces: [
      { space: 'public', name: 'Public space', owner: '', access: 'read_write' },
      { space: 'me/notes', name: 'Notes', owner: 'me', access: 'read_write', owned: true },
    ],
  };
  const visited = [
    { space: 'dave-zap/collumii', name: 'Collumii', at: 3, web: true },
    { space: 'someone/open', name: 'Open', at: 2, web: true },
    { space: 'me/notes', name: 'Notes', at: 1, web: false },
  ];
  const groups = groupSpaces(session, visited, '', null);
  assert.deepEqual(groups.visited.map(s => s.space), ['someone/open']);
  assert.deepEqual(groups.recent.map(s => s.space), ['me/notes']);
  // A docs space the person is a member of is still theirs, but not Recent.
  const member = { ...session, spaces: [...session.spaces, { space: 'dave-zap/collumii', name: 'Collumii', owner: 'dave-zap', access: 'read_write', owned: true }] };
  const mine = groupSpaces(member, visited, '', null);
  assert.ok(mine.yours.some(s => s.space === 'dave-zap/collumii'));
  assert.deepEqual(mine.recent.map(s => s.space), ['me/notes']);
});

test('without a docs space nothing is hidden', () => {
  const session = { signedIn: false, spaces: [] };
  const groups = groupSpaces(session, [{ space: 'dave-zap/collumii', name: 'Collumii', at: 1, web: true }], '', null);
  assert.deepEqual(groups.visited.map(s => s.space), ['dave-zap/collumii']);
});
