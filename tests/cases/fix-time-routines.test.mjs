// Routines keep their past: an edit to the rhythm keeps the turns before it (the old rhythm's),
// paused days are not missed, the rate looks at the last 30 turns. The tasks' count is what the
// tasks page lists, the year in review counts moods as the overview does, and a monthly reminder
// without its stored day keeps the day of its date.

export async function run() {
  const a = window.app;
  const r = {};
  const t = (s) => new Date(s);
  const f = (d) =>
    d
      ? `${d.getMonth() + 1}-${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      : null;
  const at = (y, m, d, h, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
  const brief = (s) => ({
    current: f(s.current),
    next: f(s.next),
    streak: s.streak,
    rate: s.rate,
    trail: s.trail,
  });

  // ---- A paused week is not missed ----
  const done = [];
  for (let d = 1; d <= 20; d++) done.push(at(2026, 11, d, 9, 30));
  done.push(at(2026, 12, 1, 9, 30));
  const paused = a.normalizeRoutine({
    id: 'p',
    name: 'p',
    kind: 'daily',
    time: '09:00',
    createdAt: at(2026, 11, 1, 6),
    done,
    pauses: [{ from: at(2026, 11, 20, 12), to: at(2026, 11, 30, 18) }],
  });
  r.pausedResumed = brief(a.routineState(paused, t('2026-12-01T10:00:00')));
  // Still paused: the turns since then wait, the run is kept
  const still = a.normalizeRoutine({
    ...paused,
    done: done.slice(0, -1),
    paused: true,
    pauses: [{ from: at(2026, 11, 20, 12), to: null }],
  });
  r.stillPaused = brief(a.routineState(still, t('2026-12-01T10:00:00')));
  // Saved before pauses were kept: paused since the last turn it announced
  const legacy = a.normalizeRoutine({
    ...paused,
    paused: true,
    pauses: undefined,
    notifiedAt: at(2026, 11, 20, 9),
  });
  r.legacyPauses = legacy.pauses.map((p) => [f(new Date(p.from)), p.to]);
  // Pausing and going on keep when
  a.routines = [a.normalizeRoutine({ id: 'q', name: 'q', kind: 'daily', time: '09:00' })];
  await a.toggleRoutinePaused('q');
  await a.toggleRoutinePaused('q');
  r.toggled = a.routines[0].pauses.map((p) => !!p.from && !!p.to);
  // Ticked at 10:00, a turn of 00:40 is told at 00:40; one ticked again in the same turn is one
  r.doneTimes = a
    .routineDoneTimes(
      a.normalizeRoutine({
        id: 'pill',
        name: 'pill',
        kind: 'daily',
        time: '00:40',
        createdAt: at(2026, 12, 1, 0),
        done: [at(2026, 12, 14, 10), at(2026, 12, 15, 10), at(2026, 12, 15, 11)],
      })
    )
    .map(f);
  a.routines = [];

  // ---- The rate looks at the last 30 turns ----
  const run40 = [];
  for (let i = 0; i < 40; i++) run40.push(at(2026, 12, 14 - i, 9, 30));
  const long = a.normalizeRoutine({
    id: 'l',
    name: 'l',
    kind: 'daily',
    time: '09:00',
    createdAt: at(2026, 10, 1, 6),
    done: run40,
  });
  const longState = a.routineState(long, t('2026-12-14T10:00:00'));
  r.rate40 = [longState.streak, longState.rate];

  // ---- A new rhythm keeps the turns before it ----
  // Every 2 days at 20:00, each done; on Dec 15 at 12:00 every 3 days instead
  const plantsDone = [];
  for (let d = 1; d <= 13; d += 2) plantsDone.push(at(2026, 12, d, 20, 30));
  const plants = a.normalizeRoutine({
    id: 'w',
    name: 'w',
    kind: 'days',
    every: 2,
    time: '20:00',
    createdAt: at(2026, 12, 1, 6),
    start: at(2026, 12, 1, 6),
    done: plantsDone,
  });
  const before = { ...plants };
  Object.assign(plants, { every: 3 });
  a.changeRoutineRhythm(plants, before, t('2026-12-15T12:00:00'));
  r.everyChanged = brief(a.routineState(plants, t('2026-12-15T12:01:00')));
  r.everyChangedLater = f(a.routineTurnAfter(plants, t('2026-12-16T20:00:00')));
  // Only the time: the count of days goes on, the same day's turn is that turn moved
  const plants2 = a.normalizeRoutine({
    ...plants,
    every: 2,
    past: [],
    time: '20:00',
    start: at(2026, 12, 1, 6),
  });
  const before2 = { ...plants2 };
  Object.assign(plants2, { time: '21:00' });
  a.changeRoutineRhythm(plants2, before2, t('2026-12-13T20:40:00'));
  r.timeMoved = brief(a.routineState(plants2, t('2026-12-13T21:30:00')));
  r.timeMovedNext = f(a.routineTurnAfter(plants2, t('2026-12-14T00:00:00')));
  // Edited after the new time has passed today: today's turn does not open at once
  const daily = a.normalizeRoutine({
    id: 'd',
    name: 'd',
    kind: 'daily',
    time: '20:00',
    createdAt: at(2026, 12, 1, 6),
    done: [at(2026, 12, 14, 20, 30)],
  });
  const before3 = { ...daily };
  Object.assign(daily, { kind: 'days', every: 2, time: '09:00' });
  a.changeRoutineRhythm(daily, before3, t('2026-12-15T12:00:00'));
  r.editedAfterTime = brief(a.routineState(daily, t('2026-12-15T12:01:00')));

  // ---- The tasks' count is what the page lists (an empty open task too) ----
  const stamp = new Date().toISOString();
  const box = document.createElement('div');
  box.innerHTML = a.checklistItemHtml('') + a.checklistItemHtml('done task');
  box.querySelectorAll('input')[1].setAttribute('checked', 'checked');
  a.notes.splice(0);
  a.notes.push({
    id: 't1',
    title: 't1',
    content: `<div class="checklist">${box.innerHTML}</div>`,
    createdAt: stamp,
    updatedAt: stamp,
    tags: [],
    history: [],
  });
  a.looseTasks = [];
  a.showDoneTasks = false;
  a.renderTodosSections();
  r.tasks = [a.openTaskCount(), a.todosSectionsContainer.querySelectorAll('.task-row').length];

  // ---- The year in review counts moods as the overview does ----
  a.settings.lockedMoodInOverview = false;
  const note = (id, mood, isLocked) => ({
    id,
    title: id,
    content: '<p>x</p>',
    createdAt: '2026-05-01T10:00:00',
    updatedAt: stamp,
    tags: [],
    history: [],
    mood,
    isLocked,
  });
  a.notes.splice(0);
  a.notes.push(
    note('y1', 'happy', false),
    note('y2', 'sad', true),
    note('y3', 'sad', true),
    note('y4', 'sad', false),
    note('y5', 'happy', false)
  );
  const year = a.yearSummary(2026);
  r.yearMood = [year.topMood.key, year.topMood.count, year.topMood.share];
  a.settings.lockedMoodInOverview = true;
  const yearAll = a.yearSummary(2026);
  r.yearMoodAll = [yearAll.topMood.key, yearAll.topMood.count, yearAll.topMood.share];
  a.notes.splice(0);

  // ---- A monthly reminder without its stored day ----
  const reminder = {
    id: 'm',
    recurrence: 'monthly',
    datetime: new Date(2027, 0, 31, 9).toISOString(),
    dismissed: false,
  };
  const months = [];
  for (let i = 0; i < 3; i++) {
    a.scheduleNextOccurrence(reminder, new Date(reminder.datetime));
    months.push(f(new Date(reminder.datetime)));
  }
  r.monthly = months;
  return r;
}

export const expected = {
  pausedResumed: {
    current: '12-1 09:00',
    next: '12-2 09:00',
    streak: 21,
    rate: 100,
    trail: ['none', 'none', 'none', 'none', 'none', 'none', 'done'],
  },
  stillPaused: {
    current: null,
    next: '12-2 09:00',
    streak: 20,
    rate: 100,
    trail: ['none', 'none', 'none', 'none', 'none', 'none', 'none'],
  },
  legacyPauses: [['11-20 09:00', null]],
  toggled: [true],
  doneTimes: ['12-14 00:40', '12-15 00:40'],
  rate40: [40, 100],
  everyChanged: {
    current: '12-13 20:00',
    next: '12-16 20:00',
    streak: 7,
    rate: 100,
    trail: ['done', 'done', 'done', 'done', 'done', 'done', 'done'],
  },
  everyChangedLater: '12-19 20:00',
  timeMoved: {
    current: '12-13 20:00',
    next: '12-15 21:00',
    streak: 7,
    rate: 100,
    trail: ['done', 'done', 'done', 'done', 'done', 'done', 'done'],
  },
  timeMovedNext: '12-15 21:00',
  editedAfterTime: {
    current: '12-14 20:00',
    next: '12-16 09:00',
    streak: 1,
    rate: 7,
    trail: ['missed', 'missed', 'missed', 'missed', 'missed', 'missed', 'done'],
  },
  tasks: [1, 1],
  yearMood: ['happy', 2, 67],
  yearMoodAll: ['sad', 3, 60],
  monthly: ['2-28 09:00', '3-31 09:00', '4-30 09:00'],
};
