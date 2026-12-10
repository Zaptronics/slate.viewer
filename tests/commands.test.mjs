import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// The command list behind the palette and hotkeys (0.87.0). commands.ts is bundled first, since
// Node can't follow its extensionless imports.
const bundled = await build({ entryPoints: ['src/lib/commands.ts'], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'silent', define: { navigator: '{"userAgent":"Windows"}' } });
const { eventKeys, hotkeyProblem, menuCommands, normalizeKeys, rankCommands } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);

const run = () => {};
const menus = [
  { text: '&File', items: [
    { text: 'New F&ile…', keys: 'Ctrl+Alt+N', action: run },
    { separator: true },
    { text: 'Open &Recent', items: [{ text: 'a.md', icon: 'file', action: run }, { separator: true }, { text: '&Clear Recent', action: run }] },
    { text: '&Save', keys: 'Ctrl+S', enabled: false, action: run },
  ] },
  { text: '&View', items: [{ text: 'Read Only (&Checklist Mode)', checked: true, action: run }, { text: 'No action' }] },
];

test('menuCommands flattens the menus with stable ids', () => {
  const list = menuCommands(menus);
  assert.deepEqual(list.map(c => [c.id, c.title, c.group, c.keys ?? '', c.enabled]), [
    ['file/new-file', 'New File', 'File', 'Ctrl+Alt+N', true],
    ['file/open-recent/clear-recent', 'Clear Recent', 'File › Open Recent', '', true],
    ['file/save', 'Save', 'File', 'Ctrl+S', false],
    ['view/read-only-checklist-mode', 'Read Only (Checklist Mode) (on)', 'View', '', true],
  ]);
});

test('rankCommands: enabled only, best match first, recent first with no query', () => {
  const list = menuCommands(menus);
  assert.deepEqual(rankCommands(list, 'nf').map(c => c.id), ['file/new-file']);
  assert.deepEqual(rankCommands(list, 'save').map(c => c.id), []);
  assert.deepEqual(rankCommands(list, 'recent').map(c => c.id), ['file/open-recent/clear-recent']);
  assert.equal(rankCommands(list, '', ['view/read-only-checklist-mode'])[0].id, 'view/read-only-checklist-mode');
});

test('keys', () => {
  assert.equal(eventKeys({ key: 'D', code: 'KeyD', ctrlKey: true, altKey: true, shiftKey: false, metaKey: false }), 'Ctrl+Alt+D');
  assert.equal(eventKeys({ key: 'Control', code: 'ControlLeft', ctrlKey: true, altKey: false, shiftKey: false, metaKey: false }), null);
  assert.equal(eventKeys({ key: '[', code: 'BracketLeft', ctrlKey: false, altKey: false, shiftKey: true, metaKey: true }), 'Ctrl+Shift+[');
  assert.equal(normalizeKeys('shift+ctrl+k'), 'Ctrl+Shift+K');
  assert.equal(normalizeKeys('hyper+k'), null);
  assert.equal(hotkeyProblem('Ctrl+Alt+D', true), '');
  assert.match(hotkeyProblem('K', false), /Ctrl or Alt/);
  assert.match(hotkeyProblem('Ctrl+T', true), /browser keeps/);
  assert.equal(hotkeyProblem('Ctrl+T', false), '');
  assert.equal(hotkeyProblem('F6', true), '');
});
