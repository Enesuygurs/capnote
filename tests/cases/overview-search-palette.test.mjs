// The overview's last-year map (a square per day up to today, its step from the day's writing, the
// active days in its header), the streak across a day the clocks change, the calendar's day list
// without a closed locked folder's notes; the search results grouped by title and text with the
// search marked; Turkish letters found in the English UI; the command palette (Ctrl+K) finding
// notes, pages and commands, Enter opening the one in use and Escape closing it

export async function run() {
  const a = window.app;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  a.dashboardToday = '2026-06-15T12:00:00';
  a.calendarDate = null;
  a.calendarSelectedDay = null;
  const make = (title, html, day) => {
    a.createNewNote();
    a.noteTitle.value = title;
    a.richEditor.innerHTML = html;
    a.saveNote(true);
    const note = a.currentNote;
    const at = new Date(`${day}T09:00:00`).toISOString();
    note.createdAt = at;
    note.updatedAt = at;
    note.history = [{ type: 'created', ts: at }];
    return note;
  };
  const trip = make('Tatil planı', '<p>Haziranda Kaş, otel ve uçuş.</p>', '2026-06-15');
  const road = make('Yol haritası', '<p>Ürün planı ve öncelikler.</p>', '2026-06-14');
  const city = make('İzmir', '<p>Kordon</p>', '2026-06-13');
  // Four more writings on the 14th: the darkest step
  road.history.push(
    ...[10, 11, 12, 13].map((h) => ({ type: 'edited', ts: `2026-06-14T${h}:00:00.000Z` }))
  );
  a.showWelcome();

  const cell = (key) => document.querySelector(`#yearCard .heatmap-day[data-day="${key}"]`);
  const result = {
    yearDays: document.querySelectorAll('#yearCard .heatmap-day[data-day]').length > 360,
    afterToday: !!cell('2026-06-16'),
    today: cell('2026-06-15').classList.contains('is-today'),
    steps: ['2026-06-15', '2026-06-14', '2026-06-12'].map((k) => cell(k).dataset.level),
    facts: document.querySelector('#yearCard .year-facts').textContent,
    weekCardGone: !document.getElementById('weekCard'),
  };

  // The streak over the night the clocks go back an hour: a day is still a day
  const days = new Set(['2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26']);
  result.streak = a.writingStreaks(days, new Date('2026-10-26T00:30:00')).current;

  // A closed locked folder's note is not in the calendar's list of its day
  const secret = make('Gizli', '<p>x</p>', '2026-06-15');
  const hidden = a.isNoteHiddenByFolderLock;
  a.isNoteHiddenByFolderLock = (n) => n.id === secret.id || hidden.call(a, n);
  result.dayNotes = a.notesOfDay('2026-06-15').map((n) => n.title);
  a.isNoteHiddenByFolderLock = hidden;
  a.notes = a.notes.filter((n) => n.id !== secret.id);

  // Search results: found by title first, then in the text; the places are notched in the maps
  a.selectNote(trip);
  a.searchInput.value = 'plan';
  a.searchNotes();
  const box = document.getElementById('searchResults');
  result.search = {
    shown: !box.classList.contains('hidden'),
    listHidden: document.querySelector('.sidebar-nav').classList.contains('hidden'),
    rows: [...box.children].map((e) =>
      e.classList.contains('search-result')
        ? e.querySelector('.search-result-title').textContent
        : e.textContent
    ),
    places: [...box.querySelectorAll('.search-result')].map((row) => [
      row.querySelectorAll('.search-map i').length,
      row.querySelector('.search-result-count').textContent,
    ]),
    active: box.querySelector('.search-result.active')?.textContent.startsWith('Tatil'),
  };
  box.querySelectorAll('.search-result')[1].click();
  result.search.opened = a.currentNote.title;
  a.searchInput.value = '';
  a.searchNotes();
  result.search.back = box.classList.contains('hidden');

  // "izmir" finds "İzmir" in the English UI too
  const locale = a.getLocale;
  a.getLocale = () => 'en-US';
  result.englishTurkishI = a.notes
    .filter((n) => a.noteMatchesSearch(n, a.normalizeForSearch('izmir')))
    .map((n) => n.title);
  a.getLocale = locale;

  // The command palette
  document.activeElement?.blur();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
  const input = document.querySelector('.palette-input');
  const typeIn = (text) => {
    input.value = text;
    input.dispatchEvent(new Event('input'));
  };
  const rows = () =>
    [...document.querySelectorAll('.palette-row')].map(
      (r) => r.dataset.kind + ':' + r.querySelector('.palette-label').textContent
    );
  const press = (key) => input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  result.palette = { open: a.isPaletteOpen(), focused: document.activeElement === input };
  typeIn('plan');
  result.palette.notes = rows();
  typeIn('rutin');
  result.palette.pages = rows();
  typeIn('ayar');
  result.palette.commands = rows();
  typeIn('plan');
  press('ArrowDown');
  press('Enter');
  await wait(50);
  result.palette.opened = [a.isPaletteOpen(), a.currentNote.title];
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
  press('Escape');
  result.palette.escaped = a.isPaletteOpen();
  void city;
  return result;
}

export const expected = {
  yearDays: true,
  afterToday: false,
  today: true,
  steps: ['1', '4', '0'],
  facts: '3 günde yazıldı · Süren seri 3 gün · En uzun seri 3 gün',
  weekCardGone: true,
  streak: 4,
  dayNotes: ['Tatil planı'],
  search: {
    shown: true,
    listHidden: true,
    rows: ['Bulunan notlar2', 'Tatil planı', 'Yol haritası'],
    places: [
      [1, '1'],
      [1, '1'],
    ],
    active: true,
    opened: 'Yol haritası',
    back: true,
  },
  englishTurkishI: ['İzmir'],
  palette: {
    open: true,
    focused: true,
    notes: ['note:Tatil planı', 'note:Yol haritası'],
    pages: ['page:Rutinler'],
    commands: ['command:Ayarlar'],
    opened: [false, 'Yol haritası'],
    escaped: false,
  },
};
