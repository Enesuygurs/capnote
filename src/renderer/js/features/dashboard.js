// The home page once there are notes: numbers about the writing (notes, active days, the writing
// streak, words this month), a calendar with each day's mood, how moods and weather are spread,
// and the words written per month. A note belongs to the day it was created.

import { i18n } from '../i18n.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS_CHARTED = 12;
// The open tasks shown on the overview's list of today (the rest: "N more tasks")
const AGENDA_TASKS = 5;

export class DashboardFeature {
  // "Now" for the overview; tests set dashboardToday to see a fixed day
  dashboardNow() {
    return this.dashboardToday ? new Date(this.dashboardToday) : new Date();
  }

  dayKey(date) {
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // Days the user wrote on: a note created, or edited (from its history), that day
  writingDays() {
    const days = new Set();
    this.notes.forEach((note) => {
      if (note.createdAt) days.add(this.dayKey(note.createdAt));
      (note.history || []).forEach((entry) => entry.ts && days.add(this.dayKey(entry.ts)));
    });
    return days;
  }

  // The streak goes on while yesterday or today has writing; the longest is the best run ever
  writingStreaks(days = this.writingDays(), today = this.dashboardNow()) {
    const has = (date) => days.has(this.dayKey(date));
    let current = 0;
    // Back a calendar day at a time (a day is not always 24 hours where the clocks change)
    const back = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1, 12);
    let cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    if (!has(cursor)) cursor = back(cursor);
    while (has(cursor)) {
      current += 1;
      cursor = back(cursor);
    }
    let longest = 0;
    let run = 0;
    let previous = null;
    [...days].sort().forEach((key) => {
      const date = new Date(`${key}T12:00:00`);
      run = previous && Math.round((date - previous) / DAY_MS) === 1 ? run + 1 : 1;
      longest = Math.max(longest, run);
      previous = date;
    });
    return { current, longest };
  }

  // Words of the notes created in each of the last months, oldest first
  monthlyWords(count = MONTHS_CHARTED, today = this.dashboardNow()) {
    const months = [];
    for (let i = count - 1; i >= 0; i--) {
      const start = new Date(today.getFullYear(), today.getMonth() - i, 1);
      months.push({ year: start.getFullYear(), month: start.getMonth(), words: 0 });
    }
    this.notes.forEach((note) => {
      const created = new Date(note.createdAt);
      const slot = months.find(
        (m) => m.year === created.getFullYear() && m.month === created.getMonth()
      );
      if (slot) slot.words += note.wordCount || 0;
    });
    return months;
  }

  // Whether a note's mood and weather count in the overview (a locked note's only when the
  // setting allows it)
  moodCounts(note) {
    return !note.isLocked || this.settings.lockedMoodInOverview !== false;
  }

  // How many notes have each mood (or weather), most first (all notes, or the ones given)
  spreadOf(field, findButton, notes = this.notes) {
    const counts = new Map();
    notes.forEach((note) => {
      if (!this.moodCounts(note)) return;
      if (note[field]) counts.set(note[field], (counts.get(note[field]) || 0) + 1);
    });
    return [...counts.entries()]
      .map(([key, count]) => ({ key, count, button: findButton.call(this, key) }))
      .filter((entry) => entry.button)
      .sort((x, y) => y.count - x.count);
  }

