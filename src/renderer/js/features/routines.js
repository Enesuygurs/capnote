// Routines: what is done again and again (a walk every day, the plants every three days, a pill
// every eight hours). Each one has its rhythm (every day, some days of the week, a day of the
// month, every few days or every few hours) and a time. Its turn is open from that time until the
// next one: its card ticks the turn off, counts the turns done in a row and shows the last week.
// Above the cards the day is a thread with a stitch for each of its routines.
// When a turn comes, a notification says so (with the reminder sound) if the routine asks for one.

import { i18n } from '../i18n.js';
import { fillHandLine } from './dashboard.js';

const DAY = 86400000;
const HOUR = 3600000;
const KINDS = ['daily', 'weekly', 'monthly', 'days', 'hours'];
// What can be chosen for a routine
export const ROUTINE_ICONS = [
  'fa-rotate',
  'fa-person-walking',
  'fa-dumbbell',
  'fa-book-open',
  'fa-droplet',
  'fa-glass-water',
  'fa-pills',
  'fa-bed',
  'fa-spa',
  'fa-seedling',
  'fa-broom',
  'fa-utensils',
  'fa-pen',
  'fa-language',
  'fa-music',
  'fa-briefcase',
  'fa-dog',
  'fa-heart',
];
export const ROUTINE_TONES = ['teal', 'sky', 'blue', 'violet', 'rose', 'amber', 'green', 'slate'];
// The last turns the overview shows
const TRAIL = 7;
// The days a card shows, today the last
const CARD_DAYS = 7;
// The turns the success rate looks at
const RATE_TURNS = 30;
// The thread of the day: the room of a stitch and where its line runs
const STITCH = 94;
const THREAD_Y = 48;

const validTime = (value) => !isNaN(Date.parse(value));
const dayStart = (d) => {
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  return day;
};
const addDays = (d, n) => {
  const day = new Date(d);
  day.setDate(day.getDate() + n);
  return day;
};

export class RoutinesFeature {
  // ============ Stored routines ============
  async loadRoutines() {
    const saved = Array.isArray(this.storedData?.routines) ? this.storedData.routines : [];
    this.routines = saved.filter((r) => r && r.id).map((r) => this.normalizeRoutine(r));
  }

  async saveRoutines() {
    await this.persist('routines', this.routines, 'routines.saveError');
  }

  normalizeRoutine(r) {
    const createdAt = validTime(r.createdAt) ? r.createdAt : new Date().toISOString();
    const notifiedAt = validTime(r.notifiedAt) ? r.notifiedAt : null;
    const paused = !!r.paused;
    // The rhythms it had before an edit, each until the moment it was changed (oldest first):
    // the turns before an edit are still the old rhythm's
    const past = (Array.isArray(r.past) ? r.past : [])
      .filter((p) => p && validTime(p.until))
      .map((p) => ({ ...this.normalizeRhythm(p, createdAt), until: p.until }))
      .sort((a, b) => Date.parse(a.until) - Date.parse(b.until))
      .slice(-20);
    // The times it was paused: a turn that began then is not its own (to: null, still paused)
    const pauses = (Array.isArray(r.pauses) ? r.pauses : [])
      .filter((p) => p && validTime(p.from) && (p.to === null || validTime(p.to)))
      .map((p) => ({ from: p.from, to: p.to ?? null }))
      .sort((a, b) => Date.parse(a.from) - Date.parse(b.from));
    // Only the last one can still be going on
    pauses.forEach((p, i) => {
      if (i < pauses.length - 1 && p.to === null) p.to = pauses[i + 1].from;
    });
    const open = pauses.length && pauses[pauses.length - 1].to === null;
    // Saved before the pauses were kept: a paused routine is taken as paused since the last
    // turn it announced, one going on again as paused until then
    if (paused && !open) pauses.push({ from: notifiedAt || createdAt, to: null });
    if (!paused && open) {
      const last = pauses[pauses.length - 1];
      if (notifiedAt && Date.parse(notifiedAt) > Date.parse(last.from)) last.to = notifiedAt;
      else pauses.pop();
    }
    return {
      id: String(r.id),
      name: String(r.name || '').slice(0, 80),
      icon: ROUTINE_ICONS.includes(r.icon) ? r.icon : ROUTINE_ICONS[0],
      tone: ROUTINE_TONES.includes(r.tone) ? r.tone : ROUTINE_TONES[0],
      ...this.normalizeRhythm(r, createdAt),
      notify: r.notify !== false,
      paused,
      pauses: pauses.slice(-50),
      past,
      // When each turn was ticked off (the latest ones)
      done: Array.isArray(r.done) ? r.done.filter(validTime).slice(-500) : [],
      // The last turn a notification was given for
      notifiedAt,
      createdAt,
    };
  }

  // A rhythm: its kind, time, week days, day of the month, every few days or hours and start
  normalizeRhythm(r, createdAt) {
    return {
      kind: KINDS.includes(r.kind) ? r.kind : 'daily',
      time: /^\d{2}:\d{2}$/.test(r.time) ? r.time : '09:00',
      days: Array.isArray(r.days)
        ? [...new Set(r.days.map(Number).filter((d) => d >= 0 && d <= 6))]
        : [],
      // 0: the last day of the month
      monthDay:
        Number.isInteger(r.monthDay) && r.monthDay >= 0 && r.monthDay <= 31 ? r.monthDay : 1,
      every: Math.min(999, Math.max(1, Math.round(Number(r.every)) || 1)),
      start: validTime(r.start) ? r.start : createdAt,
    };
  }

  // What makes two rhythms give the same turns
  rhythmKey(r) {
    const days = r.kind === 'weekly' ? [...r.days].sort().join() : '';
    const monthDay = r.kind === 'monthly' ? r.monthDay : '';
    const every = r.kind === 'days' || r.kind === 'hours' ? r.every : '';
    return [r.kind, r.time, days, monthDay, every].join('|');
  }

  // ============ Turns ============
  // The routine's time on a given day
  routineAt(day, r) {
    const [h, m] = r.time.split(':').map(Number);
    const at = new Date(day);
    at.setHours(h, m, 0, 0);
    return at;
  }

  // Whether a day has a turn (the routines that go by the calendar)
  routineOnDay(r, day) {
    if (r.kind === 'daily') return true;
    if (r.kind === 'weekly') {
      const days = r.days.length ? r.days : [new Date(r.start).getDay()];
      return days.includes(day.getDay());
    }
    if (r.kind === 'monthly') {
      const last = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
      return day.getDate() === (r.monthDay === 0 ? last : Math.min(r.monthDay, last));
    }
    return false;
  }

