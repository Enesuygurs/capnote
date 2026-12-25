// The top of the reminders page: a bell drawn with a pen, its sound going out over the next
// reminders. Each stands behind an arc in its note's color, its name by hand; the nearest is by the
// bell and the largest. A click on one opens its reminder in the list.

import { i18n } from '../i18n.js';
import { bandCount } from './page-band.js';

const MAX_ECHOES = 6;
// The names' sizes and the most room each takes, the nearest first
const SIZES = [30, 25, 22, 20, 19, 18];
const ROOMS = [270, 150, 130, 116, 106, 100];

export class RemindersBellFeature {
  // reminders: those to come, the nearest first
  renderRemindersBell(reminders) {
    const band = document.getElementById('remindersBell');
    if (!band) return;
    const came = (this.notifications || []).length > 0;
    band.classList.toggle('hidden', !reminders.length && !came);
    this._bellReminders = reminders;
    const width = band.clientWidth;
    if (!width) return;
    const echoes = reminders.slice(0, MAX_ECHOES).map((reminder) => {
      const at = new Date(reminder.datetime);
      const [count, unit] = this.reminderTimeLeft(at);
      return {
        id: reminder.id,
        title: this.titleForNote(reminder.noteId, reminder.noteTitle),
        tone: this.reminderPlace(reminder).tone,
        left: i18n.t('noteSide.timeLeft', { time: i18n.t(`noteSide.${unit}`, { count }) }),
        when: this.routineWhenText(at),
      };
    });
    // Drawn again only when something in it changed: the bell swings once each time
    const drawn = JSON.stringify([
      width,
      reminders.length,
      echoes,
      i18n.t('notifications.bellNone'),
    ]);
    if (band.dataset.drawn === drawn) return;
    band.dataset.drawn = drawn;

    const row = document.createElement('div');
    row.className = 'bell-row';
    row.style.setProperty('--tone', echoes[0]?.tone || 'var(--text-muted)');
    row.innerHTML =
      '<svg class="bell" viewBox="0 0 60 64" width="60" height="64" aria-hidden="true"><path class="bell-body" d="M8 47C14 41 14 35 15 27 16 16 22 10 30 10S44 16 45 27C46 35 46 41 52 47 40 50 20 50 8 47Z"/><path d="M30 10V5M24 54Q30 61 36 54M22 27Q23 19 29 17"/></svg>';
    echoes.forEach((echo, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'bell-echo';
      el.dataset.reminder = echo.id;
      el.style.setProperty('--tone', echo.tone);
      el.title = `${echo.title} · ${echo.when}`;
      const high = 44 + i * 9;
      el.innerHTML = `<svg width="${10 + i * 2}" height="${high}" viewBox="0 0 ${10 + i * 2} ${high}" aria-hidden="true"><path d="M2 2Q${14 + i * 4} ${high / 2} 2 ${high - 2}"/></svg><span><b></b><small></small></span>`;
      el.querySelector('b').textContent = echo.title;
      el.querySelector('b').style.fontSize = `${SIZES[i]}px`;
      el.querySelector('b').style.maxWidth = `${ROOMS[i]}px`;
      el.querySelector('small').textContent = echo.left;
      row.appendChild(el);
    });
    if (!echoes.length) {
      const none = document.createElement('p');
      none.className = 'thread-line';
      none.textContent = i18n.t('notifications.bellNone');
      row.appendChild(none);
    }
    band.replaceChildren(
      ...(reminders.length ? [bandCount(reminders.length, i18n.t('notifications.bellCount'))] : []),
      row
    );
    // Only those that fit in one line
    while (row.childElementCount > 2 && row.scrollWidth > row.clientWidth) row.lastChild.remove();
    this.lightBand(
      band,
      echoes.slice(0, row.childElementCount - 1).map((echo) => echo.tone)
    );
  }

  setupRemindersBell() {
    const band = document.getElementById('remindersBell');
    if (!band) return;
    band.addEventListener('click', (e) => {
      const id = e.target.closest('[data-reminder]')?.dataset.reminder;
      if (id) this.openReminderRow(id, true);
    });
    new ResizeObserver(() =>
      requestAnimationFrame(() => {
        if (band.clientWidth && this._bellReminders) this.renderRemindersBell(this._bellReminders);
      })
    ).observe(band);
    // The time left goes on while the page stays open
    setInterval(() => {
      if (this.remindersScreen?.classList.contains('hidden')) return;
      this.paintReminderRings();
      this.renderRemindersBell(this.remindersToCome());
    }, 30000);
  }
}
