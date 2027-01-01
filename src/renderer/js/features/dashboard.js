// The home page once there are notes: numbers about the writing (notes, active days, the writing
// streak, words this month), a calendar with each day's mood, how moods and weather are spread,
// and the words written per month. A note belongs to the day it was created.

import { i18n } from '../i18n.js';
import { moodDay } from './calendar-page.js';

const DAY_MS = 24 * 60 * 60 * 1000;
// The open tasks shown on the overview's list of today (the rest: "N more tasks")
// The folded groups of today's list (by note id), kept between runs
const AGENDA_FOLDED_KEY = 'capnote-folded-agenda-groups';
const LOOSE_GROUP = '__loose__';
// The notes the week card lists as edited last, and its reminders still to come
// (as many as the card has room for, up to this)
const WEEK_RECENT = 25;
const WEEK_UPCOMING = 4;

// A ridge of the week's mountains in a 308 x 150 view: a peak over each day, as high as its share
// of the week's best day (a little for a day without words), `rise` at most above `base`
function weekRidge(shares, rise, base, shift) {
  let x = -10;
  let y = base;
  let path = `M${x} 150L${x} ${y}`;
  const to = (nextX, nextY) => {
    const mid = (x + nextX) / 2;
    path += `C${mid} ${y} ${mid} ${nextY} ${nextX} ${nextY}`;
    x = nextX;
    y = nextY;
  };
  shares.forEach((share, i) => to(22 + i * 44 + shift, base - share * rise));
  to(330, base);
  return `${path}L${x} 150Z`;
}

