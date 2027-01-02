// "Recently deleted": a deleted note waits here for 14 days, then goes for good. It can be put
// back (into its folder if that is still there, else at the top of the list) or deleted for good
// before then. File notes (a note of a real .md/.txt/.html file) never come here: their text is
// their file's, and deleting them only takes them out of Capnote.
//
// How the 14 days are kept: every entry has the moment it was deleted (deletedAt). On every start,
// and every hour while the app runs, the entries older than 14 days are dropped and the list is
// saved. A note's images and attached files stay in the uploads while its entry is here (the
// uploads cleanup keeps what the deleted notes use), and go with the next cleanup after it.
// A locked note is kept as it is stored: encrypted, so it is no easier to read here.
// Its reminders wait with it (in its entry): they do not come due while it is here, and come back
// with it when it is put back; deleted for good, they go with it.

import { i18n } from '../i18n.js';

export const TRASH_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const PURGE_EVERY_MS = 60 * 60 * 1000;

export class DeletedNotesFeature {
  loadTrash() {
    const stored = this.storedData?.trash;
    this.trash = Array.isArray(stored) ? stored.filter((e) => e && e.note && e.deletedAt) : [];
    this.purgeTrash({ save: true });
  }

  async saveTrash() {
    await this.persist('trash', this.trash, 'messages.notesSaveError');
    this.updateTrashCount();
  }

  // The notes in the list that would come here on delete (not file notes)
  canTrash(note) {
    return !!note && !this.isFileNote(note);
  }

  // Put notes into the trash, as they are stored (a locked note encrypted); gives their entries
  trashNotes(notes) {
    const now = new Date().toISOString();
    const entries = notes
      .filter((n) => this.canTrash(n))
      .map((note) => {
        const [stored] = this.serializeNotesList([note]);
        const folder = note.folderId ? this.folders.find((f) => f.id === note.folderId) : null;
        const reminders = (this.reminders || []).filter(
          (r) => r.noteId !== null && r.noteId !== undefined && String(r.noteId) === String(note.id)
        );
        return {
          note: JSON.parse(JSON.stringify(stored)),
          deletedAt: now,
          folderName: folder ? this.folderDisplayName(folder) : null,
          ...(reminders.length ? { reminders: JSON.parse(JSON.stringify(reminders)) } : {}),
        };
      });
    if (!entries.length) return entries;
    this.trash = [...entries, ...(this.trash || [])];
    this.saveTrash();
    if (this.currentScreen === 'trash') this.renderTrashScreen();
    return entries;
  }

  // "Undo" on the toast of notes just deleted: they come back as they were
  trashUndo(entries) {
    return {
      icon: 'fa-rotate-left',
      label: i18n.t('messages.undo'),
      look: 'plain',
      run: async () => {
        let all = true;
        // The last first: each goes to the top, so they end in the order they had
        for (const entry of [...entries].reverse()) {
          if (!this.trash.includes(entry)) continue;
          if (!(await this.restoreFromTrash(entry, { undo: true }))) all = false;
        }
        if (all) this.showNotification(i18n.t('messages.undone'), 'success');
      },
    };
  }

  daysLeft(entry) {
    const gone = new Date(entry.deletedAt).getTime() + TRASH_DAYS * DAY_MS;
    return Math.max(0, Math.ceil((gone - Date.now()) / DAY_MS));
  }

  // Drop what has been here for 14 days or more
  purgeTrash({ save = true } = {}) {
    const limit = Date.now() - TRASH_DAYS * DAY_MS;
    const before = (this.trash || []).length;
    this.trash = (this.trash || []).filter((e) => new Date(e.deletedAt).getTime() > limit);
    if (save && this.trash.length !== before) {
      this.saveTrash();
      if (this.currentScreen === 'trash') this.renderTrashScreen();
    }
  }

