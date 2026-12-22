// The calendar page: a month, a card a week, each day with what happened on it. A day shows its
// mood, the notes written on it (gone over in their folder's color), its reminders (with their
// time) and a dot for each routine done; along the foot of each week the words written rise as
// hills, the sun over the month's best day. A click chooses the day: at the right it is told in full (its mood and weather,
// the notes written and edited, the reminders, the routines done, the words written), and a note
// opens from there. Notes a closed locked folder hides are left out.

import { i18n } from '../i18n.js';
import { fillHandLine } from './dashboard.js';

// The day a note's mood was given (a note from before this was kept: the day it was written)
export function moodDay(note) {
  return new Date(note.moodAt || note.createdAt);
}

// The rows a day shows at most before "+N more" (fewer when they do not fit)
const DAY_ROWS = 3;
// The hills of a week: a 700 x 44 view, a day 100 wide, the highest peak this far over their foot
const HILL_RISE = 27;

// One ridge over a week's days, from the day before it to the day after it, so a week's hills go
// on in the next one's
function hillRidge(shares, scale, shift, base) {
  const at = (i) => [(i - 0.5 + shift) * 100, 44 - base - shares[i] * HILL_RISE * scale];
  let [x, y] = at(0);
  let path = `M${x} 44L${x} ${y}`;
  for (let i = 1; i < shares.length; i++) {
    const [nextX, nextY] = at(i);
    path += `C${x + 42} ${y} ${nextX - 42} ${nextY} ${nextX} ${nextY}`;
    [x, y] = [nextX, nextY];
  }
  return `${path}L${x} 44Z`;
}
// The routine dots a day shows at most
const DAY_DOTS = 6;

export class CalendarPageFeature {
  showCalendarPage() {
    this.showScreen('calendar');
    this.renderCalendarPage();
  }

  calPageMonth() {
    if (!this.calPageDate) {
      const now = this.dashboardNow();
      this.calPageDate = new Date(now.getFullYear(), now.getMonth(), 1);
    }
    return this.calPageDate;
  }

  moveCalendarPage(step) {
    const month = this.calPageMonth();
    const now = this.dashboardNow();
    if (step === 0) {
      this.calPageDate = new Date(now.getFullYear(), now.getMonth(), 1);
      this.calPageDay = this.dayKey(now);
    } else {
      this.calPageDate = new Date(month.getFullYear(), month.getMonth() + step, 1);
    }
    this.renderCalendarPage();
  }

  // Everything of each day in the range: { notes, edited, reminders, routines, words }
  calendarPageDays(from, to) {
    const days = new Map();
    const day = (key) => {
      if (!days.has(key))
        days.set(key, {
          notes: [],
          edited: [],
          moods: [],
          reminders: [],
          routines: [],
          words: 0,
        });
      return days.get(key);
    };
    const inRange = (d) => d >= from && d < to;
    this.notes.forEach((note) => {
      if (note.isArchived || this.isNoteHiddenByFolderLock(note)) return;
      const created = new Date(note.createdAt);
      const createdKey = this.dayKey(created);
      if (inRange(created)) {
        day(createdKey).notes.push({ note, at: created });
      }
      // An edit on a later day: the note once per day, at its last edit of the day
      const lastEdit = new Map();
      (note.history || []).forEach((h) => {
        if (h.type !== 'updated' || !h.ts) return;
        const at = new Date(h.ts);
        const key = this.dayKey(at);
        if (!inRange(at) || key === createdKey) return;
        if (!lastEdit.has(key) || lastEdit.get(key) < at) lastEdit.set(key, at);
      });
      lastEdit.forEach((at, key) => day(key).edited.push({ note, at }));
      // The mood: on the day it was given only
      if (note.mood) {
        const at = moodDay(note);
        if (inRange(at)) day(this.dayKey(at)).moods.push({ note, at });
      }
    });
    (this.reminders || []).forEach((r) => {
      const at = new Date(r.datetime);
      if (inRange(at)) day(this.dayKey(at)).reminders.push({ reminder: r, at });
    });
    (this.routines || []).forEach((r) => {
      (r.done || []).forEach((iso) => {
        const at = new Date(iso);
        if (inRange(at)) day(this.dayKey(at)).routines.push({ routine: r, at });
      });
    });
    days.forEach((entry, key) => {
      if (entry.notes.length || entry.edited.length)
        entry.words = this.wordsAddedOn(new Date(`${key}T12:00:00`));
      ['notes', 'edited', 'moods', 'reminders', 'routines'].forEach((k) =>
        entry[k].sort((a, b) => a.at - b.at)
      );
    });
    return days;
  }

