// Reminders: scheduling, recurrence and firing

import { i18n } from '../i18n.js';

// A reminder's ring empties over its last day; it is full before that
const DAY_MS = 24 * 60 * 60 * 1000;
const RING_LENGTH = 2 * Math.PI * 20.5;
// The times a reminder can be put off by, in minutes
const SNOOZES = [
  [15, 'snooze15'],
  [60, 'snooze60'],
  [1440, 'snoozeDay'],
];
// A reminder whose note is in no folder and has no color
const PLAIN_TONE = 'var(--tone-rose)';

export class RemindersFeature {
  // anchorDay: the day of month a monthly reminder was set for, so Jan 31 goes to Feb 28/29 and
  // then back to Mar 31 instead of drifting to the 3rd
  _computeNextRecurrence(datetimeIso, recurrence, anchorDay = null) {
    try {
      const dt = new Date(datetimeIso);
      if (isNaN(dt)) return null;
      let next = new Date(dt.getTime());
      switch (recurrence) {
        case 'daily':
          next.setDate(next.getDate() + 1);
          break;
        case 'weekly':
          // Basic weekly increment will be handled by caller when recurrenceDays are provided.
          next.setDate(next.getDate() + 7);
          break;
        case 'monthly': {
          const day = anchorDay || dt.getDate();
          next.setDate(1);
          next.setMonth(next.getMonth() + 1);
          const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
          next.setDate(Math.min(day, lastDay));
          break;
        }
        default:
          return null;
      }
      return next;
    } catch (err) {
      console.warn('Failed to compute next recurrence', err);
      return null;
    }
  }

  _computeNextWeeklyFromDays(datetimeIso, daysArray) {
    try {
      const base = new Date(datetimeIso);
      if (isNaN(base)) return null;
      // Normalize daysArray to sorted unique numbers 0..6
      const days = Array.from(
        new Set(
          (daysArray || []).map((d) => parseInt(d)).filter((d) => !isNaN(d) && d >= 0 && d <= 6)
        )
      ).sort((a, b) => a - b);
      if (days.length === 0) return null;

      // Start searching from the next minute to avoid returning the same moment
      const start = new Date(base.getTime() + 60000);
      for (let offset = 0; offset < 14; offset++) {
        const candidate = new Date(start.getTime());
        candidate.setDate(start.getDate() + offset);
        const wd = candidate.getDay();
        if (days.includes(wd)) {
          // Preserve the original time of day from base
          candidate.setHours(
            base.getHours(),
            base.getMinutes(),
            base.getSeconds(),
            base.getMilliseconds()
          );
          // If candidate is still <= base (unlikely due to start shift), continue
          if (candidate.getTime() <= base.getTime()) continue;
          return candidate;
        }
      }
      // Fallback: compute by adding 7 days to base
      const fallback = new Date(base.getTime());
      fallback.setDate(fallback.getDate() + 7);
      return fallback;
    } catch (err) {
      console.warn('Failed to compute weekly next from days', err);
      return null;
    }
  }

  _recurrenceLabel(code) {
    switch (code) {
      case 'daily':
        return i18n.t('reminder.daily');
      case 'weekly':
        return i18n.t('reminder.weekly');
      case 'monthly':
        return i18n.t('reminder.monthly');
      default:
        return '';
    }
  }

  _weekdayShort(n) {
    const keys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    const idx = parseInt(n);
    if (isNaN(idx) || idx < 0 || idx > 6) return '';
    return i18n.t(`reminder.${keys[idx]}`);
  }

  // The page's one message when nothing is to come and nothing came due
  updateRemindersEmptyState() {
    const upcoming = this.reminders.some((r) => !r.dismissed && new Date(r.datetime) > new Date());
    const came = (this.notifications || []).length > 0;
    const box = document.getElementById('remindersEmpty');
    if (!box) return;
    box.classList.toggle('hidden', upcoming || came);
    box.replaceChildren();
    if (upcoming || came) return;
    box.appendChild(
      this.emptyPage(
        'fa-bell',
        i18n.t('messages.noActiveReminders'),
        i18n.t('messages.noActiveRemindersHint'),
        [this.newNoteAction()]
      )
    );
  }

  remindersToCome() {
    return this.reminders
      .filter((r) => !r.dismissed && new Date(r.datetime) > new Date())
      .sort((a, b) => new Date(a.datetime) - new Date(b.datetime));
  }

