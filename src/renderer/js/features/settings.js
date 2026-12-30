// Settings model, settings dialog, theme/accent and data reset actions

import { DEFAULT_ACCENT, DEFAULT_SETTINGS, LEGACY_SETTING_KEYS } from '../constants.js';
import { i18n } from '../i18n.js';
import { REMINDER_SOUNDS, playReminderSound, systemSoundWanted } from '../sounds.js';

export class SettingsFeature {
  readLegacySettings() {
    const get = (key) => localStorage.getItem(key);
    const bool = (value) => (value === null ? undefined : value === 'true' || value === '1');
    let folderColorsBackup;
    try {
      folderColorsBackup = get('folderColorsBackup')
        ? JSON.parse(get('folderColorsBackup'))
        : undefined;
    } catch {
      folderColorsBackup = undefined;
    }
    const legacy = {
      language: get('app-language') || undefined,
      darkMode: bool(get('darkMode')),
      accentColor: get('accentColor') || undefined,
      syncFolderAccent: bool(get('syncFolderAccent')),
      folderColorsBackup,
      onNoteDelete: get('settings.onNoteDelete') || undefined,
      nativeNotifications: bool(get('settings.nativeNotifications')),
      editorSidebarVisible: bool(get('editorSidebarVisible')),
      lastViewedNoteId: get('last-viewed-note') || undefined,
    };
    Object.keys(legacy).forEach((key) => legacy[key] === undefined && delete legacy[key]);
    return legacy;
  }

