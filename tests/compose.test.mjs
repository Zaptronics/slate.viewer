import test from 'node:test';
import assert from 'node:assert/strict';
import { bodyOf, extractedText, mergedText, retargetLinks, suggestedNoteName } from '../src/lib/compose.ts';

test('extract: text and a name', () => {
  assert.equal(extractedText('\n## Parts\n\n- pump\n  \n'), '## Parts\n\n- pump\n');
  assert.equal(suggestedNoteName('## Parts list: *new*\nmore'), 'Parts list new');
  assert.equal(suggestedNoteName('- [ ] Ring the plumber about the pump in the shed before it floods everything again'), 'Ring the plumber about the pump in the shed before it');
  assert.equal(suggestedNoteName('   '), '');
  assert.equal(suggestedNoteName('The pump in the shed.'), 'The pump in the shed');
});

test('merge: body after the target, front matter left behind', () => {
  assert.equal(bodyOf('---\na: 1\n---\n# T\n'), '# T\n');
  assert.equal(mergedText('# Target\n\nOne.\n', '---\nstatus: open\n---\n# Source\n\nTwo.\n'), '# Target\n\nOne.\n\n# Source\n\nTwo.\n');
  assert.equal(mergedText('', 'Only.'), 'Only.\n');
  assert.equal(mergedText('# T\n', '---\na: 1\n---\n'), '# T\n');
});

test('merge: links follow', () => {
  const text = 'See [[Fix pump]], [[jobs/fix pump|the pump]], ![[Fix pump#Parts]], [[Fix pumps]] and [x](Fix%20pump.md#parts) and [y](../Jobs/Fix pump.md).';
  assert.equal(retargetLinks(text, 'Jobs/Fix pump.md', 'Jobs/Pump work.md'),
    'See [[Pump work]], [[Jobs/Pump work|the pump]], ![[Pump work#Parts]], [[Fix pumps]] and [x](Pump%20work.md#parts) and [y](../Jobs/Pump work.md).');
});
