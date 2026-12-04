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
        return {
          note: JSON.parse(JSON.stringify(stored)),
          deletedAt: now,
          folderName: folder ? this.folderDisplayName(folder) : null,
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
    if (!folder) note.folderId = null;
    delete note.order;
    note.isPinned = false;
    delete note.pinnedAt;
    // Its id may have been taken meanwhile (a restored backup): it gets a new one
    if (this.notes.some((n) => String(n.id) === String(note.id))) note.id = this.newId();
    this.trash = this.trash.filter((e) => e !== entry);
    this.notes.unshift(note);
    await this.saveNotes();
    await this.saveTrash();
    this.updateNotesList();
    this.updateFoldersList();
    this.updateStats();
    this.renderTrashScreen();
    this.showNotification(i18n.t('trash.restored'), 'success');
  }

  deleteFromTrash(entry) {
    this.showConfirm(i18n.t('trash.confirmDeleteOne'), async () => {
      this.trash = this.trash.filter((e) => e !== entry);
      await this.saveTrash();
      this.renderTrashScreen();
      this.showNotification(i18n.t('trash.deletedForGood'), 'success');
    });
  }

  emptyTrash() {
    if (!this.trash?.length) return;
    this.showConfirm(i18n.t('trash.confirmEmpty', { count: this.trash.length }), async () => {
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

  // A short look at a note's text (none for a locked one)
  trashPreview(note) {
    if (note.isLocked) return '';
    const holder = document.createElement('div');
    holder.innerHTML = this.sanitizeHtml ? this.sanitizeHtml(note.content || '') : '';
    const text = (note.isMarkdown ? note.content || '' : holder.textContent || '')
      .replace(/\s+/g, ' ')
      .trim();
    return text.length > 140 ? `${text.slice(0, 140)}…` : text;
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
      card.innerHTML = `<div class="list-card-main"><div class="list-card-title"></div><div class="list-card-meta"></div><div class="list-card-text"></div></div><div class="list-card-actions"><button class="btn-tinted btn-small trash-restore"><i class="fas fa-rotate-left"></i> <span></span></button><button class="btn-icon btn-icon-sm btn-icon-danger trash-delete"><i class="fas fa-trash"></i></button></div>`;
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
          date: new Date(entry.deletedAt).toLocaleDateString(locale, {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          }),
        }),
        entry.folderName,
        i18n.t('trash.daysLeft', { count: Math.max(1, left) }),
      ]
        .filter(Boolean)
        .join(' · ');
      const preview = this.trashPreview(note);
      const text = card.querySelector('.list-card-text');
      if (preview) text.textContent = preview;
      else text.remove();
      card.querySelector('.trash-restore span').textContent = i18n.t('trash.restore');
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
