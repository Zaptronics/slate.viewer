import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

// The graph (0.98.0, Obsidian release H): filters, the graph around a note, and the layout. The
// shared fixture (Metatrash internal/service/testdata/graph.json) gives the server's answer shape.
async function load(entry) {
  const bundled = await build({ entryPoints: [entry], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'silent' });
  return import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
}
const g = await load('src/lib/graph.ts');
const fixture = JSON.parse(await readFile(new URL('./fixtures/graph.json', import.meta.url), 'utf8'));

// The fixture's first case as the server answers it.
function answer() {
  const c = fixture.cases[0];
  const edges = c.edges.map(s => { const [ft, n] = s.split('='); const [from, to] = ft.split('>'); return { from, to, links: Number(n) }; });
  const nodes = c.nodes.map(id => ({ id, links: 0, ...(id.startsWith('?') ? { missing: true, name: id.slice(1) } : { path: id, note: id.endsWith('.md') }) }));
  nodes.find(n => n.id === 'Budget.md').tags = ['money'];
  return { nodes, edges };
}

test('filters hide attachments, missing notes and orphans unless asked', () => {
  const all = answer();
  const plain = g.filterGraph(all, {});
  assert.deepEqual(plain.nodes.map(n => n.id), ['Budget.md', 'Plan.md', 'people/Ann Smith.md', 'projects/Garden.md']);
  const everything = g.filterGraph(all, { attachments: true, missing: true, orphans: true });
  assert.equal(everything.nodes.length, all.nodes.length);
  assert.equal(everything.nodes.find(n => n.id === 'people/Ann Smith.md').links, 2 + 2 + 1 + 1 + 1);
  const tagged = g.filterGraph(all, { tag: '#money', orphans: true });
  assert.deepEqual(tagged.nodes.map(n => n.id), ['Budget.md']);
  const found = g.filterGraph(all, { query: 'ann', attachments: true, orphans: true });
  assert.deepEqual(found.nodes.map(n => n.id), ['people/Ann Smith.md', 'pics/ann.png']);
});

test('the local graph keeps the notes within depth links', () => {
  const all = answer();
  assert.deepEqual(g.localGraph(all, 'Budget.md', 1).nodes.map(n => n.id), ['Budget.md', 'people/Ann Smith.md']);
  const two = g.localGraph(all, 'Budget.md', 2).nodes.map(n => n.id);
  assert.ok(two.includes('Plan.md') && two.includes('?missing note') && !two.includes('projects/Garden.md'));
  assert.deepEqual(g.localGraph(all, 'nothing.md', 1).nodes, []);
});

test('labels drop .md and use the missing name', () => {
  assert.equal(g.nodeLabel({ id: 'a/B c.md', path: 'a/B c.md', note: true, links: 0 }), 'B c');
  assert.equal(g.nodeLabel({ id: 'p/x.png', path: 'p/x.png', links: 0 }), 'x.png');
  assert.equal(g.nodeLabel({ id: '?todo', name: 'ToDo', missing: true, links: 0 }), 'ToDo');
});

test('the layout settles, linked dots end nearer than unlinked ones, and places survive a new graph', () => {
  const all = g.filterGraph(answer(), { attachments: true, missing: true, orphans: true });
  const layout = new g.GraphLayout(60);
  layout.set(all);
  layout.settle(2000);
  assert.equal(layout.step(), false);
  const at = id => layout.points.get(id);
  const dist = (a, b) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y);
  for (const p of layout.points.values()) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  assert.ok(dist('Budget.md', 'people/Ann Smith.md') < dist('Budget.md', 'projects/Garden.md'));
  const before = { ...at('Budget.md') };
  layout.set(g.filterGraph(answer(), { attachments: true }));
  assert.equal(at('Budget.md').x, before.x);
});

test('a big graph lays out quickly', () => {
  const nodes = [], edges = [];
  for (let i = 0; i < 3000; i++) nodes.push({ id: `n${i}.md`, path: `n${i}.md`, note: true, links: 0 });
  for (let i = 1; i < 3000; i++) edges.push({ from: `n${i}.md`, to: `n${Math.floor(i / 3)}.md`, links: 1 });
  const layout = new g.GraphLayout(60);
  layout.set({ nodes, edges });
  const t = Date.now();
  for (let i = 0; i < 20; i++) layout.step();
  assert.ok(Date.now() - t < 3000, `20 steps took ${Date.now() - t} ms`);
});