  // The first turn of a routine that counts from its start (every few days or hours)
  routineFirst(r) {
    return this.routineAt(dayStart(r.start), r);
  }

  // The routine's rhythms, each with the time it held: the older ones until they were changed,
  // the routine's own from then on
  routineEras(r) {
    const eras = [];
    let from = -Infinity;
    (r.past || []).forEach((p) => {
      const until = Date.parse(p.until);
      eras.push({ rhythm: p, from, until });
      from = until;
    });
    eras.push({ rhythm: r, from, until: Infinity });
    return eras;
  }

  // The last turn at or before `t` (null: none yet), by the rhythm it had then
  routineTurnBefore(r, t) {
    const eras = this.routineEras(r);
    const time = t.getTime();
    for (let i = eras.length - 1; i >= 0; i--) {
      const { rhythm, from, until } = eras[i];
      if (time < from) continue;
      const turn = this.rhythmTurnBefore(rhythm, new Date(Math.min(time, until - 1)));
      if (turn && turn.getTime() >= from) return turn;
    }
    return null;
  }

  // The first turn after `t`, by the rhythm it has then
  routineTurnAfter(r, t) {
    const eras = this.routineEras(r);
    const time = t.getTime();
    for (const { rhythm, from, until } of eras) {
      if (time >= until) continue;
      const turn = this.rhythmTurnAfter(rhythm, new Date(Math.max(time, from - 1)));
      if (turn && turn.getTime() < until) return turn;
    }
    return null;
  }

  // The last turn of a rhythm at or before `t` (null: none yet)
  rhythmTurnBefore(r, t) {
    const time = t.getTime();
    if (r.kind === 'hours') {
      const first = this.routineFirst(r).getTime();
      if (time < first) return null;
      const step = r.every * HOUR;
      return new Date(first + Math.floor((time - first) / step) * step);
    }
    if (r.kind === 'days') {
      const first = this.routineFirst(r);
      if (time < first.getTime()) return null;
      // Counted in calendar days: a day when the clocks change is not 24 hours long
      const from = dayStart(first);
      const days = Math.round((dayStart(t) - from) / DAY);
      let k = Math.floor(days / r.every);
      let turn = this.routineAt(addDays(from, k * r.every), r);
      if (turn > t) {
        k -= 1;
        turn = k < 0 ? null : this.routineAt(addDays(from, k * r.every), r);
      }
      return turn;
    }
    const today = dayStart(t);
    for (let i = 0; i < 400; i++) {
      const day = addDays(today, -i);
      if (!this.routineOnDay(r, day)) continue;
      const at = this.routineAt(day, r);
      if (at <= t) return at;
    }
    return null;
  }

  // The first turn of a rhythm after `t`
  rhythmTurnAfter(r, t) {
    const time = t.getTime();
    if (r.kind === 'hours') {
      const first = this.routineFirst(r).getTime();
      if (time < first) return new Date(first);
      const step = r.every * HOUR;
      return new Date(first + (Math.floor((time - first) / step) + 1) * step);
    }
    if (r.kind === 'days') {
      const before = this.rhythmTurnBefore(r, t);
      if (!before) return this.routineFirst(r);
      return this.routineAt(addDays(dayStart(before), r.every), r);
    }
    const today = dayStart(t);
    for (let i = 0; i < 400; i++) {
      const day = addDays(today, i);
      if (!this.routineOnDay(r, day)) continue;
      const at = this.routineAt(day, r);
      if (at > t) return at;
    }
    return null;
  }

  routinePrevTurn(r, turn) {
    return this.routineTurnBefore(r, new Date(turn.getTime() - 1));
  }

  routineDoneIn(r, from, to) {
    return r.done.some((iso) => {
      const t = Date.parse(iso);
      return t >= from.getTime() && (!to || t < to.getTime());
    });
  }

  // When each done turn was: its own time, not the moment it was ticked (a pill for 00:40 ticked at
  // ten in the morning is one of 00:40). One ticked before the first turn keeps its moment.
  routineDoneTimes(r) {
    const times = new Set(
      (r.done || []).map((iso) => {
        const ticked = new Date(iso);
        return (this.routineTurnBefore(r, ticked) || ticked).getTime();
      })
    );
    return [...times].sort((a, b) => a - b).map((time) => new Date(time));
  }

  // A turn is the routine's own: it began after the routine was made and not while it was paused
  routineOwnsTurn(r, turn) {
    if (turn < new Date(r.createdAt)) return false;
    const time = turn.getTime();
    return !(r.pauses || []).some(
      (p) => time > Date.parse(p.from) && (p.to === null || time < Date.parse(p.to))
    );
  }

  // Where a routine stands now: its open turn (null before the first one), the next one, whether
  // the open turn is done, the turns done in a row and the last turns (oldest first) as 'done',
  // 'missed', 'open' (the current one, not done yet) or 'none' (before the routine was made or
  // while it was paused)
  routineState(r, now = new Date()) {
    const created = new Date(r.createdAt);
    // A turn that began before the routine was made is not its own: one made at noon for nine
    // every morning starts tomorrow at nine, one made on Wednesday for Mondays starts next week
    // (the same for a turn that began while it was paused)
    const last = this.routineTurnBefore(r, now);
    const current = last && this.routineOwnsTurn(r, last) ? last : null;
    const next = this.routineTurnAfter(r, now);
    const done = !!current && this.routineDoneIn(r, current, next);
    // A turn that is not its own counts only when it was done
    const status = (turn, end, isCurrent) => {
      if (this.routineDoneIn(r, turn, end)) return 'done';
      if (isCurrent) return 'open';
      return this.routineOwnsTurn(r, turn) ? 'missed' : 'none';
    };
    const trail = [];
    let streak = 0;
    let counting = true;
    let total = 0;
    let made = 0;
    // From the last turn back (a paused routine's too: its run is kept while it waits)
    let turn = last;
    let end = next;
    for (let i = 0; turn && i < 1000; i++) {
      if (end && end <= created) break;
      const s = status(turn, end, i === 0 && !!current);
      if (trail.length < TRAIL) trail.unshift(s);
      if (counting) {
        if (s === 'done') streak++;
        else if (s === 'missed') counting = false;
      }
      // The rate: the share done of the last 30 turns that count
      if ((s === 'done' || s === 'missed') && total < RATE_TURNS) {
        total++;
        if (s === 'done') made++;
      }
      // The trail and the run are known; the rate looks at the last 30 turns
      if (trail.length >= TRAIL && !counting && total >= RATE_TURNS) break;
      end = turn;
      turn = this.routinePrevTurn(r, turn);
    }
    while (trail.length < TRAIL) trail.unshift('none');
    return {
      last,
      current,
      next,
      done,
      streak,
      trail,
      rate: total ? Math.round((made / total) * 100) : null,
    };
  }