  // A day's mood: the last one given that day; its weather: the latest note of the day that has one
  calendarPageTone(entry, field) {
    const note =
      field === 'mood'
        ? entry.moods
            .map((n) => n.note)
            .filter((n) => this.moodCounts(n))
            .at(-1)
        : [...entry.notes, ...entry.edited]
            .map((n) => n.note)
            .filter((n) => n[field] && this.moodCounts(n))
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
    if (!note) return null;
    const button =
      field === 'mood' ? this.findMoodButton(note.mood) : this.findWeatherButton(note.weather);
    return button ? { key: note[field], button } : null;
  }

  renderCalendarPage() {
    const grid = document.getElementById('calPageGrid');
    if (!grid) return;
    const locale = this.getLocale();
    const month = this.calPageMonth();
    const now = this.dashboardNow();
    const todayKey = this.dayKey(now);
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
    const dayAt = (i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    // The weeks the month has days in; a day more at each end for the hills
    const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const weeks = Math.ceil((offset + length) / 7);
    const days = this.calendarPageDays(dayAt(-1), dayAt(weeks * 7 + 1));
    // The chosen day: kept while it is in the month on screen, else today (in this month) or the 1st
    const inMonth = (key) => key && key.startsWith(this.dayKey(first).slice(0, 7));
    if (!inMonth(this.calPageDay)) {
      this.calPageDay = inMonth(todayKey) ? todayKey : this.dayKey(first);
    }

    document.getElementById('calPageTitle').textContent = month.toLocaleDateString(locale, {
      month: 'long',
      year: 'numeric',
    });

    // The month in numbers, under the page's title
    let notes = 0;
    let reminders = 0;
    let written = 0;
    days.forEach((entry, key) => {
      if (!inMonth(key)) return;
      notes += entry.notes.length;
      reminders += entry.reminders.length;
      if (entry.notes.length || entry.edited.length) written += 1;
    });
    document.getElementById('calPageSummary').textContent = i18n.t('calendarPage.summary', {
      notes,
      days: written,
      reminders,
    });

    // The events of each day, or the moods: each day in its mood's color
    const moodView = this.calPageView === 'mood';
    grid.classList.toggle('is-mood-view', moodView);
    document.querySelectorAll('#calPageView .segment').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === (moodView ? 'mood' : 'events'));
    });
    const legend = document.getElementById('calPageLegend');
    legend.replaceChildren();
    if (moodView) {
      // The month's moods, each with how many days had it
      const perMood = new Map();
      days.forEach((entry, key) => {
        if (!inMonth(key)) return;
        const mood = this.calendarPageTone(entry, 'mood');
        if (mood)
          perMood.set(mood.key, { ...mood, count: (perMood.get(mood.key)?.count || 0) + 1 });
      });
      [...perMood.values()]
        .sort((a, b) => b.count - a.count)
        .forEach((mood) => {
          const key = document.createElement('span');
          key.className = 'cal-key is-mood';
          key.dataset.tone = mood.key;
          key.title = mood.button.title;
          key.append(mood.button.querySelector('i').cloneNode(), String(mood.count));
          legend.appendChild(key);
        });
      if (!perMood.size) legend.textContent = i18n.t('calendarPage.noMoods');
    } else {
      ['note', 'reminder', 'routine', 'words'].forEach((kind) => {
        const key = document.createElement('span');
        key.className = `cal-key is-${kind}`;
        key.textContent = i18n.t(`calendarPage.legend_${kind}`);
        legend.appendChild(key);
      });
    }

    const weekdays = document.getElementById('calPageWeekdays');
    weekdays.replaceChildren();
    for (let i = 0; i < 7; i++) {
      const label = document.createElement('span');
      label.textContent = new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: 'short' });
      label.classList.toggle('is-weekend', i >= 5);
      weekdays.appendChild(label);
    }

    grid.replaceChildren();
    const time = (d) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    // The words of each day and the month's best day
    const wordsAt = (i) => days.get(this.dayKey(dayAt(i)))?.words || 0;
    let most = 0;
    let best = -1;
    for (let i = 0; i < weeks * 7; i++) {
      most = Math.max(most, wordsAt(i));
      if (inMonth(this.dayKey(dayAt(i))) && wordsAt(i) > (best < 0 ? 0 : wordsAt(best))) best = i;
    }
    const todayAt = Math.round((new Date(`${todayKey}T00:00:00`) - start) / 86400000);
    let week;
    for (let i = 0; i < weeks * 7; i++) {
      if (i % 7 === 0) {
        week = document.createElement('div');
        week.className = 'cal-week';
        // The month's own days lie on a sheet; those of the months beside it stay outside it
        const own = Array.from(
          { length: 7 },
          (_, d) => dayAt(i + d).getMonth() === month.getMonth()
        );
        const from = own.indexOf(true);
        const length = own.filter(Boolean).length;
        const sheet = document.createElement('span');
        sheet.className = 'cal-sheet';
        sheet.style.setProperty('--from', from);
        sheet.style.setProperty('--days', length);
        if (length) week.appendChild(sheet);
        if (most && i <= todayAt)
          this.drawCalendarHills(sheet, i, { wordsAt, most, best, todayAt });
        grid.appendChild(week);
      }
      const date = dayAt(i);
      const key = this.dayKey(date);
      const entry = days.get(key);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cal-cell';
      cell.dataset.day = key;
      const other = date.getMonth() !== month.getMonth();
      cell.classList.toggle('is-other', other);
      const next = dayAt(i + 1);
      cell.classList.toggle('is-first', !other && (i % 7 === 0 || date.getDate() === 1));
      cell.classList.toggle(
        'is-last',
        !other && (i % 7 === 6 || next.getMonth() !== month.getMonth())
      );
      cell.classList.toggle('is-weekend', i % 7 >= 5);
      cell.classList.toggle('is-today', key === todayKey);
      cell.classList.toggle('is-selected', key === this.calPageDay);
      cell.innerHTML =
        '<span class="cal-cell-head"><span class="cal-cell-num"></span><span class="cal-cell-dots"></span><span class="cal-cell-mood"></span></span><span class="cal-cell-rows"></span>';
      cell.querySelector('.cal-cell-num').textContent = other
        ? date.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
        : date.getDate();
      if (entry) {
        if (entry.words)
          cell.title = i18n.t('dashboard.weekDayWords', {
            count: entry.words.toLocaleString(locale),
          });
        const mood = this.calendarPageTone(entry, 'mood');
        if (mood) {
          const box = cell.querySelector('.cal-cell-mood');
          box.dataset.tone = mood.key;
          box.title = mood.button.title;
          box.appendChild(mood.button.querySelector('i').cloneNode());
          // The mood view: the day in the mood's color, its icon large and its name under it
          cell.dataset.tone = mood.key;
          cell.classList.add('has-mood');
          const big = document.createElement('span');
          big.className = 'cal-cell-bigmood';
          big.append(mood.button.querySelector('i').cloneNode(), document.createElement('small'));
          big.querySelector('small').textContent = mood.button.title;
          cell.appendChild(big);
        }
        // The reminders and the notes written that day, by their time
        const rows = [
          ...entry.reminders.map((r) => ({ ...r, kind: 'reminder' })),
          ...entry.notes.map((n) => ({ ...n, kind: 'note' })),
        ].sort((a, b) => a.at - b.at);
        const box = cell.querySelector('.cal-cell-rows');
        rows.slice(0, DAY_ROWS).forEach((row) => {
          const chip = document.createElement('span');
          chip.className = `cal-chip is-${row.kind}`;
          if (row.kind === 'note') {
            // The note's own color, else its folder's
            const tone = this.noteTone(row.note);
            if (tone) chip.style.setProperty('--chip-tone', tone);
            chip.innerHTML = '<mark></mark>';
            chip.firstChild.textContent = this.displayTitle(row.note);
          } else {
            chip.innerHTML = '<mark><i class="fas fa-bell"></i><b></b></mark> <span></span>';
            chip.querySelector('b').textContent = time(row.at);
            chip.querySelector('span').textContent = this.titleForNote(
              row.reminder.noteId,
              row.reminder.noteTitle
            );
            chip.classList.toggle('is-dismissed', !!row.reminder.dismissed);
          }
          box.appendChild(chip);
        });
        box.dataset.count = rows.length;
        const dots = cell.querySelector('.cal-cell-dots');
        entry.routines.slice(0, DAY_DOTS).forEach(({ routine }) => {
          const dot = document.createElement('i');
          dot.className = `tone-${routine.tone}`;
          dot.title = routine.name;
          dots.appendChild(dot);
        });
        cell.classList.toggle('has-writing', entry.notes.length + entry.edited.length > 0);
      }
      cell.addEventListener('click', () => {
        this.calPageDay = key;
        grid.querySelectorAll('.cal-cell').forEach((c) => {
          c.classList.toggle('is-selected', c.dataset.day === key);
        });
        this.renderCalendarPageDay(days.get(key), date);
      });
      week.appendChild(cell);
    }
    this.fitCalendarRows();
    this.renderCalendarLine({ month, now, written, best: best < 0 ? null : dayAt(best) });
    const chosen = new Date(`${this.calPageDay}T12:00:00`);
    this.renderCalendarPageDay(days.get(this.calPageDay), chosen);
  }

  // The words of a week as hills along its foot: a far ridge, the sun when the month's best day is
  // in it, two nearer ridges; in the week of today they fade out after today
  drawCalendarHills(sheet, from, { wordsAt, most, best, todayAt }) {
    const shares = Array.from({ length: 9 }, (_, i) => wordsAt(from + i - 1) / most);
    const box = document.createElement('span');
    box.className = 'cal-hills';
    box.setAttribute('aria-hidden', 'true');
    const svg = (paths) =>
      `<svg viewBox="0 0 700 44" preserveAspectRatio="none">${paths
        .map(([name, ...ridge]) => `<path class="is-${name}" d="${hillRidge(shares, ...ridge)}"/>`)
        .join('')}</svg>`;
    box.innerHTML =
      svg([['far', 0.86, 0.24, 4]]) +
      svg([
        ['mid', 0.94, 0, 3],
        ['near', 0.48, -0.2, 2],
      ]);
    if (best >= from && best < from + 7) {
      const sun = document.createElement('i');
      sun.className = 'cal-sun';
      sun.style.left = `${((best - from + 0.72) / 7) * 100}%`;
      box.firstChild.after(sun);
    }
    if (todayAt < from + 6) {
      const end = ((todayAt - from + 1) / 7) * 100;
      box.style.maskImage = `linear-gradient(90deg, #000 ${end - 6}%, transparent ${end + 12}%)`;
    }
    sheet.appendChild(box);
  }

  // The rows that do not fit in their day leave it for "+N more"
  fitCalendarRows() {
    document.querySelectorAll('#calPageGrid .cal-cell-rows').forEach((box) => {
      const total = Number(box.dataset.count) || 0;
      if (!total || !box.clientHeight) return;
      const chips = [...box.querySelectorAll('.cal-chip')];
      const more = document.createElement('span');
      more.className = 'cal-more';
      const tell = () => {
        more.textContent = i18n.t('calendarPage.more', { count: total - chips.length });
        if (total > chips.length) box.appendChild(more);
      };
      tell();
      while (chips.length > 1 && box.scrollHeight > box.clientHeight + 1) {
        chips.pop().remove();
        tell();
      }
    });
  }

  // Under the month, by hand: the days written on and the best day
  renderCalendarLine({ month, now, written, best }) {
    const line = document.getElementById('calPageLine');
    if (!line) return;
    line.replaceChildren();
    const locale = this.getLocale();
    const isNow = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();
    line.classList.toggle('hidden', month > now);
    const past = isNow ? '' : 'Past';
    fillHandLine(line, i18n.t(`calendarPage.${best ? 'line' : 'lineEmpty'}${past}`), {
      month: month.toLocaleDateString(locale, { month: 'long' }),
      days: i18n.t('calendarPage.lineDays', { count: written }),
      best: best?.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }),
    });
    if (best) line.insertAdjacentHTML('beforeend', ' <i class="fas fa-sun"></i>');
  }

  // The chosen day in full, in the panel at the right
  renderCalendarPageDay(entry, date) {
    const panel = document.getElementById('calPageDay');
    if (!panel) return;
    const locale = this.getLocale();
    const time = (d) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    const isToday = this.dayKey(date) === this.dayKey(this.dashboardNow());
    panel.innerHTML =
      '<div class="cal-day-head"><span class="cal-day-num"></span><span class="cal-day-name"><b></b><span></span></span></div><div class="cal-day-tones"></div><p class="cal-day-facts"></p><div class="cal-day-sections"></div>';
    panel.querySelector('.cal-day-num').textContent = date.getDate();
    panel.querySelector('.cal-day-name b').textContent = date.toLocaleDateString(locale, {
      weekday: 'long',
    });
    panel.querySelector('.cal-day-name span').textContent = isToday
      ? i18n.t('dashboard.today')
      : date.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    panel.classList.toggle('is-today', isToday);

    const tones = panel.querySelector('.cal-day-tones');
    if (entry) {
      ['mood', 'weather'].forEach((field) => {
        const tone = this.calendarPageTone(entry, field);
        if (!tone) return;
        const chip = document.createElement('span');
        chip.className = 'cal-day-tone';
        chip.dataset.tone = tone.key;
        chip.append(tone.button.querySelector('i').cloneNode(), tone.button.title);
        tones.appendChild(chip);
      });
    }
    if (!tones.children.length) tones.remove();

    // The day in a sentence: what was written and done, only what there was
    const facts = panel.querySelector('.cal-day-facts');
    const told = [
      ['notes', entry ? entry.notes.length + entry.edited.length : 0],
      ['words', entry?.words || 0],
      ['routines', entry?.routines.length || 0],
    ].filter(([, count]) => count > 0);
    if (told.length) {
      const clauses = told.map(([kind]) => i18n.t(`calendarPage.told_${kind}`));
      const list = new Intl.ListFormat(locale, { type: 'conjunction' }).format(clauses);
      fillHandLine(
        facts,
        i18n.t('calendarPage.told').replace('{list}', () => list),
        Object.fromEntries(
          told.map(([kind, count]) => [
            kind,
            i18n.t(`calendarPage.count_${kind}${count === 1 ? 'One' : ''}`, {
              count: count.toLocaleString(locale),
            }),
          ])
        )
      );
    } else facts.remove();

    const sections = panel.querySelector('.cal-day-sections');
    const section = (key, rows) => {
      if (!rows.length) return;
      const box = document.createElement('section');
      box.className = 'cal-day-section';
      const title = document.createElement('h4');
      title.textContent = i18n.t(key);
      box.appendChild(title);
      rows.forEach((row) => box.appendChild(row));
      sections.appendChild(box);
    };
    const noteRow = ({ note, at }, edited) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'cal-day-row is-note';
      const folder = note.folderId ? this.folderById?.(note.folderId) : null;
      const tone = this.noteTone(note);
      if (tone) row.style.setProperty('--chip-tone', tone);
      row.innerHTML =
        '<span class="cal-day-mark"></span><span class="cal-day-text"><b></b><small></small></span><time></time>';
      row.querySelector('b').textContent = this.displayTitle(note);
      row.querySelector('small').textContent = [
        folder ? this.folderDisplayName?.(folder) || folder.name : '',
        edited ? i18n.t('calendarPage.edited') : '',
      ]
        .filter(Boolean)
        .join(' · ');
      row.querySelector('time').textContent = time(at);
      row.addEventListener('click', () => this.selectNote(note));
      return row;
    };
    if (entry) {
      section('calendarPage.notes', [
        ...entry.notes.map((n) => noteRow(n, false)),
        ...entry.edited.map((n) => noteRow(n, true)),
      ]);
      section(
        'calendarPage.reminders',
        entry.reminders.map(({ reminder, at }) => {
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'cal-day-row is-reminder';
          row.classList.toggle('is-dismissed', !!reminder.dismissed);
          row.innerHTML =
            '<span class="cal-day-mark"><i class="fas fa-bell"></i></span><span class="cal-day-text"><b></b></span><time></time>';
          row.querySelector('b').textContent = this.titleForNote(
            reminder.noteId,
            reminder.noteTitle
          );
          row.querySelector('time').textContent = time(at);
          const note = this.notes.find((n) => n.id === reminder.noteId);
          if (note) row.addEventListener('click', () => this.selectNote(note));
          else row.disabled = true;
          return row;
        })
      );
      section(
        'calendarPage.routines',
        entry.routines.map(({ routine, at }) => {
          const row = document.createElement('div');
          row.className = `cal-day-row is-routine tone-${routine.tone}`;
          row.innerHTML =
            '<span class="cal-day-mark"><i class="fas fa-check"></i></span><span class="cal-day-text"><b></b></span><time></time>';
          row.querySelector('b').textContent = routine.name;
          row.querySelector('time').textContent = time(at);
          return row;
        })
      );
    }
    if (!sections.children.length) {
      const empty = document.createElement('div');
      empty.className = 'cal-day-empty';
      empty.innerHTML = '<i class="fas fa-calendar-day"></i><p></p>';
      empty.querySelector('p').textContent = i18n.t('calendarPage.emptyDay');
      sections.appendChild(empty);
    }
  }

  setupCalendarPage() {
    document
      .getElementById('railCalendarBtn')
      ?.addEventListener('click', () => this.showCalendarPage());
    document
      .getElementById('calPagePrev')
      ?.addEventListener('click', () => this.moveCalendarPage(-1));
    document
      .getElementById('calPageNext')
      ?.addEventListener('click', () => this.moveCalendarPage(1));
    document
      .getElementById('calPageToday')
      ?.addEventListener('click', () => this.moveCalendarPage(0));
    document.querySelectorAll('#calPageView .segment').forEach((button) => {
      button.addEventListener('click', () => {
        this.calPageView = button.dataset.view;
        this.renderCalendarPage();
      });
    });
  }
}
