// The home page once there are notes: numbers about the writing (notes, active days, the writing
// streak, words this month), a calendar with each day's mood, how moods and weather are spread,
// and the words written per month. A note belongs to the day it was created.

import { i18n } from '../i18n.js';

const DAY_MS = 24 * 60 * 60 * 1000;
// The open tasks shown on the overview's list of today (the rest: "N more tasks")
const AGENDA_TASKS = 8;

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
    // The date over the greeting: "22 December 2026, Tuesday"
    const now = this.dashboardNow();
    this.dashboardDate.textContent = `${now.toLocaleDateString(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })}, ${now.toLocaleDateString(locale, { weekday: 'long' })}`;
    this.renderDashHello();
    this.renderStatTiles();
    this.renderAgendaCard();
    this.renderDayFlow();
  }

  // The greeting for the time of day with the name, a dot of the accent after it
  renderDashHello() {
    const title = document.getElementById('dashHelloTitle');
    if (!title) return;
    const hour = this.dashboardNow().getHours();
    const part =
      hour >= 5 && hour < 12
        ? 'morning'
        : hour >= 12 && hour < 18
          ? 'afternoon'
          : hour >= 18 && hour < 22
            ? 'evening'
            : 'night';
    const greeting = i18n.t(`profile.greeting.${part}`);
    const name = this.profileName?.() || '';
    const dot = document.createElement('span');
    dot.className = 'dash-hello-dot';
    dot.textContent = '.';
    title.replaceChildren(name ? `${greeting} ${name}` : greeting.replace(/[,،]\s*$/, ''), dot);
  }

  // Under the greeting, what today holds (each count in bold) and a word on the streak
  renderDashHelloSub(tasks, routines, reminders) {
    const sub = document.getElementById('dashHelloSub');
    if (!sub) return;
    // Only what there is: a count of none is left out ("8 open tasks and 3 routines")
    const parts = [
      ['dashboard.helloTasks', tasks],
      ['dashboard.helloRoutines', routines],
      ['dashboard.helloReminders', reminders],
    ]
      .filter(([, count]) => count > 0)
      .map(([key, count]) => {
        const b = document.createElement('b');
        b.textContent = i18n.t(key, { count });
        return b;
      });
    sub.replaceChildren();
    if (parts.length) {
      const list = [];
      parts.forEach((b, i) => {
        if (i > 0) list.push(i === parts.length - 1 ? i18n.t('dashboard.helloAnd') : ', ');
        list.push(b);
      });
      i18n
        .t('dashboard.helloPlan', { list: '\u0001' })
        .split('\u0001')
        .forEach((piece, i) => {
          if (i > 0) sub.append(...list);
          if (piece) sub.append(piece);
        });
    } else sub.append(i18n.t('dashboard.helloNothing'));
    const { current } = this.writingStreaks();
    sub.append(' ', i18n.t(current ? 'dashboard.helloKeep' : 'dashboard.helloStart'));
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
    this.renderYearStrip();
    this.statTiles.innerHTML = '';
    tiles.forEach(([key, value, icon, tone]) => {
      const tile = document.createElement('div');
      tile.className = 'stat-cell';
      tile.dataset.stat = key;
      tile.innerHTML = '<span class="stat-tile-value"></span><span class="stat-tile-label"></span>';
      tile.querySelector('.stat-tile-value').textContent = value.toLocaleString(this.getLocale());
      // The running streak has its flame beside it, in the accent
      if (key === 'streak' && value > 0) {
        const flame = document.createElement('i');
        flame.className = `fas ${icon} stat-cell-flame`;
        flame.dataset.tone = tone;
        tile.querySelector('.stat-tile-value').appendChild(flame);
      }
      tile.querySelector('.stat-tile-label').textContent = i18n.t(`dashboard.${key}`);
      this.statTiles.appendChild(tile);
    });
  }

  // Today's list, under the figures: at the left the open tasks (the first five, each with its
  // note under it, in its color; ticked here, ticked in the note), then the routines of the day
  // (ticked here, their last seven days beside them) and the reminders still to come today
  renderAgendaCard() {
    const card = document.getElementById('agendaCard');
    if (!card) return;
    const locale = this.getLocale();
    const now = this.dashboardNow();
    const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const today = dayStart(now).getTime();
    const isToday = (d) => !!d && dayStart(d).getTime() === today;
    // One column: the name and how many things today, a ring of how many are done; then the
    // open tasks, the routines and the reminders, one under the other
    card.innerHTML = `<div class="agenda-head"><h3 class="year-title"></h3><span class="agenda-count"></span><span class="agenda-progress"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8"></circle><circle class="agenda-ring" cx="10" cy="10" r="8"></circle></svg><b></b></span></div><div class="agenda-body"><div class="agenda-col agenda-tasks"></div><div class="agenda-col agenda-side"></div></div>`;
    card.querySelector('.year-title').textContent = i18n.t('dashboard.agendaTitle');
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
      // The box ticks the task; the rest of the row opens its note (a task without a note: the
      // tasks page)
      const row = document.createElement('div');
      row.className = 'task-row agenda-task';
      row.title = i18n.t(note ? 'todos.openNote' : 'dashboard.openTasks');
      if (task.priority) row.dataset.priority = task.priority;
      row.innerHTML =
        '<input type="checkbox"><span class="agenda-task-text"><span></span><small class="agenda-source"></small></span>';
      row.querySelector('.agenda-task-text > span').textContent = task.text;
      const source = row.querySelector('.agenda-source');
      // The note's own color, else its folder's
      const tone = note ? this.noteTone(note) : null;
      if (tone) source.style.setProperty('--source-tone', tone);
      source.classList.toggle('has-folder', !!tone);
      source.textContent = note ? this.displayTitle(note) : i18n.t('dashboard.agendaLoose');
      const box = row.querySelector('input');
      box.addEventListener('click', (e) => e.stopPropagation());
      row.addEventListener('click', () => {
        if (note) this.selectNote(note);
        else this.showTodosScreen();
      });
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
    // The things of today and how many of them are done (the routines ticked)
    const total = open.length + plan.length + reminders.length;
    this.renderDashHelloSub(open.length, plan.length, reminders.length);
    card.querySelector('.agenda-count').textContent = i18n.t('dashboard.agendaItems', {
      count: total,
    });
    const progress = card.querySelector('.agenda-progress');
    progress.querySelector('b').textContent = `${doneToday} / ${total}`;
    progress.style.setProperty('--done', total ? doneToday / total : 0);
    if (!reminders.length) return;
    side.appendChild(label('dashboard.agendaReminders', reminders.length));
    reminders.forEach((r) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'agenda-reminder';
      row.innerHTML =
        '<span class="agenda-reminder-icon"><i class="fas fa-bell"></i></span><span class="agenda-reminder-text"><span class="agenda-reminder-title"></span><small></small></span><b class="agenda-reminder-time"></b>';
      row.querySelector('.agenda-reminder-title').textContent = this.titleForNote(
        r.noteId,
        r.noteTitle
      );
      const minutes = Math.max(1, Math.round((new Date(r.datetime) - now) / 60000));
      row.querySelector('.agenda-reminder-text small').textContent =
        minutes < 60
          ? i18n.t('dashboard.flowInMinutes', { count: minutes })
          : i18n.t('dashboard.flowInHours', { count: Math.round(minutes / 60) });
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
        // One still waiting: at its turn's time when the turn began today; one whose turn began
        // before today, at its next turn when that is later today; otherwise right after now,
        // with no time of its own
        if (waiting && !doneTimes.length) {
          if (inDay(state.current))
            items.push({ kind: 'routine', at: state.current, routine: r, waiting: true });
          else if (later)
            items.push({ kind: 'routine', at: state.next, routine: r, upcoming: true });
          else
            items.push({
              kind: 'routine',
              at: new Date(now.getTime() + 1),
              routine: r,
              waiting: true,
              noTime: true,
            });
        } else if (later)
          items.push({ kind: 'routine', at: state.next, routine: r, upcoming: true });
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
      row.querySelector('.flow-time').textContent = item.noTime ? '' : time(item.at);
      const title = row.querySelector('.flow-title');
      const tag = row.querySelector('.flow-tag');
      const meta = row.querySelector('.flow-meta');
      const side = row.querySelector('.flow-side');
      if (item.kind === 'write') {
        title.textContent = this.displayTitle(item.note);
        const folder = item.note.folderId ? this.folderById?.(item.note.folderId) : null;
        // A note is in its own color, else its folder's: its card, its dot and its words added
        const tone = this.noteTone(item.note);
        if (tone) row.style.setProperty('--flow-write', tone);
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
  // field for a day without writing. The header names it and its span (the last 12 months); month
  // names above, Mon / Wed / Fri on the left, a legend at the right; each square tells its day.
  renderYearStrip() {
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
    title.textContent = i18n.t('dashboard.writingCalendar');
    const facts = document.createElement('span');
    facts.className = 'year-facts';
    const legend = document.createElement('span');
    legend.className = 'heatmap-legend';
    legend.innerHTML = `<span></span>${[0, 1, 2, 3, 4].map((l) => `<span class="heatmap-day" data-level="${l}"></span>`).join('')}<span></span>`;
    legend.firstChild.textContent = i18n.t('summary.heatmapLess');
    legend.lastChild.textContent = i18n.t('summary.heatmapMore');

    // One grid for all of it, so nothing drifts at any width: a column for the day names, then a
    // column per week; a row for the month names, then a row per weekday (Monday on top)
    const map = document.createElement('div');
    map.className = 'year-map';
    map.style.setProperty('--weeks', weeks);
    [0, 2, 4].forEach((offset) => {
      const label = document.createElement('span');
      label.className = 'year-weekday';
      label.style.gridRow = String(offset + 2);
      label.textContent = new Date(2024, 0, 1 + offset).toLocaleDateString(locale, {
        weekday: 'short',
      });
      map.appendChild(label);
    });
    for (let i = 0; i < weeks * 7; i++) {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const cell = document.createElement('span');
      cell.className = 'heatmap-day';
      cell.style.gridColumn = String(Math.floor(i / 7) + 2);
      cell.style.gridRow = String((i % 7) + 2);
      if (date > today) {
        cell.classList.add('is-outside');
      } else {
        const key = this.dayKey(date);
        const day = perDay.get(key);
        const count = day ? day.notes.size : 0;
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
          label.className = 'year-month';
          label.style.gridColumn = `${Math.floor(i / 7) + 2} / span 4`;
          label.textContent = date.toLocaleDateString(locale, { month: 'short' });
          map.appendChild(label);
        }
      }
      map.appendChild(cell);
    }
    facts.textContent = i18n.t('dashboard.lastTwelveMonths');
    head.append(title, facts, legend);
    card.replaceChildren(head, map);
  }
}
