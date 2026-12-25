// The window for a new folder: the color and icon chosen in it, the row shown in the list
// only while it is open, and a folder edited or left as it was

export async function run() {
  const a = window.app;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const type = (text) => {
    a.folderNameInput.value = text;
    a.folderNameInput.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const box = a.folderModal;
  const rows = () => document.querySelectorAll('.is-pencil-row').length;
  const r = {};

  // A folder: an icon that fits its name, a chosen color
  a.showFolderModal();
  r.emptyDisabled = a.createFolderBtn.disabled;
  type('Seyahat');
  box.querySelectorAll('.look-pencil')[2].click();
  const color = box.querySelectorAll('.look-pencil')[2].dataset.color;
  r.rowShown = rows();
  a.createFolderBtn.click();
  await wait(50);
  const folder = a.folders[0];
  r.folder = [folder.name, folder.icon, folder.color === color];
  r.rowGone = rows();

  // Edited and cancelled: as it was
  a.selectedFolderId = folder.id;
  a.renameSelectedFolder();
  type('Başka');
  box.querySelectorAll('.look-icon')[0].click();
  a.hideAllModals();
  await wait(50);
  const row = document.querySelector(`.folder-item[data-folder-id="${folder.id}"]`);
  r.cancelled = [
    folder.name,
    folder.icon,
    row.querySelector('.nav-text').textContent,
    row.querySelector('.nav-icon').classList.contains('fa-plane'),
  ];

  // A note in the folder opens at once, without a window, a title or a color of its own
  a.selectedFolderId = folder.id;
  a.newNoteInFolderMenuItem.click();
  await wait(50);
  r.noWindow = box.classList.contains('hidden') && document.activeElement === a.noteTitle;
  const note = a.currentNote;
  r.note = [note.title, note.folderId === folder.id, note.color ?? null, note.icon ?? null];
  r.notes = a.notes.length;
  return r;
}

export const expected = {
  emptyDisabled: true,
  rowShown: 1,
  folder: ['Seyahat', 'fa-plane', true],
  rowGone: 0,
  cancelled: ['Seyahat', 'fa-plane', 'Seyahat', true],
  noWindow: true,
  note: ['', true, null, null],
  notes: 1,
};
