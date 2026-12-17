import test from 'node:test';
import assert from 'node:assert/strict';
import { toPandocMarkdown, exportName } from '../src/lib/pandoc.ts';
import { readTheme, themeVariables, themeStyleSheet, fontStack, isPlainTheme } from '../src/lib/theme.ts';
import { shiftIntoView } from '../src/lib/keepInView.ts';

// Export (0.99.0): Obsidian Markdown made plain for Pandoc.
test('toPandocMarkdown', () => {
  const note = [
    '---', 'tags: [a]', 'secret: yes', '---',
    '# Plan %%hidden%%',
    'See [[Other note]], [[Other note|the other]] and [[Other#Costs]]. ^block-1',
    '![[pic one.png|300]] and ![[Board.canvas]]',
    '> [!warning] Mind the gap',
    '> Careful.',
    '> [!tip]',
    '%% a comment',
    'over lines %%after',
    '```js',
    'const x = "[[not a link]]"; // %% kept %%',
    '```',
    '==marked==',
  ].join('\n');
  const out = toPandocMarkdown(note, { resolve: name => (name === 'pic one.png' ? '../Pictures/pic one.png' : null) });
  assert.equal(out, [
    '# Plan ',
    'See Other note, the other and Other › Costs.',
    '![pic one.png](../Pictures/pic%20one.png){width=300px} and *Board.canvas*',
    '> **Mind the gap**\n>',
    '> Careful.',
    '> **Tip**\n>',
    'after',
    '```js',
    'const x = "[[not a link]]"; // %% kept %%',
    '```',
    '==marked==',
  ].join('\n'));
  assert.equal(toPandocMarkdown('![[gone.png]]'), '![gone.png](gone.png)');
  assert.equal(exportName('Plan.md', 'docx'), 'Plan.docx');
  assert.equal(exportName('Plan.markdown', 'pdf'), 'Plan.pdf');
});

// Your own theme (0.99.0): only checked values reach the style sheet.
test('readTheme and themeStyleSheet', () => {
  assert.equal(readTheme(null), null);
  assert.equal(readTheme([1]), null);
  const t = readTheme({ base: 'dark', accent: '#AA00ff', background: 'red', text: '#123456; } body { x', bodyFont: 'serif', headingFont: 'custom:Fira Sans', codeFont: 'custom:x";}', textSize: 40, readingWidth: 100, extra: 1 });
  assert.deepEqual(t, { base: 'dark', accent: '#aa00ff', bodyFont: 'serif', headingFont: 'custom:Fira Sans', textSize: 22, readingWidth: 560 });
  assert.equal(readTheme({ base: 'neon' }).base, 'light');
  const css = themeStyleSheet(t);
  assert.match(css, /^html\[data-custom-theme\]\[data-theme\] \{/);
  assert.match(css, /--side-accent: #aa00ff;/);
  assert.match(css, /--accent-strong: #aa00ff;/);
  assert.match(css, /--font-heading: "Fira Sans", Inter/);
  assert.match(css, /--text-size: 22px;/);
  assert.match(css, /--reading-width: 560px;/);
  assert.doesNotMatch(css, /red|\} body|x";/);
  assert.equal(fontStack('custom:Bad;Name'), '');
  assert.ok(isPlainTheme({ base: 'paper' }));
  assert.ok(!isPlainTheme({ base: 'paper', textSize: 18 }));
  const plain = themeVariables({ base: 'light', text: '#101010' });
  assert.equal(plain.slate['--text'], '#101010');
  assert.equal(plain.app['--side-fg'], '#101010');
  assert.equal(plain.app['--side-accent'], undefined);
});

// Menus stay inside the window (0.99.0).
test('shiftIntoView', () => {
  assert.equal(shiftIntoView(100, 300, 400), 0);
  assert.equal(shiftIntoView(-150, 150, 400), 158);
  assert.equal(shiftIntoView(300, 500, 400), -108);
  assert.equal(shiftIntoView(-50, 450, 400), 58);
});

test('line and paragraph spacing (0.99.1)', () => {
  const t = readTheme({ base: 'light', lineHeight: 1.94, paragraphSpacing: 9, textSize: 'x' });
  assert.equal(t.lineHeight, 1.94);
  assert.equal(t.paragraphSpacing, 3);
  assert.equal(t.textSize, undefined);
  const css = themeStyleSheet(t);
  assert.match(css, /--line-height: 1\.94/);
  assert.match(css, /--paragraph-spacing: 3/);
  assert.equal(readTheme({ lineHeight: 0.5 }).lineHeight, 1.2);
});
