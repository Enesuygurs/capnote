// Note lifecycle: create, open, save, duplicate, delete, favorite, pin and history

import { HISTORY_MERGE_MS, HISTORY_LIMIT, HISTORY_VERSIONS } from '../constants.js';
import { i18n } from '../i18n.js';

export class NotesFeature {
  // A note's title as shown: an untitled note is named in the current language
  displayTitle(note) {
    // A locked note whose title is hidden shows "Kilitli not"
    if (this.isNoteTitleHidden?.(note)) return i18n.t('lockedNote.hiddenTitle');
    return (note && note.title) || i18n.t('messages.untitledNote');
  }

  saveLastViewedNote(noteId) {
    if (this.settings.lastViewedNoteId !== noteId) this.setSetting('lastViewedNoteId', noteId);
  }

  getLastViewedNote() {
    return this.settings.lastViewedNoteId;
  }

  openStartupPage() {
    switch (this.settings.startupPage) {
      case 'home':
        this.showWelcome();
        return;
      case 'newNote':
        this.createNewNote();
        return;
      case 'todos':
        this.showTodosScreen();
        return;
      case 'reminders':
        this.showRemindersScreen();
        return;
      case 'notifications':
        this.showNotificationsScreen();
        return;
      default:
        this.loadLastViewedNote();
    }
  }

  loadLastViewedNote() {
    if (this.notes.length === 0) {
      this.showWelcome();
      return;
    }

    const lastViewedNoteId = this.getLastViewedNote();

    if (lastViewedNoteId && this.notes.length > 0) {
      // Find the note with the saved ID
      const lastNote = this.notes.find((note) => note.id === lastViewedNoteId);

      if (lastNote) {
        // Open the last viewed note
        this.openNote(lastNote);
        return;
      }
    }

    // If no last viewed note or note not found, open the first note
    if (this.notes.length > 0) {
      this.openNote(this.notes[0]);
    }
  }

  // Before another note opens: keep the edits of the open one (if any) and lock it again if it
  // was unlocked. Opening the same note again keeps it unlocked.
  leaveCurrentNote(next = null) {
    this.cancelAutoSave?.();
    this.rememberOpenedNote(next);
    if (next !== this.currentNote && this.discardFreshEmptyNote()) return;
    if (
      this.currentNote &&
      this.isEditorOpen() &&
      this.hasUnsavedChanges() &&
      this.mayStoreEditor()
    ) {
      this.saveNote(true);
    }
    if (next !== this.currentNote) this.autoLockCurrentNote();
  }

  // The notes opened before, the latest last: after a delete the one opened before it opens
  rememberOpenedNote(next) {
    const note = this.currentNote;
    if (!note || note === next || !this.notes.includes(note)) return;
    this.recentNoteIds = (this.recentNoteIds || []).filter((id) => id !== note.id);
    this.recentNoteIds.push(note.id);
    if (this.recentNoteIds.length > 50) this.recentNoteIds.shift();
  }

  // The note opened last that still exists and can be shown (not one of `except`)
  previousOpenedNote(except = []) {
    const skip = new Set(except);
    const ids = this.recentNoteIds || [];
    for (let i = ids.length - 1; i >= 0; i--) {
      if (skip.has(ids[i])) continue;
      const note = this.notes.find((n) => n.id === ids[i]);
      if (note && !note.isArchived && !this.isNoteHiddenByFolderLock(note)) return note;
    }
    return null;
  }

  // After the open note was deleted: the note opened before it, or the home page (as set)
  openAfterDelete(deletedIds) {
    this.currentNote = null;
    const previous =
      this.settings.onNoteDelete === 'home' ? null : this.previousOpenedNote(deletedIds);
    if (previous) this.openNote(previous);
    else this.showWelcome();
  }

  openNote(note) {
    // A note in a folder that is locked now does not open (its folder is opened first)
    if (this.isNoteHiddenByFolderLock(note)) {
      this.showWelcome();
      return;
    }
    this.leaveCurrentNote(note);

    this.currentNote = note;
    this.showViewer();
    this.displayNote(note);
    this.setActiveNoteInList(this.currentNote.id); // Only update active class
    this.revealNoteInList(note);
  }

