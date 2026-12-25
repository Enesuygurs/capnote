// Notification history (fired reminders)

import { i18n } from '../i18n.js';

// The notifications listed at once; the rest open with a click
const SHOWN = 6;
const isRoutine = (n) => n.kind === 'routineDue' || n.kind === 'routineMissed';

export class NotificationsFeature {
  // kind is 'reminderDue', 'reminderMissed', 'routineDue', 'routineMissed' or 'test'; at is the reminder time for reminders.
  // The text is not stored, so it follows the language the app is in when the list is shown.
  addNotification(noteId, noteTitle, kind, at = null) {
    const notification = {
      id: this.newId(),
      noteId: noteId,
      noteTitle: noteTitle,
      kind,
      at,
      time: new Date().toISOString(),
      read: false,
    };
    this.notifications.unshift(notification); // Add to beginning
    this.saveNotifications();
    this.updateNotificationsView();
    this.updateActiveNotificationsCount();
    return notification.id;
  }

  // A reminder's notification is titled "Reminder: <note>" ("Missed reminder: <note>")
  notificationTitle(n) {
    if (n.kind === 'test') return i18n.t('messages.testNotificationTitle');
    // A routine's turn is titled "Routines", its text is the routine's name (see routineNoticeText)
    if (n.kind === 'routineDue' || n.kind === 'routineMissed') return i18n.t('routines.title');
    // A reminder is titled "Reminders", its text is the note's title (see reminderNoticeText)
    if (n.kind === 'reminderDue' || n.kind === 'reminderMissed')
      return i18n.t('notifications.remindersTitle');
    return this.titleForNote(n.noteId, n.noteTitle);
  }

  // A routine's turn: the title "Routines", and below it the routine's name ("Missed routine: <name>"
  // when the app was not running at the time)
  routineNoticeText(kind, name) {
    const body = kind === 'routineMissed' ? `${i18n.t('routines.missedPrefix')} ${name}` : name;
    return { title: i18n.t('routines.title'), body };
  }

  // A reminder: the title "Reminders", and below it the note's title ("Missed reminder: <note>"
  // when the app was not running at the time)
  reminderNoticeText(kind, noteTitle) {
    const body =
      kind === 'reminderMissed' ? `${i18n.t('messages.reminderMissed')} ${noteTitle}` : noteTitle;
    return { title: i18n.t('notifications.remindersTitle'), body };
  }

  // Below the title: the reminder's note, or the routine's name
  notificationMessage(n) {
    if (n.kind === 'test') return i18n.t('messages.testNotificationBody');
    if (n.kind === 'routineDue' || n.kind === 'routineMissed')
      return this.routineNoticeText(n.kind, n.noteTitle).body;
    if (n.kind === 'reminderDue' || n.kind === 'reminderMissed')
      return this.reminderNoticeText(n.kind, this.titleForNote(n.noteId, n.noteTitle)).body;
    return n.message || '';
  }

