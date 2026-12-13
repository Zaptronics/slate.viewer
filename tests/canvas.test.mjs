import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

// Canvas boards (0.98.0, Obsidian release H): reading and writing JSON Canvas as Obsidian does,
// keeping what we don't know, and the board's sums (moves, groups, lines, colours).
async function load(entry) {
  const bundled = await build({ entryPoints: [entry], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'silent' });
  return import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
}
const c = await load('src/lib/canvas.ts');
const text = await readFile(new URL('./fixtures/board.canvas', import.meta.url), 'utf8');

test('reads an Obsidian board and writes it back the same way', () => {
  const doc = c.parseCanvas(text);
  assert.equal(doc.nodes.length, 5);
  assert.deepEqual(doc.edges.map(e => e.id), ['e1', 'e2'], 'a line without both ends is dropped');
  assert.deepEqual(doc.nodes.find(n => n.id === 'c3').pluginThing, { keep: true }, 'unknown keys kept');
  assert.deepEqual(doc.extra, { metadata: { version: '1.0-1.0' } });
  const out = c.stringifyCanvas(doc);
  assert.ok(out.startsWith('{\n\t"nodes":[\n\t\t{"id":"8132d4d894c80022","type":"group"'), 'tabs, one card per row');
  assert.ok(out.includes('\n\t"metadata":{"version":"1.0-1.0"}\n}'));
  assert.deepEqual(c.parseCanvas(out), doc, 'round trip');
  // Without the dropped line, the text is what Obsidian wrote.
  assert.equal(out, text.replace(',\n\t\t{"id":"bad","fromNode":"a1"}', '').trimEnd());
});

test('empty, broken and odd boards', () => {
  assert.deepEqual(c.parseCanvas(''), { nodes: [], edges: [], extra: {} });
  assert.equal(c.stringifyCanvas({ nodes: [], edges: [], extra: {} }), '{\n\t"nodes":[],\n\t"edges":[]\n}');
  assert.throws(() => c.parseCanvas('{nope'), c.CanvasError);
  assert.throws(() => c.parseCanvas('[1,2]'), c.CanvasError);
  const odd = c.parseCanvas('{"nodes":[{"id":"x","type":"text","x":"5"},{"id":"x","type":"text"},{"type":"text","x":1,"y":2,"width":3,"height":4}]}');
  assert.equal(odd.nodes.length, 2, 'a repeated id is dropped');
  assert.equal(odd.nodes[0].x, 0, 'a position that is not a number becomes 0');
  assert.match(odd.nodes[1].id, /^[0-9a-f]{16}$/, 'a card without an id gets one');
});

test('moving a group takes its cards; moves and sizes snap to 20', () => {
  const doc = c.parseCanvas(text);
  const moved = c.moveNodes(doc, ['8132d4d894c80022'], 33, 47);
  const at = (d, id) => c.nodeById(d, id);
  assert.deepEqual([at(moved, 'a1').x, at(moved, 'a1').y], [20, 20]);
  assert.equal(at(moved, 'd4').x, 800, 'a card outside the group stays');
  assert.equal(at(doc, 'a1').x, -20, 'the old board is untouched (undo)');
  const sized = c.resizeNode(doc, 'a1', 3, 333);
  assert.deepEqual([at(sized, 'a1').width, at(sized, 'a1').height], [20, 340]);
});

test('adding, connecting, colouring and removing', () => {
  let doc = c.parseCanvas(text);
  const added = c.addNode(doc, { type: 'text', text: 'New', x: 0, y: 400, width: 250, height: 60 });
  doc = added.doc;
  const joined = c.connect(doc, 'a1', added.id);
  assert.ok(joined.id);
  assert.equal(c.connect(doc, 'a1', 'a1').id, null, 'no line from a card to itself');
  doc = c.updateNode(joined.doc, added.id, { color: '4' });
  assert.equal(c.colourOf(c.nodeById(doc, added.id).color), '#3fa34d');
  doc = c.updateNode(doc, added.id, { color: undefined });
  assert.ok(!('color' in c.nodeById(doc, added.id)), 'no colour: the key goes');
  assert.equal(c.colourOf('url(javascript:x)'), null, 'only colours, nothing else, reach CSS');
  doc = c.removeItems(doc, ['a1']);
  assert.ok(!doc.edges.some(e => e.fromNode === 'a1' || e.toNode === 'a1'), "a removed card's lines go too");
});

test('lines leave the facing sides; bounds, draw order and note sections', () => {
  const doc = c.parseCanvas(text);
  const p = c.edgePath(doc, doc.edges[1]);
  assert.ok(p.d.startsWith('M600,80'), `b2 right side to d4 left side: ${p.d}`);
  assert.deepEqual(c.boardBounds(doc), { x: -60, y: -60, width: 1060, height: 400 });
  assert.equal(c.drawOrder(doc)[0].type, 'group');
  const note = '# Budget\n\nIntro\n\n## Costs\n\nRent\n\n### Detail\n\nMore\n\n## Income\n\nSales';
  assert.equal(c.noteSection(note, '#Costs'), '## Costs\n\nRent\n\n### Detail\n\nMore\n');
  assert.equal(c.noteSection(note, '#Nope'), note);
  assert.deepEqual(['a.md', 'b.PNG', 'c.pdf', 'd.canvas', 'e.zip'].map(c.fileKind), ['note', 'picture', 'pdf', 'canvas', 'other']);
});