  // folderId: the folder the new note goes into (it opens, with the folders it is in); title,
  // icon and color as given in the window that asks for them (pencil-box.js)
  createNewNote({ folderId = null, title = '', icon = null, color = null } = {}) {
    this.leaveCurrentNote();
    // A search would hide the new note from the list: it is cleared
    if (this.searchInput?.value) {
      this.searchInput.value = '';
      this.searchNotes();
    }

    // Remember where we came from so cancelling the new note can go back there
    this.noteBeforeNew =
      this.currentNote && this.notes.includes(this.currentNote) ? this.currentNote : null;
    this.currentNote = {
      id: this.newId(),
      title,
      content: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isFavorite: false,
      mood: null,
      weather: null,
      tags: [],
      wordCount: 0,
      charCount: 0,
      isLocked: false,
      folderId: null,
    };
    if (icon) this.currentNote.icon = icon;
    if (color) this.currentNote.color = color;
    const folder = folderId && this.folders.find((f) => f.id === folderId);
    if (folder) {
      this.currentNote.folderId = folder.id;
      // The folder and the folders it is in open, so the new note shows in the list
      this.folderAncestors(folder).forEach((f) => (f.expanded = true));
      this.saveFolders();
    }

    // initialize history
    this.currentNote.history = [{ type: 'created', ts: this.currentNote.createdAt }];

    // Save last viewed note (new note)
    this.saveLastViewedNote(this.currentNote.id);

    // A new note is saved right away, so it is in the list while it is being written
    this.notes.unshift(this.currentNote);
    this.freshNoteId = this.currentNote.id;
    this.saveNotes();
    this.updateNotesList();
    this.updateFoldersList();
    this.updateStats();
    this.renderNoteFiles(this.currentNote);
    this.setActiveNoteInList(this.currentNote.id);

    this.showEditor();
    this.noteEditor?.classList.remove('is-file-note', 'is-markdown-note');
    this.noteTitle.readOnly = false;
    if (this.noteEditor) this.noteEditor.dataset.fileKind = '';
    this.applyEditorSidebar(this.currentNote);
    this.clearEditor();
    this.resetEditorHistory?.();
    this.updateCurrentDate();
    this.noteTitle.value = title;
    // A note with its title given goes on with its text
    if (title) {
      this.noteTitle.dispatchEvent(new Event('input', { bubbles: true }));
      this.richEditor?.focus();
    } else this.noteTitle.focus();

    // Reset save button state for new note
    this.editorNoteId = this.currentNote.id;
    this.originalNoteState = this.getCurrentNoteContent();
    this.lastSavedContent = this.getCurrentNoteContent();
    this.isAutoSaved = false;
    this.updateSaveButtonState();

    // Update favorite button state for new unsaved note
    this.updateFavoriteButtons();
    // Keep the color inputs in sync
    if (this.textColor) this.textColor.value = '#363636';
    if (this.bgColor) this.bgColor.value = '#ffffff';
  }

  // A new note left as empty as it was created is removed again (leaving it, or cancelling it)
  discardFreshEmptyNote() {
    const note = this.currentNote;
    if (!note || note.id !== this.freshNoteId) return false;
    this.freshNoteId = null;
    const empty = this.isEditorOpen() ? this.isCurrentNoteEmpty() : this.isStoredNoteEmpty(note);
    if (!empty || !this.notes.includes(note)) return false;
    this.notes = this.notes.filter((n) => n !== note);
    this.saveNotes();
    this.updateNotesList();
    this.updateFoldersList();
    this.updateStats();
    return true;
  }

  // What the editor holds may be stored: something is written, or the note is one already kept
  // (cleared by the user, it is kept empty). A new note never left written in is not stored empty.
  mayStoreEditor() {
    const note = this.currentNote;
    if (!note) return false;
    if (!this.isCurrentNoteEmpty()) return true;
    return this.notes.includes(note) && note.id !== this.freshNoteId;
  }

