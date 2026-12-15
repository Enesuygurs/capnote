// Older copies of the data: a locked note is sealed in the trash and its copies too, and the daily
// backups are named by the local day
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { JsonStore } from '../../src/main/storage.js';

const freshStore = () => new JsonStore(fs.mkdtempSync(path.join(os.tmpdir(), 'capnote-store-')));

test('a locked note is sealed in the trash, its .bak and the daily copies of the trash', () => {
  const store = freshStore();
  const plain = { id: 'n1', title: 'Bank', content: '<p>PIN-4711</p>', isLocked: false };
  const entry = { note: plain, deletedAt: '2026-01-01T00:00:00.000Z', folderName: null };
  store.write('trash', [entry]);
  store.write('trash', []);
  // A daily copy taken while the note was in the trash
  const day = path.join(store.backupDir, '2026-01-02');
  fs.mkdirSync(day, { recursive: true });
  fs.writeFileSync(path.join(day, 'trash.json'), JSON.stringify([entry]));
  fs.writeFileSync(path.join(store.dataDir, 'trash.json'), JSON.stringify([entry]));

  const locked = { id: 'n1', title: '', content: '', isLocked: true, encrypted: { iv: 'x' } };
  store.write('notes', [locked]);

  const files = [
    store.fileFor('trash'),
    `${store.fileFor('trash')}.bak`,
    path.join(day, 'trash.json'),
  ];
  files.forEach((file) => {
    const text = fs.readFileSync(file, 'utf8');
    assert.equal(text.includes('PIN-4711'), false, file);
    const [kept] = JSON.parse(text);
    assert.equal(kept.deletedAt, entry.deletedAt, file);
    assert.equal(kept.note.isLocked, true, file);
  });
});

test('the daily backup is named by the local day', () => {
  const store = freshStore();
  // Half past midnight local time: the UTC day may still be the day before
  store.backupDaily(new Date(2026, 4, 7, 0, 30));
  assert.ok(fs.existsSync(path.join(store.backupDir, '2026-05-07')));
});