  // Put a deleted note back: into its folder if it still exists, else at the top of the list. Undone
  // right after it was deleted (undo), it keeps its place and its pin, and the toast is the caller's.
  async restoreFromTrash(entry, { undo = false } = {}) {
    const note = { ...entry.note };
    const folder = note.folderId ? this.folders.find((f) => f.id === note.folderId) : null;
    // A note locked with its folder's password can only go back into that folder
    if (note.lockedByFolder && !folder) {
      this.showNotification(i18n.t('trash.cannotRestoreLocked'), 'warning');
      return false;
    }
    // Its folder was locked after it was deleted and is not open: put back there it would stay
    // unencrypted, out of the folder's lock. The folder is opened first.
    if (folder && !note.isLocked && this.isFolderLockedForView(folder.id)) {
      this.showNotification(i18n.t('trash.openLockedFolderFirst'), 'warning');
      return false;
    }
    if (!folder) note.folderId = null;
    if (!undo) {
      delete note.order;
      note.isPinned = false;
      delete note.pinnedAt;
    }
    // Its folder was archived meanwhile: it is archived with the folder (as the notes in it are)
    // and shows with it in the archive
    // (archived with a folder that has come back since: it comes back too)
    if (note.archivedWithFolder) {
      note.isArchived = false;
      delete note.archivedWithFolder;
    }
    const archivedWith = this.archiveWithFolder(note);
    // Its id may have been taken meanwhile (a restored backup): it gets a new one
    if (this.notes.some((n) => String(n.id) === String(note.id))) note.id = this.newId();
    this.trash = this.trash.filter((e) => e !== entry);
    this.notes.unshift(note);
    this.restoreTrashedReminders(entry, note);
    await this.saveNotes();
    await this.saveTrash();
    this.updateNotesList();
    this.updateFoldersList();
    this.updateStats();
    this.renderTrashScreen();
    if (archivedWith) this.updateArchiveView?.();
    if (undo) {
      this.refreshArchivePage();
      return true;
    }
    this.showNotification(
      archivedWith
        ? i18n.t('trash.restoredToArchive', { name: this.folderDisplayName(archivedWith) })
        : i18n.t('trash.restored'),
      'success'
    );
    return true;
  }

  // The reminders the note had when it was deleted come back with it (pointing at its id now)
  restoreTrashedReminders(entry, note) {
    const saved = Array.isArray(entry.reminders) ? entry.reminders : [];
    if (!saved.length) return;
    const ids = new Set((this.reminders || []).map((r) => String(r.id)));
    saved.forEach((reminder) => {
      const copy = { ...reminder, noteId: note.id };
      if (ids.has(String(copy.id))) copy.id = this.newId();
      ids.add(String(copy.id));
      this.reminders.push(copy);
    });
    this.saveReminders();
    this.updateRemindersView?.();
    this.updateActiveRemindersCount?.();
    if (this.currentNote === note) this.updateNoteRemindersDisplay?.();
  }

  deleteFromTrash(entry) {
    const { note } = entry;
    const hidden = note.isLocked && this.settings?.hideLockedTitles;
    const asked = {
      name: hidden
        ? i18n.t('lockedNote.hiddenTitle')
        : note.title || i18n.t('messages.untitledNote'),
      signs: [this.confirmSign(note)],
      say: () => `${i18n.t('confirm.fromTrash')} ${i18n.t('confirm.noUndo')}`,
      hard: () => true,
      go: () => i18n.t('trash.deleteForGood'),
    };
    this.showConfirm(asked, async () => {
      this.trash = this.trash.filter((e) => e !== entry);
      await this.saveTrash();
      this.renderTrashScreen();
      this.showNotification(i18n.t('trash.deletedForGood'), 'success');
    });
  }

  emptyTrash() {
    if (!this.trash?.length) return;
    const asked = {
      name: i18n.t('confirm.trashName', { count: this.trash.length }),
      signs: this.trash.map(({ note }) => this.confirmSign(note)),
      say: () => `${i18n.t('confirm.trash')} ${i18n.t('confirm.noUndo')}`,
      hard: () => true,
      go: () => i18n.t('confirm.goTrash'),
    };
    this.showConfirm(asked, async () => {
      this.trash = [];
      await this.saveTrash();
      this.renderTrashScreen();
      this.showNotification(i18n.t('trash.emptied'), 'success');
    });
  }

  updateTrashCount() {
    const btn = document.getElementById('railTrashBtn');
    btn?.classList.toggle('has-items', !!this.trash?.length);
  }

  showTrashScreen() {
    this.showScreen('trash');
    this.purgeTrash();
    this.renderTrashScreen();
  }

