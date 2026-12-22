// A new note clears the search (or it would not show in the list); an empty list says there are
// no notes yet (with a way to write the first) or that none match; Escape leaves
// the editor for the note's reading view
export async function run() {
  const a = window.app;
  const r = {};

  a.showWelcome();
  const empty = a.notesList.querySelector('.notes-list-empty');
  r.empty = {
    text: empty?.querySelector('p')?.textContent,
    button: !!empty?.querySelector('button'),
  };

  a.createNewNote();
  a.noteTitle.value = 'Note';
  a.richEditor.innerHTML = '<p>text</p>';
  a.saveNote();

  // A search that matches nothing, then a new note
  a.searchInput.value = 'zzz';
  a.searchNotes();
  r.noMatch = a.notesList.querySelector('.notes-list-empty')?.textContent.trim();
  a.createNewNote();
  r.searchCleared = a.searchInput.value;
  r.newListed = !!a.notesList.querySelector(`.note-item[data-note-id="${a.currentNote.id}"]`);

  // Escape while writing
  a.noteTitle.value = 'Second';
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  r.escReads = [a.isEditorOpen(), a.isViewerOpen()];
  return r;
}

export const expected = {
  empty: { text: 'Henüz not yok', button: true },
  noMatch: 'Eşleşen not yok',
  searchCleared: '',
  newListed: true,
  escReads: [false, true],
};
