// The top of the notes panel: today's date in large figures, the weekday and month, and the day as
// a line of 24 hours. The hours gone by are dark, this one is in the accent; an hour with a
// routine or a reminder stands taller, in the color of that routine or of the note reminded of. At the right the time of what comes next.
// Pointing at the line names the nearest item; a click opens the calendar on today.
import { i18n } from '../i18n.js';

export class PanelDayFeature {
  renderPanelDay() {
    const button = document.getElementById('panelDay');
    if (!button) return;
    const locale = this.getLocale();
    const now = this.dashboardNow();
    const time = (d) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    const items = this.dayPlan(now)
      .items.filter((item) => !item.noTime)
      .map((item) => ({
        at: item.at,
        time: time(item.at),
        kind: item.kind,
        done: !!item.done || (item.kind === 'reminder' && item.at <= now),
        tone: this.panelDayTone(item),
        name:
          item.kind === 'routine'
            ? item.routine.name
            : this.titleForNote(item.reminder.noteId, item.reminder.noteTitle),
      }))
      .sort((a, b) => a.at - b.at);
    this.panelDayItems = items;
    const next = items.find((item) => !item.done && item.at > now);
    const weekday = now.toLocaleDateString(locale, { weekday: 'long' });
    const month = now.toLocaleDateString(locale, { month: 'long' });

    button.querySelector('.panel-day-num').textContent = now.getDate();
    button.querySelector('.panel-day-weekday').textContent = weekday;
    button.querySelector('.panel-day-month').textContent = month;
    const nextEl = button.querySelector('.panel-day-next');
    nextEl.textContent = next?.time || '';
    this.tintPanelDay(nextEl, next);

    const hour = now.getHours();
    const line = button.querySelector('.panel-day-hours');
    line.replaceChildren(
      ...Array.from({ length: 24 }, (_, h) => {
        const tick = document.createElement('i');
        const at = items.filter((item) => item.at.getHours() === h);
        // One still to do before one done, a reminder before a routine
        const item =
          at.find((x) => !x.done && x.kind === 'reminder') || at.find((x) => !x.done) || at[0];
        if (h < hour) tick.classList.add('is-past');
        this.tintPanelDay(tick, item);
        if (item?.done) tick.classList.add('is-done');
        if (h === hour) tick.classList.add('is-now');
        return tick;
      })
    );

    const date = now.toLocaleDateString(locale, { day: 'numeric', month: 'long', weekday: 'long' });
    const label = [date];
    if (next) label.push(i18n.t('panelDay.next', { name: next.name, time: next.time }));
    label.push(i18n.t('panelDay.open'));
    button.setAttribute('aria-label', label.join('. '));
  }

  // A routine's own color; a reminder's is its note's (or its folder's), else rose
  panelDayTone(item) {
    if (item.kind === 'routine') return `var(--tone-${item.routine.tone})`;
    const note = this.notes.find((n) => n.id === item.reminder.noteId);
    return (note && this.noteTone(note)) || 'var(--tone-rose)';
  }

  tintPanelDay(el, item) {
    el.toggleAttribute('data-tone-of', !!item);
    if (item) el.style.setProperty('--day-own', item.tone);
    else el.style.removeProperty('--day-own');
  }

  // The item nearest the pointer on the line, in the weekday's place
  peekPanelDay(e) {
    const button = document.getElementById('panelDay');
    const box = button.querySelector('.panel-day-hours').getBoundingClientRect();
    const hour = ((e.clientX - box.left) / box.width) * 24;
    const [near] = (this.panelDayItems || [])
      .map((item) => ({
        item,
        away: Math.abs(item.at.getHours() + 0.5 - hour),
      }))
      .sort((a, b) => a.away - b.away);
    const shown = near && near.away <= 1.6 ? near.item : null;
    button.classList.toggle('is-peeking', !!shown);
    if (!shown) return;
    const peek = button.querySelector('.panel-day-peek');
    peek.className = `panel-day-peek${shown.done ? ' is-done' : ''}`;
    this.tintPanelDay(peek, shown);
    peek.querySelector('span').textContent = shown.name;
    peek.querySelector('b').textContent = shown.time;
  }

  setupPanelDay() {
    const button = document.getElementById('panelDay');
    if (!button) return;
    const line = button.querySelector('.panel-day-hours');
    line.addEventListener('mousemove', (e) => this.peekPanelDay(e));
    line.addEventListener('mouseleave', () => button.classList.remove('is-peeking'));
    button.addEventListener('click', () => {
      this.calPageDate = null;
      this.calPageDay = this.dayKey(this.dashboardNow());
      this.showCalendarPage();
    });
    this.renderPanelDay();
    // The line follows the time of day
    setInterval(() => this.renderPanelDay(), 30 * 1000);
  }
}
