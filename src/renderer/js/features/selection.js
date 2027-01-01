// Selecting several notes and folders with Ctrl/Cmd+click, the menu for the selection,
// and renaming a note in place

import { i18n } from '../i18n.js';

export class SelectionFeature {
  get hasSelection() {
    return this.selectedNoteIds.size + this.selectedFolderIds.size > 0;
  }

  // Ctrl/Cmd+click adds or removes a note or folder; the open note starts the selection
  // A selection holds notes or folders, never both: picking the other kind starts a new selection
  toggleSelection(kind, id) {
    const other = kind === 'folder' ? this.selectedNoteIds : this.selectedFolderIds;
    other.clear();
    if (
      kind === 'note' &&
      !this.selectedNoteIds.size &&
      this.currentNote &&
      this.notes.includes(this.currentNote)
    ) {
      this.selectedNoteIds.add(this.currentNote.id);
    }
    const set = kind === 'folder' ? this.selectedFolderIds : this.selectedNoteIds;
    if (set.has(id)) set.delete(id);
    else set.add(id);
    this.markSelection();
  }

  clearSelection() {
    if (!this.hasSelection) return;
    this.selectedNoteIds.clear();
    this.selectedFolderIds.clear();
    this.markSelection();
  }

  // Show the selection on the rows that are in the page now
  markSelection() {
    // While something is picked, the open note looks like any other row unless it is picked too
    document.body.classList.toggle('has-list-selection', this.hasSelection);
    document.querySelectorAll('.note-item[data-note-id]').forEach((row) => {
      row.classList.toggle('is-selected', this.selectedNoteIds.has(row.dataset.noteId));
    });
    document.querySelectorAll('.folder-item[data-folder-id]').forEach((row) => {
      row.classList.toggle('is-selected', this.selectedFolderIds.has(row.dataset.folderId));
    });
  }

  // Right-click on a selected row of a selection of two or more opens the selection menu
  showSelectionMenuIfSelected(x, y, kind, id) {
    const set = kind === 'folder' ? this.selectedFolderIds : this.selectedNoteIds;
    const count = this.selectedNoteIds.size + this.selectedFolderIds.size;
    if (!set.has(id) || count < 2) {
      this.clearSelection();
      return false;
    }
    this.hideNoteContextMenu();
    this.hideContextMenu();
    this.hideListContextMenu?.();

    const notes = this.notes.filter((n) => this.selectedNoteIds.has(n.id));
    const folders = this.folders.filter((f) => this.selectedFolderIds.has(f.id));
    const menu = this.selectionMenu;
    const item = (action) => menu.querySelector(`[data-action="${action}"]`);
    // Note actions only with notes in the selection, folder actions only with folders
    const allPinned = notes.length > 0 && notes.every((n) => n.isPinned);
    item('pin').hidden = notes.length === 0;
    // Locked notes cannot be read without their password, so they are not duplicated
    // nor are file notes (they are their files)
    item('duplicate').hidden = !notes.some(
      (n) => !this.isNoteLockedForView(n) && !this.isFileNote(n)
    );
    item('pin').querySelector('span').textContent = i18n.t(
      allPinned ? 'messages.unpinNote' : 'messages.pinNote'
    );
    const foldersPinned = folders.length > 0 && folders.every((f) => f.isPinned);
    item('pinFolders').hidden = folders.length === 0;
    item('pinFolders').querySelector('span').textContent = i18n.t(
      foldersPinned ? 'folders.unpin' : 'folders.pin'
    );
    // Favorite: adds all unless every selected note already is one
    const allFavorite = notes.length > 0 && notes.every((n) => n.isFavorite);
    item('favorite').hidden = notes.length === 0;
    item('favorite').querySelector('span').textContent = i18n.t(
      allFavorite ? 'messages.removeFromFavorites' : 'messages.addToFavorites'
    );
    item('unfile').hidden = !notes.some((n) => n.folderId);
    item('archive').hidden = !notes.some((n) => !this.isFileNote(n));
    item('delete').querySelector('span').textContent = i18n.t('selection.delete', { count });

    this.positionMenu(menu, x, y);
    return true;
  }

  hideSelectionMenu() {
    this.selectionMenu?.classList.add('hidden');
  }

