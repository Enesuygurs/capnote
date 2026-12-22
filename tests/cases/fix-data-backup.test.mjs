// Backup import and reset edge cases: a locked folder's notes open after an import, nested folders
// and folders pointing at each other import once and stay listed, reminders without a note at the
// same time stay apart, a file with a byte order mark is read, settings that make no sense are
// left out, an opened locked note is not imported twice, attached files go into the backup and a
// reset clears the routines too

export async function run() {
  const a = window.app;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const now = new Date().toISOString();
  const imp = async (data, opts) => {
    a.showImportOptionsDialog = async () => opts;
    await a.importBackupText(typeof data === 'string' ? data : JSON.stringify(data));
    await wait(100);
  };
  const all = { merge: true, notes: true, folders: true, reminders: true, settings: true };
  const r = {};

  // A note in a locked folder: its folder gets a new id on import, the note follows it
  const folder = { id: a.newId(), name: 'Vault', color: '#3b82f6', expanded: true };
  a.folders.push(folder);
  a.notes.unshift({
    id: a.newId(),
    title: 'Secret',
    content: '<p>vault text</p>',
    createdAt: now,
    updatedAt: now,
    folderId: folder.id,
    isLocked: false,
    tags: [],
  });
  await a.saveFolders();
  await a.saveNotes();
  a.showPasswordModal = async () => 'pw-folder';
  a.askNewPassword = async () => ({ password: 'pw-folder', hint: '' });
  await a.lockFolder(folder);
  const lockedBackup = JSON.stringify(await a.buildBackupData());
  await a.clearAllContent({ keepSettings: true });
  await imp(lockedBackup, { merge: false, notes: true, folders: true });
  const vault = a.folders[0];
  r.lockedFolder = {
    sameId: a.notes[0].lockedByFolder === vault.id,
    opens: await a.unlockFolder(vault, 'pw-folder'),
    text: a.notes[0].content,
  };
  // Without its folder the note keeps the same lock as a note of its own
  await a.clearAllContent({ keepSettings: true });
  await imp(lockedBackup, { merge: false, notes: true, folders: false });
  const alone = a.notes[0];
  r.withoutFolder = {
    lockedByFolder: alone.lockedByFolder ?? null,
    locked: alone.isLocked,
    opens: (await a.decryptNote(alone, 'pw-folder')) === '<p>vault text</p>',
  };
  await a.clearAllContent({ keepSettings: true });

  // Nested folders imported twice: no copies; a folder inside another one matched by name there
  const nested = {
    version: 2,
    folders: [
      { id: 'c', name: 'Child', parentId: 'p' },
      { id: 'p', name: 'Parent' },
    ],
    notes: [{ id: 'n1', title: 'N1', content: '<p>x</p>', createdAt: now, folderId: 'c' }],
  };
  await imp(nested, all);
  await imp(nested, all);
  r.nested = a.folders.map((f) => [
    f.name,
    a.folders.find((p) => p.id === f.parentId)?.name || null,
  ]);
  r.nestedNotes = a.notes.length;

  // Folders pointing at each other: the chain is cut, both stay listed with their note
  await imp(
    {
      version: 2,
      folders: [
        { id: 'a', name: 'CycA', parentId: 'b' },
        { id: 'b', name: 'CycB', parentId: 'a' },
      ],
      notes: [{ id: 'q', title: 'InCycle', content: '<p>c</p>', createdAt: now, folderId: 'a' }],
    },
    all
  );
  const cycA = a.folders.find((f) => f.name === 'CycA');
  const cycB = a.folders.find((f) => f.name === 'CycB');
  r.cycle = {
    aIn: a.folders.find((f) => f.id === cycA.parentId)?.name || null,
    bIn: a.folders.find((f) => f.id === cycB.parentId)?.name || null,
    listed: ['CycA', 'CycB', 'InCycle'].every((t) =>
      document.getElementById('foldersList')?.textContent.includes(t)
    ),
  };

  // Two reminders without a note at the same time
  await imp(
    {
      version: 2,
      reminders: [
        { id: 'r1', title: 'Pay rent', datetime: '2027-01-01T09:00:00.000Z', recurrence: 'none' },
        { id: 'r2', title: 'Call mom', datetime: '2027-01-01T09:00:00.000Z', recurrence: 'none' },
      ],
    },
    { merge: false, reminders: true }
  );
  r.reminders = a.reminders.map((x) => x.title);

  // A backup saved with a byte order mark
  const before = a.notes.length;
  await imp(
    '﻿' +
      JSON.stringify({
        version: 2,
        notes: [{ id: 'z', title: 'BOM', content: '<p>b</p>', createdAt: now }],
      }),
    all
  );
  r.bom = a.notes.length - before;

  // Settings that the app could not use are left out; good ones are taken
  await imp(
    {
      version: 2,
      settings: {
        idleLockMinutes: 'abc',
        profileAvatar: 12345,
        language: 'xx',
        accentColor: 'red;}',
        startupPage: 'nowhere',
        noteSort: 'title-asc',
      },
    },
    { merge: true, settings: true }
  );
  r.settings = {
    idle: a.settings.idleLockMinutes,
    avatar: a.settings.profileAvatar,
    language: a.settings.language,
    accent: a.settings.accentColor,
    startup: a.settings.startupPage,
    sort: a.settings.noteSort,
  };
  await imp(
    { version: 2, settings: { idleLockMinutes: '15', accentColor: '#22c55e' } },
    { merge: true, settings: true }
  );
  r.goodSettings = [a.settings.idleLockMinutes, a.settings.accentColor];

  // An opened locked note is not imported again
  const diary = {
    id: a.newId(),
    title: 'Diary',
    content: '<p>dear diary</p>',
    createdAt: now,
    updatedAt: now,
    folderId: null,
    isLocked: false,
    tags: [],
  };
  a.notes.unshift(diary);
  await a.saveNotes();
  a.showPasswordModal = async () => 'pw1';
  a.askNewPassword = async () => ({ password: 'pw1', hint: '' });
  await a.toggleLock(diary.id);
  const diaryBackup = JSON.stringify(await a.buildBackupData());
  const count = a.notes.length;
  await a.unlockWithPassword(diary, 'pw1');
  await imp(diaryBackup, all);
  r.openLockedNotTwice = a.notes.length === count;

  // Attached files go into the backup
  await window.electronAPI.uploads.write({ '111-abc-report.pdf': btoa('PDFDATA') });
  a.notes.unshift({
    id: a.newId(),
    title: 'With files',
    content: '<p>files</p>',
    attachedFiles: [{ name: '111-abc-report.pdf', title: 'report.pdf', size: 7 }],
    createdAt: now,
    updatedAt: now,
    folderId: null,
    isLocked: false,
    tags: [],
  });
  const withFiles = await a.buildBackupData();
  r.attachedFile = atob(withFiles.attachments?.['111-abc-report.pdf'] || '');

  // A reset clears the routines as well
  a.routines.push(a.normalizeRoutine({ id: 'rt1', name: 'Gym', kind: 'daily', time: '08:00' }));
  await a.saveRoutines();
  await a.clearAllContent();
  const stored = (await window.electronAPI.storage.load()).data;
  r.routinesAfterReset = [a.routines.length, (stored.routines || []).length];
  return r;
}

export const expected = {
  lockedFolder: { sameId: true, opens: true, text: '<p>vault text</p>' },
  withoutFolder: { lockedByFolder: null, locked: true, opens: true },
  nested: [
    ['Parent', null],
    ['Child', 'Parent'],
  ],
  nestedNotes: 1,
  cycle: { aIn: 'CycB', bIn: null, listed: true },
  reminders: ['Pay rent', 'Call mom'],
  bom: 1,
  settings: {
    idle: 5,
    avatar: null,
    language: 'tr',
    accent: null,
    startup: 'lastNote',
    sort: 'title-asc',
  },
  goodSettings: [15, '#22c55e'],
  openLockedNotTwice: true,
  attachedFile: 'PDFDATA',
  routinesAfterReset: [0, 0],
};
