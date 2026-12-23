// Putting a deleted note back: its reminders come back with it (and wait, not active, while it is
// deleted); a note whose folder was locked meanwhile waits until the folder is opened; a note
// whose folder was archived meanwhile, or a copy of a note in an archived folder, is archived with
// the folder

export async function run() {
  const a = window.app;
  const r = {};
  const answer = (pw) =>
    setTimeout(() => {
      if (!a.lockModal.classList.contains('hidden')) {
        a.lockPassword.value = pw;
        a.lockPasswordAgain.value = pw;
        a.confirmNewPassword();
        return;
      }
      a.passwordInput.value = pw;
      a.handlePasswordConfirm();
    }, 30);
  const mkFolder = async (name) => {
    a._renamingFolderId = null;
    a._newFolderParentId = null;
    a.folderNameInput.value = name;
    await a.createFolder();
    return a.folders.find((f) => f.name === name);
  };
  const mkNote = (title, folderId = null) => {
    const now = new Date().toISOString();
    const n = {
      id: a.newId(),
      title,
      content: `<p>${title}</p>`,
      createdAt: now,
      updatedAt: now,
      tags: [],
      history: [],
      isLocked: false,
      folderId,
    };
    a.notes.unshift(n);
    return n;
  };
  const entryOf = (title) => a.trash.find((e) => e.note.title === title);

  // Reminders
  const rem = mkNote('Hatırlatmalı');
  await a.saveNotes();
  a.reminders.push({
    id: 'rem1',
    noteId: rem.id,
    datetime: new Date(Date.now() + 86400000).toISOString(),
    recurrence: 'none',
    recurrenceDays: [],
    dismissed: false,
  });
  await a.saveReminders();
  a.performNoteDeletion(rem);
  r.whileDeleted = a.reminders.filter((x) => x.noteId === rem.id).length;
  await a.restoreFromTrash(entryOf('Hatırlatmalı'));
  r.afterRestore = a.reminders.filter((x) => x.noteId === rem.id).map((x) => x.id);

  // Folder locked after the note was deleted
  const locked = await mkFolder('Kasa');
  const secret = mkNote('Gizli', locked.id);
  await a.saveNotes();
  a.performNoteDeletion(secret);
  answer('pw');
  await a.lockFolder(locked);
  await a.restoreFromTrash(entryOf('Gizli'));
  r.lockedClosed = {
    restored: a.notes.some((n) => n.title === 'Gizli'),
    inTrash: !!entryOf('Gizli'),
  };
  await a.unlockFolder(locked, 'pw');
  await a.restoreFromTrash(entryOf('Gizli'));
  await new Promise((done) => setTimeout(done, 800));
  const back = a.notes.find((n) => n.title === 'Gizli');
  const stored = a.serializeNotes().find((n) => n.id === back.id);
  r.lockedOpen = { encrypted: !!stored.encrypted, content: stored.content };

  // Folder archived after the note was deleted; a copy of a note in an archived folder
  const arch = await mkFolder('Arşiv');
  const gone = mkNote('Arşivlenecek', arch.id);
  const stays = mkNote('Kalan', arch.id);
  await a.saveNotes();
  a.performNoteDeletion(gone);
  await a.archiveFolder(arch);
  await a.restoreFromTrash(entryOf('Arşivlenecek'));
  const restored = a.notes.find((n) => n.title === 'Arşivlenecek');
  const copy = a.makeDuplicate(stays);
  r.archived = {
    restored: [restored.isArchived, restored.archivedWithFolder === arch.id],
    copy: [copy.isArchived, copy.archivedWithFolder === arch.id],
  };
  await a.unarchiveFolder(arch);
  r.unarchived = restored.isArchived;
  return r;
}

export const expected = {
  whileDeleted: 0,
  afterRestore: ['rem1'],
  lockedClosed: { restored: false, inTrash: true },
  lockedOpen: { encrypted: true, content: '' },
  archived: { restored: [true, true], copy: [true, true] },
  unarchived: false,
};
