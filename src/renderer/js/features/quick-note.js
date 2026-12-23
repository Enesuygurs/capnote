// The main window's side of the quick note window (src/main/quick-note.js): a note saved there is
// added to the notes without touching what is open in the editor, and "open in the app" goes on
// with it as a new note in the editor

import { i18n } from '../i18n.js';

export class QuickNoteFeature {
  // The folder a quick note goes into: none when it is gone, archived or locked meanwhile
  quickNoteFolder(folderId) {
    const folder = folderId ? this.folderById(folderId) : null;
    if (!folder || this.isFolderArchived(folder.id) || this.isFolderLockedForView(folder.id))
      return null;
    return folder;
  }

  // The reminder chosen for it; one whose time passed meanwhile is left out
  remindOfQuickNote(note, title, remindAt) {
    const at = new Date(remindAt || NaN);
    if (!(at > new Date())) return;
    this.reminders.push({
      id: this.newId(),
      noteId: note.id,
      noteTitle: title,
      datetime: at.toISOString(),
      recurrence: 'none',
      dismissed: false,
      recurrenceDays: [],
    });
    this.saveReminders();
    this.updateRemindersView();
    this.updateNoteRemindersDisplay();
    this.updateActiveRemindersCount();
    this.armReminderTimer();
  }

  // html: the text as the window's editor wrote it
  addQuickNote({ title = '', html = '', folderId = null, remindAt = null } = {}) {
    const name = String(title).trim();
    const content = this.sanitizeHtml(html);
    if (!name && !content) return null;
    const now = new Date().toISOString();
    const counts = this.countWordsAndCharsFromHtml(content);
    const note = {
      id: this.newId(),
      title: name,
      content,
      createdAt: now,
      updatedAt: now,
      isFavorite: false,
      mood: null,
      weather: null,
      tags: [],
      wordCount: counts.words,
      charCount: counts.chars,
      isLocked: false,
      folderId: this.quickNoteFolder(folderId)?.id ?? null,
      attachments: [],
      history: [{ type: 'created', ts: now }],
    };
    this.notes.unshift(note);
    this.saveNotes();
    this.remindOfQuickNote(note, name, remindAt);
    this.updateNotesList();
    this.updateFoldersList();
    this.updateStats();
    if (this.currentNote) this.setActiveNoteInList(this.currentNote.id);
    this.showNotification(i18n.t('quickNote.added'), 'success');
    return note;
  }

  // Go on writing it in the editor, as a new note
  openQuickNoteInApp({ title = '', html = '', folderId = null, remindAt = null } = {}) {
    this.createNewNote({ folderId: this.quickNoteFolder(folderId)?.id ?? null });
    this.noteTitle.value = String(title).trim();
    const content = this.sanitizeHtml(html);
    if (content) {
      this.richEditor.innerHTML = content;
      this.richEditor.focus();
      const range = document.createRange();
      range.selectNodeContents(this.richEditor);
      range.collapse(false);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
    this.richEditor.dispatchEvent(new Event('input', { bubbles: true }));
    this.updateSaveButtonState();
    this.remindOfQuickNote(this.currentNote, this.noteTitle.value, remindAt);
  }

  setupQuickNote() {
    window.electronAPI?.onQuickNote?.((note) => this.addQuickNote(note));
    window.electronAPI?.onQuickNoteOpen?.((note) => this.openQuickNoteInApp(note));
  }
}
