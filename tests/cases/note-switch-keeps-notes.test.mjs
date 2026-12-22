// Opening another note from the editor never writes the edited note's text over it, whatever the
// tags, mood and weather of the two; what was written in the edited one is kept
export async function run() {
  const a = window.app;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const add = (title, content, extra) => {
    a.createNewNote();
    a.noteTitle.value = title;
    a.richEditor.innerHTML = content;
    a.saveNote();
    return Object.assign(a.currentNote, extra);
  };
  const first = add('First', '<p>first</p>', { tags: [] });
  const second = add('Second', '<p>second</p>', { tags: ['games'], mood: 'happy' });
  const state = () => [first.title, first.content, second.title, second.content, second.tags];
  const r = {};

  a.selectNote(first);
  a.editCurrentNote();
  await wait(50);
  a.selectNote(second);
  r.untouched = state();

  a.selectNote(first);
  a.editCurrentNote();
  await wait(50);
  a.richEditor.innerHTML = '<p>first, edited</p>';
  a.selectNote(second);
  r.edited = state();

  // The editor still holds the first note: a save now does not reach the second
  a.saveNote(true);
  r.saved = state();
  return r;
}

export const expected = {
  untouched: ['First', '<p>first</p>', 'Second', '<p>second</p>', ['games']],
  edited: ['First', '<p>first, edited</p>', 'Second', '<p>second</p>', ['games']],
  saved: ['First', '<p>first, edited</p>', 'Second', '<p>second</p>', ['games']],
};
