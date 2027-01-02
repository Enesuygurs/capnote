// The overview's figures with the writing streak (writing yesterday keeps it going), and the calendar
// page: each day's notes and mood, the chosen day's panel, the months

export async function run() {
  const a = window.app;
  a.dashboardToday = '2026-06-15T12:00:00';
  a.calendarDate = null;
  a.calendarSelectedDay = null;
  const make = (title, day, mood, words) => {
    a.createNewNote();
    a.noteTitle.value = title;
    a.richEditor.innerHTML = `<p>${'word '.repeat(words)}</p>`;
    a.selectedMood = mood;
    a.selectedWeather = mood === 'happy' ? 'sunny' : null;
    a.saveNote(true);
    const note = a.currentNote;
    const at = new Date(`${day}T09:00:00`).toISOString();
    note.createdAt = at;
    note.updatedAt = at;
    note.moodAt = at;
    note.history = [{ type: 'created', ts: at }];
    return note;
  };
  make('Today', '2026-06-15', 'happy', 10);
  make('Yesterday', '2026-06-14', 'sad', 20);
  make('Two days ago', '2026-06-13', 'happy', 30);
  make('Earlier', '2026-06-10', null, 40);
  make('Last month', '2026-05-20', 'tired', 100);
  a.showWelcome();

  const tile = (key) =>
    a.statTiles.querySelector(`[data-stat="${key}"] .stat-tile-value`).textContent;
  const result = {
    overviewShown: !a.dashboard.classList.contains('hidden'),
    tiles: {
      notes: tile('notes'),
      activeDays: tile('activeDays'),
      streak: tile('streak'),
      doneTasks: tile('doneTasks'),
      wordsLast30Days: tile('wordsLast30Days'),
    },
    longest: a.writingStreaks().longest,
  };

  // The calendar page: each day's notes and mood, a day's panel, a note opened from it
  a.showCalendarPage();
  const day = (key) => document.querySelector(`#calPageGrid .cal-cell[data-day="${key}"]`);
  result.todayMood = day('2026-06-15').dataset.tone;
  result.plainDay = [
    day('2026-06-10').dataset.tone,
    day('2026-06-10').textContent.includes('Earlier'),
  ];
  result.isToday = day('2026-06-15').classList.contains('is-today');
  day('2026-06-14').click();
  const panel = document.getElementById('calPageDay');
  result.dayPanel = [
    panel.querySelector('.cal-day-num').textContent,
    panel.textContent.includes('Yesterday'),
    panel.textContent.includes('Two days ago'),
  ];
  a.moveCalendarPage(-1);
  result.previousMonthMood = day('2026-05-20').dataset.tone;
  a.moveCalendarPage(0);
  result.backToJune = document.getElementById('calPageTitle').textContent;

  // Not writing yesterday or today ends the streak
  a.dashboardToday = '2026-06-18T12:00:00';
  result.streakAfterBreak = a.writingStreaks().current;
  return result;
}

export const expected = {
  overviewShown: true,
  tiles: { notes: '5', activeDays: '5', streak: '3', doneTasks: '0', wordsLast30Days: '200' },
  longest: 3,
  todayMood: 'happy',
  plainDay: [null, true],
  isToday: true,
  dayPanel: ['14', true, false],
  previousMonthMood: 'tired',
  backToJune: 'Haziran 2026',
  streakAfterBreak: 0,
};
