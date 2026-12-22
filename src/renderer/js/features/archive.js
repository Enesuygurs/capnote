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
    this.showNotification(
      i18n.t(archived ? 'archive.archived' : 'archive.unarchived', { count: notes.length }),
      'success'
    );
  }

  // The folder or one it is in is archived
  isFolderArchived(folderId) {
    return this.folderChain(folderId).some((f) => f.isArchived);
  }

  async archiveFolder(folder) {
    if (!folder || folder.isArchived || this.blockedByFolderLock(folder.id)) return;
    const inside = new Set([folder.id, ...this.folderDescendantIds(folder.id)]);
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
    this.showNotification(
      i18n.t('archive.folderArchived', { name: this.folderDisplayName(folder) }),
      'success'
    );
  }

  async unarchiveFolder(folder) {
    if (!folder?.isArchived) return;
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
    this.showNotification(
      i18n.t('archive.folderUnarchived', { name: this.folderDisplayName(folder) }),
      'success'
    );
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
  // first, on the shelf (see note-shelf.js): open one, take it out of the archive, or delete it
  renderArchiveScreen() {
    const list = this.archiveList;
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
    if (!notes.length && !folders.length) {
      list.innerHTML = `<div class="empty-state empty-state-large"><i class="fas fa-box-archive"></i><p>${i18n.t('archive.empty')}</p></div>`;
      return;
    }
    const items = [
      ...notes.map((note) =>
        this.shelfNote(note, {
          place: i18n.t('dashboard.weekNoFolder'),
          date: note.updatedAt || note.createdAt,
        })
      ),
      ...folders.map((folder) => this.shelfFolder(folder)),
    ];
    // A note in a folder is under its folder's name
    items.forEach((item) => {
      const folder = item.note?.folderId ? this.folderById(item.note.folderId) : null;
      if (folder) item.place = this.folderDisplayName(folder);
    });
    items.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    const unarchive = (item) =>
      item.folder ? this.unarchiveFolder(item.folder) : this.setArchived([item.note], false);
    this.renderNoteShelf({
      kind: 'archive',
      box: list,
      items,
      open: (item) => this.openNote(item.note),
      restore: { icon: 'fa-box-open', label: i18n.t('archive.unarchive'), run: unarchive },
      actions: (item) => [
        {
          key: 'unarchive',
          icon: 'fa-box-open',
          label: i18n.t('archive.unarchive'),
          look: 'btn-primary',
          run: () => unarchive(item),
        },
        ...(item.folder
          ? []
          : [
              {
                key: 'open',
                icon: 'fa-eye',
                label: i18n.t('messages.view'),
                look: 'btn-tinted',
                run: () => this.openNote(item.note),
              },
              {
                key: 'delete',
                icon: 'fa-trash',
                label: i18n.t('buttons.delete'),
                look: 'btn-icon btn-icon-sm btn-icon-danger',
                iconOnly: true,
                run: () => this.deleteNoteById(item.note.id),
              },
            ]),
      ],
    });
  }

  // An archived folder on the shelf: its color and its notes (not those of a locked folder, which
  // cannot be read now)
  shelfFolder(folder) {
    const inside = new Set([folder.id, ...this.folderDescendantIds(folder.id)]);
    return {
      id: folder.id,
      folder,
      title: this.folderDisplayName(folder),
      place: i18n.t('archive.folders'),
      tone: this.toneColor(folder.color),
      words: 0,
      tags: [],
      date: folder.archivedAt,
      inside: this.notes
        .filter((n) => n.folderId && inside.has(n.folderId) && !this.isNoteHiddenByFolderLock(n))
        .sort(
          (a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt)
        ),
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
