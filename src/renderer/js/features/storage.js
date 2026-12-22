// Loading and saving collections through the main-process file storage

import { DEFAULT_SETTINGS, LEGACY_STORAGE_KEYS } from '../constants.js';
import { i18n } from '../i18n.js';
import { toMoodKey, toWeatherKey } from '../data/moods.js';

export class StorageFeature {
  async initStorage() {
    const { initialized, welcome, data } = await window.electronAPI.storage.load();
    this.storedData = data || {};
    this.isFirstRun = false;
    if (initialized) {
      await this.loadSettingsData();
      return;
    }

    // First launch with file storage: move existing localStorage data over, then drop it
    const legacy = Object.entries(LEGACY_STORAGE_KEYS);
    for (const [key, legacyKey] of legacy) {
      const raw = localStorage.getItem(legacyKey);
      if (raw === null) continue;
      try {
        this.storedData[key] = JSON.parse(raw);
        await window.electronAPI.storage.save(key, this.storedData[key]);
      } catch (err) {
        console.error(`Could not migrate ${legacyKey}:`, err);
        // Keep localStorage untouched (and the file storage uninitialized) so the move is retried
        this.settings = { ...DEFAULT_SETTINGS, ...this.readLegacySettings() };
        return;
      }
    }
    legacy.forEach(([, legacyKey]) => localStorage.removeItem(legacyKey));
    await this.loadSettingsData();
    // A truly new install (nothing moved over from the older storage): the system's language, and
    // a welcome note once the app is ready
    const movedOver = legacy.some(([key]) => this.storedData[key] !== undefined);
    if (welcome && !movedOver) {
      this.isFirstRun = true;
      this.settings.language = this.systemLanguage();
      await this.persist('settings', this.settings);
    }
  }

  // Persist one collection; failures are reported instead of silently losing data
  async persist(key, value, errorKey) {
    // A backup is being restored: the app reloads on it, nothing in memory is written
    if (this.isRestoring) return;
    try {
      await window.electronAPI.storage.save(key, value);
    } catch (error) {
      console.error(`Saving ${key} failed:`, error);
      if (errorKey && this.notification) this.showNotification(i18n.t(errorKey), 'error');
    }
  }

  // What gets persisted: locked notes keep only their encrypted payload, never plaintext
  // and none of their earlier versions (those stay in memory while the note is unlocked)
  serializeNotes() {
    return this.serializeNotesList(this.notes);
  }

  serializeNotesList(notes) {
    return notes.map((note) =>
      note.isLocked
        ? this.serializeNoteMeta({
            ...note,
            content: '',
            history: (note.history || []).map(({ version, ...entry }) => entry),
          })
        : note
    );
  }

  async loadNotes() {
    try {
      this.notes = Array.isArray(this.storedData.notes) ? this.storedData.notes : [];

      // Fill in fields that older notes do not have
      // Older versions saved untitled notes with the name in the language of the time
      const untitled = ['Başlıksız Not', 'Untitled Note'];
      this.notes.forEach((note) => {
        note.id = String(note.id);
        if (untitled.includes(note.title)) note.title = '';
        if (!note.isLocked) {
          note.content = this.toPortableUploadUrls(note.content);
          note.attachments = this.extractUploadNames(note.content);
          const counts = this.countWordsAndCharsFromHtml(note.content || '');
          note.wordCount = counts.words;
          note.charCount = counts.chars;
        }
        note.folderId = this.toId(note.folderId);
        note.mood = toMoodKey(note.mood);
        note.weather = toWeatherKey(note.weather);
        if (note.isLocked === undefined) {
          note.isLocked = false;
        }
        // Older versions persisted the temporary unlock flag; drop it
        delete note.isUnlocked;
        // Older versions kept a font and a size for the whole note; notes use the app's font now
        delete note.formatting;
      });

      // Sort notes by date
      this.notes.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    } catch (error) {
      console.error('Loading notes failed:', error);
      this.notes = [];
    }

    await this.migrateLegacyLockedNotes();

    // Load folders
    await this.loadFolders();

    // Notes pointing at a missing folder are shown nowhere; move them back to the root list
    const folderIds = new Set(this.folders.map((f) => f.id));
    this.notes.forEach((note) => {
      if (note.folderId && !folderIds.has(note.folderId)) {
        note.folderId = null;
      }
    });
  }

