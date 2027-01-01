// The archive: notes and folders kept out of the note list (and its search and filters) without
// deleting them. They have a page of their own, open like any note and come back with "Unarchive".
// An archived folder goes with the folders and notes in it; its notes keep archivedWithFolder, so
// taking the folder out brings back those notes (and not ones archived on their own).

import { i18n } from '../i18n.js';

export class ArchiveFeature {
  // Archive or bring back notes; an archived note is no longer pinned
  async setArchived(notes, archived) {
    // A file note is not archived (it is its file, kept where the file is)
    if (archived) notes = notes.filter((n) => !this.isFileNote(n));
    if (!notes.length) return;
    const undo = this.archiveUndo(notes);
    notes.forEach((note) => {
      note.isArchived = archived;
      if (archived) this.setPinned(note, false);
      if (!archived) {
        delete note.archivedWithFolder;
        // Its folder is still in the archive: it comes back to the top of the list
        if (note.folderId && this.isFolderArchived(note.folderId)) {
          note.folderId = null;
          delete note.order;
        }
      }
    });
    await this.saveNotes();
    this.updateNotesList();
    this.updateFoldersList();
    this.updateStats();
    if (!this.archiveScreen.classList.contains('hidden')) this.renderArchiveScreen();
    this.updateArchiveView();
    this.archiveToast(
      archived,
      notes.length === 1
        ? this.displayTitle(notes[0])
        : i18n.t('tags.notesCount', { count: notes.length }),
      undo
    );
  }

  // What went into the archive or came out of it, with "Undo"
  archiveToast(archived, name, undo) {
    this.showNotification(i18n.t(archived ? 'archive.movedIn' : 'archive.movedOut'), 'success', {
      notice: {
        icon: 'fa-box-archive',
        tone: 'var(--text-secondary)',
        sub: name,
        action: {
          icon: 'fa-rotate-left',
          label: i18n.t('messages.undo'),
          look: 'plain',
          run: undo,
        },
      },
    });
  }

  // Keeps what the archive changes in notes (and a folder), and gives the function that puts it back
  archiveUndo(notes, folder = null) {
    const keys = [
      'isArchived',
      'archivedAt',
      'archivedWithFolder',
      'isPinned',
      'pinnedAt',
      'pinOrder',
      'folderId',
      'parentId',
      'order',
    ];
    const keep = (item) => ({
      id: item.id,
      was: Object.fromEntries(keys.filter((key) => key in item).map((key) => [key, item[key]])),
    });
    const before = { notes: notes.map(keep), folders: folder ? [keep(folder)] : [] };
    return async () => {
      Object.entries(before).forEach(([list, kept]) =>
        kept.forEach(({ id, was }) => {
          const item = this[list].find((x) => x.id === id);
          if (!item) return;
          keys.forEach((key) => delete item[key]);
          Object.assign(item, was);
        })
      );
      if (folder) await this.saveFolders();
      await this.saveNotes();
      this.afterArchiveChange();
      this.showNotification(i18n.t('messages.undone'), 'success');
    };
  }

  // The folder or one it is in is archived
  isFolderArchived(folderId) {
    return this.folderChain(folderId).some((f) => f.isArchived);
  }

  async archiveFolder(folder) {
    if (!folder || folder.isArchived || this.blockedByFolderLock(folder.id)) return;
    const inside = new Set([folder.id, ...this.folderDescendantIds(folder.id)]);
    const undo = this.archiveUndo(
      this.notes.filter((note) => inside.has(note.folderId)),
      folder
    );
    this.notes.forEach((note) => {
      if (!note.folderId || !inside.has(note.folderId) || note.isArchived) return;
      note.isArchived = true;
      note.archivedWithFolder = folder.id;
      this.setPinned(note, false);
    });
    if (folder.isPinned) this.setPinned(folder, false);
    folder.isArchived = true;
    folder.archivedAt = new Date().toISOString();
    await this.saveFolders();
    await this.saveNotes();
    this.afterArchiveChange();
    this.archiveToast(true, this.folderDisplayName(folder), undo);
  }

  async unarchiveFolder(folder) {
    if (!folder?.isArchived) return;
    const undo = this.archiveUndo(
      this.notes.filter((note) => note.archivedWithFolder === folder.id),
      folder
    );
    folder.isArchived = false;
    delete folder.archivedAt;
    // In a folder that is still archived: it comes back to the top of the list
    if (this.folderParentId(folder) && this.isFolderArchived(this.folderParentId(folder))) {
      delete folder.parentId;
      delete folder.order;
    }
    this.notes.forEach((note) => {
      if (note.archivedWithFolder !== folder.id) return;
      note.isArchived = false;
      delete note.archivedWithFolder;
    });
    await this.saveFolders();
    await this.saveNotes();
    this.afterArchiveChange();
    this.archiveToast(false, this.folderDisplayName(folder), undo);
  }

