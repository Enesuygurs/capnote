// A page's button in the left rail (the archive) opens its page, and a click on it on its own page
// shows or hides the notes panel instead of going anywhere. The tags page's button goes back, on a
// second click, to the screen it was opened from (the editor, another page), no longer active
export async function run() {
  const a = window.app;
  a.createNewNote();
  a.noteTitle.value = 'Open note';
  a.saveNote();
  const where = () =>
    ['welcomeScreen', 'noteViewer', 'noteEditor', 'tagsScreen', 'archiveScreen', 'todosScreen']
      .filter((key) => !a[key].classList.contains('hidden'))
      .join();
  const active = (btn) => btn.classList.contains('active');
  const panelShown = () => !document.getElementById('sidebar').classList.contains('hidden');
  const r = {};

  // From an open note
  a.archiveNavBtn.click();
  r.open = [where(), active(a.archiveNavBtn)];
  a.archiveNavBtn.click();
  r.panelHidden = [where(), active(a.archiveNavBtn), panelShown()];
  a.archiveNavBtn.click();
  r.panelBack = [where(), panelShown()];

  // From the editor: the edit is still there
  await a.editCurrentNote();
  a.noteTitle.value = 'Being edited';
  a.tagsNavBtn.click();
  r.tagsOpen = [where(), active(a.tagsNavBtn)];
  a.tagsNavBtn.click();
  r.backToEditor = [where(), active(a.tagsNavBtn), a.noteTitle.value];
  a.cancelEdit();

  // From another page, and from the archive to the tags page and back
  a.showTodosScreen();
  a.archiveNavBtn.click();
  a.tagsNavBtn.click();
  r.switched = [where(), active(a.archiveNavBtn), active(a.tagsNavBtn)];
  a.tagsNavBtn.click();
  r.backToArchive = where();

  return r;
}

export const expected = {
  open: ['archiveScreen', true],
  panelHidden: ['archiveScreen', true, false],
  panelBack: ['archiveScreen', true],
  tagsOpen: ['tagsScreen', true],
  backToEditor: ['noteEditor', false, 'Being edited'],
  switched: ['tagsScreen', false, true],
  backToArchive: 'archiveScreen',
};
