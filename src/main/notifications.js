// Native operating-system notifications for reminders

import { ipcMain, Notification } from 'electron';
import { withMainWindow } from './window.js';

function registerNotificationIpc() {
  ipcMain.handle('show-native-notification', (event, opts) => {
    try {
      const { title = '', body = '', silent = false, icon, notificationId = null } = opts || {};
      if (!Notification.isSupported()) return false;

      const notification = new Notification({
        // Use the app name when no title is given rather than an empty heading
        title: title || 'Capnote',
        body,
        silent,
        icon: icon || undefined,
      });
      // Clicking the notification opens the app and marks the entry as read
      notification.on('click', () => {
        // The window may have been released in the tray since: it opens again first
        withMainWindow((win) => win.webContents.send('native-notif-click', notificationId), {
          show: true,
        });
      });
      notification.show();
      return true;
    } catch (err) {
      console.error('Failed to show native notification', err);
      return false;
    }
  });
}

export { registerNotificationIpc };
