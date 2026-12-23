// The tasks page with nothing to show: its picture, title and two buttons in the middle of the
// page (and "all done" when the only tasks are done; done tasks without a note keep their
// group to add more to); the settings' shortcuts tab; the open
// note's folder color following a color change at once

export async function run() {
  const a = window.app;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  document.getElementById('todosNav').click();
  await wait(50);
  const empty = () => document.querySelector('.tasks-empty');
  const box = empty();
  const body = box.closest('.page-body').getBoundingClientRect();
  const parts = [...box.children].map((c) => c.getBoundingClientRect());
  const top = Math.min(...parts.map((p) => p.top));
  const bottom = Math.max(...parts.map((p) => p.bottom));
  const result = {
    title: box.querySelector('h3').textContent,
    buttons: [...box.querySelectorAll('button')].map((b) => b.textContent.trim()),
    centered: Math.abs(top - body.top - (body.bottom - bottom)) <= 2,
  };

  // Only a note's done tasks: the page says they are all done
  const now = new Date().toISOString();
  const doneNote = {
    id: 'done-note',
    title: 'Bitti',
    content: '<div class="checklist">' + a.checklistItemHtml('Bitti') + '</div>',
    createdAt: now,
    updatedAt: now,
    tags: [],
  };
  a.notes.push(doneNote);
  a.setTaskDone?.(doneNote, a.tasksOfNote(doneNote)[0], true);
  a.renderTodosSections();
  result.allDone = empty()?.querySelector('h3').textContent;

  // Done tasks without a note keep their group, with a row to add more to it
  a.looseTasks = [{ id: 't1', text: 'Bitti', done: true, createdAt: now }];
  a.renderTodosSections();
  result.looseKept = !!document.querySelector('.task-group.is-loose .task-add-row input');
  a.looseTasks = [];
  a.notes = a.notes.filter((n) => n !== doneNote);
  a.renderTodosSections();

  // The shortcuts tab
  a.showSettingsModal();
  document.querySelector('.settings-tab[data-tab="shortcuts"]').click();
  const tab = document.querySelector('.settings-tab-content[data-content="shortcuts"]');
  result.shortcuts = {
    shown: tab.classList.contains('active'),
    groups: [...tab.querySelectorAll('.section-label')].map((l) => l.textContent),
    palette: [...tab.querySelector('.shortcut-item').querySelectorAll('kbd')].map(
      (k) => k.textContent
    ),
  };
  a.hideAllModals();

  // The folder color of the open note
  a.folders.push({
    id: 'ft',
    name: 'Renkli',
    color: '#3b82f6',
    createdAt: new Date().toISOString(),
  });
  a.notes.push({
    id: 'nt',
    title: 'Renkli not',
    folderId: 'ft',
    content: '<p>x</p>',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    tags: [],
    history: [],
  });
  a.selectNote(a.notes.find((n) => n.id === 'nt'));
  a.openFolderColor(a.folders.find((f) => f.id === 'ft'));
  a.setFolderColor('#EF4444');
  await a.saveFolderColor();
  // (the color as it is, then its lighter side for the dark theme)
  result.tone = document
    .getElementById('noteViewer')
    .style.getPropertyValue('--folder-tone')
    .match(/#[0-9a-f]{6}/i)?.[0];
  return result;
}

export const expected = {
  title: 'Henüz görev yok',
  buttons: ['İlk görevi ekle', 'Bir nota görev ekle'],
  centered: true,
  allDone: 'Tüm görevler tamamlandı',
  looseKept: true,
  shortcuts: {
    shown: true,
    groups: ['Genel', 'Açık not', 'Editör', 'Her yerde'],
    palette: ['Ctrl', 'K'],
  },
  tone: '#EF4444',
};