  isStoredNoteEmpty(note) {
    const body = this.parseInertHtml(note.content || '');
    return (
      !(note.title || '').trim() &&
      !body.textContent.replace(/\u200B/g, '').trim() &&
      !body.querySelector('img, table, hr, input, pre, iframe') &&
      !note.mood &&
      !note.weather &&
      !(note.tags || []).length &&
      !this.noteFiles(note).length
    );
  }

  // Store currentNote in the notes array while keeping one shared object,
  // so later edits (favorite, pin, lock) always reach what gets persisted
  upsertCurrentNote() {
    const index = this.notes.findIndex((note) => note.id === this.currentNote.id);
    if (index === -1) {
      this.notes.unshift(this.currentNote);
      return;
    }
    if (this.notes[index] !== this.currentNote) {
      this.notes[index] = Object.assign(this.notes[index], this.currentNote);
      this.currentNote = this.notes[index];
    }
  }

  saveNote(silent = false) {
    if (!this.currentNote) return;
    // The editor holds another note's text: it is never written over this one
    if (this.currentNote.id !== this.editorNoteId) return;
    // An automatic save never creates an empty "Untitled" note (a kept note cleared is saved)
    if (silent && !this.mayStoreEditor()) return;

    // Sync checkbox states before saving
    this.syncCheckboxStates();

    // An untitled note keeps an empty title; it is named in the current language when shown
    const title = this.noteTitle.value.trim();
    // If markdown editor is visible, save raw markdown; otherwise save HTML from rich editor
    // If the markdown editor is visible (editing markdown), save raw markdown; otherwise save HTML from rich editor
    // A markdown note stays markdown even while a preview hides its editor
    // A .md file stays Markdown (its rich editor is written back as Markdown)
    const isMarkdownMode = this.isMarkdownEditing() || this.isLiveMarkdown();
    const content = this.editorContent();

    // Saved notes get a history entry when their title or text actually changed; the first
    // writing in a new note (stored empty when it was created) is not an edit
    const isStored =
      this.notes.includes(this.currentNote) &&
      !(this.currentNote.id === this.freshNoteId && this.isStoredNoteEmpty(this.currentNote));
    if (isStored && (this.currentNote.title !== title || this.currentNote.content !== content)) {
      this.recordHistory(this.currentNote);
    }

    this.currentNote.title = title;
    this.currentNote.content = content;
    this.currentNote.attachments = this.extractUploadNames(content);
    this.currentNote.isMarkdown = !!isMarkdownMode;
    const nowIso = new Date().toISOString();
    this.currentNote.updatedAt = nowIso;
    // Update UI lists to reflect changes. Keep it simple and robust.
    try {
      this.updateNotesList();
      this.updateFoldersList();
    } catch (e) {
      // If anything goes wrong, ensure full refresh
      this.updateNotesList();
      this.updateFoldersList();
    }
    // The day a mood is given is kept once, when it is first given: later edits (or a change to
    // another mood) do not move it, so the calendar shows it on that day only
    if (!this.selectedMood) delete this.currentNote.moodAt;
    else if (!this.currentNote.mood) this.currentNote.moodAt = nowIso;
    else if (!this.currentNote.moodAt) this.currentNote.moodAt = this.currentNote.createdAt;
    this.currentNote.mood = this.selectedMood;
    this.currentNote.weather = this.selectedWeather;
    // Ensure accurate word/char counts are stored (handle multiline and HTML)
    const counts = this.countWordsAndCharsFromHtml(content);
    this.currentNote.wordCount = counts.words;
    this.currentNote.charCount = counts.chars;
    this.currentNote.tags = [...this.tags];

    // Update the existing note or add a new one
    this.upsertCurrentNote();

    this.saveNotes();
    if (this.currentNote.isLocked) this.resealNote(this.currentNote);
    // A file note's file is written too, by every save (the automatic ones included)
    if (this.currentNote.filePath) this.writeFileNote(this.currentNote);
    this.markAsSaved(); // Mark as saved to disable save button

    // Update favorite button state after saving
    this.updateFavoriteButtons();

    if (!silent) {
      // Saved at once and shown: no longer a new note that leaving empty removes
      this.freshNoteId = null;
      this.showNotification(i18n.t('messages.noteSaved'), 'success');
      this.showViewer();
      this.displayNote(this.currentNote);
    }

    this.updateNotesList();
    this.updateStats();
  }