  renderDashboard() {
    const locale = this.getLocale();
    this.dashboardDate.textContent = this.dashboardNow().toLocaleDateString(locale, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    this.renderStatTiles();
    this.renderTodayCard();
    this.renderAgendaCard();
    this.renderDayFlow();
    // The calendar draws the chosen day's notes and the mood and weather cards with it
    this.renderCalendar();
    this.renderWordsChart();
  }

  // Mood and weather over all notes, or over the chosen day's when a day is chosen in the
  // calendar; the cards' headers then name the day
  renderSpreads() {
    const key = this.calendarSelectedDay;
    const notes = key ? this.notesOfDay(key) : this.notes;
    const day = key
      ? new Date(`${key}T12:00:00`).toLocaleDateString(this.getLocale(), {
          day: 'numeric',
          month: 'long',
        })
      : null;
    this.renderBarList(
      this.moodChart,
      this.spreadOf('mood', this.findMoodButton, notes),
      'mood',
      this.moodTotal,
      day
    );
    this.renderBarList(
      this.weatherChart,
      this.spreadOf('weather', this.findWeatherButton, notes),
      'weather',
      this.weatherTotal,
      day
    );
  }

  renderStatTiles() {
    const days = this.writingDays();
    const { current, longest } = this.writingStreaks(days);
    const now = this.dashboardNow();
    // Words of the notes written in the last 30 days, today among them (a calendar month would
    // show next to nothing in its first days)
    const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
    const wordsLast30Days = this.notes
      .filter((n) => new Date(n.createdAt) >= since)
      .reduce((sum, n) => sum + (n.wordCount || 0), 0);
    // Each figure has its own icon color
    const tiles = [
      ['notes', this.notes.length, 'fa-file-lines', 'blue'],
      ['activeDays', days.size, 'fa-calendar-check', 'green'],
      ['streak', current, 'fa-fire', 'amber'],
      ['longestStreak', longest, 'fa-trophy', 'violet'],
      ['wordsLast30Days', wordsLast30Days, 'fa-pen-nib', 'rose'],
    ];
    this.renderYearStrip(current, longest);
    this.statTiles.innerHTML = '';
    tiles.forEach(([key, value, icon, tone]) => {
      const tile = document.createElement('div');
      tile.className = 'stat-tile';
      tile.dataset.stat = key;
      tile.innerHTML = `<i class="fas ${icon} tone-${tone}"></i><span class="stat-tile-value"></span><span class="stat-tile-label"></span>`;
      tile.querySelector('.stat-tile-value').textContent = value.toLocaleString(this.getLocale());
      tile.querySelector('.stat-tile-label').textContent = i18n.t(`dashboard.${key}`);
      this.statTiles.appendChild(tile);
    });
  }

  // The top card: a greeting with the day and the streak; the open tasks, the routines with a turn
  // left today and the reminders still to come today, each in its page's color; a new note
  renderTodayCard() {
    const card = document.getElementById('todayCard');
    if (!card) return;
    const now = this.dashboardNow();
    const hour = now.getHours();
    const part =
      hour >= 5 && hour < 12
        ? 'morning'
        : hour >= 12 && hour < 18
          ? 'afternoon'
          : hour >= 18 && hour < 22
            ? 'evening'
            : 'night';
    const { current } = this.writingStreaks(this.writingDays());
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const reminders = (this.reminders || []).filter((r) => {
      const at = new Date(r.datetime);
      return !r.dismissed && at > now && at < end;
    }).length;
    const routines = (this.routines || []).filter((r) => this.routineLeftToday(r, now)).length;
    card.innerHTML = `<div class="today-text"><h3 class="today-title"></h3><p class="today-sub"></p><div class="today-chips"></div></div><button type="button" class="btn-primary btn-small today-new"><i class="fas fa-pen-to-square"></i><span></span></button>`;
    card.querySelector('.today-title').textContent =
      `${i18n.t(`profile.greeting.${part}`)} ${i18n.t('dashboard.todayQuestion')}`;
    const day = now.toLocaleDateString(this.getLocale(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    card.querySelector('.today-sub').textContent = `${day} · ${
      current
        ? i18n.t('dashboard.todayStreak', { count: current })
        : i18n.t('dashboard.todayNoStreak')
    }`;
    const chips = card.querySelector('.today-chips');
    [
      ['todos', this.openTaskCount(), 'fa-list-check', 'todayTasks'],
      ['routines', routines, 'fa-repeat', 'todayRoutines'],
      ['reminders', reminders, 'fa-bell', 'todayReminders'],
    ].forEach(([kind, count, icon, label]) => {
      const chip = document.createElement('span');
      chip.className = 'today-chip';
      chip.dataset.kind = kind;
      chip.innerHTML = `<i class="fas ${icon}"></i><span><b></b> </span>`;
      chip.querySelector('b').textContent = count.toLocaleString(this.getLocale());
      chip.querySelector('span').append(i18n.t(`dashboard.${label}`));
      chips.appendChild(chip);
    });
    const add = card.querySelector('.today-new');
    add.querySelector('span').textContent = i18n.t('dashboard.todayNewNote');
    add.addEventListener('click', () => this.createNewNote());
  }

  // Today's list, under the figures: at the left the open tasks (the first five, each with its
  // note, in its folder's color; ticked here, ticked in the note), at the right the routines of
  // the day (ticked here, their last seven days beside them) and the reminders still to come today
  renderAgendaCard() {
    const card = document.getElementById('agendaCard');
    if (!card) return;
    const locale = this.getLocale();
    const now = this.dashboardNow();
    const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const today = dayStart(now).getTime();
    const isToday = (d) => !!d && dayStart(d).getTime() === today;
    card.innerHTML = `<div class="agenda-head"><h3 class="year-title"></h3><span class="agenda-date"></span></div><div class="agenda-body"><div class="agenda-col agenda-tasks"></div><div class="agenda-col agenda-side"></div></div>`;
    card.querySelector('.year-title').textContent = i18n.t('dashboard.agendaTitle');
    card.querySelector('.agenda-date').textContent = now.toLocaleDateString(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    const label = (key, count) => {
      const head = document.createElement('div');
      head.className = 'agenda-label';
      head.innerHTML = '<span></span><b></b>';
      head.firstChild.textContent = i18n.t(key);
      head.lastChild.textContent = count;
      return head;
    };
    const redraw = (delay = 0) =>
      setTimeout(() => {
        this.renderAgendaCard();
        this.renderDayFlow();
        this.renderTodayCard();
      }, delay);

    // The open tasks: the notes' (the latest edited note first), then those without a note
    const open = [];
    this.taskNotes()
      .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt))
      .forEach((note) =>
        this.tasksOfNote(note)
          .filter((t) => !t.done && t.text)
          .forEach((task) => open.push({ note, task }))
      );
    (this.looseTasks || []).filter((t) => !t.done).forEach((task) => open.push({ task }));
    const tasks = card.querySelector('.agenda-tasks');
    tasks.appendChild(label('dashboard.agendaTasks', open.length));
    if (!open.length) {
      const none = document.createElement('p');
      none.className = 'agenda-empty';
      none.textContent = i18n.t('dashboard.agendaNoTasks');
      tasks.appendChild(none);
    }
    open.slice(0, AGENDA_TASKS).forEach(({ note, task }) => {
      const row = document.createElement('label');
      row.className = 'task-row agenda-task';
      if (task.priority) row.dataset.priority = task.priority;
      row.innerHTML = '<input type="checkbox"><span></span><small class="agenda-source"></small>';
      row.querySelector('span').textContent = task.text;
      const source = row.querySelector('.agenda-source');
      const folder = note?.folderId ? this.folderById?.(note.folderId) : null;
      if (folder) source.style.setProperty('--source-tone', this.safeColor(folder.color));
      source.classList.toggle('has-folder', !!folder);
      source.textContent = note ? this.displayTitle(note) : i18n.t('dashboard.agendaLoose');
      const box = row.querySelector('input');
      box.addEventListener('change', async () => {
        row.classList.toggle('is-done', box.checked);
        if (note) await this.setTaskDone(note, task, box.checked);
        else {
          task.done = box.checked;
          await this.saveLooseTasks();
          this.updateTodosCount();
          this.renderTodosSections?.();
        }
        redraw(450);
      });
      tasks.appendChild(row);
    });
    if (open.length > AGENDA_TASKS) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'agenda-more';
      more.textContent = i18n.t('dashboard.agendaMoreTasks', {
        count: open.length - AGENDA_TASKS,
      });
      more.addEventListener('click', () => document.getElementById('todosNav')?.click());
      tasks.appendChild(more);
    }

    // The routines of the day: one waiting, or one whose turn is today
    const side = card.querySelector('.agenda-side');
    const plan = (this.routines || [])
      .filter((r) => !r.paused)
      .map((r) => ({ r, state: this.routineState(r, now) }))
      .filter(
        ({ state }) =>
          (state.current && !state.done) || isToday(state.current) || isToday(state.next)
      );
    // The pill counts the ticked ones among those shown
    const doneToday = plan.filter(({ state }) => state.done).length;
    side.appendChild(label('dashboard.agendaRoutines', `${doneToday}/${plan.length}`));
    if (!plan.length) {
      const none = document.createElement('p');
      none.className = 'agenda-empty';
      none.textContent = i18n.t('dashboard.agendaNoRoutines');
      side.appendChild(none);
    }
    plan.forEach(({ r, state }) => {
      const row = document.createElement('div');
      row.className = `agenda-routine tone-${r.tone}`;
      row.classList.toggle('is-done', state.done);
      row.innerHTML =
        '<button type="button" class="agenda-check"><i class="fas fa-check"></i></button><span class="agenda-routine-name"></span><span class="agenda-trail" aria-hidden="true"></span>';
      row.querySelector('.agenda-routine-name').textContent = r.name;
      const check = row.querySelector('.agenda-check');
      check.disabled = !state.current;
      const text = i18n.t(state.done ? 'routines.undo' : 'routines.markDone');
      check.title = text;
      check.setAttribute('aria-label', text);
      check.setAttribute('aria-pressed', String(state.done));
      check.addEventListener('click', async () => {
        await this.toggleRoutineDone(r.id);
        redraw();
      });
      const trail = row.querySelector('.agenda-trail');
      state.trail.forEach((s) => {
        const day = document.createElement('i');
        day.className = `is-${s}`;
        trail.appendChild(day);
      });
      side.appendChild(row);
    });

    // The reminders still to come today, the soonest first
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const reminders = (this.reminders || [])
      .filter((r) => {
        const at = new Date(r.datetime);
        return !r.dismissed && at > now && at < end;
      })
      .sort((a, b) => new Date(a.datetime) - new Date(b.datetime));
    if (!reminders.length) return;
    side.appendChild(label('dashboard.agendaReminders', reminders.length));
    reminders.forEach((r) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'agenda-reminder';
      row.innerHTML =
        '<span class="agenda-reminder-icon"><i class="fas fa-bell"></i></span><span class="agenda-reminder-title"></span><b class="agenda-reminder-time"></b>';
      row.querySelector('.agenda-reminder-title').textContent = this.titleForNote(
        r.noteId,
        r.noteTitle
      );
      row.querySelector('.agenda-reminder-time').textContent = new Date(
        r.datetime
      ).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
      const note = this.notes.find((n) => n.id === r.noteId);
      if (note) row.addEventListener('click', () => this.selectNote(note));
      else row.disabled = true;
      side.appendChild(row);
    });
  }