  // What a card shows of the past: the longest run of turns done, and the last days (oldest
  // first), each 'done', 'missed', 'part' (some of the day's turns done), 'open' (its turn waits),
  // 'next' (its turn is still to come) or 'off' (no turn that counts)
  routineHistory(r, state, now = new Date()) {
    const today = dayStart(now);
    const days = Array.from({ length: CARD_DAYS }, (_, i) => ({
      date: addDays(today, i - CARD_DAYS + 1),
      turns: [],
    }));
    const byDay = new Map(days.map((d) => [d.date.getTime(), d]));
    const created = new Date(r.createdAt);
    const done = r.done.map((iso) => Date.parse(iso)).sort((a, b) => a - b);
    let best = 0;
    let run = 0;
    let turn = state.last;
    let end = state.next;
    while (end && done.length && done[done.length - 1] >= end.getTime()) done.pop();
    for (let i = 0; turn && i < 1000; i++) {
      if (end && end <= created) break;
      if (turn < days[0].date && !done.length) break;
      let made = false;
      while (done.length && done[done.length - 1] >= turn.getTime()) {
        done.pop();
        made = true;
      }
      const waits = !made && i === 0 && !!state.current;
      const missed = !made && !waits && this.routineOwnsTurn(r, turn);
      if (made) best = Math.max(best, ++run);
      else if (missed) run = 0;
      const day = byDay.get(dayStart(turn).getTime());
      if (day && (made || missed || (waits && !r.paused)))
        day.turns.push(made ? 'done' : waits ? 'open' : 'missed');
      end = turn;
      turn = this.routinePrevTurn(r, turn);
    }
    days.forEach((day) => {
      const has = (s) => day.turns.includes(s);
      if (has('done')) day.status = has('missed') ? 'part' : 'done';
      else day.status = has('missed') ? 'missed' : has('open') ? 'open' : 'off';
    });
    const last = days[days.length - 1];
    if (last.status === 'off' && !r.paused && state.next && state.next < addDays(today, 1))
      last.status = 'next';
    return { best: Math.max(best, state.streak), days };
  }

  // A turn is waiting: begun, not done, the routine not paused
  routineIsDue(r, now = new Date()) {
    if (r.paused) return false;
    const state = this.routineState(r, now);
    return !!state.current && !state.done;
  }

  // A turn of the routine today is still not done (done ones and those before the routine was
  // made or while it was paused do not count; a paused routine has none)
  routineLeftToday(r, now = new Date()) {
    if (r.paused) return false;
    const start = dayStart(now);
    let turn = this.routineTurnBefore(r, new Date(addDays(start, 1).getTime() - 1));
    for (let i = 0; turn && turn >= start && i < 1000; i++) {
      if (
        this.routineOwnsTurn(r, turn) &&
        !this.routineDoneIn(r, turn, this.routineTurnAfter(r, turn))
      ) {
        return true;
      }
      turn = this.routinePrevTurn(r, turn);
    }
    return false;
  }

  // ============ Text ============
  // "Every day · 08:00", "Mon, Wed, Fri · 07:30", "Every 3 days · 20:00", "Every 8 hours"
  routineRhythmText(r) {
    const time = r.time;
    const names = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    switch (r.kind) {
      case 'weekly': {
        const days = (r.days.length ? r.days : [new Date(r.start).getDay()]).slice();
        if (days.length === 7) return i18n.t('routines.rhythm.daily', { time });
        // From Monday to Sunday
        days.sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
        const list = days.map((d) => i18n.t(`reminder.${names[d]}`)).join(', ');
        return i18n.t('routines.rhythm.weekly', { days: list, time });
      }
      case 'monthly':
        return r.monthDay === 0
          ? i18n.t('routines.rhythm.monthlyLast', { time })
          : i18n.t('routines.rhythm.monthly', { day: r.monthDay, time });
      case 'days':
        return r.every === 1
          ? i18n.t('routines.rhythm.daily', { time })
          : i18n.t('routines.rhythm.days', { count: r.every, time });
      case 'hours':
        return r.every === 1
          ? i18n.t('routines.rhythm.hourly', { time })
          : i18n.t('routines.rhythm.hours', { count: r.every, time });
      default:
        return i18n.t('routines.rhythm.daily', { time });
    }
  }

