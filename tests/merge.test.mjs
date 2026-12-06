// Three-way merge for drafts (Viewer 0.69.0, autosave step 2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { merge3 } from '../src/lib/merge.ts';

const base = 'a\nb\nc\nd\ne\nf\n';

test('changes on different lines merge', () => {
  const r = merge3(base, 'a\nB\nc\nd\ne\nf\n', 'a\nb\nc\nd\nE\nf\n');
  assert.deepEqual(r, { text: 'a\nB\nc\nd\nE\nf\n', clashes: 0, clashLines: [] });
});

test('additions at both ends and deletions merge', () => {
  const r = merge3(base, 'top\na\nb\nc\nd\ne\nf\n', 'a\nb\nd\ne\nf\nend\n');
  assert.equal(r.text, 'top\na\nb\nd\ne\nf\nend\n');
  assert.equal(r.clashes, 0);
});

test('the same change on both sides is taken once', () => {
  const r = merge3(base, 'a\nX\nc\nd\ne\nf\n', 'a\nX\nc\nd\ne\nf\n');
  assert.equal(r.text, 'a\nX\nc\nd\ne\nf\n');
  assert.equal(r.clashes, 0);
});

test('one line changed differently clashes and keeps mine', () => {
  const r = merge3(base, 'a\nb\nMINE\nd\ne\nf\n', 'a\nb\nTHEIRS\nd\ne\nf\n');
  assert.equal(r.text, 'a\nb\nMINE\nd\ne\nf\n');
  assert.deepEqual(r.clashLines, [3]);
});

test('touching changes clash', () => {
  const r = merge3(base, 'a\nB\nc\nd\ne\nf\n', 'a\nb\nC\nd\ne\nf\n');
  assert.equal(r.clashes, 1);
});

test('insertions at the same place clash unless equal', () => {
  assert.equal(merge3(base, 'a\nnew1\nb\nc\nd\ne\nf\n', 'a\nnew2\nb\nc\nd\ne\nf\n').clashes, 1);
  assert.equal(merge3(base, 'a\nnew\nb\nc\nd\ne\nf\n', 'a\nnew\nb\nc\nd\ne\nf\n').clashes, 0);
});

test('nothing changed on one side gives the other', () => {
  assert.equal(merge3(base, base, 'z\n').text, 'z\n');
  assert.equal(merge3(base, 'y\n', base).text, 'y\n');
});

test('CRLF lines and a last line without an ending', () => {
  const r = merge3('a\r\nb\r\nc', 'A\r\nb\r\nc', 'a\r\nb\r\nC');
  assert.deepEqual(r, { text: 'A\r\nb\r\nC', clashes: 0, clashLines: [] });
});
