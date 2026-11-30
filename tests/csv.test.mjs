import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, detectDelimiter, columnLetter, cellNumber, isNumberColumn, numberStats, toTsv, toCsv } from '../src/lib/csv.ts';
import { isHiddenFile, isGridName } from '../src/lib/types.ts';

// 0.60.0: a selection's numbers, and copying it for Excel.
test('numbers in a selection', () => {
  assert.deepEqual(numberStats(['1', '2', 'x', '', '$3', '4%']), { count: 4, sum: 10, min: 1, max: 4, average: 2.5 });
  assert.equal(numberStats(['a', '']), null);
});

test('the grid writes CSV back, quoting only what needs it, and reads it again the same', () => {
  const rows = [['name', 'note'], ['Smith, J', 'said "hi"\nthen left'], ['Lee', 'ok']];
  const text = toCsv(rows);
  assert.equal(text, 'name,note\n"Smith, J","said ""hi""\nthen left"\nLee,ok\n');
  assert.deepEqual(parseCsv(text).rows, rows);
  assert.equal(toCsv([['a;b', 'c']], ';'), '"a;b";c\n');
});

test('tab-separated copy quotes what Excel needs', () => {
  assert.equal(toTsv([['Name', 'Note'], ['Lee', 'said "hi"'], ['Kim', 'two\nlines']]), 'Name\tNote\r\nLee\t"said ""hi"""\r\nKim\t"two\nlines"\r\n');
});

// 0.58.0: CSV and TSV files show as a grid.
test('quoted fields keep delimiters, quotes and line breaks', () => {
  const t = parseCsv('name,note\r\n"Smith, J","said ""hi""\nthen left"\r\nLee,ok\r\n');
  assert.deepEqual(t.rows, [['name', 'note'], ['Smith, J', 'said "hi"\nthen left'], ['Lee', 'ok']]);
  assert.equal(t.columns, 2);
  assert.equal(t.truncated, false);
});

test('a byte order mark and a missing last line break', () => {
  assert.deepEqual(parseCsv('﻿a,b\n1,2').rows, [['a', 'b'], ['1', '2']]);
});

test('ragged rows count the widest', () => {
  const t = parseCsv('a\n1,2,3\n');
  assert.equal(t.columns, 3);
});

test('delimiters are detected', () => {
  assert.equal(detectDelimiter('a;b;c\n1;2;3\n'), ';');
  assert.equal(detectDelimiter('a\tb\n1\t2\n'), '\t');
  assert.equal(detectDelimiter('a,b\n"1;2",3\n'), ',');
  assert.equal(detectDelimiter('a,b\n1,2\n', 'x.tsv'), '\t');
});

test('maxRows stops reading and says so', () => {
  const t = parseCsv('a\n1\n2\n3\n', { maxRows: 2 });
  assert.deepEqual(t.rows, [['a'], ['1']]);
  assert.equal(t.truncated, true);
});

test('column letters', () => {
  assert.deepEqual([0, 25, 26, 51, 52, 701, 702].map(columnLetter), ['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA']);
});

test('numbers in cells', () => {
  assert.equal(cellNumber('1,234.5'), 1234.5);
  assert.equal(cellNumber('$12'), 12);
  assert.equal(cellNumber('40%'), 40);
  assert.ok(Number.isNaN(cellNumber('12 apples')));
  assert.ok(Number.isNaN(cellNumber('')));
  assert.equal(isNumberColumn(['1', '2', '', '3.5']), true);
  assert.equal(isNumberColumn(['1', 'two']), false);
});

test('data files list like notes; dot names and AGENTS.md stay hidden', () => {
  for (const f of ['a.csv', 'b/c.json', 'd.yaml', 'e.TSV', 'f.txt']) assert.equal(isHiddenFile(f), false, f);
  for (const f of ['.metatrash.json', 'x/AGENTS.md', 'p.png', 'q.exe']) assert.equal(isHiddenFile(f), true, f);
  assert.equal(isGridName('x/y.TSV'), true);
  assert.equal(isGridName('y.json'), false);
});