  async editCurrentNote() {
    if (!this.currentNote) return;
    // Editing a locked note requires the password, same as viewing it
    if (this.isNoteLockedForView(this.currentNote)) {
      const unlocked = await this.unlockNoteForViewing(this.currentNote, { thenEdit: true });
      if (!unlocked) return;
    }

    this.originalNoteState = {
      title: this.currentNote.title,
      content: this.currentNote.content,
      mood: this.currentNote.mood,
      weather: this.currentNote.weather,
      tags: [...(this.currentNote.tags || [])],
    };

    // Save last viewed note when editing
    this.saveLastViewedNote(this.currentNote.id);

    this.showEditor();
    this.loadNoteInEditor(this.currentNote);
  }

  // Escape leaves the editor, the writing kept (a new note left empty goes)
  escapeEditor() {
    this.finishEditing();
  }

  // Leaving the editor for the note's reading view: what was written is saved (it saves itself
  // as it is written anyway). A new note left empty goes.
  finishEditing() {
    const fresh = this.currentNote && this.currentNote.id === this.freshNoteId;
    if (fresh && this.isCurrentNoteEmpty()) {
      this.cancelEdit();
      return;
    }
    this.cancelAutoSave?.();
    if (this.hasUnsavedChanges() && this.mayStoreEditor()) this.saveNote(true);
    this.freshNoteId = null;
    this.showViewer();
    this.displayNote(this.currentNote);
    this.setActiveNoteInList(this.currentNote.id);
  }

  // Leaving the editor without keeping a new note (one left empty): it is removed and the note
  // before it opens; a note already stored just shows again
  cancelEdit() {
    this.cancelAutoSave?.();
    // What the editor holds is let go: leaving it here does not save it
    this.discardingEdits = true;
    try {
      this.leaveEditorWithoutSaving();
    } finally {
      this.discardingEdits = false;
    }
  }

  leaveEditorWithoutSaving() {
    const fresh = this.currentNote && this.currentNote.id === this.freshNoteId;
    if (fresh) {
      this.freshNoteId = null;
      this.notes = this.notes.filter((n) => n !== this.currentNote);
      this.saveNotes();
      this.removeNoteReferences([this.currentNote.id]);
      this.updateNotesList();
      this.updateFoldersList();
      this.updateStats();
    }
    if (this.currentNote && !this.notes.includes(this.currentNote)) {
      const previous =
        this.noteBeforeNew && this.notes.includes(this.noteBeforeNew) ? this.noteBeforeNew : null;
      this.currentNote = null;
      this.noteBeforeNew = null;
      if (previous) {
        this.openNote(previous);
      } else if (this.notes.length > 0) {
        this.openNote(this.notes[0]);
      } else {
        this.showWelcome();
      }
      return;
    }

    if (this.currentNote) {
      this.showViewer();
      this.displayNote(this.currentNote);
      this.showTitleInList(this.currentNote.title);
    } else {
      this.showWelcome();
    }
  }

  deleteCurrentNote() {
    if (!this.currentNote) return;
    return this.deleteNoteById(this.currentNote.id);
  }

  // Duplicate a note (the open one by default) and open the copy
  async duplicateNote(note = this.currentNote) {
    // A file note is its file: it is not copied
    if (!note || this.isNoteLockedForView(note) || this.isFileNote(note)) return;

    const duplicate = this.makeDuplicate(note);
    if (note.isLocked) await this.copyNoteImages(duplicate, note);
    this.notes.unshift(duplicate);
    this.saveNotes();
    this.updateNotesList();
    this.updateFoldersList();
    this.updateStats();
    if (duplicate.isArchived) this.refreshArchivePage();
    this.showNotification(i18n.t('messages.noteCopied'), 'success');

    this.selectNote(duplicate);
  }