  async loadSettingsData() {
    const stored = this.storedData.settings;
    if (stored && typeof stored === 'object') {
      // Settings that no longer exist (e.g. the pin limit, delete confirmation) are dropped
      const known = Object.fromEntries(
        Object.entries(stored).filter(([key]) => key in DEFAULT_SETTINGS)
      );
      this.settings = { ...DEFAULT_SETTINGS, ...known };
      return;
    }
    // First launch with settings in the file storage: take over the old values
    const closeToTray = await window.electronAPI.getCloseToTray().catch(() => null);
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...this.readLegacySettings(),
      ...(closeToTray && typeof closeToTray.enabled === 'boolean'
        ? { closeToTray: closeToTray.enabled }
        : {}),
    };
    await this.persist('settings', this.settings);
    LEGACY_SETTING_KEYS.forEach((key) => localStorage.removeItem(key));
  }

  setSetting(key, value) {
    this.settings[key] = value;
    this.persist('settings', this.settings);
    // The tray menu follows the theme
    this.syncTray?.();
  }

  showSettingsModal() {
    this.showModal(this.settingsModal);
    this.refreshSelectTriggers?.();
    this.renderAutoBackups();
    this.updateIconSettingsState();
    this.openSettingsPage();
  }

  loadSettings() {
    const settings = this.settings;
    // The drop-down buttons show the values set below
    setTimeout(() => this.refreshSelectTriggers?.());
    if (this.languageSelect) this.languageSelect.value = settings.language;
    if (i18n.getLanguage() !== settings.language) {
      i18n.setLanguage(settings.language);
      window.electronAPI?.setLanguage?.(settings.language);
      this.updateDynamicTranslations?.();
    }
    this.currentSort = settings.noteSort;
    this.markSortOption(settings.noteSort);

    this.applyChosenTheme();
    // Without a saved accent the default one is in use, so its swatch shows as selected
    this.setAccentColor(settings.accentColor || DEFAULT_ACCENT, { persist: false });

    if (this.syncFolderAccentToggle)
      this.syncFolderAccentToggle.checked = settings.syncFolderAccent;
    // Ensure we apply or restore folder colors based on the stored preference.
    this.applyFolderAccentSync(settings.syncFolderAccent);

    if (this.folderGlowToggle) this.folderGlowToggle.checked = settings.folderGlow !== false;
    document.body.classList.toggle('no-folder-glow', settings.folderGlow === false);
    if (this.noteAccentToggle) this.noteAccentToggle.checked = !!settings.noteAccent;
    this.applyNoteAccent?.();
    // Drawn without the graphics card (the setting as it was when the app started): no blur
    // behind dialogs, which is slow to draw without it
    if (this.startedWithoutGpu === undefined) {
      this.startedWithoutGpu = settings.hardwareAcceleration === false;
      document.body.classList.toggle('no-gpu', this.startedWithoutGpu);
    }
    if (this.compactListToggle) this.compactListToggle.checked = settings.compactList;
    if (this.noteMinimapToggle) this.noteMinimapToggle.checked = !!settings.noteMinimap;
    document.body.classList.toggle('compact-list', !!settings.compactList);
    if (this.tableTotalsToggle) this.tableTotalsToggle.checked = !!settings.tableTotals;
    document.body.classList.toggle('table-totals', !!settings.tableTotals);
    this.updateIconSettingsState();

    if (this.toggleNativeNotifications)
      this.toggleNativeNotifications.checked = settings.nativeNotifications;
    if (this.reminderSoundSelect) this.reminderSoundSelect.value = this.reminderSound();
    if (this.onNoteDeleteSelect) this.onNoteDeleteSelect.value = settings.onNoteDelete;
    // The notifications page is part of the reminders page now
    if (settings.startupPage === 'notifications') settings.startupPage = 'reminders';
    if (this.startupPageSelect) this.startupPageSelect.value = settings.startupPage;
    if (this.relockOnSelect) this.relockOnSelect.value = settings.relockOn;
    if (this.idleLockSelect) this.idleLockSelect.value = String(settings.idleLockMinutes ?? 5);
    if (this.hideLockedTitlesToggle)
      this.hideLockedTitlesToggle.checked = !!settings.hideLockedTitles;
    if (this.lockedMoodToggle)
      this.lockedMoodToggle.checked = settings.lockedMoodInOverview !== false;
    if (this.autoFormatToggle) this.autoFormatToggle.checked = settings.autoFormat;
    if (this.closeToTrayToggle) this.closeToTrayToggle.checked = settings.closeToTray;
    if (this.fileContextMenuToggle) this.fileContextMenuToggle.checked = settings.fileContextMenu;
    if (this.hardwareAccelerationToggle)
      this.hardwareAccelerationToggle.checked = settings.hardwareAcceleration;
    if (this.quickNoteShortcutToggle)
      this.quickNoteShortcutToggle.checked = settings.quickNoteShortcut;

    // Query start-at-login from main (async, best-effort)
    try {
      if (
        this.startAtLoginToggle &&
        window.electronAPI &&
        typeof window.electronAPI.getStartAtLogin === 'function'
      ) {
        window.electronAPI
          .getStartAtLogin()
          .then((res) => {
            if (res && typeof res.enabled === 'boolean')
              this.startAtLoginToggle.checked = !!res.enabled;
          })
          .catch(() => {});
      }
    } catch {}

    // Keep the main process in sync with the stored close-to-tray preference
    window.electronAPI?.setCloseToTray?.(settings.closeToTray);
    this.syncMainProcessSettings();
  }

  // The settings the main process applies (the quick note shortcut, the right-click menu entry)
  // follow the settings again after a reset or an imported backup changed them. At startup the
  // main process has applied them already from the stored settings.
  syncMainProcessSettings() {
    const settings = this.settings;
    const applied = this.mainProcessSettings;
    this.mainProcessSettings = {
      quickNoteShortcut: settings.quickNoteShortcut,
      fileContextMenu: settings.fileContextMenu,
    };
    if (!applied) return;
    const api = window.electronAPI;
    if (applied.quickNoteShortcut !== settings.quickNoteShortcut) {
      Promise.resolve(api?.setQuickNoteShortcut?.(!!settings.quickNoteShortcut))
        .then((result) => {
          // Another app uses the keys: the shortcut stays off, as the toggle does
          if (result && !result.ok && settings.quickNoteShortcut) {
            if (this.quickNoteShortcutToggle) this.quickNoteShortcutToggle.checked = false;
            this.setSetting('quickNoteShortcut', false);
            this.mainProcessSettings.quickNoteShortcut = false;
            this.showNotification(i18n.t('messages.shortcutInUse'), 'warning');
          }
        })
        .catch((err) => console.warn('Applying the quick note shortcut failed:', err));
    }
    if (applied.fileContextMenu !== settings.fileContextMenu && api?.platform === 'win32') {
      Promise.resolve(api?.files?.setContextMenu?.(!!settings.fileContextMenu)).catch((err) =>
        console.warn('Applying the right-click menu entry failed:', err)
      );
    }
  }

  // The compact list shows no icons: the folder color setting changes nothing there, so it rests
  // (greyed out, saying why) while it is on
  updateIconSettingsState() {
    const toggle = this.syncFolderAccentToggle;
    if (!toggle) return;
    const compact = !!this.settings?.compactList;
    toggle.disabled = compact;
    const item = toggle.closest('.setting-item');
    item?.classList.toggle('is-inactive', compact);
    const desc = item?.querySelector('.setting-info small');
    if (!desc) return;
    if (!desc.dataset.i18nOwn) desc.dataset.i18nOwn = desc.dataset.i18n;
    desc.dataset.i18n = compact ? 'settings.noIconsInCompact' : desc.dataset.i18nOwn;
    desc.textContent = i18n.t(desc.dataset.i18n);
  }

  setupSettingsEventListeners() {
    this.setupSettingsPage();
    // On note delete behavior change
    // The quick note shortcut; another app may already use the keys, then it stays off
    this.quickNoteShortcutToggle?.addEventListener('change', async (e) => {
      const enabled = e.target.checked;
      const result = await window.electronAPI?.setQuickNoteShortcut?.(enabled);
      if (result && !result.ok) {
        e.target.checked = false;
        this.setSetting('quickNoteShortcut', false);
        if (this.mainProcessSettings) this.mainProcessSettings.quickNoteShortcut = false;
        this.showNotification(i18n.t('messages.shortcutInUse'), 'warning');
        return;
      }
      this.setSetting('quickNoteShortcut', enabled);
      if (this.mainProcessSettings) this.mainProcessSettings.quickNoteShortcut = enabled;
    });

    // When opened locked notes lock again; back to "when the note closes", the open ones (but the
    // one on screen) lock now
    // Titles of locked notes and folders: hidden and encrypted, or shown
    this.hideLockedTitlesToggle?.addEventListener('change', (e) => {
      this.setSetting('hideLockedTitles', e.currentTarget.checked);
      this.applyHiddenTitlesSetting();
      // Names encrypted earlier need the password: they show once their folder or note is opened
      if (!e.currentTarget.checked && this.hasSealedClosedNames()) {
        this.showNotification(i18n.t('folderLock.namesOnNextOpen'), 'info');
      }
    });

    // Locked notes in the overview's mood and weather
    this.lockedMoodToggle?.addEventListener('change', (e) => {
      this.setSetting('lockedMoodInOverview', e.currentTarget.checked);
      if (!this.welcomeScreen.classList.contains('hidden')) this.renderDashboard();
    });

    // Choosing a sound plays it
    this.reminderSoundSelect?.addEventListener('change', (e) => {
      this.setSetting('reminderSound', e.target.value);
      playReminderSound(e.target.value);
    });

    this.idleLockSelect?.addEventListener('change', (e) => {
      this.setSetting('idleLockMinutes', Number(e.target.value) || 0);
    });

    this.relockOnSelect?.addEventListener('change', (e) => {
      this.setSetting('relockOn', e.target.value);
      if (e.target.value === 'leave') this.relockUnlockedNotes({ keepCurrent: true });
    });

    if (this.startupPageSelect) {
      this.startupPageSelect.addEventListener('change', (e) => {
        this.setSetting('startupPage', e.target.value);
      });
    }

    if (this.onNoteDeleteSelect) {
      this.onNoteDeleteSelect.addEventListener('change', (e) => {
        this.setSetting('onNoteDelete', e.target.value);
      });
    }

    // The note map at the right of the note's text
    this.noteMinimapToggle?.addEventListener('change', (e) => {
      this.setSetting('noteMinimap', e.target.checked);
      this.refreshMinimap?.();
    });

    // The total and the average beside a table
    this.tableTotalsToggle?.addEventListener('change', (e) => {
      this.setSetting('tableTotals', e.target.checked);
      document.body.classList.toggle('table-totals', e.target.checked);
    });

    // Line shortcuts while typing
    this.autoFormatToggle?.addEventListener('change', (e) =>
      this.setSetting('autoFormat', e.target.checked)
    );

    // Auto save toggle
  }

  setAccentColor(hex, options = { persist: true }) {
    if (!hex) return;
    // normalize hex to lowercase
    const color = hex.toLowerCase();
    // The stylesheet derives the transparent accent tints from these
    document.documentElement.style.setProperty('--primary-color', color);
    document.documentElement.style.setProperty('--accent-color', color);

    if (options.persist !== false) this.setSetting('accentColor', color);
    // If sync option enabled, apply accent color to all folder icons
    if (this.settings.syncFolderAccent) this.applyFolderAccentSync(true);

    // Highlight the swatch of the selected color
    document.querySelectorAll('.swatch-btn').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.color || '').toLowerCase() === color);
    });
  }

  applyFolderAccentSync(enabled) {
    // If enabled, set every folder color to the current accent color
    if (!this.folders) return;
    if (enabled) {
      // Save backup of original colors if not already saved
      if (!this.settings.folderColorsBackup) {
        const backup = {};
        this.folders.forEach((f) => {
          backup[f.id] = f.color;
        });
        this.setSetting('folderColorsBackup', backup);
      }

      const accent =
        this.settings.accentColor ||
        getComputedStyle(document.documentElement).getPropertyValue('--accent-color').trim() ||
        '#f59e0b';
      this.folders = this.folders.map((f) => ({ ...f, color: accent }));
    } else {
      // Restore from backup if available
      const backup = this.settings.folderColorsBackup;
      if (backup) {
        this.folders = this.folders.map((f) => ({ ...f, color: backup[f.id] || f.color }));
        // Remove backup after restore
        this.setSetting('folderColorsBackup', null);
      }
    }

    // Persist changes and refresh UI
    this.saveFolders();
    this.updateFoldersList();
    // Make sure folder notes are repopulated after DOM rebuild
    this.updateFolderNotes();
  }

  // Light, dark or the system's: the settings keep whether the system is followed and, apart from
  // it, light or dark (so leaving "the system's" goes back to a fixed theme)
  setTheme(choice) {
    if (choice === 'system') this.setSetting('followSystemTheme', true);
    else {
      this.setSetting('followSystemTheme', false);
      this.setSetting('darkMode', choice === 'dark');
    }
    this.applyChosenTheme();
  }

  chooseTheme(choice) {
    this.setTheme(choice);
    const message = {
      light: 'messages.lightModeEnabled',
      dark: 'messages.darkModeEnabled',
      system: 'messages.systemThemeEnabled',
    }[choice];
    this.showNotification(i18n.t(message), 'info');
  }

  // The theme in use: the system's when it is followed, the chosen one otherwise; the theme
  // pictures in the settings mark the choice
  applyChosenTheme() {
    const settings = this.settings;
    const system = !!settings.followSystemTheme;
    const dark = system
      ? !!window.matchMedia?.('(prefers-color-scheme: dark)').matches
      : !!settings.darkMode;
    this.applyTheme(dark);
    const chosen = system ? 'system' : settings.darkMode ? 'dark' : 'light';
    this.themeChoices?.querySelectorAll('[data-theme-choice]').forEach((button) => {
      const on = button.dataset.themeChoice === chosen;
      button.classList.toggle('active', on);
      button.setAttribute('aria-checked', String(on));
    });
  }

  applyTheme(isDark) {
    if (isDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }

  // The reminder sound chosen in the settings (an unknown one is Capnote's own)
  reminderSound() {
    const sound = this.settings.reminderSound;
    return REMINDER_SOUNDS.includes(sound) ? sound : 'capnote';
  }

  // A reminder's sound: Capnote's own is played here, and the system notification stays silent
  // unless the system's sound was chosen
  playReminderAlert() {
    const sound = this.reminderSound();
    playReminderSound(sound);
    return !systemSoundWanted(sound);
  }

  testNativeNotification() {
    // Simple in-app notification + store
    const title = i18n.t('messages.testNotificationTitle');
    const body = i18n.t('messages.testNotificationBody');
    const nid = this.addNotification(null, title, 'test');
    this.showNotification(title, 'info', { notificationId: nid });
    const silent = this.playReminderAlert();

    // Fire native notification if preference enabled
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
            title,
            body,
            silent,
          })
          .catch((err) => console.warn('showNativeNotification rejected:', err));
      }
    } catch (err) {
      console.warn('Native notification test error:', err);
    }
  }

  handleTestNotificationClick() {
    if (!this.testNativeNotifBtn) return;
    // Prevent rapid repeated clicks: disable for 3 seconds
    if (this._testNotifCooldown) return;
    this._testNotifCooldown = true;
    this.testNativeNotifBtn.disabled = true;
    // visually indicate disabled state (button styles handle disabled)
    try {
      this.testNativeNotification();
    } catch (err) {
      console.warn('Error firing test notification', err);
    }
    setTimeout(() => {
      this.testNativeNotifBtn.disabled = false;
      this._testNotifCooldown = false;
    }, 3000);
  }

  confirmClearAllData() {
    const asked = {
      name: i18n.t('confirm.allName'),
      signs: [{ icon: 'fas fa-layer-group', tone: 'var(--error-color)' }],
      say: () => `${i18n.t('confirm.all')} ${i18n.t('confirm.noUndo')}`,
      hard: () => true,
      go: () => i18n.t('confirm.goAll'),
      hold: true,
    };
    this.showConfirm(asked, async () => {
      await this.clearAllContent({ keepSettings: true });
    });
  }

  confirmClearAllContent() {
    const asked = {
      name: 'Capnote',
      signs: [{ icon: 'confirm-mark', tone: 'var(--error-color)' }],
      say: () => `${i18n.t('confirm.reset')} ${i18n.t('confirm.noUndo')}`,
      hard: () => true,
      go: () => i18n.t('confirm.goReset'),
      hold: true,
    };
    this.showConfirm(asked, async () => {
      await this.clearAllContent();
    });
  }

  // Every note, folder, reminder, notification, task list and template goes. Resetting the app
  // also puts the settings back to their defaults; deleting all content keeps them.
  async clearAllContent({ keepSettings = false } = {}) {
    try {
      // Every collection, including todos, goes back to empty
      this.notes = [];
      this.folders = [];
      this.reminders = [];
      this.notifications = [];
      this.todoSections = [];
      this.looseTasks = [];
      this.userTemplates = [];
      this.trash = [];
      this.routines = [];
      this.currentNote = null;
      this.unlockedNotes.clear();

      // Settings go back to defaults, keeping the UI language (not when only the content goes)
      if (keepSettings) this.settings.lastViewedNoteId = null;
      else this.settings = { ...DEFAULT_SETTINGS, language: this.settings.language };

      await Promise.all([
        this.saveNotes(),
        this.saveFolders(),
        this.saveReminders(),
        this.saveNotifications(),
        this.saveTodos(),
        this.saveLooseTasks(),
        this.saveUserTemplates(),
        this.saveTrash(),
        this.saveRoutines(),
        this.persist('settings', this.settings),
      ]);

      // Undo the inline accent colour, then reflect the defaults everywhere
      if (!keepSettings) {
        this.setAccentColor(DEFAULT_ACCENT, { persist: false });
        this.loadSettings();
        this.loadSidebarPreference();
      }

      this.updateNotesList();
      this.updateFoldersList();
      this.updateRemindersView();
      this.updateNotificationsView();
      this.renderTodosSections();
      this.updateTodosCount();
      this.updateRoutinesCount?.();
      this.armRoutineTimer?.();
      if (this.currentScreen === 'routines') this.renderRoutines?.();
      this.updateActiveRemindersCount();
      this.updateActiveNotificationsCount();
      this.updateStats();
      this.showWelcome();

      this.showNotification(
        i18n.t(keepSettings ? 'messages.allContentDeleted' : 'messages.appReset'),
        'success'
      );
    } catch (err) {
      console.error('Resetting the app failed:', err);
      this.showNotification(i18n.t('messages.resetError'), 'error');
    }
  }

  useLanguage(lang) {
    i18n.setLanguage(lang);
    this.setSetting('language', lang);
    if (this.languageSelect) this.languageSelect.value = lang;
    window.electronAPI?.setLanguage?.(lang);
    // What is written by the code, not by the data-i18n attributes
    this.updateDynamicTranslations();
    this.translateFindBar?.();
  }

  // Controls in the settings dialog that apply immediately
  setupSettingsControls() {
    // Language selector
    if (this.languageSelect) {
      this.languageSelect.addEventListener('change', (e) => {
        this.useLanguage(e.target.value);
        this.showNotification(i18n.t('messages.languageChanged'), 'success');
      });
    }

    // Accent swatches
    this.accentYellowBtn?.addEventListener('click', (e) =>
      this.setAccentColor(e.currentTarget.dataset.color || '#f59e0b')
    );

    this.accentCherryBtn?.addEventListener('click', (e) =>
      this.setAccentColor(e.currentTarget.dataset.color || '#e11d48')
    );

    this.accentAppleBtn?.addEventListener('click', (e) =>
      this.setAccentColor(e.currentTarget.dataset.color || '#22c55e')
    );

    this.accentPurpleBtn?.addEventListener('click', (e) =>
      this.setAccentColor(e.currentTarget.dataset.color || '#8b5cf6')
    );

    this.accentBlueBtn?.addEventListener('click', (e) =>
      this.setAccentColor(e.currentTarget.dataset.color || '#3b82f6')
    );

    this.syncFolderAccentToggle?.addEventListener('change', (e) => {
      const enabled = e.currentTarget.checked;
      this.setSetting('syncFolderAccent', enabled);
      this.applyFolderAccentSync(enabled);
      this.updateFoldersList();
    });

    // The light in the folder's color at the top of a note: shown, or not
    this.folderGlowToggle?.addEventListener('change', (e) => {
      this.setSetting('folderGlow', e.currentTarget.checked);
      document.body.classList.toggle('no-folder-glow', !e.currentTarget.checked);
    });

    // The accent inside a note: the note's own color or its folder's, or the app's
    this.noteAccentToggle?.addEventListener('change', (e) => {
      this.setSetting('noteAccent', e.currentTarget.checked);
      this.applyNoteAccent();
    });

    // The compact note list: smaller rows and a folder tree with arrows and lines
    this.compactListToggle?.addEventListener('change', (e) => {
      this.setSetting('compactList', e.currentTarget.checked);
      document.body.classList.toggle('compact-list', e.currentTarget.checked);
      this.updateIconSettingsState();
    });

    // Native/system notifications toggle
    this.toggleNativeNotifications?.addEventListener('change', (e) => {
      const enabled = e.currentTarget.checked;
      this.setSetting('nativeNotifications', enabled);
      this.showNotification(
        enabled
          ? i18n.t('messages.systemNotificationsEnabled')
          : i18n.t('messages.systemNotificationsDisabled'),
        'success'
      );
    });

    // Start at login toggle
    this.startAtLoginToggle?.addEventListener('change', async (e) => {
      try {
        const enabled = !!e.currentTarget.checked;
        if (window.electronAPI && typeof window.electronAPI.setStartAtLogin === 'function') {
          const res = await window.electronAPI.setStartAtLogin(enabled);
          if (!res || res.ok !== true)
            throw new Error(res && res.error ? res.error : 'Bilinmeyen hata');
          this.showNotification(
            enabled
              ? i18n.t('messages.launchOnStartupEnabled')
              : i18n.t('messages.launchOnStartupDisabled'),
            'success'
          );
        }
      } catch (err) {
        console.warn('setStartAtLogin failed:', err);
        // revert checkbox
        if (this.startAtLoginToggle)
          this.startAtLoginToggle.checked = !this.startAtLoginToggle.checked;
        this.showNotification(i18n.t('messages.launchOnStartupError'), 'error');
      }
    });

    // "Edit with Capnote" in the right-click menu: Windows only, and only the installed app can add it
    const fileMenuItem = document.getElementById('fileContextMenuItem');
    if (fileMenuItem && window.electronAPI?.platform !== 'win32')
      fileMenuItem.style.display = 'none';
    this.fileContextMenuToggle?.addEventListener('change', async (e) => {
      const enabled = e.target.checked;
      this.setSetting('fileContextMenu', enabled);
      if (this.mainProcessSettings) this.mainProcessSettings.fileContextMenu = enabled;
      const result = await window.electronAPI?.files?.setContextMenu(enabled);
      if (result?.error === 'dev') {
        this.showNotification(i18n.t('files.contextMenuDev'), 'info');
      } else if (result && !result.ok) {
        this.showNotification(i18n.t('files.contextMenuFailed'), 'error');
      }
    });

    // Drawing with the graphics card can only change at startup: offer to restart now
    this.hardwareAccelerationToggle?.addEventListener('change', (e) => {
      this.setSetting('hardwareAcceleration', e.target.checked);
      const asked = {
        name: i18n.t('settings.hardwareAcceleration'),
        signs: [{ icon: 'fas fa-rotate-right' }],
        say: () => i18n.t('confirm.restart'),
        go: () => i18n.t('confirm.goRestart'),
        stay: i18n.t('confirm.later'),
      };
      this.showConfirm(asked, async () => {
        if (this.currentNote && this.isEditorOpen() && this.hasUnsavedChanges()) {
          this.saveNote(true);
        }
        await this.saveNotes();
        await this.persist('settings', this.settings);
        window.electronAPI?.relaunch?.();
      });
    });

    // Close to tray toggle: only wire on Windows (hide on macOS/Linux)
    try {
      const plat =
        window.electronAPI && window.electronAPI.platform
          ? window.electronAPI.platform
          : (navigator.platform || '').toLowerCase();
      if (plat === 'win32' && this.closeToTrayToggle) {
        this.closeToTrayToggle.addEventListener('change', async (e) => {
          try {
            const enabled = !!e.currentTarget.checked;
            if (window.electronAPI && typeof window.electronAPI.setCloseToTray === 'function') {
              const res = await window.electronAPI.setCloseToTray(enabled);
              this.setSetting('closeToTray', enabled);
              if (!res || res.ok !== true)
                throw new Error(res && res.error ? res.error : 'Bilinmeyen hata');
              this.showNotification(
                enabled
                  ? i18n.t('messages.minimizeToTrayEnabled')
                  : i18n.t('messages.minimizeToTrayDisabled'),
                'success'
              );
            }
          } catch (err) {
            console.warn('setCloseToTray failed:', err);
            if (this.closeToTrayToggle)
              this.closeToTrayToggle.checked = !this.closeToTrayToggle.checked;
            this.showNotification(i18n.t('messages.minimizeToTrayError'), 'error');
          }
        });
      } else {
        // hide the close-to-tray UI on non-Windows: find nearest .setting-item container
        try {
          if (this.closeToTrayToggle) {
            let el = this.closeToTrayToggle;
            while (el && !el.classList.contains('setting-item')) el = el.parentElement;
            if (el) el.style.display = 'none';
          }
        } catch (hideErr) {}
      }
    } catch (err) {
      // ignore
    }

    // Test notification button (with cooldown)
    this.testNativeNotifBtn?.addEventListener('click', () => this.handleTestNotificationClick());
  }
}
