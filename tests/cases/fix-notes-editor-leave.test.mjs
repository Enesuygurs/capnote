// Leaving the editor for another page keeps what was written (the automatic save only runs while
// the editor is on screen), and the editor shows the note's own date, not the time now

export async function run() {
  const a = window.app;
  const r = {};
  const now = new Date().toISOString();
  const note = {
    id: a.newId(),
    title: 'Eski',
    content: '<p>ilk</p>',
    createdAt: '2020-03-04T10:20:00.000Z',
    updatedAt: now,
    tags: [],
    history: [],
    isLocked: false,
    folderId: null,
  };
  a.notes.unshift(note);
  await a.saveNotes();
  a.selectNote(note);
  await a.editCurrentNote();
  r.editorDate = a.noteDate.textContent;
  r.viewerDate = a.viewerDate.textContent;

  // Typed, then straight to another page before the automatic save
  a.richEditor.innerHTML = '<p>ilk ve ikinci</p>';
  a.trackContentChanges();
  a.tagsNavBtn.click();
  r.screen = a.currentScreen;
  r.kept = note.content;
  await new Promise((done) => setTimeout(done, 300));
  r.stored = (await window.electronAPI.storage.load()).data.notes.find(
    (n) => n.id === note.id
  )?.content;

  // A new note shows the time now
  a.createNewNote();
  r.newNoteYear = a.noteDate.textContent.includes(String(new Date().getFullYear()));
  return r;
}

export const expected = {
  editorDate: (d) => typeof d === 'string' && d.includes('2020') && d.includes('Mart'),
  viewerDate: (d) => typeof d === 'string' && d.includes('2020'),
  screen: 'tags',
  kept: '<p>ilk ve ikinci</p>',
  stored: '<p>ilk ve ikinci</p>',
  newNoteYear: true,
};