// A handwritten sentence with its figures: "{best}" in the text becomes a <b class="is-best">
export function fillHandLine(line, text, figures) {
  text.split(/\{(\w+)\}/).forEach((part, i) => {
    if (i % 2) {
      const figure = document.createElement('b');
      figure.className = `is-${part}`;
      figure.textContent = figures[part];
      line.append(figure);
    } else line.append(part);
  });
}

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
    this.renderWeekCard();
  }

  // The time of day: the greeting and the week's mountains follow it
  dayPart() {
    const hour = this.dashboardNow().getHours();
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 18) return 'afternoon';
    return hour >= 18 && hour < 22 ? 'evening' : 'night';
  }

  // The greeting for the time of day ("Good morning,")
  dashGreeting() {
    return i18n.t(`profile.greeting.${this.dayPart()}`);
  }

  // The week's mountains in the colors of the time of day, a moon beside the sentence at night.
  // Looked at each minute, so an overview left open changes with the day, its greeting too
  paintDayPart() {
    const card = document.getElementById('weekCard');
    const part = this.dayPart();
    if (!card) return;
    if (card.dataset.part && card.dataset.part !== part) this.renderDashHello();
    card.dataset.part = part;
    const icon = card.querySelector('.week-line i');
    if (icon) icon.className = `fas fa-${part === 'night' ? 'moon' : 'sun'}`;
    this.dayPartTimer ||= setInterval(() => this.paintDayPart(), 60000);
  }

  // The greeting with the name in bold, a dot of the accent after it
  renderDashHello() {
    const title = document.getElementById('dashHelloTitle');
    if (!title) return;
    const greeting = this.dashGreeting();
    const name = this.profileName?.() || '';
    const dot = document.createElement('span');
    dot.className = 'dash-hello-dot';
    dot.textContent = '.';
    if (!name) {
      title.replaceChildren(greeting.replace(/[,،]\s*$/, ''), dot);
      return;
    }
    const who = document.createElement('b');
    who.textContent = name;
    title.replaceChildren(`${greeting} `, who, dot);
  }

  // Under the greeting, what today holds (each count in bold)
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
    // Every task there is, in notes and without a note
    const tasks = [
      ...this.taskNotes().flatMap((note) => this.tasksOfNote(note)),
      ...(this.looseTasks || []),
    ];
    const done = tasks.filter((task) => task.done).length;
    // Each figure has its own color
    const tiles = [
      ['notes', this.notes.length, 'blue'],
      ['activeDays', days.size, 'green'],
      ['streak', current, 'red'],
      ['doneTasks', done, 'violet'],
      ['wordsLast30Days', wordsLast30Days, 'rose'],
    ];
    this.renderYearStrip();
    this.statTiles.innerHTML = '';
    tiles.forEach(([key, value, tone]) => {
      const tile = document.createElement('div');
      tile.className = 'stat-cell';
      tile.dataset.stat = key;
      tile.innerHTML = '<span class="stat-tile-value"></span><span class="stat-tile-label"></span>';
      tile.querySelector('.stat-tile-value').textContent = value.toLocaleString(this.getLocale());
      tile.querySelector('.stat-tile-label').textContent = i18n.t(`dashboard.${key}`);
      tile.dataset.tone = tone;
      tile.classList.add(`tone-${tone}`);
      const viz = this.statViz(key, { days, longest, now, since, tasks, done });
      if (viz) tile.appendChild(viz);
      this.statTiles.appendChild(tile);
    });
  }

  // A small picture under each figure, in the figure's color: the notes made in each of the last
  // eight weeks; this month's days, the written ones filled; the last seven days as beads (today
  // ringed); the share of the tasks that are done; the words of the last 30 days, three days
  // to a bar
  statViz(key, { days, longest, now, since, tasks, done }) {
    const locale = this.getLocale();
    const day = (offset) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const box = document.createElement('div');
    box.className = `stat-viz is-${key}`;
    const bars = (values) => {
      const max = Math.max(1, ...values);
      values.forEach((v, i) => {
        const bar = document.createElement('i');
        bar.style.height = `${v ? Math.max(18, (v / max) * 100) : 0}%`;
        bar.classList.toggle('is-last', i === values.length - 1);
        box.appendChild(bar);
      });
    };
    if (key === 'notes') {
      const weeks = Array.from({ length: 8 }, (_, w) => {
        const to = day(1 - w * 7);
        const from = day(1 - (w + 1) * 7);
        return this.notes.filter((n) => {
          const at = new Date(n.createdAt);
          return at >= from && at < to;
        }).length;
      }).reverse();
      bars(weeks);
      box.title = i18n.t('dashboard.vizNotes', { count: weeks.at(-1) });
    } else if (key === 'activeDays') {
      const total = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      let written = 0;
      for (let d = 1; d <= total; d++) {
        const date = new Date(now.getFullYear(), now.getMonth(), d);
        const dot = document.createElement('i');
        const on = days.has(this.dayKey(date));
        if (on) written += 1;
        dot.classList.toggle('is-on', on);
        dot.classList.toggle('is-future', date > now);
        box.appendChild(dot);
      }
      box.title = i18n.t('dashboard.vizActiveDays', { count: written });
    } else if (key === 'streak') {
      for (let i = -6; i <= 0; i++) {
        const bead = document.createElement('i');
        bead.classList.toggle('is-on', days.has(this.dayKey(day(i))));
        bead.classList.toggle('is-today', i === 0);
        box.appendChild(bead);
      }
      box.title = i18n.t('dashboard.vizStreak', { count: longest.toLocaleString(locale) });
    } else if (key === 'doneTasks') {
      const track = document.createElement('span');
      track.className = 'stat-viz-track';
      const fill = document.createElement('i');
      const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
      fill.style.width = `${percent}%`;
      track.appendChild(fill);
      const share = document.createElement('b');
      share.textContent = i18n.t('dashboard.vizPercent', { count: percent });
      box.append(track, share);
      box.title = i18n.t('dashboard.vizDoneTasks', {
        total: tasks.length.toLocaleString(locale),
        done: done.toLocaleString(locale),
      });
    } else if (key === 'wordsLast30Days') {
      const buckets = Array(10).fill(0);
      this.notes.forEach((n) => {
        const at = new Date(n.createdAt);
        if (at < since) return;
        const i = Math.min(9, Math.floor((at - since) / (3 * DAY_MS)));
        buckets[i] += n.wordCount || 0;
      });
      bars(buckets);
      box.title = i18n.t('dashboard.vizWords');
    } else return null;
    return box;
  }

  agendaFolded() {
    if (!this._agendaFolded) {
      let ids;
      try {
        ids = JSON.parse(localStorage.getItem(AGENDA_FOLDED_KEY) || '[]');
      } catch {
        ids = [];
      }
      this._agendaFolded = new Set(Array.isArray(ids) ? ids : []);
    }
    return this._agendaFolded;
  }

  setAgendaFolded(id, folded) {
    const set = this.agendaFolded();
    if (folded) set.add(id);
    else set.delete(id);
    // Notes that are gone are forgotten
    const ids = [...set].filter((k) => k === LOOSE_GROUP || this.notes.some((n) => n.id === k));
    localStorage.setItem(AGENDA_FOLDED_KEY, JSON.stringify(ids));
  }

  // The words added on a day, in all the notes
  wordsAddedOn(day) {
    return this.notes
      .filter((note) => !note.isArchived && !this.isNoteHiddenByFolderLock(note))
      .reduce((sum, note) => sum + this.wordsAddedToNote(note, day), 0);
  }

  // The words added to a note on a day: all of a note made that day; for an older one edited that
  // day, against its text from before the day's first edit (when that version is still kept)
  wordsAddedToNote(note, day) {
    const from = new Date(day.getFullYear(), day.getMonth(), day.getDate());
    const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
    const inDay = (d) => d >= from && d < to;
    if (inDay(new Date(note.createdAt))) return note.wordCount || 0;
    const first = (note.history || [])
      .filter((h) => h.type === 'updated' && h.ts && inDay(new Date(h.ts)))
      .sort((a, b) => new Date(a.ts) - new Date(b.ts))[0];
    if (!first?.version || this.isNoteLockedForView(note)) return 0;
    const before = first.version.isMarkdown
      ? (first.version.content || '').split(/\s+/).filter(Boolean).length
      : this.countWordsAndCharsFromHtml(first.version.content || '').words;
    return Math.max(0, (note.wordCount || 0) - before);
  }

  // At the overview's right: this week. Its words against last week's, the days as mountains (the
  // sun or moon over the best one) and a line of figures, then the week's moods, reminders, folders and
  // tags, and the notes edited last, each opening its note
  renderWeekCard() {
    const card = document.getElementById('weekCard');
    if (!card) return;
    const locale = this.getLocale();
    const now = this.dashboardNow();
    const monday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - ((now.getDay() + 6) % 7)
    );
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const future = date > now;
      return { date, future, words: future ? 0 : this.wordsAddedOn(date) };
    });
    const total = days.reduce((sum, d) => sum + d.words, 0);
    // Last week up to the same weekday, so a Tuesday is weighed against a Tuesday
    const passed = days.filter((d) => !d.future).length;
    let last = 0;
    for (let i = 0; i < passed; i++) {
      last += this.wordsAddedOn(
        new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7 + i)
      );
    }
    card.innerHTML =
      '<div class="week-head"><h3 class="year-title"></h3><span class="week-change"></span></div><div class="week-scene"><svg viewBox="0 0 308 150" preserveAspectRatio="none" aria-hidden="true"><path class="is-far" /><path class="is-mid" /><path class="is-near" /></svg><div class="week-total"><b></b><span></span></div><div class="week-days"></div></div><p class="week-line"></p><div class="week-extra"></div><div class="agenda-label week-recent-label"><span></span></div><div class="week-recent"></div>';
    card.querySelector('.year-title').textContent = i18n.t('dashboard.weekTitle');
    card.querySelector('.week-total b').textContent = total.toLocaleString(locale);
    card.querySelector('.week-total span').textContent = i18n.t('dashboard.weekWords');
    const change = card.querySelector('.week-change');
    if (last > 0) {
      const pct = Math.round(((total - last) / last) * 100);
      const count = Math.abs(pct);
      const up = pct >= 0;
      change.innerHTML = `<i class="fas fa-arrow-trend-${up ? 'up' : 'down'}"></i>`;
      change.append(i18n.t('dashboard.vizPercent', { count }));
      change.title = i18n.t(up ? 'dashboard.weekUp' : 'dashboard.weekDown', { count });
      change.classList.add(up ? 'is-up' : 'is-down');
    } else change.textContent = i18n.t('dashboard.weekNoLast');
    // The mountains; the total stands at the side away from the best day's sun
    const best = days.reduce((a, b) => (b.words > a.words ? b : a), days[0]);
    const bestIndex = days.indexOf(best);
    const shares = days.map((d) => (d.future ? 0 : Math.max(0.05, d.words / (best.words || 1))));
    const scene = card.querySelector('.week-scene');
    scene.querySelector('.is-far').setAttribute('d', weekRidge(shares, 52, 112, 18));
    scene.querySelector('.is-mid').setAttribute('d', weekRidge(shares, 62, 128, 0));
    scene.querySelector('.is-near').setAttribute('d', weekRidge(shares, 28, 142, -14));
    if (best.words) {
      const orb = document.createElement('span');
      orb.className = 'week-orb';
      orb.style.left = `${((bestIndex + 0.5) / 7) * 100}%`;
      scene.prepend(orb);
      scene.classList.toggle('is-early', bestIndex < 3);
    }
    const dayRow = card.querySelector('.week-days');
    const todayKey = this.dayKey(now);
    days.forEach((d) => {
      const day = document.createElement('span');
      day.classList.toggle('is-today', this.dayKey(d.date) === todayKey);
      day.textContent = d.date.toLocaleDateString(locale, { weekday: 'short' });
      day.title = `${d.date.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })} · ${i18n.t('dashboard.weekDayWords', { count: d.words.toLocaleString(locale) })}`;
      dayRow.appendChild(day);
    });
    // The words a day so far, the notes made and the best day, as a handwritten sentence
    const weekEnd = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
    const inWeek = (d) => d >= monday && d < weekEnd;
    const made = this.notes.filter((n) => !n.isArchived && inWeek(new Date(n.createdAt))).length;
    const figures = {
      average: i18n.t('dashboard.weekDayWords', {
        count: Math.round(total / Math.max(1, passed)).toLocaleString(locale),
      }),
      made: made.toLocaleString(locale),
      best: best.date.toLocaleDateString(locale, { weekday: 'long' }),
    };
    const line = card.querySelector('.week-line');
    // Without new notes, or without a word, the sentence leaves them out
    const sentence = !best.words ? 'weekLineEmpty' : made ? 'weekLine' : 'weekLineNoNew';
    fillHandLine(line, i18n.t(`dashboard.${sentence}`), figures);
    if (best.words) line.insertAdjacentHTML('beforeend', ' <i></i>');
    this.paintDayPart();

    const extra = card.querySelector('.week-extra');
    const section = (key) => {
      const box = document.createElement('div');
      box.className = 'week-section';
      const head = document.createElement('div');
      head.className = 'agenda-label';
      head.innerHTML = '<span></span>';
      head.firstChild.textContent = i18n.t(key);
      box.appendChild(head);
      extra.appendChild(box);
      return box;
    };
    // The week's moods, each on the day it was given: a chip with its icon and how many days
    const moods = new Map();
    this.notes.forEach((n) => {
      if (!n.mood || n.isArchived || !this.moodCounts(n) || !inWeek(moodDay(n))) return;
      const button = this.findMoodButton(n.mood);
      if (!button) return;
      moods.set(n.mood, { button, count: (moods.get(n.mood)?.count || 0) + 1 });
    });
    if (moods.size) {
      const box = section('dashboard.weekMoods');
      const row = document.createElement('div');
      row.className = 'week-moods';
      [...moods.entries()]
        .sort((a, b) => b[1].count - a[1].count)
        .forEach(([key, { button, count }]) => {
          const chip = document.createElement('span');
          chip.className = 'week-mood';
          chip.dataset.tone = key;
          chip.append(button.querySelector('i').cloneNode(), button.title);
          if (count > 1) {
            const b = document.createElement('b');
            b.textContent = `×${count}`;
            chip.appendChild(b);
          }
          row.appendChild(chip);
        });
      box.appendChild(row);
    }
    // The reminders of the next seven days, after today
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const horizon = new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate() + 7);
    const upcoming = (this.reminders || [])
      .filter((r) => {
        const at = new Date(r.datetime);
        return !r.dismissed && at >= tomorrow && at < horizon;
      })
      .sort((a, b) => new Date(a.datetime) - new Date(b.datetime))
      .slice(0, WEEK_UPCOMING);
    if (upcoming.length) {
      const box = section('dashboard.weekUpcoming');
      upcoming.forEach((r) => {
        const at = new Date(r.datetime);
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'week-upcoming';
        row.innerHTML =
          '<span class="week-upcoming-day"><b></b><small></small></span><span class="week-upcoming-title"></span><time></time>';
        row.querySelector('.week-upcoming-day b').textContent = at.getDate();
        row.querySelector('.week-upcoming-day small').textContent = at.toLocaleDateString(locale, {
          weekday: 'short',
        });
        row.querySelector('.week-upcoming-title').textContent = this.titleForNote(
          r.noteId,
          r.noteTitle
        );
        row.querySelector('time').textContent = at.toLocaleTimeString(locale, {
          hour: '2-digit',
          minute: '2-digit',
        });
        const note = this.notes.find((n) => n.id === r.noteId);
        if (note) row.addEventListener('click', () => this.selectNote(note));
        else row.disabled = true;
        box.appendChild(row);
      });
    }

    // The notes written or edited this week: by folder (a bar in the folders' colors and a line
    // for each) and their tags
    const touched = this.notes.filter(
      (n) =>
        !n.isArchived &&
        !this.isNoteHiddenByFolderLock(n) &&
        (inWeek(new Date(n.createdAt)) || inWeek(new Date(n.updatedAt || n.createdAt)))
    );
    if (touched.length) {
      const perFolder = new Map();
      touched.forEach((n) => {
        const id = n.folderId || '';
        perFolder.set(id, (perFolder.get(id) || 0) + 1);
      });
      const box = section('dashboard.weekFolders');
      const bar = document.createElement('div');
      bar.className = 'week-folder-bar';
      const rows = document.createElement('div');
      rows.className = 'week-folder-rows';
      [...perFolder.entries()]
        .sort((a, b) => b[1] - a[1])
        .forEach(([id, count]) => {
          const folder = id ? this.folderById?.(id) : null;
          const tone = folder?.color ? this.toneColor(folder.color) : null;
          const share = count / touched.length;
          const part = document.createElement('i');
          part.style.flexGrow = count;
          if (tone) part.style.setProperty('--part', tone);
          bar.appendChild(part);
          const row = document.createElement('div');
          row.className = 'week-folder-row';
          if (tone) row.style.setProperty('--part', tone);
          row.innerHTML = '<i></i><span></span><b></b><small></small>';
          row.querySelector('span').textContent = folder
            ? this.folderDisplayName?.(folder) || folder.name
            : i18n.t('dashboard.weekNoFolder');
          row.querySelector('b').textContent = i18n.t('dashboard.weekNoteCount', { count });
          row.querySelector('small').textContent = `%${Math.round(share * 100)}`;
          rows.appendChild(row);
        });
      box.append(bar, rows);

      const tags = new Map();
      touched.forEach((n) => (n.tags || []).forEach((t) => tags.set(t, (tags.get(t) || 0) + 1)));
      if (tags.size) {
        const tagBox = section('dashboard.weekTags');
        const row = document.createElement('div');
        row.className = 'week-tags';
        [...tags.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .forEach(([tag, count]) => {
            const chip = document.createElement('span');
            chip.className = 'week-tag';
            chip.textContent = `#${tag}`;
            if (count > 1) {
              const b = document.createElement('b');
              b.textContent = count;
              chip.appendChild(b);
            }
            row.appendChild(chip);
          });
        tagBox.appendChild(row);
      }
    }

    card.querySelector('.week-recent-label span').textContent = i18n.t('dashboard.weekRecent');
    const recent = this.notes
      .filter((n) => !n.isArchived && !this.isNoteHiddenByFolderLock(n))
      .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt))
      .slice(0, WEEK_RECENT);
    const list = card.querySelector('.week-recent');
    const ago = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    recent.forEach((note) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'week-note';
      row.innerHTML = '<i></i><span></span><time></time>';
      row.querySelector('i').className = this.noteIconClass(note);
      const tone = this.noteTone(note);
      if (tone) row.style.setProperty('--note-tone', tone);
      row.querySelector('span').textContent = this.displayTitle(note);
      const seconds = (now - new Date(note.updatedAt || note.createdAt)) / 1000;
      const unit = [
        ['week', 604800],
        ['day', 86400],
        ['hour', 3600],
        ['minute', 60],
      ].find(([, size]) => seconds >= size);
      row.querySelector('time').textContent = unit
        ? ago.format(-Math.floor(seconds / unit[1]), unit[0])
        : i18n.t('viewer.justNow');
      row.addEventListener('click', () => this.selectNote(note));
      list.appendChild(row);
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
        this.renderStatTiles();
        this.renderAgendaCard();
        this.renderDayFlow();
      }, delay);

    // The open tasks: the notes' (the newest note first), then those without a note
    const open = [];
    this.taskNotes()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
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
    // The tasks under their notes, as on the tasks page: a bar with the note (its icon in its
    // color, its name opens it, how many are open) that folds the group; then its tasks
    const groups = new Map();
    open.forEach(({ note, task }) => {
      const id = note ? note.id : LOOSE_GROUP;
      if (!groups.has(id)) groups.set(id, { note, tasks: [] });
      groups.get(id).tasks.push(task);
    });
    const folded = this.agendaFolded();
    groups.forEach(({ note, tasks: list }, id) => {
      const group = document.createElement('section');
      group.className = 'task-group agenda-group';
      group.classList.toggle('is-folded', folded.has(id));
      group.innerHTML =
        '<div class="task-group-title"><i></i><button type="button" class="task-group-name"></button><small><span class="task-group-count"></span></small><button type="button" class="task-group-toggle"><i class="fas fa-chevron-down"></i></button></div><div class="task-group-list"></div>';
      const head = group.querySelector('.task-group-title');
      head.querySelector(':scope > i').className = note
        ? this.noteIconClass(note)
        : 'fas fa-list-check';
      const tone = note ? this.noteTone(note) : null;
      if (tone) group.style.setProperty('--group-tone', tone);
      const name = group.querySelector('.task-group-name');
      name.textContent = note ? this.displayTitle(note) : i18n.t('dashboard.agendaLoose');
      name.title = i18n.t(note ? 'todos.openNote' : 'dashboard.openTasks');
      const openIt = () => (note ? this.selectNote(note) : this.showTodosScreen());
      name.addEventListener('click', (e) => {
        e.stopPropagation();
        openIt();
      });
      group.querySelector('.task-group-count').textContent = list.length;
      head.addEventListener('click', () => {
        const now = group.classList.toggle('is-folded');
        this.setAgendaFolded(id, now);
      });
      const rows = group.querySelector('.task-group-list');
      list.forEach((task) => {
        // The box ticks the task; the rest of the row opens its note
        const row = document.createElement('div');
        row.className = 'task-row agenda-task';
        row.title = name.title;
        if (task.priority) row.dataset.priority = task.priority;
        row.innerHTML = '<input type="checkbox"><span class="agenda-task-text"></span>';
        row.querySelector('.agenda-task-text').textContent = task.text;
        this.inkText(row.querySelector('.agenda-task-text'));
        const box = row.querySelector('input');
        box.addEventListener('click', (e) => e.stopPropagation());
        row.addEventListener('click', openIt);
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
        rows.appendChild(row);
      });
      tasks.appendChild(group);
    });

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

  // Today's routines and reminders with their times, those done or gone by and those to come
  dayPlan(now = this.dashboardNow()) {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
    const inDay = (t) => t >= start && t < end;
    const items = [];

    // Routines: today's turns, those done and those still waiting, each at the turn's own time
    let routinesDone = 0;
    let routinesPlanned = 0;
    (this.routines || [])
      .filter((r) => !r.paused)
      .forEach((r) => {
        const state = this.routineState(r, now);
        const doneTimes = this.routineDoneTimes(r).filter(inDay);
        doneTimes.forEach((at) => items.push({ kind: 'routine', at, routine: r, done: true }));
        const waiting = state.current && !state.done;
        const later = state.next && inDay(state.next) && state.next > now;
        // A turn from before today ticked today, with none to come today: it stays on the list
        // where it was ticked, with no time of its own
        const ticked = (r.done || [])
          .map((iso) => new Date(iso))
          .filter(inDay)
          .pop();
        const caughtUp = !doneTimes.length && !later && state.done && ticked;
        if (caughtUp)
          items.push({ kind: 'routine', at: ticked, routine: r, done: true, noTime: true });
        if (doneTimes.length || caughtUp) routinesDone += 1;
        if (doneTimes.length || caughtUp || waiting || later) routinesPlanned += 1;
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
    return { items, routinesDone, routinesPlanned };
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

    const { routinesDone, routinesPlanned, items: planned } = this.dayPlan(now);
    items.push(...planned);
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
          place.style.setProperty('--folder-tone', this.toneColor(folder.color));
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
