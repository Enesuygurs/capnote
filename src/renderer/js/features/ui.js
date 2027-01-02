// Modals, confirmation dialog, toasts and keyboard shortcuts

import { i18n } from '../i18n.js';

export class UiFeature {
  setupModalEvents() {
    this.setupConfirm();

    // Export modal
    document.querySelectorAll('.export-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        this.exportNote(e.target.closest('button').dataset.type);
        this.hideModal(this.exportModal);
      });
    });

    // Settings modal
    this.themeChoices?.addEventListener('click', (e) => {
      const choice = e.target.closest('[data-theme-choice]');
      if (choice) this.chooseTheme(choice.dataset.themeChoice);
    });
    // The system's theme changed: the app follows it when set to
    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (this.settings.followSystemTheme) this.applyChosenTheme();
    });

    // New combined import/export handlers
    this.exportDataBtn?.addEventListener('click', () => this.exportData());
    this.importDataBtn?.addEventListener('click', () => this.importData());
    // Table modal events
    if (this.insertTableBtn)
      this.insertTableBtn.addEventListener('click', () => this.showModal(this.tableModal));
    if (this.closeTableModal)
      this.closeTableModal.addEventListener('click', () => this.hideModal(this.tableModal));
    if (this.cancelTableBtn)
      this.cancelTableBtn.addEventListener('click', () => this.hideModal(this.tableModal));
    if (this.insertTableConfirmBtn)
      this.insertTableConfirmBtn.addEventListener('click', () => this.handleInsertTable());
    // Clear actions
    this.clearAllDataBtn?.addEventListener('click', () => this.confirmClearAllData());
    this.clearAllContentBtn?.addEventListener('click', () => this.confirmClearAllContent());

    // Modal close buttons
    document.querySelectorAll('.modal-close').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const modal = e.target.closest('.modal');
        // The settings dialog closes without the animation
        if (modal.id === 'settingsModal') {
          modal.classList.remove('show');
          modal.classList.add('hidden');
        } else {
          this.hideModal(modal);
        }
      });
    });

    // Click outside to close. Only a click that also began outside: selecting text in a field
    // and letting go of the button outside the dialog is not a click outside.
    document.querySelectorAll('.modal').forEach((modal) => {
      let pressedOutside = false;
      modal.addEventListener('mousedown', (e) => {
        pressedOutside = e.target === modal;
      });
      modal.addEventListener('click', (e) => {
        const outside = pressedOutside && e.target === modal;
        pressedOutside = false;
        // A dialog that must be answered (the first start's) stays
        if (outside && !modal.dataset.required) {
          // The settings dialog closes without the animation
          if (modal.id === 'settingsModal') {
            modal.classList.remove('show');
            modal.classList.add('hidden');
          } else {
            this.hideModal(modal);
          }
        }
      });
    });

    // Notifications will auto-hide after a few seconds
  }

  // Modal methods
  showModal(modal) {
    // The window opened last is on top of any still open (a question asked from a form is not
    // hidden behind it)
    if (modal.parentElement === document.body && modal !== document.body.lastElementChild)
      document.body.appendChild(modal);
    modal.classList.remove('hidden');
    setTimeout(() => modal.classList.add('show'), 10);

    // Attach a temporary key handler so Enter triggers the modal's primary action
    // Only attach one handler per modal instance
    if (!modal._enterKeyHandler) {
      const handler = (e) => {
        if (e.key !== 'Enter') return;
        // If focus is inside a textarea or contenteditable, let Enter behave normally
        const active = document.activeElement;
        if (!active || modal.classList.contains('hidden')) return;
        const tag = (active.tagName || '').toLowerCase();
        if (tag === 'textarea' || active.isContentEditable) return;
        // A focused button (e.g. Cancel) handles Enter itself
        if (tag === 'button' && modal.contains(active)) return;

        // Disable Enter key in settings modal to prevent accidental button clicks
        if (modal.id === 'settingsModal') {
          return;
        }

        // The confirmation: its own button, but not for what cannot be undone
        if (modal.id === 'confirmModal') {
          e.preventDefault();
          if (!modal.querySelector('.is-hard')) this.confirmBtn.click();
          return;
        }

        // Try a sequence of selectors to find the modal's primary action (supports btn-primary, btn-danger, generic btn)
        const selectors = [
          '.modal-footer .btn-primary',
          '.modal-footer .btn-danger',
          '.modal-actions .btn-primary',
          '.modal-actions .btn-danger',
          '.modal-footer .btn',
          '.modal-actions .btn',
          '.btn-primary',
          '.btn-danger',
          '.btn',
        ];

        let primary = null;
        for (const s of selectors) {
          primary = modal.querySelector(s);
          if (primary) break;
        }

        if (primary) {
          e.preventDefault();
          primary.click();
        }
      };

      modal._enterKeyHandler = handler;
      document.addEventListener('keydown', handler);
    }
  }

  hideModal(modal) {
    // Remove the visible class and hide immediately to avoid perceived lag.
    // Previously we waited for the CSS transition before hiding which caused
    // a delay when users expected the popup to close right away.
    modal.classList.remove('show');
    modal.classList.add('hidden');
    if (modal === this.confirmModal) this.leaveConfirm();
    // Remove temporary enter key handler if present
    try {
      if (modal._enterKeyHandler) {
        document.removeEventListener('keydown', modal._enterKeyHandler);
        delete modal._enterKeyHandler;
      }
    } catch (e) {
      // ignore
    }
  }

  hideAllModals() {
    document.querySelectorAll('.modal').forEach((modal) => {
      this.hideModal(modal);
    });
  }

  // A page with nothing to show: its icon, large and gray, a title, what the page is for, and plain
  // buttons where there is a way to start ({ icon, label, run }). Every empty page is made here, so
  // they all look the same. The signs to type ([], [[) show as keys.
  emptyPage(icon, title, hint, actions = []) {
    const box = document.createElement('div');
    box.className = 'empty-state empty-state-large';
    box.innerHTML = `<i class="fas ${icon}" aria-hidden="true"></i><h3></h3><p></p>`;
    box.querySelector('h3').textContent = title;
    box.querySelector('p').innerHTML = this.escapeHtml(hint).replace(/\[\[|\[\]/g, '<kbd>$&</kbd>');
    if (!actions.length) return box;
    const row = document.createElement('div');
    row.className = 'empty-state-actions';
    actions.forEach((action) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn-secondary';
      button.innerHTML = `<i class="fas ${action.icon}"></i><span></span>`;
      button.querySelector('span').textContent = action.label;
      button.addEventListener('click', action.run);
      row.appendChild(button);
    });
    box.appendChild(row);
    return box;
  }

  // The buttons of an empty page: a new note, or back to the notes (a new one when there are none)
  newNoteAction() {
    return {
      icon: 'fa-pen-to-square',
      label: i18n.t('gallery.createNote'),
      run: () => this.createNewNote(),
    };
  }

  toNotesAction() {
    const note = this.tagPageNotes().find((n) => !n.isArchived);
    if (!note) return this.newNoteAction();
    return {
      icon: 'fa-file-lines',
      label: i18n.t('messages.toNotes'),
      run: () => this.openNote(note),
    };
  }

  // Notification methods
  // meta.notice makes a larger card of the toast: { icon, tone, sub, action: { icon, label, look,
  // run } }, with the message as its title; look is 'done' (green), 'plain' (gray) or the accent
  showNotification(message, type = 'info', meta = {}) {
    const { notice } = meta;
    this.notificationText.textContent = message;
    this.notification.className = `notification ${type}`;
    this.notification.classList.toggle('is-notice', !!notice);
    this.notification.style.setProperty('--tone', notice?.tone || '');
    this.notificationSub.textContent = notice?.sub || '';
    const action = notice?.action;
    this.notificationAction.classList.toggle('hidden', !action);
    this.notificationAction.onclick = null;
    if (action) {
      const look = { done: 'btn-tinted btn-success', plain: 'btn-secondary' }[action.look];
      this.notificationAction.className = look || 'btn-tinted';
      this.notificationAction.querySelector('i').className = `fas ${action.icon}`;
      this.notificationAction.querySelector('span').textContent = action.label;
      this.notificationAction.onclick = (e) => {
        // Not a click on the toast itself, which opens the reminders
        e.stopPropagation();
        this.hideNotification();
        action.run();
      };
    }

    // Set appropriate icon
    let iconClass;
    switch (type) {
      case 'success':
        iconClass = 'fas fa-check';
        break;
      case 'error':
        iconClass = 'fas fa-xmark';
        break;
      case 'warning':
        iconClass = 'fas fa-exclamation';
        break;
      default:
        iconClass = 'fas fa-info';
    }
    if (notice) iconClass = `fas ${notice.icon}`;
    this.notificationIcon.className = iconClass;

    this.notification.classList.remove('hidden');

    // If meta.notificationId is provided, attach click handler to mark as read and open notifications
    if (meta && meta.notificationId) {
      this.notification.dataset.notificationId = String(meta.notificationId);
      this.notification.style.cursor = 'pointer';
      // Remove previous handler if any
      if (this._toastClickHandler)
        this.notification.removeEventListener('click', this._toastClickHandler);
      this._toastClickHandler = (e) => {
        const nid = this.notification.dataset.notificationId;
        if (nid) {
          this.markNotificationAsRead(nid);
        }
        this.showNotificationsScreen();
        this.hideNotification();
      };
      this.notification.addEventListener('click', this._toastClickHandler);
    } else {
      this.notification.style.cursor = '';
      if (this._toastClickHandler) {
        this.notification.removeEventListener('click', this._toastClickHandler);
        this._toastClickHandler = null;
      }
    }

    // Auto hide after 3 seconds (8 with something to press); restart the timer so an earlier toast
    // cannot hide this one early
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(
      () => {
        this.hideNotification();
      },
      action ? 8000 : 3000
    );
  }

  hideNotification() {
    this.notification.classList.add('hidden');
  }

  setupKeyboardShortcuts() {
    // A Tab that reaches the window just as it comes forward (switching to it with Alt+Tab, opening
    // it from the keyboard) is not meant for the page: without this it would put the focus, and its
    // ring, on the first button
    let focusedAt = 0;
    window.addEventListener('focus', () => {
      focusedAt = Date.now();
    });
    document.addEventListener(
      'keydown',
      (e) => {
        if (
          e.key === 'Tab' &&
          Date.now() - focusedAt < 300 &&
          document.activeElement === document.body
        ) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true
    );

    document.addEventListener('keydown', (e) => {
      const dialogOpen = !!document.querySelector('.modal:not(.hidden)');
      if ((e.ctrlKey || e.metaKey) && !dialogOpen) {
        switch (e.key.toLowerCase()) {
          case 'n':
            e.preventDefault();
            this.createNewNote();
            break;
          case 'k':
            // The command palette (while writing a note, Ctrl+K adds a link instead)
            if (document.activeElement?.closest('#noteContentEditable')) break;
            e.preventDefault();
            this.openPalette();
            break;
          case 'f':
            e.preventDefault();
            // In an open note: find in it; elsewhere, or with Shift: search the notes
            if (e.shiftKey || !this.openFind()) this.toggleSearch();
            break;
          case 'h':
            // Find and replace in the open note
            if (this.currentNote && (this.isViewerOpen() || this.isEditorOpen())) {
              e.preventDefault();
              this.openFind({ replace: true });
            }
            break;
          case 'e':
            e.preventDefault();
            if (this.currentNote && this.isViewerOpen()) {
              this.editCurrentNote();
            }
            break;
          case 'd':
            e.preventDefault();
            if (this.currentNote && this.isViewerOpen()) {
              this.duplicateNote();
            }
            break;
        }
      }

      if (e.key === 'Delete' && !dialogOpen) this.deleteByKey(e);

      if (e.key === 'Escape') {
        // Close the top-most thing first; only leave the editor when nothing else is open
        // The top-most open dialog: the last one in the page (the import options sit above settings)
        const openModal = [...document.querySelectorAll('.modal:not(.hidden)')].pop();
        if (openModal) {
          // A dialog built on the fly (import options) knows how to cancel itself
          if (openModal.cancel) openModal.cancel();
          else this.hideAllModals();
          return;
        }
        if (this.isFindOpen?.()) {
          this.closeFind();
          return;
        }
        if (this.hasSelection) {
          this.hideSelectionMenu();
          this.clearSelection();
          return;
        }
        // A version preview goes back to the note as it is now
        if (this.versionPreview) {
          this.endVersionPreview();
          return;
        }
        // Menus close before anything else
        const openMenu = document.querySelector(
          '.context-menu:not(.hidden), .sort-dropdown:not(.hidden), .select-items:not(.select-hide), .toolbar-popover:not(.hidden)'
        );
        if (openMenu) {
          this.hideNoteContextMenu();
          this.hideContextMenu();
          this.sortDropdown?.classList.add('hidden');
          this.closeAllDropdowns?.();
          this.hideReminderPickers?.();
          this.hideListContextMenu?.();
          this.closeToolbarMenus?.();
          return;
        }
        // In the search or another field outside the note, Escape only leaves that field
        const active = document.activeElement;
        const inNote =
          active === this.noteTitle ||
          this.richEditor.contains(active) ||
          active === this.markdownEditor;
        if (active && active !== document.body && !inNote && active.matches('input, textarea')) {
          active.blur();
          return;
        }
        if (this.closeGraphNote()) return;
        if (this.isEditorOpen()) this.escapeEditor();
      }
    });
  }
}