  // The day as it went: the notes written (when, for how long, how many words), the routines done
  // and the reminders, in the order of their time, a line marking now, then what is still to come
  // today (the routines waiting, the reminders later). The time of each at the left, a dot in its
  // kind's color on the line; a note opens from its row. Under it what the day came to.
  renderDayFlow() {
    const card = document.getElementById('dayFlowCard');
    if (!card) return;
    const locale = this.getLocale();
    const now = this.dashboardNow();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
    const inDay = (t) => t >= start && t < end;
    const time = (d) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    const items = [];

    // Writing: a note created or edited today, from its first time today to its last
    let wordsToday = 0;
    this.notes.forEach((note) => {
      if (note.isArchived || this.isNoteHiddenByFolderLock(note)) return;
      const created = new Date(note.createdAt);
      const edits = (note.history || [])
        .filter((h) => h.type === 'updated' && h.ts && inDay(new Date(h.ts)))
        .map((h) => ({ at: new Date(h.ts), version: h.version }));
      const times = [...(inDay(created) ? [created] : []), ...edits.map((e) => e.at)].sort(
        (a, b) => a - b
      );
      if (!times.length) return;
      // The words added today: all of a note made today; for an older one, against its text from
      // before today's first edit (when that version is still kept)
      let words = null;
      if (inDay(created)) words = note.wordCount || 0;
      else if (edits[0]?.version && !this.isNoteLockedForView(note)) {
        const before = edits[0].version.isMarkdown
          ? (edits[0].version.content || '').split(/\s+/).filter(Boolean).length
          : this.countWordsAndCharsFromHtml(edits[0].version.content || '').words;
        words = (note.wordCount || 0) - before;
      }
      if (words > 0) wordsToday += words;
      items.push({ kind: 'write', at: times[0], until: times[times.length - 1], note, words });
    });

    // Routines: each one done today; the ones still waiting today, at their turn
    let routinesDone = 0;
    let routinesPlanned = 0;
    (this.routines || [])
      .filter((r) => !r.paused)
      .forEach((r) => {
        const state = this.routineState(r, now);
        const doneTimes = (r.done || []).map((iso) => new Date(iso)).filter(inDay);
        doneTimes.forEach((at) => items.push({ kind: 'routine', at, routine: r, done: true }));
        routinesDone += doneTimes.length ? 1 : 0;
        const waiting = state.current && !state.done;
        const later = state.next && inDay(state.next) && state.next > now;
        if (doneTimes.length || waiting || later) routinesPlanned += 1;
        // One still waiting: right after now, with no time of its own (its turn may have begun
        // before today)
        if (waiting && !doneTimes.length)
          items.push({
            kind: 'routine',
            at: new Date(now.getTime() + 1),
            routine: r,
            waiting: true,
          });
        else if (later) items.push({ kind: 'routine', at: state.next, routine: r, upcoming: true });
      });

    // Reminders of today, those gone by and those to come
    (this.reminders || []).forEach((r) => {
      const at = new Date(r.datetime);
      if (inDay(at)) items.push({ kind: 'reminder', at, reminder: r });
    });

    items.sort((a, b) => a.at - b.at);

    card.innerHTML = `<div class="flow-head"><h3 class="year-title"></h3><span class="flow-legend"></span></div><ol class="flow-list"></ol><div class="flow-foot"></div>`;
    card.querySelector('.year-title').textContent = i18n.t('dashboard.flowTitle');
    const legend = card.querySelector('.flow-legend');
    ['write', 'routine', 'reminder'].forEach((kind) => {
      const key = document.createElement('span');
      key.className = `flow-key is-${kind}`;
      key.textContent = i18n.t(`dashboard.flow_${kind}`);
      legend.appendChild(key);
    });
    const list = card.querySelector('.flow-list');
    const nowRow = document.createElement('li');
    nowRow.className = 'flow-now';
    nowRow.innerHTML = '<span class="flow-time"></span><span class="flow-now-line"></span><b></b>';
    nowRow.querySelector('.flow-time').textContent = time(now);
    nowRow.querySelector('b').textContent = i18n.t('dashboard.flowNow');

    let placedNow = false;
    const placeNow = () => {
      if (placedNow) return;
      list.appendChild(nowRow);
      placedNow = true;
    };
    if (!items.some((item) => item.at <= now)) {
      const none = document.createElement('li');
      none.className = 'flow-empty';
      none.textContent = i18n.t('dashboard.flowEmpty');
      list.appendChild(none);
    }
    items.forEach((item) => {
      const future = item.at > now;
      if (future) placeNow();
      const row = document.createElement('li');
      row.className = `flow-item is-${item.kind}`;
      row.classList.toggle('is-future', (future && !item.waiting) || !!item.upcoming);
      row.innerHTML =
        '<span class="flow-time"></span><span class="flow-dot"></span><div class="flow-body"><div class="flow-text"><div class="flow-line"><span class="flow-title"></span><span class="flow-tag"></span></div><div class="flow-meta"></div></div><span class="flow-side"></span></div>';
      row.querySelector('.flow-time').textContent = item.waiting ? '' : time(item.at);
      const title = row.querySelector('.flow-title');
      const tag = row.querySelector('.flow-tag');
      const meta = row.querySelector('.flow-meta');
      const side = row.querySelector('.flow-side');
      if (item.kind === 'write') {
        title.textContent = this.displayTitle(item.note);
        const folder = item.note.folderId ? this.folderById?.(item.note.folderId) : null;
        if (folder) {
          const place = document.createElement('span');
          place.className = 'flow-folder';
          place.style.setProperty('--folder-tone', this.safeColor(folder.color));
          place.textContent = this.folderDisplayName?.(folder) || folder.name;
          meta.appendChild(place);
        }
        const span =
          item.until - item.at >= 60000 ? `${time(item.at)}–${time(item.until)}` : time(item.at);
        meta.append(span);
        if (item.words > 0)
          side.textContent = i18n.t('dashboard.flowWords', {
            count: item.words.toLocaleString(locale),
          });
        row.classList.add('is-link');
        row.addEventListener('click', () => this.selectNote(item.note));
      } else if (item.kind === 'routine') {
        row.classList.add(`tone-${item.routine.tone}`);
        row.classList.toggle('is-done', !!item.done);
        title.textContent = item.routine.name;
        tag.textContent = i18n.t('dashboard.flow_routine');
        meta.textContent = item.done
          ? i18n.t('dashboard.flowDone')
          : item.upcoming
            ? this.routineRhythmText(item.routine)
            : i18n.t('dashboard.flowWaiting');
      } else {
        const r = item.reminder;
        title.textContent = this.titleForNote(r.noteId, r.noteTitle);
        tag.textContent = i18n.t('dashboard.flow_reminder');
        if (future) {
          const minutes = Math.round((item.at - now) / 60000);
          side.textContent =
            minutes < 60
              ? i18n.t('dashboard.flowInMinutes', { count: minutes })
              : i18n.t('dashboard.flowInHours', { count: Math.round(minutes / 60) });
        }
        const note = this.notes.find((n) => n.id === r.noteId);
        if (note) {
          row.classList.add('is-link');
          row.addEventListener('click', () => this.selectNote(note));
        }
      }
      if (!tag.textContent) tag.remove();
      if (!meta.textContent && !meta.children.length) meta.remove();
      list.appendChild(row);
    });
    placeNow();

    const foot = card.querySelector('.flow-foot');
    [
      ['write', i18n.t('dashboard.flowFootWords', { count: wordsToday.toLocaleString(locale) })],
      [
        'routine',
        i18n.t('dashboard.flowFootRoutines', { done: routinesDone, count: routinesPlanned }),
      ],
      [
        'reminder',
        i18n.t('dashboard.flowFootReminders', {
          count: items.filter((i) => i.kind === 'reminder').length,
        }),
      ],
    ].forEach(([kind, text]) => {
      const part = document.createElement('span');
      part.className = `flow-key is-${kind}`;
      part.textContent = text;
      foot.appendChild(part);
    });
  }

