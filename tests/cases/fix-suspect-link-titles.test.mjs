// [[Title]] links (typed in a note, and in Markdown notes for the graph) only go to notes that can be
// seen: not the note itself, not an archived one, not one in a closed locked folder, not a locked
// note whose title is hidden, and not an untitled one by its placeholder name. Titles match in
// Turkish case folding, and with two notes of one title both go to the one edited last.

export async function run() {
  const a = window.app;
  const r = {};
  const note = (id, title, updatedAt, extra = {}) => {
    const n = {
      id,
      title,
      content: `<p>${title}</p>`,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt,
      tags: [],
      isLocked: false,
      folderId: null,
      ...extra,
    };
    a.notes.push(n);
    return n;
  };
  note('h1', 'Hedef', '2026-01-01T00:00:00.000Z');
  note('h2', 'Hedef', '2026-06-01T00:00:00.000Z');
  note('u', '', '2026-01-01T00:00:00.000Z');
  note('ar', 'Arşivli', '2026-01-01T00:00:00.000Z', { isArchived: true });
  note('ist', 'İstanbul', '2026-01-01T00:00:00.000Z');
  note('lk', 'Kilitli', '2026-01-01T00:00:00.000Z', {
    isLocked: true,
    content: '',
    encrypted: { iv: 'x', data: 'y' },
  });
  note('md', 'Markdown', '2026-01-01T00:00:00.000Z', {
    isMarkdown: true,
    content:
      '[[istanbul]] [[Hedef]] [[Başlıksız Not]] [[Arşivli]] [[Kilitli not]] [[Kilitli]] [[Kasadaki]] [[Markdown]]',
  });
  // A note in a closed locked folder
  a._renamingFolderId = null;
  a._newFolderParentId = null;
  a.folderNameInput.value = 'Kasa';
  await a.createFolder();
  const safe = a.folders.find((f) => f.name === 'Kasa');
  note('kf', 'Kasadaki', '2026-01-01T00:00:00.000Z', { folderId: safe.id });
  await a.saveNotes();
  a.showPasswordModal = async () => 'pw';
  a.askNewPassword = async () => ({ password: 'pw', hint: '' });
  await a.lockFolder(safe);
  a.settings.hideLockedTitles = true;
  const self = note('self', 'Kendi', '2026-01-01T00:00:00.000Z');
  await a.saveNotes();

  // Typed in the note "Kendi"
  a.openNote(self);
  await a.editCurrentNote();
  const typed = (title) => {
    a.richEditor.innerHTML = `<p>[[${title}]]</p>`;
    const text = a.richEditor.querySelector('p').firstChild;
    const range = document.createRange();
    range.setStart(text, text.length);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    a.linkTypedNoteTitle();
    return a.richEditor.querySelector('a.note-link')?.dataset.noteId ?? null;
  };
  r.typed = Object.fromEntries(
    [
      'Hedef',
      'hedef',
      'istanbul',
      'Başlıksız Not',
      'Arşivli',
      'Kilitli not',
      'Kilitli',
      'Kasadaki',
      'Kendi',
    ].map((t) => [t, typed(t)])
  );
  a.cancelEdit();

  // The graph
  r.graph = a
    .noteGraph()
    .links.filter((l) => l.source === 'md' || l.target === 'md')
    .map((l) => (l.source === 'md' ? l.target : l.source))
    .sort();
  return r;
}

export const expected = {
  typed: {
    Hedef: 'h2',
    hedef: 'h2',
    istanbul: 'ist',
    'Başlıksız Not': null,
    Arşivli: null,
    'Kilitli not': null,
    Kilitli: null,
    Kasadaki: null,
    Kendi: null,
  },
  graph: ['h2', 'ist'],
};