  // Pin the selected notes (or unpin them if all are pinned), up to the pin limit
  async pinSelection() {
    const notes = this.notes.filter((n) => this.selectedNoteIds.has(n.id));
    const value = !notes.every((n) => n.isPinned);
    if (value) {
      const toPin = notes.filter((n) => !n.isPinned);
      if (!this.canPinMore(toPin.length)) return;
      toPin.forEach((n) => {
        this.setPinned(n, true);
      });
    } else {
      notes.forEach((n) => {
        this.setPinned(n, false);
      });
    }
    await this.saveNotes();
    this.updateNotesList();
    this.updateFoldersList();
    this.markSelection();
    this.showNotification(
      i18n.t(value ? 'messages.notePinned' : 'messages.noteUnpinned'),
      'success'
    );
  }

  async favoriteSelection() {
    const notes = this.notes.filter((n) => this.selectedNoteIds.has(n.id));
    const value = !notes.every((n) => n.isFavorite);
    notes.forEach((n) => {
      n.isFavorite = value;
    });
    await this.saveNotes();
    if (this.currentNote && this.selectedNoteIds.has(this.currentNote.id)) {
      this.updateFavoriteButtons();
    }
    this.updateNotesList();
    this.updateFoldersList();
    this.markSelection();
    this.showNotification(
      i18n.t(value ? 'messages.addedToFavorites' : 'messages.removedFromFavorites'),
      'success'
    );
  }

  async unfileSelection() {
    this.notes.forEach((n) => {
      if (this.selectedNoteIds.has(n.id) && n.folderId) {
        n.folderId = null;
        delete n.order;
      }
    });
    await this.saveNotes();
    this.updateNotesList();
    this.updateFoldersList();
    this.markSelection();
  }

  // Delete the selected notes and folders (with the notes inside them), after a confirmation
  // Delete notes and folders with the notes in them. A locked note that is not open is not deleted
  // without its password: it stays, and if its folder goes it moves to the root list.
  removeNotesAndFolders(noteIdList, folderIdList, { permanent = false } = {}) {
    // A folder goes with the folders inside it
    const folderIds = new Set(folderIdList.flatMap((id) => [id, ...this.folderDescendantIds(id)]));
    // A locked folder that is not open (or one inside a deleted folder) is not deleted without its
    // password: nothing is, its notes would be left encrypted with a folder that is gone
    if ([...folderIds].some((id) => this.isFolderLockedForView(id))) {
      this.showNotification(i18n.t('folderLock.unlockSubfolderFirst'), 'warning');
      return { deleted: 0, kept: 0, blocked: true };
    }
    const noteIds = new Set(noteIdList);
    this.notes.forEach((n) => {
      if (n.folderId && folderIds.has(n.folderId)) noteIds.add(n.id);
    });
    const kept = this.notes.filter((n) => noteIds.has(n.id) && this.isNoteLockedForView(n));
    kept.forEach((n) => {
      noteIds.delete(n.id);
      if (n.folderId && folderIds.has(n.folderId)) n.folderId = null;
    });

    const trashed = permanent ? [] : this.trashNotes(this.notes.filter((n) => noteIds.has(n.id)));
    this.notes = this.notes.filter((n) => !noteIds.has(n.id));
    this.folders = this.folders.filter((f) => !folderIds.has(f.id));
    this.removeNoteReferences([...noteIds]);
    noteIds.forEach((id) => this.unlockedNotes.delete(String(id)));
    this.selectedNoteIds.clear();
    this.selectedFolderIds.clear();
    this.saveNotes();
    this.saveFolders();
    this.updateNotesList();
    this.updateFoldersList();
    this.updateStats();

    if (this.currentNote && noteIds.has(this.currentNote.id)) this.openAfterDelete([...noteIds]);
    if (kept.length) {
      this.showNotification(i18n.t('selection.lockedKept', { count: kept.length }), 'warning');
    }
    return { deleted: noteIds.size + folderIds.size, kept: kept.length, trashed };
  }

