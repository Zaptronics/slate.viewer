// Excalidraw drawings (0.101.0): reading and writing .excalidraw and Obsidian's .excalidraw.md.
// Run: npm run test:excalidraw
import assert from 'node:assert/strict';
import { test } from 'node:test';
import LZString from 'lz-string';
import {
  dataUrlBytes, drawingName, embeddedLinkName, isDrawingFile, isDrawingMarkdown, isDrawingPath, needsCompleting, newDrawingText,
  parseDrawing, pictureExtension, pictureMime, sceneSignature, writeDrawing,
} from '../src/lib/excalidraw.ts';

const rect = { id: 'r1', type: 'rectangle', x: 0, y: 0, width: 100, height: 50, seed: 1, version: 3, versionNonce: 7, isDeleted: false };
const words = { id: 'TxT00001', type: 'text', x: 10, y: 10, width: 80, height: 20, text: 'Pump\nroom', originalText: 'Pump\nroom', seed: 2, version: 1, versionNonce: 9, isDeleted: false };
const picture = { id: 'img1', type: 'image', x: 0, y: 100, width: 40, height: 40, fileId: 'f0f0f0f0', seed: 3, version: 1, versionNonce: 4, isDeleted: false };

// A note as the Obsidian plugin writes it (compressed, with the warning line and a %% wrapper).
const scene = { type: 'excalidraw', version: 2, source: 'https://github.com/zsviczian/obsidian-excalidraw-plugin/releases/tag/2.0.0', elements: [rect, words, picture], appState: { gridSize: null, viewBackgroundColor: '#ffffff' }, files: {} };
const packed = LZString.compressToBase64(JSON.stringify(scene));
const obsidianNote = `---

excalidraw-plugin: parsed
tags: [excalidraw]

---
==⚠  Switch to EXCALIDRAW VIEW in the MORE OPTIONS menu of this document. ⚠== You can decompress Drawing data with the command palette: 'Decompress current Excalidraw file'. For more info check in plugin settings under 'Saving'

Notes about the plant room, see [[Maintenance]].

# Excalidraw Data

## Text Elements
Pump
room ^TxT00001

## Element Links
r1: [[Pumps]]

## Embedded Files
f0f0f0f0: [[Pump photo.png]]
abcd1234: $$E=mc^2$$

%%
## Drawing
\`\`\`compressed-json
${packed.slice(0, 256)}

${packed.slice(256)}
\`\`\`
%%`;

test('which files are drawings', () => {
  assert.ok(isDrawingPath('a/Plan.excalidraw'));
  assert.ok(isDrawingPath('Plan.excalidraw.md'));
  assert.ok(!isDrawingPath('Plan.md'));
  assert.ok(isDrawingMarkdown('---\nexcalidraw-plugin: raw\n---\n'));
  assert.ok(!isDrawingMarkdown('# excalidraw-plugin: no\n'));
  assert.ok(isDrawingFile('Sketch.md', '---\nexcalidraw-plugin: parsed\n---\n'), 'a note marked by the plugin, whatever its name');
  assert.ok(!isDrawingFile('Sketch.md', '# Sketch\n'));
  assert.ok(!isDrawingFile('Plan.excalidraw.txt', ''));
});