  async loadFolders() {
    try {
      this.folders = Array.isArray(this.storedData.folders) ? this.storedData.folders : [];
      // Ensure older saved folders get a default expanded flag (true)
      this.folders = this.folders.map((f) => ({
        expanded: f.expanded !== undefined ? f.expanded : true,
        ...f,
        id: String(f.id),
        ...(f.parentId ? { parentId: String(f.parentId) } : {}),
      }));
      // A folder in a folder that is gone, or in a loop of folders, goes to the top of the list
      const ids = new Set(this.folders.map((f) => f.id));
      this.folders.forEach((f) => {
        if (f.parentId && !ids.has(f.parentId)) delete f.parentId;
      });
      this.folders.forEach((f) => {
        const seen = new Set([f.id]);
        for (let p = f.parentId; p; p = this.folders.find((x) => x.id === p)?.parentId) {
          if (seen.has(p)) {
            delete f.parentId;
            break;
          }
          seen.add(p);
        }
      });
    } catch (error) {
      console.error('Loading folders failed:', error);
      this.folders = [];
    }
  }

  async saveNotes() {
    // Notes moved into or out of locked folders take their lock first
    this.syncFolderLocks?.();
    // Ensure overview stats reflect the latest notes immediately
    this.updateStats();
    await this.persist('notes', this.serializeNotes(), 'messages.notesSaveError');
    this.syncTray?.();
  }

  async saveFolders() {
    await this.persist('folders', this.serializeFolders(), 'messages.foldersSaveError');
    // A folder moved into or out of a locked one: its notes take the lock
    if (this.syncFolderLocks?.()) await this.saveNotes();
  }

  async loadReminders() {
    try {
      this.reminders = Array.isArray(this.storedData.reminders) ? this.storedData.reminders : [];
      // Normalize reminders: ensure recurrence field exists
      this.reminders = this.reminders.map((r) => ({
        ...r,
        id: String(r.id),
        noteId: this.toId(r.noteId),
        recurrence: r.recurrence || 'none',
        recurrenceDays: Array.isArray(r.recurrenceDays)
          ? r.recurrenceDays
          : r.recurrenceDays
            ? r.recurrenceDays
            : [],
        dismissed: r.dismissed || false,
      }));
      // Older reminders stored the raw datetime-local value; store ISO timestamps only
      this.reminders.forEach((r) => {
        const date = new Date(r.datetime);
        if (!isNaN(date)) r.datetime = date.toISOString();
      });
      // Drop dismissed reminders only; overdue ones are reported by checkDueReminders
      this.reminders = this.reminders.filter((r) => !r.dismissed);
      await this.saveReminders(); // Clean up storage
    } catch (error) {
      console.error('Loading reminders failed:', error);
      this.reminders = [];
    }
  }

  async saveReminders() {
    this.renderPanelDay?.();
    await this.persist(
      'reminders',
      this.withoutHiddenTitles(this.reminders),
      'messages.remindersSaveError'
    );
  }

  async loadNotifications() {
    try {
      const savedNotifications = Array.isArray(this.storedData.notifications)
        ? this.storedData.notifications
        : [];
      this.notifications = savedNotifications.map((n) => ({
        ...n,
        id: String(n.id),
        noteId: this.toId(n.noteId),
      }));
      // Sort by time, newest first
      this.notifications.sort((a, b) => new Date(b.time) - new Date(a.time));
    } catch (error) {
      console.error('Loading notifications failed:', error);
      this.notifications = [];
    }
  }

  async saveNotifications() {
    await this.persist('notifications', this.withoutHiddenTitles(this.notifications));
  }

  async loadTodos() {
    try {
      const savedSections = Array.isArray(this.storedData.todos) ? this.storedData.todos : [];
      this.todoSections = savedSections.map((section) => ({
        ...section,
        id: String(section.id),
        todos: (section.todos || []).map((todo) => ({ ...todo, id: String(todo.id) })),
      }));
    } catch (error) {
      console.error('Loading to-dos failed:', error);
      this.todoSections = [];
    }
  }

  async saveTodos() {
    await this.persist('todos', this.todoSections);
  }

  // Tasks added on the tasks page without a note: { id, text, done, createdAt }
  loadLooseTasks() {
    const saved = Array.isArray(this.storedData?.tasks) ? this.storedData.tasks : [];
    this.looseTasks = saved
      .filter((t) => t && t.id && typeof t.text === 'string' && t.text.trim())
      .map((t) => ({
        id: String(t.id),
        text: t.text.trim(),
        done: !!t.done,
        createdAt: t.createdAt || new Date().toISOString(),
      }));
  }

  async saveLooseTasks() {
    await this.persist('tasks', this.looseTasks || []);
  }
}