  // The folder of a reminder's note, and the note's color (else the folder's)
  reminderPlace({ noteId }) {
    const note = noteId ? this.notes.find((n) => n.id === noteId) : null;
    const folder = note?.folderId ? this.folderById?.(note.folderId) : null;
    return {
      note,
      name: folder ? this.folderDisplayName(folder) : i18n.t('dashboard.weekNoFolder'),
      tone: this.noteTone(note) || PLAIN_TONE,
    };
  }

  // The time left as one figure: [40, 'minutes'], [15, 'hours'], [3, 'days'] (days of the calendar)
  reminderTimeLeft(date, now = new Date()) {
    const minutes = Math.max(1, Math.ceil((date - now) / 60000));
    if (minutes < 60) return [minutes, 'minutes'];
    if (minutes < 24 * 60) return [Math.floor(minutes / 60), 'hours'];
    const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return [Math.round((day(date) - day(now)) / DAY_MS), 'days'];
  }

  // "Every week: Mon, Thu" for a repeating reminder
  recurrenceText(r) {
    if (!r.recurrence || r.recurrence === 'none') return '';
    const days =
      r.recurrence === 'weekly' && Array.isArray(r.recurrenceDays) ? r.recurrenceDays : [];
    const names = days.map((d) => this._weekdayShort(d)).join(', ');
    return this._recurrenceLabel(r.recurrence) + (names ? `: ${names}` : '');
  }

  updateRemindersView() {
    if (!this.remindersList) return;
    const active = this.remindersToCome();

    // The section shows only with reminders to come
    document.getElementById('upcomingSection')?.classList.toggle('hidden', !active.length);
    this.updateRemindersEmptyState();
    const count = document.getElementById('upcomingCount');
    if (count) count.textContent = active.length || '';
    // One row is open: the one last clicked, the nearest at first (or none, once closed)
    if (this._openReminder !== null && !active.some((r) => r.id === this._openReminder)) {
      this._openReminder = active[0]?.id;
    }
    this.remindersList.replaceChildren(...active.map((r) => this.reminderRow(r)));
    this.paintReminderRings();
    this.renderRemindersBell?.(active);
    this.refreshNoteRows?.();
  }

