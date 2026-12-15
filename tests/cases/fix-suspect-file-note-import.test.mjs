// A backup can name any file in a file note. An imported file note is an ordinary note with the
// text it had: after a restart the app does not read, write or delete the file the backup names.

export const savePath = 'outside.md';

export async function seed() {
  const a = window.app;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // A file note, then a backup of it
  a.createNewNote();
  a.noteTitle.value = 'Dosya';
  a.richEditor.innerHTML = '<p>file text</p>';
  a.saveNote();
  await a.saveNoteAsFile(a.currentNote);
  const file = a.currentNote.filePath;
  if (!file) throw new Error('no file note');
  localStorage.setItem('fix-suspect-file', file);
  const backup = JSON.stringify(await a.buildBackupData());
  // The note goes (the file stays), and the backup comes back
  a.notes = [];
  await a.saveNotes();
  a.showImportOptionsDialog = async () => ({ merge: true, notes: true });
  await a.importBackupText(backup);
  await wait(200);
  await a.saveNotes();
  return 'seeded';
}

export async function run() {
  const a = window.app;
  const file = localStorage.getItem('fix-suspect-file');
  const api = window.electronAPI.files;
  const note = a.notes[0];
  return {
    notes: a.notes.length,
    filePath: note?.filePath ?? null,
    fileKind: note?.fileKind ?? null,
    title: note?.title,
    hasText: (note?.content || '').includes('file text'),
    read: !!(await api.read(file))?.ok,
    write: !!(await api.write({ path: file, content: 'changed', force: true }))?.ok,
  };
}

export const expected = {
  notes: 1,
  filePath: null,
  fileKind: null,
  title: /outside\.md$/,
  hasText: true,
  read: false,
  write: false,
};
