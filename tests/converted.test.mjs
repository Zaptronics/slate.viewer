import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

// Converted pages (0.91.0, Obsidian release E): the front matter a new page starts with and what a
// page says of its original, from the fixture shared with Metatrash
// (internal/service/testdata/converted-pages.json).
async function load(entry) {
  const bundled = await build({ entryPoints: [entry], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'silent' });
  return import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
}
const c = await load('src/lib/converted.ts');
const fixture = JSON.parse(await readFile(new URL('./fixtures/converted-pages.json', import.meta.url), 'utf8'));

test('fixture: front matter of a new page', async () => {
  for (const f of fixture.frontMatter) assert.equal(await c.convertedFrontMatter(f.original, f.converter, f.date, f.body), f.want);
});

test('fixture: what a page says of its original', () => {
  for (const r of fixture.read) {
    const got = c.readConvertedPage(r.page, r.text);
    if (r.original === null) assert.equal(got, null, r.text);
    else assert.deepEqual(got, { original: r.original, hash: r.hash, body: r.body }, r.text);
  }
});

test('edited pages, the page of an original, PDF page anchors', async () => {
  const body = '# R\n';
  const text = (await c.convertedFrontMatter('.mt.assets/r.pdf', 'x', '2026-12-11', body)) + body;
  assert.equal(await c.pageEdited(c.readConvertedPage('r.md', text)), false);
  assert.equal(await c.pageEdited(c.readConvertedPage('r.md', text + 'more\n')), true);
  assert.equal(await c.pageEdited(c.readConvertedPage('r.md', '> [Open original PDF](assets/r.pdf)\n\n# R\n')), true);
  const has = p => ['docs/Report.md', 'Top.md'].includes(p);
  assert.equal(c.pageForOriginal('docs/.mt.assets/Report.pdf', has), 'docs/Report.md');
  assert.equal(c.pageForOriginal('assets/Top.docx', has), 'Top.md');
  assert.equal(c.pageForOriginal('docs/Report.pdf', has), null);
  assert.equal(c.pageForOriginal('docs/.mt.assets/Other.pdf', has), null);
  assert.equal(c.pdfPageOf('page=3'), 3);
  assert.equal(c.pdfPageOf('#page=12&zoom=50'), 12);
  assert.equal(c.pdfPageOf('Heading'), 0);
  assert.equal(c.convertedToday(new Date('2026-12-11T23:30:00Z')), '2026-12-11');
});

test('links to a PDF page', () => {
  assert.equal(c.relativeLink('docs/a', 'docs/b/r.pdf'), '../b/r.pdf');
  assert.equal(c.relativeLink('', 'r.pdf'), 'r.pdf');
  assert.equal(c.relativeLink('docs', 'docs/.mt.assets/Q3 plan.pdf'), '.mt.assets/Q3 plan.pdf');
  assert.equal(c.pdfPageLink('docs', 'docs/.mt.assets/Q3 plan.pdf', 4), '[Q3 plan, page 4](.mt.assets/Q3%20plan.pdf#page=4)');
  assert.equal(c.pdfPageLink('x', 'r.pdf', 1), '[r, page 1](../r.pdf#page=1)');
});