  // The Delete key: asks about the picked notes and folders, else about the note that is open to
  // be read. Not while something is typed, a menu is open or an earlier version is shown.
  deleteByKey(e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const active = document.activeElement;
    if (active?.isContentEditable || active?.matches?.('input, textarea, select')) return;
    if (document.querySelector('.context-menu:not(.hidden), .sort-dropdown:not(.hidden)')) return;
    if (this.isPaletteOpen?.()) return;
    if (this.hasSelection) {
      e.preventDefault();
      this.deleteSelection();
    } else if (this.currentNote && this.isViewerOpen() && !this.versionPreview) {
      e.preventDefault();
      this.deleteCurrentNote();
    }
  }

  deleteSelection() {
    const folderIds = new Set(this.selectedFolderIds);
    const noteIds = new Set(this.selectedNoteIds);
    // The notes in the selected folders and in the folders inside them
    const inside = new Set([...folderIds].flatMap((id) => [id, ...this.folderDescendantIds(id)]));
    const inFolders = this.notes.filter((n) => n.folderId && inside.has(n.folderId));
    inFolders.forEach((n) => noteIds.add(n.id));
    if (!noteIds.size && !folderIds.size) return;
    // A locked folder is opened before it can be deleted
    if (
      [...folderIds].some((id) => this.blockedByFolderLock(id) || this.blockedByLockedSubfolder(id))
    )
      return;

    // File notes among them can take their files with them (to the Recycle Bin); file notes cannot
    // be locked, so all of them are deleted. A locked note that is not open stays. The other notes
    // go to the deleted notes, unless they are deleted for good.
    const all = this.notes.filter((n) => noteIds.has(n.id));
    const fileNotes = all.filter((n) => this.isFileNote(n));
    const locked = all.filter((n) => this.isNoteLockedForView(n)).length;
    const plain = all.length - fileNotes.length - locked;
    const asked = this.selectionQuestion(
      this.notes.filter((n) => this.selectedNoteIds.has(n.id)),
      this.folders.filter((f) => folderIds.has(f.id)),
      { plain, files: fileNotes.length, locked, folderCount: inside.size }
    );

    this.showConfirm(asked, (first, second) => {
      // The choices in the order they show: the deleted-notes one first when both are there
      const forGood = plain ? first : false;
      const filesToo = fileNotes.length ? (plain ? second : first) : false;
      const { deleted, kept, blocked, trashed } = this.removeNotesAndFolders(
        [...noteIds],
        [...folderIds],
        {
          permanent: forGood,
        }
      );
      if (!kept && !blocked) {
        // It can be undone when all that went is in the deleted notes (a folder is not kept there)
        const undo = trashed.length === deleted;
        this.showNotification(
          i18n.t(undo ? 'trash.movedOne' : 'selection.deleted', { count: deleted }),
          'success',
          undo
            ? {
                notice: {
                  icon: 'fa-trash',
                  tone: 'var(--text-secondary)',
                  sub:
                    deleted === 1
                      ? this.displayTitle(trashed[0].note)
                      : i18n.t('tags.notesCount', { count: deleted }),
                  action: this.trashUndo(trashed),
                },
              }
            : {}
        );
      }
      if (filesToo) this.trashNoteFiles(fileNotes);
    });
  }