  // Duplicate several notes; locked ones are skipped (they cannot be read without a password)
  async duplicateNotes(notes) {
    const sources = notes.filter((n) => !this.isNoteLockedForView(n) && !this.isFileNote(n));
    const copies = sources.map((n) => this.makeDuplicate(n));
    if (sources.some((n) => n.isLocked)) {
      await Promise.all(copies.map((copy, i) => this.copyNoteImages(copy, sources[i])));
    }
    if (!copies.length) return;
    this.notes.unshift(...copies);
    this.saveNotes();
    this.updateNotesList();
    this.updateFoldersList();
    this.updateStats();
    if (copies.some((c) => c.isArchived)) this.refreshArchivePage();
    this.showNotification(i18n.t('selection.duplicated', { count: copies.length }), 'success');
  }

  // A new note with the content of `note`, in the same folder
  makeDuplicate(note) {
    const now = new Date().toISOString();
    // A copy has its own tags and history; it does not share the original's
    const duplicate = {
      ...note,
      id: this.newId(),
      // An untitled note's copy stays untitled: "Untitled" is a label in the current language,
      // not a title to store
      title: note.title ? note.title + i18n.t('messages.noteCopySuffix') : '',
      tags: [...(note.tags || [])],
      attachments: [...(note.attachments || [])],
      attachedFiles: this.noteFiles(note).map((file) => ({ ...file })),
      history: [{ type: 'created', ts: now }],
      createdAt: now,
      updatedAt: now,
      isPinned: false, // A copy starts unpinned
      isLocked: false, // A copy starts unlocked
      isFavorite: false, // A copy is not a favorite
      isArchived: false, // A copy shows in the list, even of an archived note
    };
    delete duplicate.encrypted;
    // Not locked: none of the original's lock goes with it (a copy in a locked folder is
    // encrypted again by that folder)
    delete duplicate.lockedByFolder;
    delete duplicate.sealedMeta;
    delete duplicate.lockHint;
    delete duplicate.order;
    // A copy of a file note is a note of its own, not linked to the file
    delete duplicate.filePath;
    delete duplicate.fileKind;
    delete duplicate.fileMtime;
    // In an archived folder (a note opened from the archive): archived with that folder, as the
    // notes in it are, so it shows with them and comes back with the folder
    delete duplicate.archivedWithFolder;
    this.archiveWithFolder(duplicate);
    return duplicate;
  }

  // A note put into an archived folder (copied there, or put back from the deleted notes) is
  // archived with it: kept out of the list as the folder is, and back when the folder comes back.
  // Returns the archived folder (null: the note is not in one).
  archiveWithFolder(note) {
    const folder = note.folderId
      ? this.folderChain(note.folderId).find((f) => f.isArchived) || null
      : null;
    if (!folder) return null;
    note.isArchived = true;
    note.archivedWithFolder = folder.id;
    return folder;
  }

  refreshArchivePage() {
    if (this.archiveScreen && !this.archiveScreen.classList.contains('hidden'))
      this.renderArchiveScreen?.();
    this.updateArchiveView?.();
  }

  /**
   * Updates the favorite buttons
   */
  updateFavoriteButtons() {
    const isFavorite = this.currentNote?.isFavorite;

    // Only update the favorite view button since favoriteBtn is only in viewer mode
    if (this.favoriteViewBtn) {
      const icon = this.favoriteViewBtn.querySelector('i');
      // Always the filled heart: gray, red once the note is a favorite
      icon.className = 'fas fa-heart';
      this.favoriteViewBtn.classList.toggle('favorited', isFavorite);
    }
  }

  // Toggle favorite from the viewer action button
  async toggleFavoriteView() {
    if (!this.currentNote) return;

    // Mirror behavior of other favorite toggles
    this.currentNote.isFavorite = !this.currentNote.isFavorite;
    // Not an edit: "last edited" stays as it was

    try {
      await this.saveNotes();
    } catch (e) {
      // ignore save errors for UI responsiveness; still update UI
    }

    // Update viewer favorite UI
    this.updateFavoriteButtons();

    // Update the lists that show this note
    if (this.currentNote.folderId) {
      this.updateSpecificFolder(this.currentNote.folderId);
    } else {
      this.updateNotesList();
    }

    const message = this.currentNote.isFavorite
      ? i18n.t('messages.addedToFavorites')
      : i18n.t('messages.removedFromFavorites');
    this.showNotification(message, 'success');
  }