  // The last year, a square per day with the weeks as columns (Monday on top), today last: the
  // accent in four steps for how many notes were written that day (created or edited), a faint
  // field for a day without writing. The header tells the active days and the streaks; month
  // names above, Mon / Wed / Fri on the left, a legend at the right; each square tells its day.
  renderYearStrip(current, longest) {
    const card = document.getElementById('yearCard');
    if (!card) return;
    const locale = this.getLocale();
    const now = this.dashboardNow();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    // Per day: the notes written (created or edited) and how many times there was writing, which
    // sets the square's step
    const perDay = new Map();
    const add = (key, note) => {
      const day = perDay.get(key) || { notes: new Set(), times: 0 };
      day.notes.add(note.id);
      day.times += 1;
      perDay.set(key, day);
    };
    // (the history's "created" entry is the creation itself, counted once)
    this.notes.forEach((note) => {
      const times = new Set([note.createdAt, ...(note.history || []).map((entry) => entry.ts)]);
      times.forEach((ts) => ts && add(this.dayKey(ts), note));
    });
    // 52 full weeks back from this week's Monday, then this week up to today
    const thisMonday = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - ((today.getDay() + 6) % 7)
    );
    const start = new Date(
      thisMonday.getFullYear(),
      thisMonday.getMonth(),
      thisMonday.getDate() - 52 * 7
    );
    const weeks = 53;