  // Double-click on a note row: edit its title right there. Enter or leaving the field saves,
  // Escape keeps the old title.
  startRenameNote(note, row) {
    // A file note's title is its file's name
    if (this.isFileNote(note)) return;
    if (this.isNoteTitleHidden(note)) return;
    if (this.isNoteLockedForView(note)) return;
    // The open editor already has the title field
    if (this.currentNote === note && this.isEditorOpen()) {
      this.noteTitle.focus();
      this.noteTitle.select();
      return;
    }
    // Opening the note on the first click may have redrawn the list
    if (!row.isConnected) row = document.querySelector(`.note-item[data-note-id="${note.id}"]`);
    const titleEl = row?.querySelector('.note-item-title');
    if (!titleEl || row.querySelector('.note-rename-input')) return;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'note-rename-input';
    input.value = note.title || '';
    input.maxLength = 200;
    titleEl.replaceWith(input);
    // The field in the note's own color or its folder's; without one it is gray
    row.style.setProperty('--rename-tone', this.noteTone(note) || 'var(--text-muted)');
    row.draggable = false;
    row.classList.add('is-renaming');
    input.focus();
    input.select();

    let done = false;
    const finish = async (save) => {
      if (done) return;
      done = true;
      const title = input.value.trim();
      if (save && title && title !== note.title) {
        this.recordHistory(note);
        note.title = title;
        note.updatedAt = new Date().toISOString();
        await this.saveNotes();
        // A locked note keeps its title encrypted too (when titles of locked notes are hidden)
        if (note.isLocked) this.resealNote(note);
        if (this.currentNote === note && this.isViewerOpen()) this.displayNote(note);
        this.updateRemindersView?.();
      }
      this.updateNotesList();
      this.updateFoldersList();
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(true);
      else if (e.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', () => finish(true));
    // Clicks in the field must not open the note or start a drag
    ['click', 'dblclick', 'mousedown'].forEach((type) =>
      input.addEventListener(type, (e) => e.stopPropagation())
    );
  }

  // Whether a pointer event landed on the text of an element, not on the empty part of it (a name
  // fills its row up to the count and the arrow): only a double-click on a name renames
  isOnTextOf(element, e) {
    if (!element) return false;
    const range = document.createRange();
    range.selectNodeContents(element);
    const rect = range.getBoundingClientRect();
    return (
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom
    );
  }

  // Double-click on a folder: edit its name in its row, like a note's title
  startRenameFolder(folder, row) {
    const nameEl = row.querySelector('.nav-text');
    if (!nameEl || row.querySelector('.note-rename-input')) return;
    // A hidden name is not shown to be changed: the folder is opened first
    if (this.isFolderNameHidden(folder) && this.blockedByFolderLock(folder.id)) return;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'note-rename-input';
    input.value = folder.name || '';
    input.maxLength = 50;
    nameEl.replaceWith(input);
    // The field in the folder's color
    row.style.setProperty('--rename-tone', this.toneColor(folder.color));
    row.draggable = false;
    row.classList.add('is-renaming');
    input.focus();
    input.select();

    let done = false;
    const finish = async (save) => {
      if (done) return;
      done = true;
      const name = input.value.trim();
      // Only folders side by side (in the same folder) cannot share a name, as when one is made
      const taken = this.childFolders(this.folderParentId(folder)).some(
        (f) => f.id !== folder.id && f.name.toLowerCase() === name.toLowerCase()
      );
      if (save && name && name !== folder.name) {
        if (taken) {
          this.showNotification(i18n.t('messages.folderNameExists'), 'warning');
        } else {
          folder.name = name;
          await this.resealFolderName(folder);
          await this.saveFolders();
          this.showNotification(i18n.t('messages.folderRenamed', { name }), 'success');
        }
      }
      this.updateFoldersList();
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(true);
      else if (e.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', () => finish(true));
    // Clicks in the field must not open or close the folder or start a drag
    ['click', 'dblclick', 'mousedown'].forEach((type) =>
      input.addEventListener(type, (e) => e.stopPropagation())
    );
  }

  setupSelectionEvents() {
    this.selectionMenu.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action]');
      if (!item) return;
      e.stopPropagation();
      this.hideSelectionMenu();
      const actions = {
        favorite: () => this.favoriteSelection(),
        pin: () => this.pinSelection(),
        duplicate: () =>
          this.duplicateNotes(this.notes.filter((n) => this.selectedNoteIds.has(n.id))),
        pinFolders: () => this.togglePinFolders([...this.selectedFolderIds]),
        unfile: () => this.unfileSelection(),
        archive: () => {
          const notes = this.notes.filter((n) => this.selectedNoteIds.has(n.id));
          this.clearSelection();
          this.setArchived(notes, true);
        },
        delete: () => this.deleteSelection(),
      };
      actions[item.dataset.action]?.();
    });
    const close = () => this.hideSelectionMenu();
    document.addEventListener('click', close);
    // A click on an empty part of the list clears the selection
    this.sidebarContent?.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey) return;
      if (!e.target.closest('.note-item, .folder-item, .nav-section-header, .sort-dropdown')) {
        this.clearSelection();
      }
    });
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    this.sidebarContent?.addEventListener('scroll', close, { passive: true });
    document.addEventListener('contextmenu', (e) => {
      if (!e.target.closest('.note-item, .folder-item')) close();
    });
  }
}
