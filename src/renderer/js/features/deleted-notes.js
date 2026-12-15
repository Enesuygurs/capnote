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

  // Put notes into the trash, as they are stored (a locked note encrypted)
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
    if (!entries.length) return;
    this.trash = [...entries, ...(this.trash || [])];
    this.saveTrash();
    if (this.currentScreen === 'trash') this.renderTrashScreen();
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

  // Put a deleted note back: into its folder if it still exists, else at the top of the list
  async restoreFromTrash(entry) {
    const note = { ...entry.note };
    const folder = note.folderId ? this.folders.find((f) => f.id === note.folderId) : null;
    // A note locked with its folder's password can only go back into that folder
    if (note.lockedByFolder && !folder) {
      this.showNotification(i18n.t('trash.cannotRestoreLocked'), 'warning');
      return;
    }
    // Its folder was locked after it was deleted and is not open: put back there it would stay
    // unencrypted, out of the folder's lock. The folder is opened first.
    if (folder && !note.isLocked && this.isFolderLockedForView(folder.id)) {
      this.showNotification(i18n.t('trash.openLockedFolderFirst'), 'warning');
      return;
    }
    if (!folder) note.folderId = null;
    delete note.order;
    note.isPinned = false;
    delete note.pinnedAt;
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
    this.showNotification(
      archivedWith
        ? i18n.t('trash.restoredToArchive', { name: this.folderDisplayName(archivedWith) })
        : i18n.t('trash.restored'),
      'success'
    );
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
    const forGood = {
      title: i18n.t('trash.deleteForGood'),
      confirmLabel: i18n.t('buttons.delete'),
    };
    this.showConfirm(
      i18n.t('trash.confirmDeleteOne'),
      async () => {
        this.trash = this.trash.filter((e) => e !== entry);
        await this.saveTrash();
        this.renderTrashScreen();
        this.showNotification(i18n.t('trash.deletedForGood'), 'success');
      },
      forGood
    );
  }

  emptyTrash() {
    if (!this.trash?.length) return;
    this.showConfirm(
      i18n.t('trash.confirmEmpty', { count: this.trash.length }),
      async () => {
        this.trash = [];
        await this.saveTrash();
        this.renderTrashScreen();
        this.showNotification(i18n.t('trash.emptied'), 'success');
      },
      { title: i18n.t('trash.emptyAll'), confirmLabel: i18n.t('buttons.delete') }
    );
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
    list.replaceChildren();
    document.getElementById('emptyTrashBtn')?.toggleAttribute('disabled', !this.trash?.length);
    if (!this.trash?.length) {
      list.innerHTML = `<div class="empty-state empty-state-large"><i class="fas fa-trash-can"></i><p></p></div>`;
      list.querySelector('p').textContent = i18n.t('trash.empty');
      return;
    }
    const locale = this.getLocale();
    this.trash.forEach((entry) => {
      const note = entry.note;
      const card = document.createElement('div');
      card.className = 'list-card trash-note';
      card.innerHTML = `<div class="list-card-main"><div class="list-card-title"></div><div class="list-card-meta"></div></div><div class="list-card-actions"><button class="btn-secondary btn-small trash-view"><i class="fas fa-eye"></i> <span></span></button><button class="btn-tinted btn-small trash-restore"><i class="fas fa-rotate-left"></i> <span></span></button><button class="btn-icon btn-icon-sm btn-icon-danger trash-delete"><i class="fas fa-trash"></i></button></div>`;
      const title = card.querySelector('.list-card-title');
      if (note.isLocked) {
        const lock = document.createElement('i');
        lock.className = 'fas fa-lock tone-lock trash-lock';
        title.appendChild(lock);
      }
      title.append(
        note.isLocked && this.settings?.hideLockedTitles
          ? i18n.t('lockedNote.hiddenTitle')
          : note.title || i18n.t('messages.untitledNote')
      );
      const left = this.daysLeft(entry);
      card.querySelector('.list-card-meta').textContent = [
        i18n.t('trash.deletedOn', {
          date: new Date(note.createdAt || entry.deletedAt).toLocaleString(locale, {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }),
        }),
        entry.folderName,
        i18n.t('trash.daysLeft', { count: Math.max(1, left) }),
      ]
        .filter(Boolean)
        .join(' · ');
      card.querySelector('.trash-restore span').textContent = i18n.t('trash.restore');
      const view = card.querySelector('.trash-view');
      view.querySelector('span').textContent = i18n.t('messages.view');
      if (note.isLocked) {
        view.disabled = true;
        view.title = i18n.t('trash.lockedNoView');
      }
      view.addEventListener('click', () => this.showNotePreview(note, entry));
      card.querySelector('.trash-delete').title = i18n.t('trash.deleteForGood');
      card
        .querySelector('.trash-restore')
        .addEventListener('click', () => this.restoreFromTrash(entry));
      card
        .querySelector('.trash-delete')
        .addEventListener('click', () => this.deleteFromTrash(entry));
      list.appendChild(card);
    });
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
    if (note.isMarkdown && window.marked?.parse) {
      body.innerHTML = this.sanitizeHtml(
        window.marked.parse(String(note.content || '').replace(/</g, '&lt;'))
      );
    } else {
      body.innerHTML = this.noteHtml(note.content || '');
    }
    body.querySelectorAll('input, button, [contenteditable]').forEach((el) => {
      el.disabled = true;
      el.removeAttribute('contenteditable');
    });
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
