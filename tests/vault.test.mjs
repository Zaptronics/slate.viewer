import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { deflateRawSync, inflateRawSync, crc32 } from 'node:zlib';
import { build } from 'esbuild';

// Importing an Obsidian vault (0.88.0): the zip splitter (vaultZip.ts) against the shared fixture
// (Metatrash internal/service/testdata/obsidian-vault.json), and parts that unpack to the same files.
async function load(entry) {
  const bundled = await build({ entryPoints: [entry], bundle: true, format: 'esm', write: false, platform: 'neutral', logLevel: 'silent' });
  return import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
}
const zipLib = await load('src/lib/vaultZip.ts');
const reportLib = await load('src/lib/vaultReport.ts');
const fixture = JSON.parse(await readFile(new URL('./fixtures/obsidian-vault.json', import.meta.url), 'utf8'));

/** A zip as Windows or macOS makes one: deflated, sizes after the data (flag bit 3), names as given. */
function makeZip(files, { descriptor = true, utf8Flag = false } = {}) {
  const parts = [], central = [];
  let offset = 0;
  for (const [name, content] of files) {
    const nameBytes = Buffer.from(name, 'utf8');
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const packed = deflateRawSync(data);
    const crc = crc32(data);
    const flags = (descriptor ? 8 : 0) | (utf8Flag ? 0x800 : 0);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(flags, 6); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(descriptor ? 0 : crc, 14); local.writeUInt32LE(descriptor ? 0 : packed.length, 18); local.writeUInt32LE(descriptor ? 0 : data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26); local.writeUInt16LE(4, 28);
    const extra = Buffer.from([0xfe, 0xca, 0, 0]);
    const desc = Buffer.alloc(descriptor ? 16 : 0);
    if (descriptor) { desc.writeUInt32LE(0x08074b50, 0); desc.writeUInt32LE(crc, 4); desc.writeUInt32LE(packed.length, 8); desc.writeUInt32LE(data.length, 12); }
    parts.push(local, nameBytes, extra, packed, desc);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(flags, 8); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(packed.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nameBytes.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, nameBytes);
    offset += 30 + nameBytes.length + extra.length + packed.length + desc.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return new Blob([...parts, dir, end]);
}

/** Every file of a zip, unpacked, checked against its CRC. */
async function unzip(blob) {
  const entries = await zipLib.readZipDirectory(blob);
  const out = {};
  const buf = Buffer.from(await blob.arrayBuffer());
  for (const e of entries) {
    const start = e.offset + 30 + buf.readUInt16LE(e.offset + 26) + buf.readUInt16LE(e.offset + 28);
    const packed = buf.subarray(start, start + e.packed);
    const data = e.method === 8 ? inflateRawSync(packed) : packed;
    assert.equal(crc32(data), e.crc, `crc of ${e.name}`);
    assert.equal(data.length, e.size, `size of ${e.name}`);
    out[e.name] = data.toString('utf8');
  }
  return out;
}

test('skip rules follow the shared fixture', () => {
  for (const c of fixture.skip) assert.equal(zipLib.vaultSkip(c.path), c.skip, c.path);
});

test('entry names are cleaned as the server cleans them', () => {
  const cases = { 'a/b.md': 'a/b.md', './a/b.md': 'a/b.md', 'a\\b.md': 'a/b.md', '/etc/passwd': '', '../x.md': '', 'a/../../x.md': '', 'C:/x.md': '', 'Cafe\u0301.md': 'Caf\u00e9.md', 'a//b.md': '' };
  for (const [raw, want] of Object.entries(cases)) assert.equal(zipLib.entryName(raw), want, raw);
});

test('a vault in one top folder keeps it; loose files go in a folder named after the zip', async () => {
  const wrapped = await zipLib.readZipDirectory(makeZip([['Vault/a.md', 'a'], ['Vault/.obsidian/app.json', '{}'], ['__MACOSX/._x', 'x']]));
  assert.equal(zipLib.vaultPrefix(wrapped, 'Vault.zip'), '');
  const loose = await zipLib.readZipDirectory(makeZip([['a.md', 'a'], ['Projects/b.md', 'b']]));
  assert.equal(zipLib.vaultPrefix(loose, 'My Notes.zip'), 'My Notes/');
});

test('parts hold whole files, copied packed, and unpack to the same text', async () => {
  const big = 'x'.repeat(5000);
  const files = [
    ['Vault/Home.md', '# Home\n\n[[Alpha]]\n'],
    ['Vault/Projects/Alpha.md', '# Alpha ünïcødé\n'],
    ['Vault/.obsidian/app.json', '{}'],
    ['Vault/.trash/old.md', 'old'],
    ['Vault/.DS_Store', 'junk'],
    ['Vault/big.md', big],
  ];
  const zip = makeZip(files);
  const entries = await zipLib.readZipDirectory(zip);
  const { parts, skipped } = zipLib.planParts(entries, '');
  assert.deepEqual(skipped.map(s => [s.path, s.why]), [['Vault/.obsidian/app.json', 'obsidian'], ['Vault/.trash/old.md', 'trash']]);
  assert.equal(parts.length, 1);
  const part = await zipLib.buildPartZip(zip, parts[0].entries, 'In/');
  assert.deepEqual(await unzip(part), { 'In/Vault/Home.md': '# Home\n\n[[Alpha]]\n', 'In/Vault/Projects/Alpha.md': '# Alpha ünïcødé\n', 'In/Vault/big.md': big });
});

test('a big vault goes in several parts', async () => {
  const { randomBytes } = await import('node:crypto');
  const files = [];
  for (let i = 0; i < 6; i++) files.push([`v/${i}.bin`, randomBytes(300_000)]);
  files.push(['v/note.md', '# Note\n']);
  const zip = makeZip(files, { descriptor: false });
  const entries = await zipLib.readZipDirectory(zip);
  assert.equal(zipLib.planParts(entries, '').parts.length, 1, 'one part at the real size');
  const sent = [];
  const steps = [];
  const total = await zipLib.importVaultZip(
    new File([zip], 'v.zip'), 'Notes/',
    async part => {
      const files = await unzip(part);
      sent.push(files);
      return { imported: Object.keys(files).length, notes: Object.keys(files).filter(f => f.endsWith('.md')).length, attachments: 0, skipped: [] };
    },
    (part, parts, done, all) => steps.push([part, parts, done <= all]),
    700_000,
  );
  assert.equal(sent.length, 3, 'two 300 kB files a part, the note with the last');
  assert.ok(steps.every(([part, parts, ok]) => part <= parts && ok));
  assert.equal(total.imported, 7);
  assert.equal(total.notes, 1);
  assert.equal(total.parts, 3);
  assert.equal(total.folder, 'Notes/v/');
  assert.deepEqual(Object.keys(Object.assign({}, ...sent)).sort(), files.map(f => f[0]).sort());
});

test('the report note lists what to look at', () => {
  const report = {
    folder: 'Vault/', notes: 3, otherFiles: 1, obsidianFolders: ['.obsidian/'],
    unresolved: [{ file: 'Vault/Home.md', link: 'Gamma' }, { file: 'Vault/Home.md', link: 'Gone.md' }, { file: 'Vault/Sub/My (note).md', link: 'x' }], unresolvedCount: 3,
    unsupported: [{ kind: 'dataview', files: ['Vault/Reading.md'], count: 1 }],
  };
  const imported = { folder: 'Vault/', imported: 4, notes: 3, attachments: 1, parts: 2, skipped: [{ path: 'Vault/.obsidian/app.json', why: 'obsidian', reason: '' }, { path: 'Vault/taken.md', why: 'exists', reason: 'already here; nothing was replaced' }] };
  const text = reportLib.reportText(report, imported, 'Vault.zip', '11 December 2026');
  assert.match(text, /^# Obsidian import report\n/);
  assert.match(text, /Imported \*\*Vault\.zip\*\* into `Vault\/` on 11 December 2026: 3 notes and 1 other file came in, sent in 2 parts\./);
  assert.match(text, /- \*\*Already here \(nothing was replaced\)\*\* \(1\):\n  - `Vault\/taken\.md`: already here; nothing was replaced/);
  assert.match(text, /- \*\*Obsidian's settings folder\*\*: 1 file, left behind on purpose\./);
  assert.match(text, /- \[Home\]\(Home\.md\)\n  - `Gamma`\n  - `Gone\.md`/);
  assert.match(text, /- \[My \(note\)\]\(Sub\/My%20\(note\)\.md\)/);
  assert.match(text, /### Dataview queries/);
  assert.doesNotMatch(text, /Obsidian's own folders/, 'an import reports them under Left out');
  const check = reportLib.reportText({ ...report, unresolved: [], unresolvedCount: 0, unsupported: [] }, null, '', '11 December 2026');
  assert.match(check, /Checked `Vault\/` on 11 December 2026: 3 notes and 1 other file\./);
  assert.match(check, /None: every link and embed finds its file\./);
  assert.match(check, /Found `\.obsidian\/`/);
  assert.equal(reportLib.reportPath('Vault/'), 'Vault/Obsidian import report.md');
});