    const head = document.createElement('div');
    head.className = 'year-head';
    const title = document.createElement('h3');
    title.className = 'year-title';
    title.textContent = i18n.t('dashboard.lastYear');
    const facts = document.createElement('span');
    facts.className = 'year-facts';
    const legend = document.createElement('span');
    legend.className = 'heatmap-legend';
    legend.innerHTML = `<span></span>${[0, 1, 2, 3, 4].map((l) => `<span class="heatmap-day" data-level="${l}"></span>`).join('')}<span></span>`;
    legend.firstChild.textContent = i18n.t('summary.heatmapLess');
    legend.lastChild.textContent = i18n.t('summary.heatmapMore');

    const months = document.createElement('div');
    months.className = 'heatmap-months';
    const weekdays = document.createElement('div');
    weekdays.className = 'heatmap-weekdays';
    [0, 2, 4].forEach((offset) => {
      const label = document.createElement('span');
      label.style.gridRow = String(offset + 1);
      label.textContent = new Date(2024, 0, 1 + offset).toLocaleDateString(locale, {
        weekday: 'short',
      });
      weekdays.appendChild(label);
    });
    const grid = document.createElement('div');
    grid.className = 'heatmap-grid';
    let active = 0;
    for (let i = 0; i < weeks * 7; i++) {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const cell = document.createElement('span');
      cell.className = 'heatmap-day';
      if (date > today) {
        cell.classList.add('is-outside');
      } else {
        const key = this.dayKey(date);
        const day = perDay.get(key);
        const count = day ? day.notes.size : 0;
        if (count) active += 1;
        cell.dataset.level = day ? Math.min(4, day.times) : 0;
        cell.dataset.day = key;
        cell.classList.toggle('is-today', i === Math.round((today - start) / DAY_MS));
        const name = date.toLocaleDateString(locale, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
        cell.title = count
          ? `${name} · ${i18n.t('tags.notesCount', { count })}`
          : `${name} · ${i18n.t('summary.heatmapNone')}`;
        // A month's name over the week its first day is in (not over the first, cut-off week)
        if (date.getDate() === 1 && i >= 7 && i < (weeks - 2) * 7) {
          const label = document.createElement('span');
          label.style.gridColumn = `${Math.floor(i / 7) + 1} / span 4`;
          label.textContent = date.toLocaleDateString(locale, { month: 'short' });
          months.appendChild(label);
        }
      }
      grid.appendChild(cell);
    }
    facts.textContent = i18n.t('dashboard.lastYearFacts', {
      days: active.toLocaleString(locale),
      current,
      longest,
    });
    head.append(title, facts, legend);
    const body = document.createElement('div');
    body.className = 'heatmap-body';
    body.append(weekdays, grid);
    const map = document.createElement('div');
    map.className = 'summary-heatmap year-map';
    map.style.setProperty('--weeks', weeks);
    map.append(months, body);
    card.replaceChildren(head, map);
  }