  afterArchiveChange() {
    this.updateNotesList();
    this.updateFoldersList();
    this.updateStats();
    if (!this.archiveScreen.classList.contains('hidden')) this.renderArchiveScreen();
    this.updateArchiveView();
  }

  toggleArchive(noteId) {
    const note = this.notes.find((n) => n.id === noteId);
    if (note) return this.setArchived([note], !note.isArchived);
  }

  showArchiveScreen() {
    this.showScreen('archive');
    this.renderArchiveScreen();
  }

  // The notes archived on their own and the archived folders (each with its notes), the latest
  // first (see note-shelf.js): open one, take it out of the archive, or delete it
  renderArchiveScreen() {
    // Folders archived themselves (not those inside an archived folder: they go with it)
    const folders = this.folders.filter(
      (f) =>
        f.isArchived && !(this.folderParentId(f) && this.isFolderArchived(this.folderParentId(f)))
    );
    const notes = this.notes.filter(
      (note) =>
        note.isArchived &&
        !this.isNoteHiddenByFolderLock(note) &&
        !(note.folderId && this.isFolderArchived(note.folderId))
    );
    const items = [
      ...notes.map((note) => this.shelfNote(note)),
      ...folders.map((folder) => this.shelfFolder(folder)),
    ].sort((a, b) => new Date(b.edited || 0) - new Date(a.edited || 0));
    const locale = this.getLocale();
    this.renderNoteShelf({
      kind: 'archive',
      list: this.archiveList,
      items,
      columns: [i18n.t('archive.columnWords'), i18n.t('archive.columnEdited')],
      cells: (item) => [
        { text: item.words.toLocaleString(locale) },
        {
          text: this.shelfDate(item.edited),
          title: item.archived
            ? i18n.t('archive.archivedAt', { date: this.shelfDate(item.archived) })
            : '',
        },
      ],
      openLabel: i18n.t('todos.openNote'),
      open: (item) => this.openNote(item.note),
      actions: (item) => [
        {
          key: 'restore',
          icon: 'fa-box-open',
          label: i18n.t('archive.unarchive'),
          run: () =>
            item.folder ? this.unarchiveFolder(item.folder) : this.setArchived([item.note], false),
        },
        ...(item.folder
          ? []
          : [
              {
                key: 'delete',
                icon: 'fa-trash',
                label: i18n.t('buttons.delete'),
                danger: true,
                run: () => this.deleteNoteById(item.note.id),
              },
            ]),
      ],
    });
    if (!items.length)
      this.archiveList.replaceChildren(
        this.emptyPage('fa-box-archive', i18n.t('archive.empty'), i18n.t('archive.emptyHint'), [
          this.toNotesAction(),
        ])
      );
  }

  // An archived folder on the page: its color and its notes (not those of a locked folder, which
  // cannot be read now)
  shelfFolder(folder) {
    const ids = new Set([folder.id, ...this.folderDescendantIds(folder.id)]);
    const at = (note) => note.updatedAt || note.createdAt;
    const inside = this.notes
      .filter((n) => n.folderId && ids.has(n.folderId) && !this.isNoteHiddenByFolderLock(n))
      .sort((a, b) => new Date(at(b)) - new Date(at(a)));
    const tone = this.toneColor(folder.color);
    return {
      id: folder.id,
      folder,
      title: this.folderDisplayName(folder),
      box: folder.id,
      place: '',
      boxTone: tone,
      tone,
      words: inside.reduce((sum, note) => sum + (note.wordCount || 0), 0),
      edited: inside.length ? at(inside[0]) : folder.archivedAt,
      archived: folder.archivedAt,
      inside,
    };
  }

  // The viewer shows whether the open note is archived, and its button archives or brings it back
  updateArchiveView() {
    const archived = !!this.currentNote?.isArchived;
    this.viewerArchived?.classList.toggle('hidden', !archived);
    if (this.archiveViewBtn) {
      const key = archived ? 'archive.unarchive' : 'archive.archive';
      const text = this.archiveViewBtn.querySelector('span');
      // Its words in the viewer's menu (kept on it, so a language change follows)
      if (text) {
        text.dataset.i18n = key;
        text.textContent = i18n.t(key);
      }
      this.archiveViewBtn.classList.toggle('active', archived);
      this.archiveViewBtn.querySelector('i').className =
        `fas ${archived ? 'fa-box-open' : 'fa-box-archive'}`;
    }
  }

  setupArchive() {
    this.setupNoteShelf();
    this.archiveNavBtn?.addEventListener('click', () =>
      this.toggleScreenFromButton('archive', () => this.showArchiveScreen())
    );
    this.archiveViewBtn?.addEventListener('click', () => {
      if (this.currentNote) this.toggleArchive(this.currentNote.id);
    });
    this.archiveFolderMenuItem?.addEventListener('click', () => {
      const folder = this.folderById(this.selectedFolderId);
      this.hideContextMenu();
      this.archiveFolder(folder);
    });
  }
}