test("reads Obsidian's compressed note and keeps what it doesn't write", () => {
  const { scene: read, note } = parseDrawing(obsidianNote, 'Plant/Plan.excalidraw.md');
  assert.equal(read.elements.length, 3);
  assert.equal(read.elements[1].text, 'Pump\nroom');
  assert.ok(note && note.compressed);
  assert.equal(note.embedded.get('f0f0f0f0'), '[[Pump photo.png]]');
  assert.equal(note.embedded.get('abcd1234'), '$$E=mc^2$$');
  assert.match(note.head, /Notes about the plant room, see \[\[Maintenance\]\]\.\n/);
  assert.match(note.otherSections, /## Element Links\nr1: \[\[Pumps\]\]/);
  assert.equal(read.extra.source, scene.source, 'other top-level keys are kept');
});

test('writes the note back the way the plugin reads it', () => {
  const { scene: read, note } = parseDrawing(obsidianNote, 'Plan.excalidraw.md');
  read.elements[1] = { ...words, text: 'Pump room 2', originalText: 'Pump room 2', version: 2 };
  const out = writeDrawing(read, note);
  assert.ok(out.startsWith('---\n\nexcalidraw-plugin: parsed\ntags: [excalidraw]\n\n---\n'), 'front matter kept');
  assert.match(out, /Notes about the plant room/);
  assert.match(out, /## Text Elements\nPump room 2 \^TxT00001\n/);
  assert.match(out, /## Element Links\nr1: \[\[Pumps\]\]/);
  assert.match(out, /## Embedded Files\nf0f0f0f0: \[\[Pump photo.png\]\]\n/);
  assert.doesNotMatch(out, /abcd1234/, 'a file no element uses any more is dropped');
  assert.match(out, /%%\n## Drawing\n```compressed-json\n[\s\S]+\n```\n%%\n$/);
  const again = parseDrawing(out, 'Plan.excalidraw.md');
  assert.equal(again.scene.elements[1].text, 'Pump room 2', 'round trip');
  assert.equal(again.scene.elements.length, 3);
  assert.equal(out, writeDrawing(again.scene, again.note), 'writing twice gives the same text');
});

test('pictures saved beside the note become links and leave the JSON', () => {
  const { scene: read, note } = parseDrawing(newDrawingText('New.excalidraw.md'), 'New.excalidraw.md');
  read.elements.push({ ...picture, fileId: 'pasted99' });
  read.files.pasted99 = { id: 'pasted99', mimeType: 'image/png', dataURL: 'data:image/png;base64,iVBORw0KGgo=' };
  const out = writeDrawing(read, note, new Map([['pasted99', '.mt.assets/Pasted image pasted99.png']]));
  assert.match(out, /## Embedded Files\npasted99: \[\[\.mt\.assets\/Pasted image pasted99\.png\]\]/);
  assert.doesNotMatch(out, /iVBORw0KGgo/);
  assert.match(out, /```json\n\{/, 'a new note is written readably (agents can change it)');
});

test('plain .excalidraw JSON', () => {
  const text = JSON.stringify(scene);
  const { scene: read, note } = parseDrawing(text, 'Plan.excalidraw');
  assert.equal(note, null);
  assert.equal(read.elements.length, 3);
  const out = writeDrawing(read, null);
  const json = JSON.parse(out);
  assert.equal(json.type, 'excalidraw');
  assert.equal(json.version, 2);
  assert.equal(json.elements.length, 3);
  assert.deepEqual(parseDrawing('', 'Empty.excalidraw').scene.elements, [], 'an empty file is an empty drawing');
  assert.throws(() => parseDrawing('{nope', 'Bad.excalidraw'), /not a drawing Collumii can read/);
  assert.throws(() => parseDrawing('{"elements": 3}', 'Bad.excalidraw'), /should be a list/);
  assert.deepEqual(JSON.parse(newDrawingText('A.excalidraw')).elements, []);
});

test('older plugin notes with only a Drawing fence', () => {
  const old = `---\nexcalidraw-plugin: parsed\n---\n# Drawing\n\`\`\`json\n${JSON.stringify({ elements: [rect] })}\n\`\`\`\n`;
  const { scene: read } = parseDrawing(old, 'Old.excalidraw.md');
  assert.equal(read.elements.length, 1);
});

test('agent skeletons need completing; whole elements do not', () => {
  assert.ok(!needsCompleting([rect, words]));
  assert.ok(needsCompleting([{ type: 'rectangle', x: 0, y: 0, width: 10, height: 10 }]));
  assert.ok(needsCompleting([{ ...rect, label: { text: 'A' } }]));
});

test('names, signatures, pictures', () => {
  assert.equal(drawingName('Plant/Plan.md', new Set()), 'Plan drawing.excalidraw.md');
  assert.equal(drawingName('Plan.md', new Set(['plan drawing.excalidraw.md'])), 'Plan drawing 2.excalidraw.md');
  assert.equal(embeddedLinkName('[[Pump photo.png]]'), 'Pump photo.png');
  assert.equal(embeddedLinkName('[[a/b.png|100]]'), 'a/b.png');
  assert.equal(embeddedLinkName('$$x$$'), null);
  assert.notEqual(sceneSignature([rect], {}), sceneSignature([{ ...rect, version: 4 }], {}));
  assert.equal(sceneSignature([rect], {}), sceneSignature([{ ...rect, x: 99 }], {}), 'only versions count');
  assert.equal(pictureExtension('image/jpeg'), 'jpg');
  assert.equal(pictureMime('a.JPEG'), 'image/jpeg');
  assert.equal(pictureMime('a.txt'), '');
  assert.deepEqual([...dataUrlBytes('data:image/png;base64,AAEC').bytes], [0, 1, 2]);
});
