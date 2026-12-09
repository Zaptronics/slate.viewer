import test from 'node:test';
import assert from 'node:assert/strict';
import { plainInline, previewLines } from '../src/lib/hover.ts';

// Page preview (0.86.0): the card shows a note's first lines as text, without front matter.
test('previewLines', () => {
  const note = '---\ntags: [a]\n---\n# Garden\n\nPlant **tomatoes** in [[Spring|spring]].\n- [ ] Buy seeds\n\n## Later\nWater %%secret%% them.\n';
  assert.deepEqual(previewLines(note), [
    { kind: 'heading', level: 1, text: 'Garden' },
    { kind: 'gap', text: '' },
    { kind: 'text', text: 'Plant tomatoes in spring.' },
    { kind: 'item', text: 'Buy seeds' },
    { kind: 'gap', text: '' },
    { kind: 'heading', level: 2, text: 'Later' },
    { kind: 'text', text: 'Water  them.' },
  ]);
  assert.deepEqual(previewLines(note, '#Later')[0], { kind: 'heading', level: 2, text: 'Later' });
  assert.deepEqual(previewLines('a\nb ^blk\nc\n', '#^blk')[0], { kind: 'text', text: 'b' });
  assert.equal(previewLines('').length, 0);
  assert.equal(previewLines(Array.from({ length: 40 }, (_, i) => `line ${i}`).join('\n')).length, 14);
});

test('plainInline keeps text, drops markup', () => {
  assert.equal(plainInline('See [the plan](plan.md), ![pic](a.png) and [[Note#Part]] or ==this== `code`'), 'See the plan, pic and Note › Part or this code');
  assert.equal(plainInline('<script>alert(1)</script>'), '<script>alert(1)</script>');
});