  selectNote(note) {
    // A note that is no longer stored (deleted) does not open
    if (!note || !this.notes.includes(note)) {
      this.showNotification(i18n.t('noteLinks.missing'), 'warning');
      return;
    }
    if (this.isNoteHiddenByFolderLock(note)) {
      this.showNotification(i18n.t('folderLock.noteInLockedFolder'), 'warning');
      return;
    }
    this.leaveCurrentNote(note);

    // Check if note is locked
    if (this.isNoteLockedForView(note)) {
      this.unlockNoteForViewing(note);
      return;
    }

    this.currentNote = note;
    this.originalNoteState = {
      title: note.title,
      content: note.content,
      mood: note.mood,
      weather: note.weather,
      tags: [...(note.tags || [])],
    };

    // Save last viewed note
    this.saveLastViewedNote(note.id);

    // Show viewer mode and display note
    this.showViewer();
    this.displayNote(note);
    this.setActiveNoteInList(this.currentNote.id); // Only update active class
    this.revealNoteInList(note);
    if (note.filePath) this.refreshFileNote(note);
  }

  // A history entry for an edit, keeping the note as it was before it (its title and text), so that
  // version can be seen and restored. Edits close together merge into one entry, which keeps the
  // version from before the first of them. merge: false always starts a new entry (a restore).
  recordHistory(note, { merge = true } = {}) {
    // A file note keeps no versions: its file is what it is
    if (this.isFileNote(note)) return;
    const now = new Date();
    note.history = Array.isArray(note.history) ? note.history : [];
    const last = note.history[note.history.length - 1];
    if (merge && last && last.type === 'updated' && now - new Date(last.ts) < HISTORY_MERGE_MS) {
      last.ts = now.toISOString();
    } else {
      note.history.push({
        type: 'updated',
        ts: now.toISOString(),
        version: {
          title: note.title || '',
          content: note.content || '',
          isMarkdown: !!note.isMarkdown,
        },
      });
    }
    // Keep the creation entry and the most recent updates; only the latest keep their text
    const created = note.history.filter((h) => h.type === 'created');
    const updates = note.history.filter((h) => h.type !== 'created').slice(-HISTORY_LIMIT);
    updates.slice(0, -HISTORY_VERSIONS).forEach((h) => delete h.version);
    note.history = [...created, ...updates];
  }

  // Put an earlier version back. The note as it is now becomes a version too, so a restore can be
  // undone the same way.
  restoreNoteVersion(note, version) {
    if (!note || !version) return;
    this.recordHistory(note, { merge: false });
    note.title = version.title;
    note.content = version.content;
    note.isMarkdown = !!version.isMarkdown;
    note.attachments = this.extractUploadNames(note.content);
    const counts = this.countWordsAndCharsFromHtml(note.content);
    note.wordCount = counts.words;
    note.charCount = counts.chars;
    note.updatedAt = new Date().toISOString();
    this.saveNotes();
    if (note.isLocked) this.resealNote(note);
    this.updateNotesList();
    this.updateFoldersList();
    if (this.currentNote === note && !this.isEditorOpen()) this.displayNote(note);
    this.showNotification(i18n.t('history.restored'), 'success');
  }

  async deleteNoteById(noteId) {
    const note = this.notes.find((n) => n.id === noteId);
    if (!note) return;
    // A locked note is deleted only with its password (or while it is unlocked)
    if (!(await this.confirmLockedNotePassword(note))) return;

    // A file note can take its file with it (to the Recycle Bin); by default the file stays. Any
    // other note goes to the deleted notes for 14 days, unless it is deleted for good.
    const isFile = this.isFileNote(note);
    const option = isFile ? i18n.t('files.deleteFileToo') : i18n.t('trash.deleteForGoodOption');
    this.showConfirm(
      `"${this.displayTitle(note)}" ${i18n.t(isFile ? 'messages.confirmDelete' : 'trash.confirmDelete')}`,
      (ticked) => {
        this.performNoteDeletion(note, { permanent: isFile || ticked });
        if (ticked && isFile) this.trashNoteFiles([note]);
      },
      { option, title: i18n.t('trash.deleteTitle'), confirmLabel: i18n.t('buttons.delete') }
    );
  }

