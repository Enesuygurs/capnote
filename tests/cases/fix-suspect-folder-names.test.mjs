// Hidden folder names (hidden titles on): a closed locked folder's name shows nowhere. Its name is
// still readable in memory when the folder was locked before the setting was turned on; moving the
// folder does not name it, renaming it waits until it is opened (its name is not put in the field),
// and the archive page does not list a note of it.

export async function run() {
  const a = window.app;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const r = {};
  const said = [];
  const show = a.showNotification.bind(a);
  a.showNotification = (message, type) => {
    said.push(String(message));
    return show(message, type);
  };
  const mkFolder = async (name) => {
    a._renamingFolderId = null;
    a._newFolderParentId = null;
    a.folderNameInput.value = name;
    await a.createFolder();
    return a.folders.find((f) => f.name === name);
  };

  // Locked with the setting off: the name stays readable in memory
  a.settings.hideLockedTitles = false;
  const secret = await mkFolder('Gizlidosya');
  const other = await mkFolder('Diger');
  const now = new Date().toISOString();
  a.notes.unshift({
    id: a.newId(),
    title: 'Arşivdeki',
    content: '<p>x</p>',
    createdAt: now,
    updatedAt: now,
    tags: [],
    isLocked: false,
    isArchived: true,
    folderId: secret.id,
  });
  await a.saveNotes();
  a.showPasswordModal = async () => 'pw';
  a.askNewPassword = async () => ({ password: 'pw', hint: '' });
  await a.lockFolder(secret);
  a.settings.hideLockedTitles = true;
  a.updateFoldersList();
  r.closed = a.isFolderNameHidden(secret);
  said.length = 0;

  // Moving it into another folder
  await a.moveFolder(secret.id, other.id);
  r.moveSays = said.filter((m) => m.includes('Gizlidosya'));

  // Renaming it from its menu and in its row
  said.length = 0;
  a.folderNameInput.value = '';
  a.selectedFolderId = secret.id;
  a.renameSelectedFolder();
  r.modalField = a.folderNameInput.value;
  a.hideFolderModal();
  await wait(50);
  a.updateFoldersList();
  const row = document.querySelector(`.folder-item[data-folder-id="${secret.id}"]`);
  if (row) a.startRenameFolder(secret, row);
  r.rowField = row?.querySelector('.note-rename-input')?.value ?? null;
  r.renameAsksToOpen = said.length > 0;
  a.updateFoldersList();

  // The archive page
  a.showArchiveScreen();
  r.archive = a.archiveList.textContent.includes('Gizlidosya');

  // Once opened, it is renamed as before
  await a.unlockFolder(secret, 'pw');
  a.folderNameInput.value = '';
  a.selectedFolderId = secret.id;
  a.renameSelectedFolder();
  r.openField = a.folderNameInput.value;
  a.hideFolderModal();
  return r;
}

export const expected = {
  closed: true,
  moveSays: [],
  modalField: '',
  rowField: null,
  renameAsksToOpen: true,
  archive: false,
  openField: 'Gizlidosya',
};
