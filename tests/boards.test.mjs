// Boards in notes (0.98.0): where Insert Canvas puts a board, and its name. Run: npm run test:boards
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_BOARD, boardName, obsidianAttachmentFolder, vaultOf } from '../src/lib/boards.ts';

test('the vault is the nearest folder with .obsidian/', () => {
  const paths = ['Vault/.obsidian/app.json', 'Vault/Notes/a.md', 'Other/b.md', '.obsidian/workspace.json'];
  assert.equal(vaultOf('Vault/Notes/a.md', paths), 'Vault');
  assert.equal(vaultOf('Other/b.md', paths), '');
  assert.equal(vaultOf('x.md', ['x.md']), null);
});

test("Obsidian's attachment setting decides the folder", () => {
  assert.equal(obsidianAttachmentFolder(null, 'Vault/Notes/a.md', 'Vault'), 'Vault', 'unset: the vault top');
  assert.equal(obsidianAttachmentFolder('{"attachmentFolderPath":"/"}', 'Vault/Notes/a.md', 'Vault'), 'Vault');
  assert.equal(obsidianAttachmentFolder('{"attachmentFolderPath":"./"}', 'Vault/Notes/a.md', 'Vault'), 'Vault/Notes');
  assert.equal(obsidianAttachmentFolder('{"attachmentFolderPath":"./att"}', 'Vault/Notes/a.md', 'Vault'), 'Vault/Notes/att');
  assert.equal(obsidianAttachmentFolder('{"attachmentFolderPath":"Files/Attachments"}', 'Vault/Notes/a.md', 'Vault'), 'Vault/Files/Attachments');
  assert.equal(obsidianAttachmentFolder('{"attachmentFolderPath":"../../etc"}', 'Vault/a.md', 'Vault'), 'Vault/etc', 'never above the vault');
  assert.equal(obsidianAttachmentFolder('not json', 'a.md', ''), '');
});

test('board names count up and the board is empty JSON Canvas', () => {
  assert.equal(boardName('Notes/Plan.md', new Set()), 'Plan board 1.canvas');
  assert.equal(boardName('Notes/Plan.md', new Set(['plan board 1.canvas'])), 'Plan board 2.canvas');
  assert.deepEqual(JSON.parse(EMPTY_BOARD), { nodes: [], edges: [] });
});