  // ============ Calendar ============
  calendarMonth() {
    if (!this.calendarDate) {
      const now = this.dashboardNow();
      this.calendarDate = new Date(now.getFullYear(), now.getMonth(), 1);
    }
    return this.calendarDate;
  }

  moveCalendar(step) {
    const month = this.calendarMonth();
    this.calendarDate =
      step === 0
        ? new Date(this.dashboardNow().getFullYear(), this.dashboardNow().getMonth(), 1)
        : new Date(month.getFullYear(), month.getMonth() + step, 1);
    this.renderCalendar();
  }

  // A day's notes, as the calendar shows them: never the ones a closed locked folder hides
  notesOfDay(key) {
    return this.notes
      .filter((n) => this.dayKey(n.createdAt) === key && !this.isNoteHiddenByFolderLock(n))
      .sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt));
  }

  renderCalendar() {
    const locale = this.getLocale();
    const month = this.calendarMonth();
    this.calendarTitle.textContent = month.toLocaleDateString(locale, {
      month: 'long',
      year: 'numeric',
    });

    // Weeks start on Monday
    this.calendarWeekdays.innerHTML = '';
    for (let i = 0; i < 7; i++) {
      const day = new Date(2024, 0, 1 + i); // 1 January 2024 was a Monday
      const label = document.createElement('span');
      label.textContent = day.toLocaleDateString(locale, { weekday: 'short' });
      this.calendarWeekdays.appendChild(label);
    }

    const byDay = new Map();
    this.notes.forEach((note) => {
      if (this.isNoteHiddenByFolderLock(note)) return;
      const key = this.dayKey(note.createdAt);
      if (!byDay.has(key)) byDay.set(key, []);
      byDay.get(key).push(note);
    });
    const todayKey = this.dayKey(this.dashboardNow());
    const first = new Date(month);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);

    this.calendarGrid.innerHTML = '';
    for (let i = 0; i < 42; i++) {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = this.dayKey(date);
      const notes = byDay.get(key) || [];
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'calendar-day';
      cell.dataset.day = key;
      cell.classList.toggle('is-other-month', date.getMonth() !== month.getMonth());
      cell.classList.toggle('is-today', key === todayKey);
      cell.classList.toggle('is-selected', key === this.calendarSelectedDay);
      cell.classList.toggle('has-notes', notes.length > 0);
      const number = document.createElement('span');
      number.className = 'calendar-day-number';
      number.textContent = date.getDate();
      cell.appendChild(number);

      if (notes.length) {
        // The day's mood: the latest note of the day that has one
        const withMood = notes
          .filter((n) => n.mood && this.moodCounts(n))
          .sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt))[0];
        const button = withMood && this.findMoodButton(withMood.mood);
        const mark = document.createElement('span');
        mark.className = 'calendar-day-mark';
        if (button) {
          mark.dataset.tone = withMood.mood;
          cell.dataset.tone = withMood.mood;
          cell.classList.add('has-mood');
          mark.appendChild(button.querySelector('i').cloneNode());
        } else {
          mark.classList.add('is-dot');
        }
        cell.appendChild(mark);
        cell.title = [
          date.toLocaleDateString(locale, { day: 'numeric', month: 'long' }),
          i18n.t('tags.notesCount', { count: notes.length }),
          button ? button.title : null,
        ]
          .filter(Boolean)
          .join(' · ');
      }
      cell.addEventListener('click', () => this.selectCalendarDay(notes.length ? key : null));
      this.calendarGrid.appendChild(cell);
    }
    this.renderCalendarDay();
  }

  selectCalendarDay(key) {
    this.calendarSelectedDay = key === this.calendarSelectedDay ? null : key;
    this.calendarGrid.querySelectorAll('.calendar-day').forEach((cell) => {
      cell.classList.toggle('is-selected', cell.dataset.day === this.calendarSelectedDay);
    });
    this.renderCalendarDay();
  }

  // The notes of the chosen day, in the words card in place of the chart; choosing the day again
  // (or a day without notes) brings the chart back
  renderCalendarDay() {
    const key = this.calendarSelectedDay;
    const notes = key ? this.notesOfDay(key) : [];
    this.calendarDayNotes.classList.toggle('hidden', !notes.length);
    this.wordsCard?.classList.toggle('is-showing-day', notes.length > 0);
    this.renderSpreads();
    if (!notes.length) return;
    this.calendarDayLabel.textContent = `${new Date(`${key}T12:00:00`).toLocaleDateString(
      this.getLocale(),
      { weekday: 'long', day: 'numeric', month: 'long' }
    )} · ${i18n.t('tags.notesCount', { count: notes.length })}`;
    this.calendarDayList.innerHTML = '';
    notes.forEach((note) => this.calendarDayList.appendChild(this.dayNoteRow(note)));
  }

  // A note of a day: its mood, its title and the time it was written; it opens the note
  dayNoteRow(note) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'calendar-note';
    const icon = this.moodCounts(note) ? this.findMoodButton(note.mood)?.querySelector('i') : null;
    row.innerHTML =
      '<span class="calendar-note-mood"></span><span class="calendar-note-title"></span><span class="calendar-note-time"></span>';
    if (icon) {
      row.querySelector('.calendar-note-mood').dataset.tone = note.mood;
      row.querySelector('.calendar-note-mood').appendChild(icon.cloneNode());
    } else {
      // A note with no mood: a plain note icon, so its title is not left after an empty gap
      row.querySelector('.calendar-note-mood').innerHTML = '<i class="fas fa-file-lines"></i>';
    }
    row.querySelector('.calendar-note-title').textContent = this.displayTitle(note);
    row.querySelector('.calendar-note-time').textContent = new Date(
      note.createdAt
    ).toLocaleTimeString(this.getLocale(), { hour: '2-digit', minute: '2-digit' });
    row.addEventListener('click', () => this.selectNote(note));
    return row;
  }

  // ============ Charts ============
  // One bar per mood (or weather): its icon in its own color and its name say which it is;
  // the bars share one color, since they show one measure
  // Each mood (or weather) as a tile: its icon on a tint of its color, its name and share, and a
  // bar in its color; the card's header says how many notes have one, and for a chosen day, which
  // day it is
  renderBarList(container, entries, field, totalLabel, day = null) {
    container.innerHTML = '';
    container.classList.toggle('is-empty', !entries.length);
    const total = entries.reduce((sum, e) => sum + e.count, 0);
    if (totalLabel) {
      const count = total ? i18n.t('tags.notesCount', { count: total }) : '';
      totalLabel.textContent = day ? [day, count].filter(Boolean).join(' · ') : count;
      totalLabel.classList.toggle('is-day', !!day);
    }
    if (!entries.length) {
      const empty = day ? `dashboard.dayNo_${field}` : `dashboard.no_${field}`;
      container.innerHTML = `<p class="chart-empty">${i18n.t(empty)}</p>`;
      return;
    }
    const max = entries[0].count;
    entries.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'bar-row';
      row.dataset.tone = entry.key;
      const share = Math.round((entry.count / total) * 100);
      row.title = `${entry.button.title}: ${entry.count} (${share}%)`;
      row.innerHTML = `<span class="bar-icon"></span><span class="bar-body"><span class="bar-line"><span class="bar-name"></span><span class="bar-value"></span></span><span class="bar-track"><span class="bar-fill"></span></span></span>`;
      row.querySelector('.bar-icon').appendChild(entry.button.querySelector('i').cloneNode());
      row.querySelector('.bar-name').textContent = entry.button.title;
      row.querySelector('.bar-fill').style.width = `${Math.max(4, (entry.count / max) * 100)}%`;
      row.querySelector('.bar-value').textContent = `${entry.count} · ${share}%`;
      container.appendChild(row);
    });
  }

  // Words per month as an area chart: the last 12 months as a smooth line in the accent over a fill
  // that fades down, on a grid with its values; the current month's point is filled. There are no
  // numbers on the chart itself. The grid and the months are drawn even with no words, so the card
  // is never empty. Hovering a month shows a guide line and the month's words.
  renderWordsChart() {
    this.wordsMonths = this.monthlyWords();
    const total = this.wordsMonths.reduce((sum, m) => sum + m.words, 0);
    if (this.wordsTotal) {
      this.wordsTotal.textContent = i18n.t('dashboard.wordsTotal', {
        count: total.toLocaleString(this.getLocale()),
      });
    }
    this.drawWordsChart();
  }

  drawWordsChart() {
    const box = this.wordsChart;
    const months = this.wordsMonths;
    if (!box || !months) return;
    const width = box.clientWidth;
    const height = box.clientHeight;
    box.innerHTML = '';
    if (!width || !height) return;
    const locale = this.getLocale();
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs = {}, parent) => {
      const node = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
      if (parent) parent.appendChild(node);
      return node;
    };

    // A round top for the scale: 1, 2, 2.5 or 5 times a power of ten per step, four steps
    const max = Math.max(...months.map((m) => m.words));
    const rough = Math.max(max, 1) / 4;
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = Math.max(
      25,
      [1, 2, 2.5, 5, 10].map((f) => f * power).find((v) => v >= rough)
    );
    const top = step * 4;

    const pad = { left: 40, right: 12, top: 26, bottom: 24 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;
    const band = plotW / months.length;
    const x = (i) => pad.left + band * (i + 0.5);
    const y = (v) => pad.top + plotH - (v / top) * plotH;
    const short = (n) =>
      n.toLocaleString(locale, { notation: n >= 10000 ? 'compact' : 'standard' });

    const svg = el('svg', { class: 'area-svg', width, height, viewBox: `0 0 ${width} ${height}` });
    const defs = el('defs', {}, svg);
    const gradient = el('linearGradient', { id: 'wordsArea', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, class: 'area-stop', 'stop-opacity': 0.32 }, gradient);
    el('stop', { offset: 1, class: 'area-stop', 'stop-opacity': 0 }, gradient);

    // The grid, its values on the left
    for (let i = 0; i <= 4; i++) {
      const gy = y(step * i);
      el(
        'line',
        {
          class: i ? 'area-grid' : 'area-base',
          x1: pad.left,
          x2: width - pad.right,
          y1: gy,
          y2: gy,
        },
        svg
      );
      const label = el(
        'text',
        { class: 'area-axis', x: pad.left - 8, y: gy + 4, 'text-anchor': 'end' },
        svg
      );
      label.textContent = short(step * i);
    }

    // The line: a monotone curve through the months (never dips below zero), and the fill under it
    const pts = months.map((m, i) => [x(i), y(m.words)]);
    const n = pts.length;
    const slopes = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0]));
    const tangents = pts.map((_, i) => {
      if (i === 0) return slopes[0];
      if (i === n - 1) return slopes[n - 2];
      return slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2;
    });
    for (let i = 0; i < n - 1; i++) {
      if (slopes[i] === 0) {
        tangents[i] = 0;
        tangents[i + 1] = 0;
        continue;
      }
      const a = tangents[i] / slopes[i];
      const b = tangents[i + 1] / slopes[i];
      const h = a * a + b * b;
      if (h > 9) {
        const t = 3 / Math.sqrt(h);
        tangents[i] = t * a * slopes[i];
        tangents[i + 1] = t * b * slopes[i];
      }
    }
    let line = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < n - 1; i++) {
      const dx = (pts[i + 1][0] - pts[i][0]) / 3;
      line += ` C${pts[i][0] + dx},${pts[i][1] + tangents[i] * dx} ${pts[i + 1][0] - dx},${pts[i + 1][1] - tangents[i + 1] * dx} ${pts[i + 1][0]},${pts[i + 1][1]}`;
    }
    const base = y(0);
    el(
      'path',
      { class: 'area-fill', d: `${line} L${pts[n - 1][0]},${base} L${pts[0][0]},${base} Z` },
      svg
    );
    el('path', { class: 'area-line', d: line }, svg);

    // The months below, a point on each month with words, the current one filled
    months.forEach((m, i) => {
      const current = i === n - 1;
      const name = new Date(m.year, m.month, 1).toLocaleDateString(locale, { month: 'short' });
      const label = el(
        'text',
        {
          class: `area-month${current ? ' is-current' : ''}`,
          x: x(i),
          y: height - 6,
          'text-anchor': 'middle',
        },
        svg
      );
      label.textContent = name;
      if (m.words || current) {
        el(
          'circle',
          {
            class: `area-point${current ? ' is-current' : ''}`,
            cx: x(i),
            cy: y(m.words),
            r: current ? 5 : 3.5,
          },
          svg
        );
      }
    });

    // Hover: a guide line, the month's point and a tip with its words
    const guide = el('line', { class: 'area-guide', y1: pad.top, y2: base }, svg);
    const focus = el('circle', { class: 'area-focus', r: 5 }, svg);
    const tip = document.createElement('div');
    tip.className = 'area-tip';
    const hide = () => {
      guide.style.opacity = 0;
      focus.style.opacity = 0;
      tip.style.opacity = 0;
    };
    hide();
    months.forEach((m, i) => {
      const hit = el(
        'rect',
        { class: 'area-hit', x: pad.left + band * i, y: 0, width: band, height },
        svg
      );
      hit.dataset.month = `${m.year}-${String(m.month + 1).padStart(2, '0')}`;
      hit.dataset.words = m.words;
      hit.addEventListener('mouseenter', () => {
        guide.setAttribute('x1', x(i));
        guide.setAttribute('x2', x(i));
        focus.setAttribute('cx', x(i));
        focus.setAttribute('cy', y(m.words));
        tip.innerHTML = '<strong></strong><span></span>';
        tip.firstChild.textContent = new Date(m.year, m.month, 1).toLocaleDateString(locale, {
          month: 'long',
          year: 'numeric',
        });
        tip.lastChild.textContent = `${m.words.toLocaleString(locale)} ${i18n.t('dashboard.words')}`;
        tip.style.left = `${Math.min(Math.max(x(i), 60), width - 60)}px`;
        // Above the point, or below it when the point is near the top
        const below = y(m.words) < 64;
        tip.classList.toggle('is-below', below);
        tip.style.top = `${below ? y(m.words) + 12 : y(m.words) - 12}px`;
        guide.style.opacity = 1;
        focus.style.opacity = 1;
        tip.style.opacity = 1;
      });
    });
    svg.addEventListener('mouseleave', hide);
    box.append(svg, tip);
  }

  setupDashboard() {
    // The words chart is drawn for its size, again when the card changes size
    if (this.wordsChart && typeof ResizeObserver === 'function') {
      new ResizeObserver(() => this.drawWordsChart()).observe(this.wordsChart);
    }
    this.calendarPrevBtn?.addEventListener('click', () => this.moveCalendar(-1));
    this.calendarNextBtn?.addEventListener('click', () => this.moveCalendar(1));
    this.calendarTodayBtn?.addEventListener('click', () => this.moveCalendar(0));
  }
}
