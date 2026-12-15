// Modals, confirmation dialog, toasts and keyboard shortcuts

import { i18n } from '../i18n.js';

export class UiFeature {
  setupModalEvents() {
    // Confirm modal
    this.confirmBtn.addEventListener('click', () => {
      if (this.confirmCallback) {
        // The callback is told whether the dialog's extra choice was ticked
        this.confirmCallback(
          !!document.getElementById('confirmOptionCheck')?.checked,
          !!document.getElementById('confirmOption2Check')?.checked
        );
      }
      this.hideModal(this.confirmModal);
    });

    this.cancelBtn.addEventListener('click', () => {
      this.hideModal(this.confirmModal);
    });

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

    // Password modal events
    this.confirmPasswordBtn.addEventListener('click', () => this.handlePasswordConfirm());
    this.cancelPasswordBtn.addEventListener('click', () => this.hidePasswordModal());
    this.closePasswordModal.addEventListener('click', () => this.hidePasswordModal());
    this.passwordInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        this.handlePasswordConfirm();
      }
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

        // Special-case: if this is the confirm modal, prefer the explicit confirm button id
        if (modal.id === 'confirmModal') {
          const cb = document.getElementById('confirmBtn');
          if (cb) {
            e.preventDefault();
            cb.click();
            return;
          }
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
    // The confirm dialog's extra choice belongs to the one confirmation that asked for it
    if (modal === this.confirmModal) {
      modal.querySelectorAll('.confirm-option').forEach((row) => row.classList.add('hidden'));
    }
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

  // option: the label of an extra choice (a checkbox, unticked) the callback receives as true/false
  showConfirm(message, callback, { option, option2, title, confirmLabel } = {}) {
    this.confirmMessage.textContent = message;
    // A deletion says so in its title and on its button; other confirmations keep the defaults
    const heading = this.confirmModal.querySelector('.modal-title h3');
    if (heading) heading.textContent = title || i18n.t('modals.confirmAction');
    this.confirmBtn.textContent = confirmLabel || i18n.t('buttons.confirm');
    this.confirmCallback = callback;
    [
      ['.confirm-option:not(.confirm-option-2)', 'confirmOptionLabel', option],
      ['.confirm-option-2', 'confirmOption2Label', option2],
    ].forEach(([selector, labelId, text]) => {
      const row = this.confirmModal.querySelector(selector);
      if (!row) return;
      row.classList.toggle('hidden', !text);
      row.querySelector('input').checked = false;
      document.getElementById(labelId).textContent = text || '';
    });
    this.showModal(this.confirmModal);
  }

  // Notification methods
  showNotification(message, type = 'info', meta = {}) {
    this.notificationText.textContent = message;
    this.notification.className = `notification ${type}`;

    // Set appropriate icon
    let iconClass;
    switch (type) {
      case 'success':
        iconClass = 'fas fa-check-circle';
        break;
      case 'error':
        iconClass = 'fas fa-exclamation-circle';
        break;
      case 'warning':
        iconClass = 'fas fa-exclamation-triangle';
        break;
      default:
        iconClass = 'fas fa-info-circle';
    }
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

    // Auto hide after 3 seconds; restart the timer so an earlier toast cannot hide this one early
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.hideNotification();
    }, 3000);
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

      if (e.key === 'Escape') {
        // Close the top-most thing first; only leave the editor when nothing else is open
        // The top-most open dialog: the last one in the page (the import options sit above settings)
        const openModal = [...document.querySelectorAll('.modal:not(.hidden)')].pop();
        if (openModal) {
          // A dialog built on the fly (import options) knows how to cancel itself
          if (openModal.cancel) openModal.cancel();
          else if (openModal === this.passwordModal) this.hidePasswordModal();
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
        if (this.isFocusMode?.()) {
          this.setFocusMode(false);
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
        if (this.isEditorOpen()) this.escapeEditor();
      }
    });
  }
}