  performNoteDeletion(note, { permanent = false } = {}) {
    if (!permanent) this.trashNotes([note]);
    this.notes = this.notes.filter((n) => n !== note);
    this.saveNotes();
    this.removeNoteReferences([note.id]);
    this.unlockedNotes.delete(String(note.id));

    this.updateNotesList();
    this.updateFoldersList();
    this.updateStats();

    // If the deleted note was open, follow the "on note delete" setting; deleted from the archive's
    // page, that page stays
    if (this.currentNote && this.currentNote.id === note.id) {
      if (this.currentScreen === 'archive') this.currentNote = null;
      else this.openAfterDelete([note.id]);
    }
    this.refreshArchivePage();

    this.showNotification(
      i18n.t(permanent || !this.canTrash(note) ? 'messages.noteDeleted' : 'trash.movedOne'),
      'success'
    );
  }

  // Remove reminders and notifications that point at deleted notes
  removeNoteReferences(noteIds) {
    const ids = new Set(Array.from(noteIds, (id) => String(id)));
    if (ids.size === 0) return;
    const keep = (item) =>
      item.noteId === null || item.noteId === undefined || !ids.has(String(item.noteId));

    this.reminders = this.reminders.filter(keep);
    this.notifications = this.notifications.filter(keep);
    this.saveReminders();
    this.saveNotifications();

    this.updateRemindersView();
    this.updateNotificationsView();
    this.updateNoteRemindersDisplay();
    this.updateActiveRemindersCount();
    this.updateActiveNotificationsCount();
  }

  // Action button functions
  async toggleFavorite(noteId) {
    const note = this.notes.find((n) => n.id === noteId);
    if (!note) return;

    note.isFavorite = !note.isFavorite;
    // Not an edit: "last edited" stays as it was

    await this.saveNotes();
    if (this.currentNote?.id === noteId) this.updateFavoriteButtons();

    // Only update the specific folder if note is in a folder, otherwise update main list
    if (note.folderId) {
      this.updateSpecificFolder(note.folderId);
    } else {
      this.updateNotesList();
    }
    // Keep the current filter selected after toggling metadata

    const message = note.isFavorite
      ? i18n.t('messages.addedToFavorites')
      : i18n.t('messages.removedFromFavorites');
    this.showNotification(message, 'success');
  }

  async togglePin(noteId) {
    const note = this.notes.find((n) => n.id === noteId);
    if (!note) return;

    // No more than the pin limit (notes and folders together)
    if (!note.isPinned && !this.canPinMore()) return;

    this.setPinned(note, !note.isPinned);
    // Not an edit: "last edited" stays as it was

    await this.saveNotes();

    // Only update the specific folder if note is in a folder, otherwise update main list
    if (note.folderId) {
      this.updateSpecificFolder(note.folderId);
    } else {
      this.updateNotesList();
    }

    // If viewing favorites, refresh it to reflect pin changes where applicable
    if (this.currentFilter === 'favorites') this.updateNotesList();

    const message = note.isPinned ? i18n.t('messages.notePinned') : i18n.t('messages.noteUnpinned');
    this.showNotification(message, 'success');
  }

  // Save/cancel in the editor and the action buttons of the viewer
  setupNoteActionEvents() {
    this.readViewBtn?.addEventListener('click', () => this.finishEditing());

    this.editNoteBtn.addEventListener('click', () => this.editCurrentNote());

    this.deleteNoteBtn.addEventListener('click', () => this.deleteCurrentNote());

    this.favoriteViewBtn.addEventListener('click', () => this.toggleFavoriteView());

    this.duplicateNoteBtn.addEventListener('click', () => this.duplicateNote());

    this.exportNoteBtn.addEventListener('click', () => this.showExportModal());

    document
      .getElementById('saveAsFileBtn')
      ?.addEventListener('click', () => this.saveNoteAsFile());
  }
}