  renderTrashScreen() {
    const list = document.getElementById('trashList');
    if (!list) return;
    document.getElementById('emptyTrashBtn')?.toggleAttribute('disabled', !this.trash?.length);
    // The last deleted first
    const items = (this.trash || [])
      .map((entry) => {
        const { note } = entry;
        const item = this.shelfNote(note);
        return {
          ...item,
          entry,
          title:
            note.isLocked && this.settings?.hideLockedTitles
              ? i18n.t('lockedNote.hiddenTitle')
              : note.title || i18n.t('messages.untitledNote'),
          place: item.place || entry.folderName || '',
          hidden: !!note.isLocked,
          date: entry.deletedAt,
        };
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    this.renderNoteShelf({
      kind: 'trash',
      list,
      items,
      columns: [i18n.t('trash.columnDeleted'), i18n.t('trash.columnGone')],
      cells: (item) => [
        { text: this.shelfDate(item.date) },
        {
          text: this.shelfDate(new Date(item.date).getTime() + TRASH_DAYS * DAY_MS),
          title: i18n.t('trash.daysLeft', { count: Math.max(1, this.daysLeft(item.entry)) }),
        },
      ],
      openLabel: i18n.t('messages.view'),
      open: (item) => this.showNotePreview(item.note, item.entry),
      actions: (item) => [
        {
          key: 'restore',
          icon: 'fa-rotate-left',
          label: i18n.t('trash.restore'),
          run: () => this.restoreFromTrash(item.entry),
        },
        {
          key: 'delete',
          icon: 'fa-trash',
          label: i18n.t('trash.deleteForGood'),
          danger: true,
          run: () => this.deleteFromTrash(item.entry),
        },
      ],
    });
    if (items.length) return;
    list.replaceChildren(
      this.emptyPage('fa-trash', i18n.t('trash.empty'), i18n.t('trash.emptyHint'), [
        this.toNotesAction(),
      ])
    );
  }

  // A deleted note read in a dialog: its title, when it was written, its text; and the way back
  showNotePreview(note, entry) {
    document.getElementById('notePreviewModal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'notePreviewModal';
    modal.className = 'modal note-preview-modal';
    modal.innerHTML = `<div class="modal-content note-preview"><div class="modal-header"><div class="modal-title"><h3></h3><small class="note-preview-meta"></small></div><button class="modal-close" type="button"><i class="fas fa-times"></i></button></div><div class="modal-body"><div class="formatted-content note-preview-body"></div></div><div class="modal-footer"><button type="button" class="btn btn-secondary note-preview-close"></button><button type="button" class="btn btn-primary note-preview-restore"><i class="fas fa-rotate-left"></i> <span></span></button></div></div>`;
    modal.querySelector('h3').textContent = note.title || i18n.t('messages.untitledNote');
    modal.querySelector('.note-preview-meta').textContent = new Date(
      note.createdAt || entry.deletedAt
    ).toLocaleString(this.getLocale(), {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const body = modal.querySelector('.note-preview-body');
    this.fillReadOnlyNote(body, note);
    const close = () => this.hideModal(modal);
    modal.querySelector('.note-preview-close').textContent = i18n.t('buttons.close');
    modal.querySelector('.note-preview-restore span').textContent = i18n.t('trash.restore');
    modal.querySelector('.modal-close').addEventListener('click', close);
    modal.querySelector('.note-preview-close').addEventListener('click', close);
    // Only a click that began outside the dialog closes it (not a text selection let go there)
    let pressedOutside = false;
    modal.addEventListener('mousedown', (e) => {
      pressedOutside = e.target === modal;
    });
    modal.addEventListener('click', (e) => pressedOutside && e.target === modal && close());
    modal.cancel = close;
    modal.querySelector('.note-preview-restore').addEventListener('click', () => {
      close();
      this.restoreFromTrash(entry);
    });
    document.body.appendChild(modal);
    this.showModal(modal);
  }

  setupDeletedNotes() {
    document
      .getElementById('railTrashBtn')
      ?.addEventListener('click', () =>
        this.toggleScreenFromButton('trash', () => this.showTrashScreen())
      );
    document.getElementById('emptyTrashBtn')?.addEventListener('click', () => this.emptyTrash());
    setInterval(() => this.purgeTrash(), PURGE_EVERY_MS);
    this.updateTrashCount();
  }
}
