// Routines: their turns for each rhythm, the run and the last turns, the notification once per
// turn. Code block edges: Backspace at the start of the code (Delete at its end) no longer pulls
// the code into the line above (the line below into the block); an empty line by the block goes
// with one press. In a folder, in the custom order, notes stand among the folders inside it.

export async function run() {
  const a = window.app;
  const r = {};

  // ---- Routines ----
  const R = (o) =>
    a.normalizeRoutine({
      id: 'x',
      name: 'x',
      createdAt: '2026-12-01T06:00:00',
      start: '2026-12-01T06:00:00',
      ...o,
    });
  const t = (s) => new Date(s);
  const f = (d) =>
    d
      ? `${d.getMonth() + 1}-${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      : null;
  const weekly = R({ kind: 'weekly', time: '07:30', days: [1, 3, 5] });
  const days3 = R({ kind: 'days', every: 3, time: '20:00' });
  const hours8 = R({ kind: 'hours', every: 8, time: '06:00' });
  const lastDay = R({ kind: 'monthly', time: '09:00', monthDay: 0 });
  r.turns = [
    f(a.routineTurnBefore(R({ kind: 'daily', time: '08:00' }), t('2026-12-14T07:59:00'))),
    f(a.routineTurnAfter(weekly, t('2026-12-13T12:00:00'))),
    f(a.routineTurnAfter(days3, t('2026-12-14T12:00:00'))),
    f(a.routineTurnAfter(hours8, t('2026-12-14T23:00:00'))),
    f(a.routineTurnBefore(lastDay, t('2026-12-14T00:00:00'))),
  ];
  const habit = R({
    kind: 'daily',
    time: '08:00',
    done: ['2026-12-11T09:00:00', '2026-12-12T09:00:00', '2026-12-13T09:00:00'],
  });
  const state = a.routineState(habit, t('2026-12-14T10:00:00'));
  r.state = { streak: state.streak, trail: state.trail.slice(-4), done: state.done };

  a.routines = [];
  const now = new Date();
  const turn = new Date(now.getTime() - 30000);
  const hhmm = `${String(turn.getHours()).padStart(2, '0')}:${String(turn.getMinutes()).padStart(2, '0')}`;
  const day = new Date(now.getTime() - 86400000).toISOString();
  a.routines.push(
    a.normalizeRoutine({
      id: 'pill',
      name: 'İlaç',
      kind: 'hours',
      every: 8,
      time: hhmm,
      createdAt: day,
      start: day,
      notifiedAt: new Date(now.getTime() - 3600000).toISOString(),
    })
  );
  const before = a.notifications.length;
  a.checkDueRoutines();
  a.checkDueRoutines();
  r.notified = a.notifications.length - before;
  r.badge = document.getElementById('routinesCount').textContent;
  await a.toggleRoutineDone('pill');
  r.badgeAfterDone = document.getElementById('routinesCount').classList.contains('hidden');
  a.routines = [];
  a.updateRoutinesCount();

  // ---- Code block edges ----
  const ed = a.richEditor;
  a.createNewNote();
  const key = (k) => {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
    ed.dispatchEvent(e);
    return e.defaultPrevented;
  };
  const caret = (node, offset) => {
    const range = document.createRange();
    range.setStart(node, offset);
    range.collapse(true);
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(range);
  };
  const load = (html) => {
    ed.innerHTML = html;
    a.resetEditorHistory();
    ed.focus();
  };
  const PRE = '<pre><code>c1\nc2</code></pre>';
  load(`<p>a</p>${PRE}<p>z</p>`);
  caret(ed.querySelector('code').firstChild, 0);
  key('Backspace');
  r.codeStartBackspace = ed.innerHTML;
  load(`<p>a</p>${PRE}<p>z</p>`);
  caret(ed.querySelector('code').firstChild, 5);
  key('Delete');
  r.codeEndDelete = ed.innerHTML;
  load(`<p>a</p><p><br></p>${PRE}<p>z</p>`);
  caret(ed.children[1], 0);
  key('Delete');
  r.emptyAboveDelete = ed.innerHTML;
  load(`<p>a</p>${PRE}<p><br></p><p>z</p>`);
  caret(ed.children[2], 0);
  key('Backspace');
  r.emptyBelowBackspace = {
    html: ed.innerHTML,
    caretInCode: !!window.getSelection().anchorNode?.parentElement?.closest('pre'),
  };
  a.cancelEdit();

  // ---- Notes among a folder's folders ----
  const stamp = new Date().toISOString();
  const mk = (id, extra) => ({
    id,
    title: id,
    content: '<p>x</p>',
    createdAt: stamp,
    updatedAt: stamp,
    tags: [],
    history: [],
    ...extra,
  });
  a.folders.splice(0);
  a.notes.splice(0);
  a.folders.push(
    { id: 'F', name: 'Ana', createdAt: stamp, expanded: true, isPinned: true, pinnedAt: stamp },
    { id: 'S1', name: 'Alt1', createdAt: stamp, parentId: 'F' },
    { id: 'S2', name: 'Alt2', createdAt: stamp, parentId: 'F' }
  );
  a.notes.push(
    mk('f1', { folderId: 'F', order: 0 }),
    mk('f2', { folderId: 'F', order: 1 }),
    mk('r1', {})
  );
  if (a.currentSort !== 'manual') a.changeSorting('manual');
  a.updateNotesList();
  a.updateFoldersList();
  const list = () =>
    [...document.querySelector('.folder-notes-container[data-folder-id="F"]').children]
      .map((el) => el.dataset.noteId || el.firstElementChild?.dataset.folderId)
      .join(',');
  await a.placeNotesBesideFolder(['f2'], a.folders[2], true);
  r.betweenFolders = list();
  await a.placeNotesBesideFolder(['r1'], a.folders[1], true);
  r.rootNoteIn = list();
  return r;
}

export const expected = {
  turns: ['12-13 08:00', '12-14 07:30', '12-16 20:00', '12-15 06:00', '11-30 09:00'],
  state: { streak: 3, trail: ['done', 'done', 'done', 'open'], done: false },
  notified: 1,
  badge: '1',
  badgeAfterDone: true,
  codeStartBackspace: '<p>a</p><pre><code>c1\nc2</code></pre><p>z</p>',
  codeEndDelete: '<p>a</p><pre><code>c1\nc2</code></pre><p>z</p>',
  emptyAboveDelete: '<p>a</p><pre><code>c1\nc2</code></pre><p>z</p>',
  emptyBelowBackspace: {
    html: '<p>a</p><pre><code>c1\nc2</code></pre><p>z</p>',
    caretInCode: true,
  },
  betweenFolders: 'f1,S1,f2,S2',
  rootNoteIn: 'f1,r1,S1,f2,S2',
};
