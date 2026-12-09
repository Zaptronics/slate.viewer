import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

// One wiki-link fixture for Go (Metatrash note_facts.go), TypeScript (this) and Rust (links.rs),
// 0.86.0: the Viewer must find notes exactly as the server and the desktop app do. wiki.ts is
// bundled first, since Node can't follow its extensionless imports.
const bundled = await build({ entryPoints: ['src/lib/wiki.ts'], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'silent' });
const { resolveWikiLink, wikiNameFor } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
const fixture = JSON.parse(await readFile(new URL('./fixtures/wikilinks.json', import.meta.url), 'utf8'));

test('resolveWikiLink follows the shared fixture', () => {
  const root = '/r';
  const aliases = {};
  for (const [note, list] of Object.entries(fixture.aliases)) {
    const file = fixture.files.find(f => f.split('/').pop().replace(/\.md$/, '') === note);
    for (const alias of list) (aliases[alias.toLowerCase()] ??= []).push(file);
  }
  for (const c of fixture.resolve) {
    const got = resolveWikiLink(c.name, fixture.files, root, c.from ? `${root}/${c.from}` : null, aliases);
    assert.equal(got, c.want ? `${root}/${c.want}` : null, `[[${c.name}]] from "${c.from}"`);
  }
});

test('wikiNameFor writes the shortest name that finds the note', () => {
  const files = fixture.files;
  assert.equal(wikiNameFor('projects/Plan.md', files, '/r', null), 'Plan');
  assert.equal(wikiNameFor('archive/2025/Plan.md', files, '/r', null), 'archive/2025/Plan');
  assert.equal(wikiNameFor('archive/2025/Plan.md', files, '/r', '/r/archive/2025/x.md'), 'Plan');
  assert.equal(wikiNameFor('pics/photo.png', files, '/r', null), 'photo.png');
  assert.equal(wikiNameFor('docs/Guide.markdown', files, '/r', null), 'Guide');
});

