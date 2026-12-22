// Notification history (fired reminders)

import { i18n } from '../i18n.js';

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
    if (this.markAllReadBtn) this.markAllReadBtn.hidden = !this.notifications.some((n) => !n.read);

    if (this.notifications.length === 0) {
      this.notificationsList.innerHTML = '';
      return;
    }

    this.notificationsList.innerHTML = this.notifications
      .map(
        (n) => `
      <div class="list-card notification-card ${n.read ? '' : 'unread'}" data-notification-id="${n.id}">
        <div class="list-card-main">
          <div class="list-card-title">
            <span class="notification-note-title">${this.escapeHtml(this.notificationTitle(n))}</span>
          </div>
          <div class="list-card-meta">
            <span>${new Date(n.time).toLocaleString(this.getLocale(), {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}</span>
          </div>
          ${this.notificationMessage(n) ? `<div class="list-card-text notification-message">${this.escapeHtml(this.notificationMessage(n))}</div>` : ''}
        </div>
        <div class="list-card-actions">
          ${
            n.kind === 'routineDue' || n.kind === 'routineMissed'
              ? `<button class="btn-secondary btn-small view-notification-routines-btn" data-notification-id="${n.id}">
            <i class="fas fa-rotate"></i> ${i18n.t('routines.open')}
          </button>`
              : ''
          }
          ${
            n.noteId && this.notes.some((note) => note.id === n.noteId)
              ? `<button class="btn-secondary btn-small view-notification-note-btn" data-note-id="${n.noteId}" data-notification-id="${n.id}">
            <i class="fas fa-eye"></i> ${i18n.t('messages.viewNote')}
          </button>`
              : ''
          }
          <button class="btn-outline btn-danger btn-small delete-notification-btn" data-notification-id="${n.id}">
            <i class="fas fa-trash"></i> ${i18n.t('messages.deleteNotification')}
          </button>
        </div>
      </div>
    `
      )
      .join('');

    // Viewing the note also marks the notification read
    this.notificationsList.querySelectorAll('.view-notification-note-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const { noteId, notificationId } = e.currentTarget.dataset;
        const note = this.notes.find((n) => n.id === noteId);
        this.markNotificationAsRead(notificationId);
        if (note) this.openNote(note);
      });
    });

    this.notificationsList.querySelectorAll('.view-notification-routines-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        this.markNotificationAsRead(e.currentTarget.dataset.notificationId);
        this.showRoutinesScreen?.();
      });
    });

    this.notificationsList.querySelectorAll('.delete-notification-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const notificationId = e.currentTarget.dataset.notificationId;
        this.deleteNotification(notificationId);
      });
    });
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