  updateNotificationsView() {
    if (!this.notificationsList) return;
    // On the reminders page: the section shows only when something came due
    this.notificationsSection?.classList.toggle('hidden', this.notifications.length === 0);
    this.updateRemindersEmptyState?.();
    const count = document.getElementById('notificationsCount');
    if (count) count.textContent = this.notifications.length || '';
    this.renderRemindersBell?.(this.remindersToCome());
    if (this.markAllReadBtn) this.markAllReadBtn.hidden = !this.notifications.some((n) => !n.read);

    if (this.notifications.length === 0) {
      this.notificationsList.innerHTML = '';
      return;
    }

    const all = this._allNotifications;
    const reminders = this.notifications.filter((n) => !isRoutine(n));
    const routines = this.notifications.filter(isRoutine);
    const shownReminders = all ? reminders : reminders.slice(0, SHOWN);
    const shownRoutines = all
      ? routines
      : routines.slice(0, Math.max(routines.length ? 3 : 0, SHOWN - shownReminders.length));
    const parts = shownReminders.map((n) => this.notificationRow(n));
    if (routines.length) parts.push(this.routineNotifications(shownRoutines, routines));
    const rest = this.notifications.length - shownReminders.length - shownRoutines.length;
    if (rest) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'notifications-more';
      more.textContent = i18n.t('notifications.more', { count: rest });
      more.addEventListener('click', () => {
        this._allNotifications = true;
        this.updateNotificationsView();
      });
      parts.push(more);
    }
    this.notificationsList.replaceChildren(...parts);
  }

  // When a notification was due: "Today 09:00", "Yesterday 17:00", "3 Dec 10:00"
  notificationWhen(n) {
    const at = new Date(n.at || n.time);
    if (isNaN(at)) return '';
    const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const ago = Math.round((day(new Date()) - day(at)) / 86400000);
    const name =
      ago === 0
        ? i18n.t('reminder.today')
        : ago === 1
          ? i18n.t('notifications.yesterday')
          : at.toLocaleDateString(this.getLocale(), { day: 'numeric', month: 'short' });
    return `${name} ${at.toLocaleTimeString(this.getLocale(), { hour: '2-digit', minute: '2-digit' })}`;
  }

  // A reminder that came (or the test one): its note, when it was due, and what to do with it
  notificationRow(n) {
    const isReminder = n.kind === 'reminderDue' || n.kind === 'reminderMissed';
    const { note, name, tone } = this.reminderPlace(n);
    const row = document.createElement('article');
    row.className = `notification-card${n.read ? '' : ' unread'}`;
    row.dataset.notificationId = n.id;
    row.style.setProperty('--group-tone', tone);
    row.innerHTML = `
      <div class="notification-head">
        <span class="notification-tile tone-rose"><i class="fas fa-bell"></i></span>
        <div class="reminder-main">
          <span class="notification-note-title"></span>
          <div class="reminder-sub"><i></i><span></span></div>
        </div>
      </div>
      <p class="notification-message"></p>
      <div class="reminder-actions">
        <button type="button" class="btn-secondary btn-small view-notification-note-btn" data-note-id="${this.escapeHtml(n.noteId || '')}" data-notification-id="${n.id}"><i class="fas fa-eye"></i> ${i18n.t('messages.viewNote')}</button>
        <button type="button" class="btn-tinted btn-small delete-notification-btn${isReminder ? ' btn-success' : ''}" data-notification-id="${n.id}"><i class="fas ${isReminder ? 'fa-check' : 'fa-trash'}"></i> ${i18n.t(isReminder ? 'messages.completed' : 'messages.deleteNotification')}</button>
      </div>`;
    row.querySelector('.notification-note-title').textContent = isReminder
      ? this.titleForNote(n.noteId, n.noteTitle)
      : this.notificationTitle(n);
    row.querySelector('.reminder-sub i').hidden = !note;
    row.querySelector('.reminder-sub span').textContent = [
      note ? name : '',
      this.notificationWhen(n),
      n.kind === 'reminderMissed' ? i18n.t('notifications.missed') : '',
    ]
      .filter(Boolean)
      .join(' · ');
    // A reminder's note is its title; the others have a text of their own
    const message = isReminder ? '' : this.notificationMessage(n);
    if (message) row.querySelector('.notification-message').textContent = message;
    else row.querySelector('.notification-message').remove();
    const view = row.querySelector('.view-notification-note-btn');
    // Viewing the note also marks the notification read
    if (note) {
      view.addEventListener('click', () => {
        this.markNotificationAsRead(n.id);
        this.openNote(note);
      });
    } else view.remove();
    row
      .querySelector('.delete-notification-btn')
      .addEventListener('click', () => this.deleteNotification(n.id));
    return row;
  }

  // The routines whose turn came, gathered: each can be marked done for that turn, or dropped
  routineNotifications(shown, all) {
    const box = document.createElement('section');
    box.className = 'routine-notifications';
    box.classList.toggle(
      'unread',
      all.some((n) => !n.read)
    );
    const missed = all.every((n) => n.kind === 'routineMissed');
    box.innerHTML = `<div class="notification-head"><span class="notification-tile tone-green"><i class="fas fa-rotate"></i></span><h4></h4></div><div class="routine-notification-list"></div><button type="button" class="view-notification-routines-btn"><span>${i18n.t('notifications.toRoutines')}</span><i class="fas fa-arrow-right"></i></button>`;
    box.querySelector('h4').textContent = i18n.t(
      missed ? 'notifications.routinesMissed' : 'notifications.routinesDue',
      { count: all.length }
    );
    shown.forEach((n) => {
      const row = document.createElement('div');
      row.className = 'notification-card routine-notification';
      row.dataset.notificationId = n.id;
      row.innerHTML = `<div class="reminder-main"><span class="notification-note-title"></span><div class="reminder-sub"><span></span></div></div><button type="button" class="btn-tinted btn-success btn-small"><i class="fas fa-check"></i> ${i18n.t('notifications.routineDone')}</button><button type="button" class="btn-icon btn-icon-xs delete-notification-btn" data-notification-id="${n.id}" title="${i18n.t('messages.deleteNotification')}" aria-label="${i18n.t('messages.deleteNotification')}"><i class="fas fa-times"></i></button>`;
      row.querySelector('.notification-note-title').textContent = n.noteTitle || '';
      row.querySelector('.reminder-sub span').textContent = this.notificationWhen(n);
      const done = row.querySelector('.btn-success');
      if (this.routineTurnOpen?.(n.noteTitle, n.at)) {
        done.addEventListener('click', async () => {
          await this.markRoutineTurnDone(n.noteTitle, n.at);
          this.deleteNotification(n.id);
        });
      } else done.remove();
      row
        .querySelector('.delete-notification-btn')
        .addEventListener('click', () => this.deleteNotification(n.id));
      box.querySelector('.routine-notification-list').appendChild(row);
    });
    box.querySelector('.view-notification-routines-btn').addEventListener('click', () => {
      all.forEach((n) => (n.read = true));
      this.saveNotifications();
      this.updateNotificationsView();
      this.updateActiveNotificationsCount();
      this.showRoutinesScreen?.();
    });
    return box;
  }

  markNotificationAsRead(notificationId) {
    const notification = this.notifications.find((n) => n.id === notificationId);
    if (notification) {
      notification.read = true;
      this.saveNotifications();
      this.updateNotificationsView();
      this.updateActiveNotificationsCount();
    }
  }

  deleteNotification(notificationId) {
    this.notifications = this.notifications.filter((n) => n.id !== notificationId);
    this.saveNotifications();
    this.updateNotificationsView();
    this.updateActiveNotificationsCount();
  }

  updateActiveNotificationsCount() {
    const unread = this.notifications.filter((n) => !n.read).length;
    this.setCount(this.activeNotificationsCount, unread, { emphasize: true });
    if (this.markAllReadBtn) this.markAllReadBtn.hidden = !unread;
  }

  markAllNotificationsRead() {
    if (!this.notifications || this.notifications.length === 0) return;
    let changed = false;
    this.notifications.forEach((n) => {
      if (!n.read) {
        n.read = true;
        changed = true;
      }
    });
    if (changed) {
      this.saveNotifications();
      this.updateNotificationsView();
      this.updateActiveNotificationsCount();
    }
  }
}