  // A reminder: its time left on a ring, its note, when it comes. Open, it also shows how the note
  // begins, and the buttons to view it, put the reminder off or complete it.
  reminderRow(r) {
    const { note, name, tone } = this.reminderPlace(r);
    const at = new Date(r.datetime);
    const time = at.toLocaleTimeString(this.getLocale(), { hour: '2-digit', minute: '2-digit' });
    const [, unit] = this.reminderTimeLeft(at);
    const label = this.relativeDayLabel(at);
    const near = [i18n.t('reminder.today'), i18n.t('reminder.tomorrow')].includes(label);
    const day = near
      ? label
      : at.toLocaleDateString(this.getLocale(), {
          day: 'numeric',
          month: 'long',
          ...(at.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
        });
    const weekday = near ? '' : `${at.toLocaleDateString(this.getLocale(), { weekday: 'long' })} `;
    const shown = note && !this.isNoteLockedForView(note) && !this.isNoteHiddenByFolderLock(note);
    const text = shown ? this.noteExcerpt(note) : '';
    const tasks =
      shown && !note.filePath ? this.tasksOfNote(note).filter((t) => !t.done).length : 0;
    const row = document.createElement('article');
    row.className = 'reminder-card';
    row.dataset.reminderId = r.id;
    row.style.setProperty('--group-tone', tone);
    row.classList.toggle('is-open', r.id === this._openReminder);
    row.innerHTML = `
      <div class="reminder-head">
        <span class="reminder-ring">
          <svg viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="20.5"/><circle class="reminder-ring-left" cx="23" cy="23" r="20.5"/></svg>
          <b></b><small>${this.escapeHtml(i18n.t(`notifications.unit_${unit}`))}</small>
        </span>
        <div class="reminder-main">
          <button type="button" class="reminder-note-title" aria-expanded="${r.id === this._openReminder}"></button>
          <div class="reminder-sub"><i></i><span class="reminder-place"></span></div>
        </div>
        <div class="reminder-datetime"><b>${this.escapeHtml(day)}</b>${this.escapeHtml(weekday + time)}</div>
        <button type="button" class="reminder-check" aria-label="${i18n.t('messages.completed')}" title="${i18n.t('messages.completed')}"><i class="fas fa-check"></i></button>
      </div>
      <div class="reminder-more">
        <p></p>
        <div class="reminder-actions">
          <button type="button" class="btn-secondary btn-small view-note-btn" data-note-id="${this.escapeHtml(r.noteId || '')}"><i class="fas fa-eye"></i> ${i18n.t('messages.viewNote')}</button>
          <div class="reminder-snooze"><span>${i18n.t('notifications.snooze')}</span>${SNOOZES.map(([minutes, key]) => `<button type="button" data-snooze="${minutes}">${i18n.t(`notifications.${key}`)}</button>`).join('')}</div>
          <button type="button" class="btn-tinted btn-success btn-small dismiss-btn" data-reminder-id="${r.id}"><i class="fas fa-check"></i> ${i18n.t('messages.completed')}</button>
        </div>
      </div>`;
    row.querySelector('.reminder-note-title').textContent = this.titleForNote(
      r.noteId,
      r.noteTitle
    );
    row.querySelector('.reminder-place').textContent = [
      name,
      tasks ? i18n.t('notifications.openTasks', { count: tasks }) : '',
      this.recurrenceText(r),
    ]
      .filter(Boolean)
      .join(' · ');
    const intro = row.querySelector('.reminder-more p');
    intro.textContent = text;
    intro.hidden = !text;
    const view = row.querySelector('.view-note-btn');
    view.hidden = !note;
    view.addEventListener('click', () => this.openNote(note));
    row
      .querySelector('.reminder-head')
      .addEventListener('click', () =>
        this.openReminderRow(this._openReminder === r.id ? null : r.id)
      );
    row.querySelector('.reminder-check').addEventListener('click', (e) => {
      e.stopPropagation();
      this.dismissReminder(r.id);
    });
    row.querySelector('.dismiss-btn').addEventListener('click', () => this.dismissReminder(r.id));
    row
      .querySelectorAll('[data-snooze]')
      .forEach((btn) =>
        btn.addEventListener('click', () => this.snoozeReminder(r.id, Number(btn.dataset.snooze)))
      );
    return row;
  }

  // Open a reminder's row and close the other (null closes it); scrolled to when asked
  openReminderRow(id, scroll = false) {
    this._openReminder = id;
    this.remindersList.querySelectorAll('.reminder-card').forEach((row) => {
      const open = row.dataset.reminderId === id;
      row.classList.toggle('is-open', open);
      row.querySelector('.reminder-note-title').setAttribute('aria-expanded', String(open));
      if (open && scroll) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  // The figure and the ring of each reminder in the list
  paintReminderRings() {
    this.remindersList?.querySelectorAll('.reminder-card').forEach((row) => {
      const reminder = this.reminders.find((r) => r.id === row.dataset.reminderId);
      if (!reminder) return;
      const at = new Date(reminder.datetime);
      const [count, unit] = this.reminderTimeLeft(at);
      const share = Math.min(1, Math.max(0, (at - new Date()) / DAY_MS));
      row.querySelector('.reminder-ring b').textContent = count;
      row.querySelector('.reminder-ring small').textContent = i18n.t(`notifications.unit_${unit}`);
      row
        .querySelector('.reminder-ring-left')
        .setAttribute('stroke-dasharray', `${share * RING_LENGTH} ${RING_LENGTH}`);
    });
  }

  // Put a reminder off. Of a repeating one only this time moves (as a one-time reminder); the
  // rest of its times stay as they are.
  async snoozeReminder(reminderId, minutes) {
    const reminder = this.reminders.find((r) => r.id === reminderId);
    if (!reminder) return;
    const due = new Date(reminder.datetime);
    const later = new Date(due.getTime() + minutes * 60000).toISOString();
    if (reminder.recurrence && reminder.recurrence !== 'none') {
      const once = {
        id: this.newId(),
        noteId: reminder.noteId,
        noteTitle: reminder.noteTitle,
        datetime: later,
        recurrence: 'none',
        dismissed: false,
        recurrenceDays: [],
      };
      this.scheduleNextOccurrence(reminder, due);
      this.reminders.push(once);
      this._openReminder = once.id;
    } else {
      reminder.datetime = later;
      this._openReminder = reminder.id;
    }
    await this.saveReminders();
    this.updateRemindersView();
    this.updateNoteRemindersDisplay();
    this.updateActiveRemindersCount();
    this.armReminderTimer();
    this.showNotification(i18n.t('notifications.snoozed'), 'success');
  }

  async addReminder() {
    if (!this.currentNote) return;
    // Both the day and the time must be chosen; say which is missing and point at it
    if (!this.reminderDatetime?.value) {
      const noDay = !this.reminderDay;
      const noTime = !this.reminderTimeValue?.();
      const key =
        noDay && noTime
          ? 'messages.selectDateTime'
          : noDay
            ? 'reminder.needDate'
            : 'reminder.needTime';
      this.showNotification(i18n.t(key), 'warning');
      this.flagMissingReminderParts?.();
      return;
    }

    // Check if note is saved (exists in notes array)
    const notExists = this.notes.some((n) => n.id === this.currentNote.id);
    if (!notExists) {
      this.showNotification(i18n.t('messages.saveNoteFirst'), 'warning');
      return;
    }

    const datetime = this.reminderDatetime.value;
    const reminderDate = new Date(datetime);
    const now = new Date();

    if (reminderDate <= now) {
      this.showNotification(i18n.t('messages.futureDateRequired'), 'error');
      return;
    }

    const reminder = {
      id: this.newId(),
      noteId: this.currentNote.id,
      noteTitle: this.currentNote.title,
      datetime: reminderDate.toISOString(),
      recurrence:
        this.reminderRecurrence && this.reminderRecurrence.value
          ? this.reminderRecurrence.value
          : 'none',
      dismissed: false,
      recurrenceDays: [],
    };

    // If weekly recurrence selected, collect checked weekdays (0=Sun..6=Sat)
    if (reminder.recurrence === 'weekly') {
      try {
        const checkboxes = document.querySelectorAll('#reminderWeekdays .weekday-checkbox');
        const days = [];
        checkboxes.forEach((cb) => {
          if (cb.checked) {
            const v = parseInt(cb.value);
            if (!isNaN(v)) days.push(v);
          }
        });
        // If user didn't pick any days, default to the weekday of the chosen date
        if (days.length === 0) {
          const d = new Date(datetime).getDay();
          days.push(d);
        }
        reminder.recurrenceDays = days.sort((a, b) => a - b);
      } catch (err) {
        // ignore
      }
      // The first time falls on one of the picked days (the chosen date itself counts)
      if (!reminder.recurrenceDays.includes(reminderDate.getDay())) {
        const first = this._computeNextWeeklyFromDays(
          new Date(reminderDate.getTime() - 60000).toISOString(),
          reminder.recurrenceDays
        );
        if (first) reminder.datetime = first.toISOString();
      }
    }
    if (reminder.recurrence === 'monthly') reminder.anchorDay = reminderDate.getDate();

    this.reminders.push(reminder);
    await this.saveReminders();
    this.resetReminderForm();
    this.updateRemindersView();
    this.updateNoteRemindersDisplay();
    this.updateActiveRemindersCount();
    this.armReminderTimer();
    this.closePropsPopover?.();
    this.showNotification(i18n.t('messages.reminderAdded'), 'success');
  }

  // Completing a one-time reminder ends it; a recurring one moves on to its next time
  async dismissReminder(reminderId) {
    const reminder = this.reminders.find((r) => r.id === reminderId);
    if (reminder) {
      this.scheduleNextOccurrence(reminder, new Date(reminder.datetime));
      await this.saveReminders();
      this.updateRemindersView();
      this.updateNoteRemindersDisplay();
      this.updateActiveRemindersCount();
      this.armReminderTimer();
      this.showNotification(i18n.t('messages.reminderCompleted'), 'success');
    }
  }

  updateNoteRemindersDisplay() {
    if (!this.noteRemindersList || !this.currentNote) return;

    const noteReminders = this.reminders.filter(
      (r) => r.noteId === this.currentNote.id && !r.dismissed && new Date(r.datetime) > new Date()
    );

    // No reminder: nothing is shown under the form
    this.renderReminderChip?.();
    if (noteReminders.length === 0) {
      this.noteRemindersList.innerHTML = '';
      return;
    }

    this.noteRemindersList.innerHTML = noteReminders
      .sort((a, b) => new Date(a.datetime) - new Date(b.datetime))
      .map(
        (r) => `
        <div class="note-reminder-item">
          <span class="note-reminder-icon"><i class="fas ${r.recurrence && r.recurrence !== 'none' ? 'fa-rotate' : 'fa-bell'}"></i></span>
          <div class="note-reminder-time">
            <span class="note-reminder-date">${new Date(r.datetime).toLocaleDateString(
              this.getLocale(),
              {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              }
            )}</span>
            <span class="note-reminder-meta">${new Date(r.datetime).toLocaleTimeString(
              this.getLocale(),
              {
                hour: '2-digit',
                minute: '2-digit',
              }
            )}${r.recurrence && r.recurrence !== 'none' ? ` · ${this._recurrenceLabel(r.recurrence)}${r.recurrence === 'weekly' && Array.isArray(r.recurrenceDays) && r.recurrenceDays.length ? ': ' + r.recurrenceDays.map((d) => this._weekdayShort(d)).join(', ') : ''}` : ''}</span>
          </div>
          <button class="btn-icon btn-icon-xs note-reminder-remove" data-reminder-id="${r.id}" title="${i18n.t('buttons.delete')}">
            <i class="fas fa-times"></i>
          </button>
        </div>
      `
      )
      .join('');

    // Add remove event listeners
    this.noteRemindersList.querySelectorAll('.note-reminder-remove').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const reminderId = e.currentTarget.dataset.reminderId;
        this.removeReminder(reminderId);
      });
    });
  }