  // "Today 20:00", "Tomorrow 08:00", "Fri 18 Dec 08:00"
  routineWhenText(date, now = new Date()) {
    const locale = this.getLocale();
    const time = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    const days = Math.round((dayStart(date) - dayStart(now)) / DAY);
    if (days === 0) return `${i18n.t('routines.today')} ${time}`;
    if (days === 1) return `${i18n.t('routines.tomorrow')} ${time}`;
    if (days === -1) return `${i18n.t('routines.yesterday')} ${time}`;
    const day = date.toLocaleDateString(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
    });
    return `${day} ${time}`;
  }

  // ============ The page ============
  showRoutinesScreen() {
    this.hideAllModals?.();
    this.showScreen('routines');
    this.renderRoutines();
  }

  renderRoutines() {
    const box = document.getElementById('routinesList');
    if (!box) return;
    const now = new Date();
    const items = this.routines.map((r) => {
      const state = this.routineState(r, now);
      return { r, state, history: this.routineHistory(r, state, now) };
    });
    // Waiting first (the oldest turn first), then those to come, those done, the paused ones
    const rank = ({ r, state }) => (r.paused ? 3 : !state.current ? 1 : state.done ? 2 : 0);
    items.sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (rank(a) === 0
          ? a.state.current - b.state.current
          : (a.state.next?.getTime() ?? Infinity) - (b.state.next?.getTime() ?? Infinity)) ||
        a.r.name.localeCompare(b.r.name)
    );
    this.renderRoutinesSummary(items, now);
    box.replaceChildren();
    if (!items.length) {
      box.innerHTML = `<div class="empty-state empty-state-large"><i class="fas fa-rotate"></i><p></p><small></small></div>`;
      box.querySelector('p').textContent = i18n.t('routines.empty');
      box.querySelector('small').textContent = i18n.t('routines.emptyHint');
      return;
    }
    box.appendChild(this.routineHead(items[0].history.days));
    items.forEach((item) => box.appendChild(this.routineCard(item, now)));
  }

  // Above the cards, today as a thread: a stitch for each routine with a turn today (or one still
  // waiting), in the order of their times; one done is tied in a loop. The time now stands among
  // them, the ball of thread at the end is what is left. At the left how many are left and
  // which one comes next. A click on a stitch ticks its routine off.
  renderRoutinesSummary(items, now = new Date()) {
    const box = document.getElementById('routinesSummary');
    if (!box) return;
    const scrolled = box.querySelector('.thread-scroll')?.scrollLeft;
    box.classList.toggle('hidden', !items.length);
    box.replaceChildren();
    if (!items.length) return;
    const today = dayStart(now).getTime();
    const isToday = (d) => !!d && dayStart(d).getTime() === today;
    const live = items.filter(({ r }) => !r.paused);
    const plan = live
      .map(({ r, state }) => {
        const waits = !!state.current && !state.done;
        // The turn it stands for: the one waiting, today's one, or the one to come today
        const at = waits || isToday(state.current) ? state.current : state.next;
        return { r, at, waits, done: state.done && at === state.current };
      })
      .filter(({ at, waits }) => waits || isToday(at))
      .sort((a, b) => a.at - b.at || a.r.name.localeCompare(b.r.name));
    const left = plan.filter(({ done }) => !done).length;
    const upcoming = live
      .filter(({ state }) => state.next)
      .sort((a, b) => a.state.next - b.state.next)[0];

    const head = document.createElement('div');
    head.className = 'thread-head';
    head.innerHTML = '<div><b></b><span></span></div><p class="thread-line"></p>';
    head.querySelector('b').textContent = left;
    head.querySelector('span').textContent = i18n.t('routines.left');
    const line = head.querySelector('.thread-line');
    const later = plan.find(({ done, waits }) => !done && !waits);
    const waiting = plan.find(({ waits }) => waits);
    const say = (key, item, when) => {
      fillHandLine(line, i18n.t(`routines.${key}`), { name: item.r.name, when });
      line.querySelector('.is-name')?.classList.add(`tone-${item.r.tone}`);
    };
    if (later) say('threadNext', later, this.routineTimeLeft(later.at, now));
    else if (waiting) say('threadWaiting', waiting);
    else if (upcoming)
      say(
        plan.length ? 'threadDone' : 'threadNone',
        upcoming,
        this.routineWhenText(upcoming.state.next, now)
      );
    else line.textContent = i18n.t('routines.noneToday');
    box.appendChild(head);
    if (!plan.length) return;

    // The stitches, the thread between them (a loop after one done) and the ball at the end
    const x = (i) => STITCH / 2 + i * STITCH;
    const end = x(plan.length);
    const size = left ? Math.min(22, 13 + left * 3) : 17;
    let thread = '';
    plan.forEach(({ r, done }, i) => {
      const from = x(i) + 17;
      const to = i < plan.length - 1 ? x(i + 1) - 17 : end - size;
      const mid = (to - from) / 2;
      const shape = done
        ? `c${mid * 0.8} 0 ${mid * 1.3} -5 ${mid * 1.3} -15 0 -11 -${mid * 0.6} -11 -${mid * 0.6} 0 0 10 ${mid * 0.5} 15 ${mid * 1.3} 15`
        : `q${mid} 15 ${mid * 2} 0`;
      thread += `<path class="${done ? `is-tied tone-${r.tone}` : ''}" d="M${from} ${THREAD_Y}${shape}"/>`;
    });
    if (left)
      thread += `<g class="thread-ball" transform="translate(${end} ${THREAD_Y}) scale(${size / 22})"><circle r="22"/><path d="M-21-5Q-4-20 18-13M-22 4Q-2-14 21-6M-20 10Q0-6 21 3M-9 20Q-2 8 20 9M0 22Q6 14 17 14M-15 16Q-12 10-2 2"/></g>`;
    const scroll = document.createElement('div');
    scroll.className = 'thread-scroll';
    const lane = document.createElement('div');
    lane.className = 'thread-lane';
    lane.style.width = `${end + STITCH / 2}px`;
    lane.innerHTML = `<svg aria-hidden="true" width="100%" height="80">${thread}</svg>`;
    const label = (i, name, text) => {
      const el = document.createElement('div');
      el.className = 'thread-label';
      el.style.left = `${x(i)}px`;
      el.innerHTML = '<b></b><span></span>';
      el.querySelector('b').textContent = name;
      el.querySelector('b').title = name;
      el.querySelector('span').textContent = text;
      lane.appendChild(el);
    };
    const locale = this.getLocale();
    const clock = (d) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    plan.forEach(({ r, at, waits, done }, i) => {
      const stitch = document.createElement('button');
      stitch.type = 'button';
      stitch.className = `thread-stitch tone-${r.tone}`;
      stitch.classList.toggle('is-done', done);
      stitch.style.left = `${x(i)}px`;
      stitch.dataset.routineId = r.id;
      stitch.innerHTML = `<i class="fas ${done ? 'fa-check' : r.icon}"></i>`;
      // One whose time has not come cannot be ticked off yet
      stitch.disabled = !waits && !done;
      const does = stitch.disabled
        ? i18n.t('routines.nextAt', { when: this.routineWhenText(at, now) })
        : i18n.t(done ? 'routines.undo' : 'routines.markDone');
      stitch.title = `${r.name} · ${does}`;
      stitch.setAttribute('aria-label', stitch.title);
      stitch.addEventListener('click', () => this.toggleRoutineDone(r.id));
      lane.appendChild(stitch);
      label(i, r.name, isToday(at) ? clock(at) : this.routineWhenText(at, now));
    });
    if (left)
      label(
        plan.length,
        i18n.t('routines.stitches', { count: left }),
        i18n.t('routines.stitchesLeft')
      );
    else {
      lane.insertAdjacentHTML(
        'beforeend',
        `<span class="thread-stitch is-done is-end" style="left:${end}px"><i class="fas fa-trophy"></i></span>`
      );
      label(plan.length, i18n.t('routines.threadEnd'), '');
    }
    // The time now, between the turn before and the one after it
    const after = plan.findIndex(({ at }) => at > now);
    const place = after < 0 ? plan.length : after;
    const chip = document.createElement('span');
    chip.className = 'thread-now';
    chip.style.left = `${Math.max(24, x(place) - STITCH / 2)}px`;
    chip.textContent = clock(now);
    lane.appendChild(chip);
    scroll.appendChild(lane);
    // More routines than fit: the wheel moves along the thread
    scroll.addEventListener(
      'wheel',
      (e) => {
        if (scroll.scrollWidth <= scroll.clientWidth || e.deltaX) return;
        const before = scroll.scrollLeft;
        scroll.scrollLeft += e.deltaY;
        if (scroll.scrollLeft !== before) e.preventDefault();
      },
      { passive: false }
    );
    box.appendChild(scroll);
    // Opened on the time now; drawn again it stays where it was
    scroll.scrollLeft = scrolled ?? chip.offsetLeft - scroll.clientWidth / 2;
  }

  // "1 hour 50 minutes" until a time
  routineTimeLeft(date, now = new Date()) {
    const minutes = Math.max(1, Math.ceil((date - now) / 60000));
    return [
      ['hours', Math.floor(minutes / 60)],
      ['minutes', minutes % 60],
    ]
      .filter(([, count]) => count)
      .map(([unit, count]) => i18n.t(`routines.${unit}`, { count }))
      .join(' ');
  }

  // The line above the cards: what each column is, a day's name over its column
  routineHead(days) {
    const head = document.createElement('div');
    head.className = 'routine-head';
    head.setAttribute('aria-hidden', 'true');
    head.innerHTML =
      '<span></span><span class="routine-days"><span class="routine-days-grid"></span></span><span class="routine-head-streak"></span><span class="routine-head-rate"></span>';
    head.firstChild.textContent = i18n.t('routines.columnRoutine');
    head.querySelector('.routine-head-streak').textContent = i18n.t('routines.columnStreak');
    head.querySelector('.routine-head-rate').textContent = i18n.t('routines.columnRate');
    const locale = this.getLocale();
    days.forEach(({ date }, i) => {
      const name = document.createElement('span');
      name.textContent = date.toLocaleDateString(locale, { weekday: 'short' }).slice(0, 3);
      name.classList.toggle('is-today', i === days.length - 1);
      head.querySelector('.routine-days-grid').appendChild(name);
    });
    return head;
  }

  routineCard({ r, state, history }, now) {
    const card = document.createElement('div');
    const due = !r.paused && !!state.current && !state.done;
    card.className = `list-card routine-card tone-${r.tone}`;
    card.classList.toggle('is-paused', r.paused);
    card.dataset.routineId = r.id;
    card.innerHTML = `
      <button type="button" class="routine-open">
        <span class="routine-icon"><i class="fas"></i></span>
        <span class="routine-main">
          <span class="routine-name"></span>
          <span class="routine-meta"><span class="routine-rhythm"></span><span class="routine-when"></span></span>
        </span>
      </button>
      <span class="routine-days"><span class="routine-days-grid"></span></span>
      <span class="routine-streak"><i class="fas fa-fire"></i><b></b></span>
      <span class="routine-rate"><b></b><svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="12.5"/><circle cx="15" cy="15" r="12.5" pathLength="100"/></svg></span>`;
    card.querySelector('.routine-icon i').classList.add(r.icon);
    card.querySelector('.routine-name').textContent = r.name;
    const rhythm = card.querySelector('.routine-rhythm');
    rhythm.textContent = this.routineRhythmText(r);
    rhythm.title = rhythm.textContent;
    this.fillRoutineWhen(card.querySelector('.routine-when'), r, state, now);
    this.fillRoutineDays(card.querySelector('.routine-days-grid'), r, state, history.days, now);
    // The run going on; the longest one in its tooltip
    const streak = card.querySelector('.routine-streak');
    streak.querySelector('b').textContent = String(state.streak);
    streak.title = [
      i18n.t('routines.streak', { count: state.streak }),
      i18n.t('routines.bestStreak', { count: history.best }),
    ].join(' · ');
    streak.classList.toggle('is-zero', !state.streak);
    // The share of the last turns done, with its ring
    const rate = card.querySelector('.routine-rate');
    rate.querySelector('b').textContent =
      state.rate === null ? '' : i18n.t('routines.ratePercent', { count: state.rate });
    rate.title = state.rate === null ? '' : i18n.t('routines.rate', { count: state.rate });
    rate.querySelector('circle:last-child').style.strokeDasharray = `${state.rate || 0} 100`;
    rate.classList.toggle('is-empty', !state.rate);
    card.classList.toggle('is-due', due);
    card
      .querySelector('.routine-open')
      .addEventListener('click', () => this.showRoutineModal(r.id));
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.showRoutineMenu(r.id, e.clientX, e.clientY);
    });
    return card;
  }

  // Beside the rhythm, where the routine stands: done today, waiting (since when, if not since
  // today) or the day of its next turn (the time too for one of every few hours)
  fillRoutineWhen(el, r, state, now) {
    const today = dayStart(now).getTime();
    const isToday = (d) => !!d && dayStart(d).getTime() === today;
    const dayOnly = (when) => when.replace(/ \S+$/, '');
    const next = state.next ? this.routineWhenText(state.next, now) : '';
    if (r.paused) {
      el.textContent = i18n.t('routines.paused');
      return;
    }
    if (state.current && !state.done) {
      const since = this.routineWhenText(state.current, now);
      el.textContent = isToday(state.current)
        ? i18n.t('routines.due')
        : i18n.t('routines.dueSince', { when: dayOnly(since) });
      el.title = i18n.t('routines.dueSince', { when: since });
      el.classList.add('is-toned');
      return;
    }
    if (next) el.title = i18n.t('routines.nextAt', { when: next });
    if (state.done && isToday(state.current) && r.kind !== 'hours') {
      el.textContent = i18n.t('routines.doneToday');
      el.classList.add('is-toned');
    } else if (state.next) {
      el.textContent = r.kind === 'hours' ? next : dayOnly(next);
    }
  }

  // The last days, a round mark each; the open turn is a button on its own day, or on today's when
  // that day is long past or the routine has several turns a day
  fillRoutineDays(grid, r, state, days, now) {
    const locale = this.getLocale();
    const lastDay = days.length - 1;
    let at = -1;
    if (state.current && !r.paused) {
      const back = Math.round((dayStart(now) - dayStart(state.current)) / DAY);
      at = r.kind === 'hours' || back >= CARD_DAYS ? lastDay : lastDay - back;
    }
    const statuses = days.map(({ status }, i) =>
      i === at ? (state.done ? 'done' : 'open') : status
    );
    statuses.forEach((s, i) => {
      const day = document.createElement(i === at ? 'button' : 'span');
      day.style.gridColumn = String(i + 1);
      const date = days[i].date.toLocaleDateString(locale, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      });
      if (i === at) {
        day.type = 'button';
        day.className = 'routine-check';
        day.classList.toggle('is-on', state.done);
        day.classList.toggle('is-past', i !== lastDay);
        day.innerHTML = '<i class="fas fa-check"></i>';
        const label = i18n.t(state.done ? 'routines.undo' : 'routines.markDone');
        day.title = `${label} · ${this.routineWhenText(state.current, now)}`;
        day.setAttribute('aria-label', label);
        day.setAttribute('aria-pressed', String(state.done));
        day.addEventListener('click', () => this.toggleRoutineDone(r.id));
      } else {
        day.className = `routine-day is-${s}`;
        day.title =
          s === 'off'
            ? date
            : s === 'next'
              ? i18n.t('routines.nextAt', { when: this.routineWhenText(state.next, now) })
              : `${date} · ${i18n.t(`routines.day.${s}`)}`;
        if (s === 'done') day.innerHTML = '<i class="fas fa-check"></i>';
        if (s === 'missed') day.innerHTML = '<i class="fas fa-xmark"></i>';
      }
      grid.appendChild(day);
    });
  }

  // Right-click on a card: edit, pause or go on, delete
  showRoutineMenu(id, x, y) {
    const r = this.routines.find((item) => item.id === id);
    if (!r) return;
    let menu = this.routineMenu;
    if (!menu) {
      menu = document.createElement('div');
      menu.className = 'context-menu menu routine-menu hidden';
      menu.setAttribute('role', 'menu');
      document.body.appendChild(menu);
      this.routineMenu = menu;
      const hide = () => menu.classList.add('hidden');
      document.addEventListener('mousedown', (e) => !menu.contains(e.target) && hide());
      document.addEventListener('keydown', (e) => e.key === 'Escape' && hide());
      window.addEventListener('blur', hide);
      document.addEventListener('scroll', hide, true);
      menu.addEventListener('click', (e) => {
        const item = e.target.closest('[data-action]');
        if (!item) return;
        hide();
        const target = menu.dataset.routineId;
        if (item.dataset.action === 'edit') this.showRoutineModal(target);
        else if (item.dataset.action === 'pause') this.toggleRoutinePaused(target);
        else if (item.dataset.action === 'delete') this.confirmDeleteRoutine(target);
      });
    }
    menu.dataset.routineId = id;
    const row = (action, icon, label, danger = false) =>
      `<button type="button" class="menu-item${danger ? ' menu-item-danger' : ''}" role="menuitem" data-action="${action}"><i class="fas ${icon}"></i><span>${this.escapeHtml(label)}</span></button>`;
    menu.innerHTML = [
      row('edit', 'fa-pen', i18n.t('routines.edit')),
      row(
        'pause',
        r.paused ? 'fa-play' : 'fa-pause',
        i18n.t(r.paused ? 'routines.resume' : 'routines.pause')
      ),
      '<div class="menu-divider" role="separator"></div>',
      row('delete', 'fa-trash', i18n.t('routines.delete'), true),
    ].join('');
    this.positionMenu(menu, x, y);
  }

  async toggleRoutinePaused(id) {
    const r = this.routines.find((item) => item.id === id);
    if (!r) return;
    this.setRoutinePaused(r, !r.paused);
    await this.saveRoutines();
    this.renderRoutines();
    this.updateRoutinesCount();
    this.armRoutineTimer();
  }

  // Pause or go on, keeping when: the turns that begin while it is paused are not missed
  setRoutinePaused(r, paused, at = new Date().toISOString()) {
    if (r.paused === paused) return;
    r.paused = paused;
    r.pauses = r.pauses || [];
    if (paused) r.pauses.push({ from: at, to: null });
    else {
      const last = r.pauses[r.pauses.length - 1];
      if (last && last.to === null) last.to = at;
      // Going on again: a turn that came while it was paused is not announced
      r.notifiedAt = at;
    }
    r.pauses = r.pauses.slice(-50);
  }

  // Tick the open turn off (or back on)
  async toggleRoutineDone(id) {
    const r = this.routines.find((x) => x.id === id);
    if (!r || r.paused) return;
    const now = new Date();
    const { current, next, done } = this.routineState(r, now);
    if (!current) return;
    if (done) {
      r.done = r.done.filter((iso) => {
        const t = Date.parse(iso);
        return t < current.getTime() || (next && t >= next.getTime());
      });
    } else {
      r.done.push(now.toISOString());
      r.done = r.done.slice(-500);
    }
    await this.saveRoutines();
    this.renderRoutines();
    this.updateRoutinesCount();
    if (!done) {
      const check = document.querySelector(
        `.routine-card[data-routine-id="${CSS.escape(id)}"] .routine-check`
      );
      check?.classList.add('is-popping');
      document
        .querySelector(`.thread-stitch[data-routine-id="${CSS.escape(id)}"]`)
        ?.classList.add('is-popping');
    }
  }

  // The routine of a notification (it keeps the routine's name) while its turn at `at` is not done
  routineTurnOpen(name, at) {
    const turn = new Date(at);
    const r = (this.routines || []).find((x) => x.name === name);
    if (!r || !at || isNaN(turn)) return null;
    return this.routineDoneIn(r, turn, this.routineTurnAfter(r, turn)) ? null : r;
  }

  // Mark a turn that came (today's or an earlier one) as done
  async markRoutineTurnDone(name, at) {
    const r = this.routineTurnOpen(name, at);
    if (!r) return;
    r.done.push(new Date(at).toISOString());
    r.done.sort();
    r.done = r.done.slice(-500);
    await this.saveRoutines();
    this.renderRoutines();
    this.updateRoutinesCount();
  }

  // The rail's badge: the turns waiting
  updateRoutinesCount() {
    this.renderPanelDay?.();
    const badge = document.getElementById('routinesCount');
    if (!badge) return;
    const now = new Date();
    this.setCount(badge, (this.routines || []).filter((r) => this.routineIsDue(r, now)).length);
  }

  // ============ The routine's form ============
  showRoutineModal(id = null) {
    const modal = document.getElementById('routineModal');
    if (!modal) return;
    const r = id ? this.routines.find((x) => x.id === id) : null;
    this.editingRoutineId = r ? r.id : null;
    const draft = r || {
      name: '',
      icon: ROUTINE_ICONS[0],
      tone: ROUTINE_TONES[0],
      kind: 'daily',
      time: '09:00',
      days: [new Date().getDay()],
      monthDay: new Date().getDate(),
      every: 2,
      notify: true,
      paused: false,
    };
    modal.querySelector('#routineModalTitle').textContent = i18n.t(
      r ? 'routines.edit' : 'routines.new'
    );
    modal.querySelector('#routineNameInput').value = draft.name;
    this.pickRoutineChoice('routineIconGrid', draft.icon);
    this.pickRoutineChoice('routineToneRow', draft.tone);
    this.tintRoutineIcons(draft.tone);
    const custom = draft.kind === 'days' || draft.kind === 'hours';
    this.setRoutineKind(custom ? 'custom' : draft.kind);
    modal.querySelectorAll('#routineWeekdays input').forEach((box) => {
      box.checked = (draft.days.length ? draft.days : [new Date().getDay()]).includes(
        Number(box.value)
      );
    });
    const setSelect = (sel, value) => {
      const select = modal.querySelector(sel);
      select.value = String(value);
      select.dispatchEvent(new Event('change'));
    };
    setSelect('#routineMonthDay', draft.monthDay);
    setSelect('#routineUnit', draft.kind === 'hours' ? 'hours' : 'days');
    modal.querySelector('#routineEvery').value = custom ? draft.every : 2;
    const [hour, minute] = draft.time.split(':');
    const minutes = modal.querySelector('#routineMinute');
    // A minute off the five-minute steps (from an older routine) is offered as it is
    minutes.querySelectorAll('option.is-extra').forEach((o) => o.remove());
    if (![...minutes.options].some((o) => o.value === minute)) {
      const extra = new Option(minute, minute);
      extra.className = 'is-extra';
      const after = [...minutes.options].find((o) => o.value > minute);
      minutes.insertBefore(extra, after || null);
    }
    setSelect('#routineHour', hour);
    setSelect('#routineMinute', minute);
    modal.querySelector('#routineNotify').checked = draft.notify;
    modal.querySelector('#routinePaused').checked = draft.paused;
    modal.querySelector('#routinePausedRow').classList.toggle('hidden', !r);
    modal.querySelector('#deleteRoutineBtn').classList.toggle('hidden', !r);
    this.updateRoutineTimeLabel();
    this.showModal(modal);
    setTimeout(() => modal.querySelector('#routineNameInput').focus(), 30);
  }

  // The icons take the chosen color, so the form shows how the card will look
  tintRoutineIcons(tone) {
    const grid = document.getElementById('routineIconGrid');
    ROUTINE_TONES.forEach((t) => grid.classList.toggle(`tone-${t}`, t === tone));
  }

  pickRoutineChoice(groupId, value) {
    document
      .querySelectorAll(`#${groupId} [data-value]`)
      .forEach((btn) => btn.setAttribute('aria-checked', String(btn.dataset.value === value)));
  }

  routineChoice(groupId) {
    return document.querySelector(`#${groupId} [aria-checked="true"]`)?.dataset.value;
  }

  setRoutineKind(kind) {
    const modal = document.getElementById('routineModal');
    modal.querySelectorAll('#routineKind .segment').forEach((btn) => {
      const on = btn.dataset.value === kind;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-checked', String(on));
    });
    modal.querySelector('#routineWeekdays').classList.toggle('hidden', kind !== 'weekly');
    modal.querySelector('#routineMonthRow').classList.toggle('hidden', kind !== 'monthly');
    modal.querySelector('#routineCustomRow').classList.toggle('hidden', kind !== 'custom');
    this.updateRoutineTimeLabel();
  }

  // Every few hours, the time is when the first turn of the day is
  updateRoutineTimeLabel() {
    const modal = document.getElementById('routineModal');
    const kind = this.routineChoice('routineKind');
    const hours = kind === 'custom' && modal.querySelector('#routineUnit').value === 'hours';
    modal.querySelector('#routineTimeLabel').textContent = i18n.t(
      hours ? 'routines.startTime' : 'routines.time'
    );
  }

  async saveRoutineFromModal() {
    const modal = document.getElementById('routineModal');
    const nameInput = modal.querySelector('#routineNameInput');
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.focus();
      this.showNotification(i18n.t('routines.nameRequired'), 'warning');
      return;
    }
    const choice = this.routineChoice('routineKind') || 'daily';
    const unit = modal.querySelector('#routineUnit').value;
    const kind = choice === 'custom' ? (unit === 'hours' ? 'hours' : 'days') : choice;
    const days = [...modal.querySelectorAll('#routineWeekdays input:checked')].map((box) =>
      Number(box.value)
    );
    if (kind === 'weekly' && !days.length) {
      this.showNotification(i18n.t('routines.daysRequired'), 'warning');
      return;
    }
    const every = Math.round(Number(modal.querySelector('#routineEvery').value));
    if (choice === 'custom' && !(every >= 1 && every <= 999)) {
      modal.querySelector('#routineEvery').focus();
      this.showNotification(i18n.t('routines.everyRequired'), 'warning');
      return;
    }
    const time = `${modal.querySelector('#routineHour').value}:${modal.querySelector('#routineMinute').value}`;
    const now = new Date().toISOString();
    const fields = {
      name,
      icon: this.routineChoice('routineIconGrid'),
      tone: this.routineChoice('routineToneRow'),
      kind,
      time,
      days,
      monthDay: Number(modal.querySelector('#routineMonthDay').value),
      every: choice === 'custom' ? every : 1,
      notify: modal.querySelector('#routineNotify').checked,
      paused: modal.querySelector('#routinePaused').checked,
    };
    const old = this.editingRoutineId
      ? this.routines.find((x) => x.id === this.editingRoutineId)
      : null;
    if (old) {
      const wasPaused = old.paused;
      const before = { ...old };
      const changed = this.rhythmKey(old) !== this.rhythmKey(this.normalizeRhythm(fields, now));
      Object.assign(old, this.normalizeRoutine({ ...old, ...fields, paused: wasPaused }));
      if (changed) this.changeRoutineRhythm(old, before, new Date(now));
      this.setRoutinePaused(old, fields.paused, now);
    } else {
      this.routines.push(
        this.normalizeRoutine({
          ...fields,
          id: this.newId(),
          start: now,
          createdAt: now,
          notifiedAt: now,
        })
      );
    }
    await this.saveRoutines();
    this.hideModal(modal);
    this.renderRoutines();
    this.updateRoutinesCount();
    this.armRoutineTimer();
  }

  // A new rhythm from `at` on: the turns before it stay the old rhythm's, so their done marks, the
  // run and the rate are kept. Its turns begin after the edit, as a new routine's would; one on
  // the same day as the old rhythm's turn in progress (within one step, every few hours) is that
  // same turn moved, not a second one.
  changeRoutineRhythm(r, before, at) {
    const last = this.routineTurnBefore(before, at);
    // Every few days or hours counts on from the last turn (from now when there was none); only
    // a new time keeps the count
    const interval = r.kind === 'days' || r.kind === 'hours';
    if (interval && !(before.kind === r.kind && before.every === r.every)) {
      r.start = (last || at).toISOString();
    }
    let until = at.getTime();
    const first = this.rhythmTurnAfter(r, new Date(until - 1));
    const oldNext = this.routineTurnAfter(before, at);
    if (last && first && (!oldNext || oldNext > first)) {
      const same =
        r.kind === 'hours'
          ? first - last < r.every * HOUR
          : dayStart(first).getTime() === dayStart(last).getTime();
      if (same) until = first.getTime() + 1;
    }
    const iso = new Date(until).toISOString();
    // An earlier edit that has not come into force yet gives way to this one
    const past = (before.past || []).map((p) =>
      Date.parse(p.until) > until ? { ...p, until: iso } : p
    );
    past.push({ ...this.normalizeRhythm(before, before.createdAt), until: iso });
    r.past = past.slice(-20);
    // A turn that has passed is not announced again
    r.notifiedAt = at.toISOString();
  }

  deleteRoutineFromModal() {
    this.confirmDeleteRoutine(this.editingRoutineId);
  }

  confirmDeleteRoutine(id) {
    const r = this.routines.find((x) => x.id === id);
    if (!r) return;
    // The form closes first: the question is the only window on screen
    const modal = document.getElementById('routineModal');
    if (!modal.classList.contains('hidden')) this.hideModal(modal);
    const asked = {
      name: r.name,
      signs: [{ icon: `fas ${r.icon}`, tone: `var(--tone-${r.tone})` }],
      say: () => `${i18n.t('confirm.routine')} ${i18n.t('confirm.noUndo')}`,
      hard: () => true,
      go: () => i18n.t('confirm.goRoutine'),
      rows: () => [
        document.querySelector(`.routine-card[data-routine-id="${CSS.escape(String(r.id))}"]`),
      ],
    };
    this.showConfirm(asked, async () => {
      this.routines = this.routines.filter((x) => x !== r);
      await this.saveRoutines();
      this.renderRoutines();
      this.updateRoutinesCount();
      this.armRoutineTimer();
    });
  }

  // ============ Notifications ============
  // Each turn that began since the last check is announced once (not when it is done already)
  checkDueRoutines(now = new Date()) {
    if (!Array.isArray(this.routines)) return;
    let changed = false;
    let silent = null;
    this.routines.forEach((r) => {
      if (r.paused) return;
      const turn = this.routineTurnBefore(r, now);
      if (!turn) return;
      const since = Date.parse(r.notifiedAt || r.createdAt);
      if (turn.getTime() <= since) return;
      r.notifiedAt = turn.toISOString();
      changed = true;
      if (!r.notify || this.routineDoneIn(r, turn, this.routineTurnAfter(r, turn))) return;
      // Later than a couple of minutes: the app was not running when it came
      const kind = now - turn > 2 * 60000 ? 'routineMissed' : 'routineDue';
      const nid = this.addNotification(null, r.name, kind, turn.toISOString());
      const { title, body } = this.routineNoticeText(kind, r.name);
      this.showNotification(`${title}: ${r.name}`, 'info', { notificationId: nid });
      if (silent === null) silent = this.playReminderAlert();
      if (this.settings.nativeNotifications && window.electronAPI?.showNativeNotification) {
        window.electronAPI
          .showNativeNotification({ title, body, silent: true, notificationId: nid })
          .catch((err) => console.warn('showNativeNotification rejected:', err));
      }
    });
    if (changed) this.saveRoutines();
    this.updateRoutinesCount();
    if (this.currentScreen === 'routines') this.renderRoutines();
    this.armRoutineTimer();
  }

  // Wake up when the next turn of any routine begins (its badge and card change then)
  armRoutineTimer() {
    clearTimeout(this.routineTimer);
    const now = new Date();
    const next = (this.routines || [])
      .filter((r) => !r.paused)
      .map((r) => this.routineTurnAfter(r, now)?.getTime())
      .filter((t) => Number.isFinite(t))
      .sort((a, b) => a - b)[0];
    this.routineNextAt = next ?? null;
    this.reportNextWake?.();
    if (next === undefined) return;
    const delay = Math.min(Math.max(next - Date.now(), 0) + 50, 2 ** 31 - 1);
    this.routineTimer = setTimeout(() => this.checkDueRoutines(), delay);
  }

  setupRoutines() {
    document.getElementById('routinesNav')?.addEventListener('click', () => {
      if (this.currentScreen !== 'routines') this.showRoutinesScreen();
    });
    document
      .getElementById('newRoutineBtn')
      ?.addEventListener('click', () => this.showRoutineModal());
    const modal = document.getElementById('routineModal');
    if (modal) {
      const grid = modal.querySelector('#routineIconGrid');
      grid.innerHTML = ROUTINE_ICONS.map(
        (icon) =>
          `<button type="button" class="routine-icon-choice" role="radio" data-value="${icon}"><i class="fas ${icon}"></i></button>`
      ).join('');
      const tones = modal.querySelector('#routineToneRow');
      tones.innerHTML = ROUTINE_TONES.map(
        (tone) =>
          `<button type="button" class="routine-tone-choice tone-${tone}" role="radio" data-value="${tone}"></button>`
      ).join('');
      grid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-value]');
        if (btn) this.pickRoutineChoice('routineIconGrid', btn.dataset.value);
      });
      tones.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-value]');
        if (!btn) return;
        this.pickRoutineChoice('routineToneRow', btn.dataset.value);
        this.tintRoutineIcons(btn.dataset.value);
      });
      // The steps of "every N days/hours"
      modal.querySelectorAll('.routine-step').forEach((btn) =>
        btn.addEventListener('click', () => {
          const input = modal.querySelector('#routineEvery');
          const value = Math.round(Number(input.value)) || 1;
          input.value = String(Math.min(999, Math.max(1, value + Number(btn.dataset.step))));
        })
      );
      modal.querySelector('#routineKind').addEventListener('click', (e) => {
        const btn = e.target.closest('.segment');
        if (btn) this.setRoutineKind(btn.dataset.value);
      });
      modal
        .querySelector('#routineUnit')
        .addEventListener('change', () => this.updateRoutineTimeLabel());
      modal
        .querySelector('#saveRoutineBtn')
        .addEventListener('click', () => this.saveRoutineFromModal());
      modal
        .querySelector('#deleteRoutineBtn')
        .addEventListener('click', () => this.deleteRoutineFromModal());
      const close = () => this.hideModal(modal);
      modal.querySelector('#cancelRoutineBtn').addEventListener('click', close);
      modal.querySelector('#closeRoutineModal').addEventListener('click', close);
      this.enhanceSelects?.(modal);
    }
    this.updateRoutinesCount();
    this.checkDueRoutines();
  }
}
