// A stored note whose title and text are cleared is saved empty (by the automatic save, by leaving
// it for another note and by leaving the editor), so the old text does not come back. A new note
// that was never written in is still removed when it is left empty.

export async function run() {
  const a = window.app;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const mk = (title) => {
    a.createNewNote();
    a.noteTitle.value = title;
    a.richEditor.innerHTML = `<p>${title} text</p>`;
    a.saveNote();
    return a.currentNote;
  };
  const clear = () => {
    a.noteTitle.value = '';
    a.richEditor.innerHTML = '<p><br></p>';
    a.richEditor.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const stored = async (note) => {
    const data = await window.electronAPI.storage.load();
    const saved = data.data.notes.find((n) => n.id === note.id);
    return saved ? [saved.title, saved.content.includes('text')] : null;
  };
  const one = mk('Bir');
  const two = mk('Iki');
  const three = mk('Uc');
  const r = {};

  // The automatic save
  a.openNote(one);
  await a.editCurrentNote();
  clear();
  a.saveNote(true);
  await wait(50);
  r.autoSave = await stored(one);

  // Leaving it for another note
  a.openNote(two);
  await a.editCurrentNote();
  clear();
  a.openNote(three);
  await wait(50);
  r.leave = await stored(two);

  // Leaving the editor
  await a.editCurrentNote();
  clear();
  a.finishEditing();
  await wait(50);
  r.finish = await stored(three);
  r.kept = a.notes.length;

  // A new note left empty goes
  a.createNewNote();
  const fresh = a.currentNote;
  a.openNote(one);
  r.freshGone = !a.notes.includes(fresh);
  // and so does one written in and cleared again before it was left
  a.createNewNote();
  const typed = a.currentNote;
  a.noteTitle.value = 'x';
  a.saveNote(true);
  clear();
  a.saveNote(true);
  a.openNote(one);
  r.typedGone = !a.notes.includes(typed);
  return r;
}

export const expected = {
  autoSave: ['', false],
  leave: ['', false],
  finish: ['', false],
  kept: 3,
  freshGone: true,
  typedGone: true,
};
