// Switching the language updates dates, counts and menus

export async function run() {
  const a = window.app;
  const errors = [];
  window.addEventListener('error', (e) => errors.push(e.message));
  a.createNewNote();
  a.noteTitle.value = 'Lang';
  a.richEditor.innerHTML = '<p>hello world</p>';
  a.saveNote();
  const before = a.viewerDate.textContent;
  a.languageSelect.value = 'en';
  a.languageSelect.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 50));
  return {
    errors,
    before,
    after: a.viewerDate.textContent,
    words: a.viewerWordCount.textContent,
    menuLabel: (() => {
      a.showNoteContextMenu(10, 10, a.currentNote.id);
      const text = document.querySelector(
        '#noteContextMenu [data-action="favorite"] span'
      ).textContent;
      a.hideNoteContextMenu();
      return text;
    })(),
  };
}

export const expected = {
  errors: [],
  before: /^\d{1,2} \S+ \d{4} \S+ \d{2}:\d{2}$/,
  after: /^\w+, \w+ \d{1,2}, \d{4}(,| at) \d{2}:\d{2} [AP]M$/,
  words: '2 words',
  menuLabel: 'Add to favorites',
};