  async removeReminder(reminderId) {
    this.reminders = this.reminders.filter((r) => r.id !== reminderId);
    await this.saveReminders();
    this.updateRemindersView();
    this.updateNoteRemindersDisplay();
    this.updateActiveRemindersCount();
    this.armReminderTimer();
    this.showNotification(i18n.t('messages.reminderDeleted'), 'info');
  }

  updateActiveRemindersCount() {
    if (!this.activeRemindersCount) return;
    const count = this.reminders.filter(
      (r) => !r.dismissed && new Date(r.datetime) > new Date()
    ).length;
    this.setCount(this.activeRemindersCount, count);
  }

  startReminderChecker() {
    // Catch up on reminders that came due while the app was closed. A timer fires the next one
    // on time; the minute check and the focus/visibility checks catch up after sleep or the tray.
    this.checkDueReminders();
    setInterval(() => this.checkDueReminders(), 60000);
    window.addEventListener('focus', () => this.checkDueReminders());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.checkDueReminders();
    });

    // Also update counts on init
    this.updateActiveRemindersCount();
    this.updateActiveNotificationsCount();
  }

  // Wake up when the next reminder is due
  armReminderTimer() {
    clearTimeout(this.reminderTimer);
    const next = this.reminders
      .filter((r) => !r.dismissed)
      .map((r) => new Date(r.datetime).getTime())
      .filter((t) => !isNaN(t))
      .sort((a, b) => a - b)[0];
    this.reminderNextAt = next ?? null;
    this.reportNextWake();
    if (next === undefined) return;
    // setTimeout holds at most ~24.8 days; the minute check covers anything later
    const delay = Math.min(Math.max(next - Date.now(), 0) + 50, 2 ** 31 - 1);
    this.reminderTimer = setTimeout(() => this.checkDueReminders(), delay);
  }

  // The main process wakes the window closed in the tray at the first of these
  reportNextWake() {
    const times = [this.reminderNextAt, this.routineNextAt].filter(Number.isFinite);
    window.electronAPI?.setNextWake?.(times.length ? Math.min(...times) : null);
  }

  // The toast of a reminder: its note, when it was due, and a button that opens the note
  reminderNotice({ noteId, datetime }, kind, nid) {
    const note = noteId ? this.notes.find((n) => n.id === noteId) : null;
    const time = new Date(datetime).toLocaleTimeString(this.getLocale(), {
      hour: '2-digit',
      minute: '2-digit',
    });
    return {
      icon: 'fa-bell',
      tone: 'var(--tone-rose)',
      sub:
        kind === 'reminderMissed'
          ? `${i18n.t('notifications.reminderMissed')} · ${this.notificationWhen({ at: datetime })}`
          : `${i18n.t('notifications.reminder')} · ${time}`,
      action: note && {
        icon: 'fa-arrow-right',
        label: i18n.t('todos.openNote'),
        run: () => {
          this.markNotificationAsRead(nid);
          this.openNote(note);
        },
      },
    };
  }

  checkDueReminders() {
    const now = new Date();
    let hasNotification = false;
    let changed = false;
    // One sound however many reminders are due at once
    let silent = null;

    this.reminders.forEach((reminder) => {
      if (reminder.dismissed) return;
      // A reminder without a valid time can never fire; drop it instead of failing every check
      if (isNaN(new Date(reminder.datetime))) {
        reminder.dismissed = true;
        changed = true;
        return;
      }
      if (new Date(reminder.datetime) > now) return;

      // Being later than a couple of check intervals means the app was not running at that time
      const missed = now - new Date(reminder.datetime) > 2 * 60000;
      const kind = missed ? 'reminderMissed' : 'reminderDue';
      const noteTitle = this.titleForNote(reminder.noteId, reminder.noteTitle);

      // Add to notifications list and show a toast that references the notification id
      const nid = this.addNotification(reminder.noteId, noteTitle, kind, reminder.datetime);
      this.showNotification(noteTitle, 'info', {
        notificationId: nid,
        notice: this.reminderNotice(reminder, kind, nid),
      });

      if (silent === null) silent = this.playReminderAlert();
      // Also trigger a native OS notification via the preload bridge if the user enabled it
      try {
        const nativePref = this.settings.nativeNotifications;
        if (
          nativePref &&
          window &&
          window.electronAPI &&
          typeof window.electronAPI.showNativeNotification === 'function'
        ) {
          window.electronAPI
            .showNativeNotification({
              ...this.reminderNoticeText(kind, noteTitle),
              // A second reminder at the same moment makes no sound of its own
              silent: silent || hasNotification,
              notificationId: nid,
            })
            .catch((err) => console.warn('showNativeNotification rejected:', err));
        }
      } catch (err) {
        // Keep app functional if native notification call fails
        console.warn('Native notification error:', err);
      }

      this.scheduleNextOccurrence(reminder, now);
      hasNotification = true;
    });

    if (hasNotification || changed) {
      this.saveReminders();
      this.updateRemindersView();
      this.updateNoteRemindersDisplay();
      this.updateActiveRemindersCount();
      this.updateActiveNotificationsCount();
    }
    this.armReminderTimer();
    // The routines' turns too (after sleep or the tray, as the reminders)
    this.checkDueRoutines?.(now);
  }

  // Move a fired reminder to its next occurrence after `now`, or dismiss it.
  // Skipping past occurrences keeps a long absence from firing once per missed slot.
  scheduleNextOccurrence(reminder, now) {
    if (!reminder.recurrence || reminder.recurrence === 'none') {
      reminder.dismissed = true;
      return;
    }
    const weeklyDays =
      reminder.recurrence === 'weekly' &&
      Array.isArray(reminder.recurrenceDays) &&
      reminder.recurrenceDays.length > 0
        ? reminder.recurrenceDays
        : null;
    // A monthly reminder kept from before its day was stored keeps the day of its date, so the
    // 31st goes to Feb 28 and back to Mar 31 (not on to the 28th every month)
    if (reminder.recurrence === 'monthly' && !reminder.anchorDay) {
      const day = new Date(reminder.datetime).getDate();
      if (day) reminder.anchorDay = day;
    }
    let next = new Date(reminder.datetime);
    for (let i = 0; i < 5000 && next <= now; i++) {
      const candidate = weeklyDays
        ? this._computeNextWeeklyFromDays(next.toISOString(), weeklyDays)
        : this._computeNextRecurrence(next.toISOString(), reminder.recurrence, reminder.anchorDay);
      if (!candidate) break;
      next = candidate;
    }
    if (isNaN(next) || next <= now) {
      reminder.dismissed = true;
    } else {
      reminder.datetime = next.toISOString();
    }
  }

  // Reminders and notifications show the note's current title; the stored copy is a fallback
  // for notes that no longer exist
  titleForNote(noteId, storedTitle) {
    const note = noteId ? this.notes.find((n) => n.id === noteId) : null;
    return note ? this.displayTitle(note) : storedTitle || i18n.t('messages.untitledNote');
  }

  // Weekday picker for weekly reminders
  setupReminderEvents() {
    this.setupRemindersBell?.();
    // Show/hide weekday selector when recurrence changes
    if (this.reminderRecurrence) {
      this.reminderRecurrence.addEventListener('change', (e) => {
        try {
          const val = e.currentTarget.value;
          const wk = document.getElementById('reminderWeekdays');
          if (wk) {
            if (val === 'weekly') {
              wk.classList.remove('hidden');
              wk.setAttribute('aria-hidden', 'false');
            } else {
              wk.classList.add('hidden');
              wk.setAttribute('aria-hidden', 'true');
            }
          }
        } catch (err) {}
      });
    }
  }
}
