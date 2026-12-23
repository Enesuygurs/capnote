// Locked folders and renames: a renamed folder or note in an opened locked folder keeps its new
// name after locking again (hidden titles on); a folder with a locked folder inside is not deleted
// while that one is closed; the tags page leaves out notes of closed locked folders; the delete
// confirmation counts only the notes that go and says where they go; a double-click rename only
// clashes with the folders beside it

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
  const mkFolder = async (name, parentId = null) => {
    a._renamingFolderId = null;
    a._newFolderParentId = parentId;
    a.folderNameInput.value = name;
    await a.createFolder();
    return a.folders.find((f) => f.name === name && (f.parentId || null) === parentId);
  };
  const mkNote = (title, folderId = null, extra = {}) => {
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
      ...extra,
    };
    a.notes.unshift(n);
    return n;
  };
  const renameInRow = async (selector, start, value) => {
    a.updateFoldersList();
    const row = document.querySelector(selector);
    if (!row) throw new Error('no row ' + selector);
    start(row);
    const input = row.querySelector('.note-rename-input');
    input.value = value;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await new Promise((done) => setTimeout(done, 300));
  };

  // Renames in an opened locked folder
  a.settings.hideLockedTitles = true;
  const safe = await mkFolder('Kasa');
  const note = mkNote('Not', safe.id);
  await a.saveNotes();
  answer('pw');
  await a.lockFolder(safe);
  await a.unlockFolder(safe, 'pw');
  await renameInRow(
    `.folder-item[data-folder-id="${safe.id}"]`,
    (row) => a.startRenameFolder(safe, row),
    'Kasa2'
  );
  await renameInRow(
    `.note-item[data-note-id="${note.id}"]`,
    (row) => a.startRenameNote(note, row),
    'Yeni ad'
  );
  a.relockFolder(safe);
  await a.unlockFolder(safe, 'pw');
  r.renamed = [safe.name, note.title];
  a.settings.hideLockedTitles = false;

  // A closed locked folder inside a deleted one
  const outer = await mkFolder('Dış');
  const inner = await mkFolder('İç', outer.id);
  mkNote('İç not', inner.id, { tags: ['proje'] });
  mkNote('Açık not', null, { tags: ['proje'] });
  await a.saveNotes();
  answer('pw2');
  await a.lockFolder(inner);
  a.selectedFolderId = outer.id;
  let asked = false;
  const confirm = a.showConfirm;
  a.showConfirm = () => (asked = true);
  a.deleteSelectedFolder();
  a.showConfirm = confirm;
  r.blocked = {
    asked,
    outer: a.folders.some((f) => f.id === outer.id),
    inner: a.folders.some((f) => f.id === inner.id),
    direct: a.removeNotesAndFolders([], [outer.id]).blocked,
  };

  // Tags page
  a.showTagsScreen('proje');
  r.tagRows = [...a.tagNotesList.querySelectorAll('.list-card-title')].map((e) => e.textContent);
  a.setTagFilter(null);

  // Delete confirmation: the notes that go, to the deleted notes; a locked one stays
  const del = await mkFolder('Sil');
  mkNote('a', del.id);
  mkNote('b', del.id);
  mkNote('kilitli', del.id, { isLocked: true, encrypted: 'x', content: '' });
  a.selectedFolderId = del.id;
  let message = '';
  a.showConfirm = (asked) => (message = asked.say(false));
  a.deleteSelectedFolder();
  a.showConfirm = confirm;
  r.confirm = message;

  // Double-click rename: a folder elsewhere with that name is no clash
  const p1 = await mkFolder('P1');
  const p2 = await mkFolder('P2');
  await mkFolder('Ortak', p1.id);
  const other = await mkFolder('Diğer', p2.id);
  await renameInRow(
    `.folder-item[data-folder-id="${other.id}"]`,
    (row) => a.startRenameFolder(other, row),
    'Ortak'
  );
  r.siblingRename = other.name;
  return r;
}

export const expected = {
  renamed: ['Kasa2', 'Yeni ad'],
  blocked: { asked: false, outer: true, inner: true, direct: true },
  tagRows: ['Açık not'],
  confirm: (m) =>
    typeof m === 'string' &&
    m.includes('içindeki 2 not') &&
    m.includes('Silinenler') &&
    m.includes('Kilitli 1 not silinmeyecek') &&
    !m.includes('geri alınamaz'),
  siblingRename: 'Ortak',
};
