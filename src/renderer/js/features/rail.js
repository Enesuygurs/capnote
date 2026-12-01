// The icon rail at the window's left edge: the user's photo, the app's pages (overview, notes,
// to-dos, reminders, tags, archive, the note graph), a quick note and the settings. The page on
// screen is marked. Next to it the notes panel: the user's name with how many notes and folders,
// and at its foot whether everything is saved. The title bar shows where the open note is.

import { i18n } from '../i18n.js';

// A write that takes longer than this shows "Saving..." (a quick one shows nothing)
const SAVING_SHOWN_AFTER_MS = 300;

export class RailFeature {
  // The rail's button for the screen on screen is marked
  markRail(name) {
    document.querySelectorAll('.rail-item[data-screens]').forEach((item) => {
      item.classList.toggle('active', item.dataset.screens.split(' ').includes(name));
    });
  }

  // "8 notes · 4 folders" under the user's name
  renderPanelStats() {
    const stats = document.getElementById('sidebarStats');
    if (!stats) return;
    const notes = (this.notes || []).filter((n) => !n.isArchived).length;
    const folders = (this.folders || []).length;
    stats.textContent = i18n.t('profile.stats', { notes, folders });
  }

  // ============ Saved or not, at the panel's foot ============

  setSaveStatus(state) {
    const box = document.getElementById('saveStatus');
    if (!box) return;
    box.dataset.state = state;
    const key = {
      saved: 'saveStatus.saved',
      saving: 'saveStatus.saving',
      failed: 'saveStatus.failed',
    };
    box.querySelector('.status-text').textContent = i18n.t(key[state] || key.saved);
  }

  // Called around every write to storage: a slow one shows "Saving...", a failed one says so
  // until the next write that goes through
  beginSave() {
    this.savesPending = (this.savesPending || 0) + 1;
    clearTimeout(this.savingTimer);
    this.savingTimer = setTimeout(() => {
      if (this.savesPending) this.setSaveStatus('saving');
    }, SAVING_SHOWN_AFTER_MS);
  }

  endSave(ok) {
    this.savesPending = Math.max(0, (this.savesPending || 1) - 1);
    if (!this.savesPending) clearTimeout(this.savingTimer);
    if (!ok) this.saveFailed = true;
    else if (!this.savesPending) this.saveFailed = false;
    this.setSaveStatus(this.saveFailed ? 'failed' : this.savesPending ? 'saving' : 'saved');
  }

  // ============ Where the note is, in the title bar ============

  // The open note's folders and its title ("Work › Meeting notes"), at the left edge of the page
  updateTitlebarCrumb() {
    const crumb = document.getElementById('titlebarCrumb');
    if (!crumb) return;
    const note = this.currentNote;
    const onNote = ['viewer', 'editor'].includes(this.currentScreen) && note;
    crumb.replaceChildren();
    if (!onNote) return;
    const locked = this.isNoteLockedForView?.(note);
    const folders = note.folderId ? [...(this.folderChain?.(note.folderId) || [])].reverse() : [];
    folders
      .map((f) => f.name)
      .filter(Boolean)
      .forEach((name) => {
        const part = document.createElement('span');
        part.textContent = name;
        const sep = document.createElement('i');
        sep.className = 'fas fa-chevron-right';
        crumb.append(part, sep);
      });
    const title = document.createElement('b');
    const typed = this.currentScreen === 'editor' ? this.noteTitle?.value.trim() : '';
    title.textContent =
      typed || (locked ? this.displayTitle(note) : note.title) || i18n.t('messages.untitledNote');
    crumb.appendChild(title);
    this.placeTitlebarCrumb();
  }

  // Lined up with the page's left edge, wherever the panel ends
  placeTitlebarCrumb() {
    const crumb = document.getElementById('titlebarCrumb');
    const main = document.querySelector('.main-content');
    if (!crumb || !main) return;
    // Never over the app's name (with the panel hidden the page starts right after the rail)
    const name = document.querySelector('.titlebar-name')?.getBoundingClientRect();
    const left = Math.max(main.getBoundingClientRect().left + 4, (name?.right || 0) + 24);
    crumb.style.left = `${Math.round(left)}px`;
  }

  setupRail() {
    // The rail's buttons that have no handler of their own elsewhere
    document.getElementById('railHomeBtn')?.addEventListener('click', () => this.showWelcome());
    document
      .getElementById('railTagsBtn')
      ?.addEventListener('click', () => this.tagsNavBtn?.click());
    document
      .getElementById('railQuickNoteBtn')
      ?.addEventListener('click', () => window.electronAPI?.openQuickNote?.());
    // Notes: back to the open note (or the list); on the note already, it shows or hides the panel
    document.getElementById('railNotesBtn')?.addEventListener('click', () => {
      const sidebar = document.getElementById('sidebar');
      const onNote = ['viewer', 'editor'].includes(this.currentScreen);
      if (onNote) {
        this.toggleSidebar();
        return;
      }
      if (sidebar?.classList.contains('hidden')) this.toggleSidebar();
      const note =
        this.currentNote && this.notes.includes(this.currentNote) ? this.currentNote : null;
      if (note) this.selectNote(note);
      else this.searchInput?.focus();
    });

    this.setSaveStatus('saved');
    this.renderPanelStats();
    this.markRail(this.currentScreen || 'welcome');
    this.noteTitle?.addEventListener('input', () => this.updateTitlebarCrumb());
    const main = document.querySelector('.main-content');
    if (main) new ResizeObserver(() => this.placeTitlebarCrumb()).observe(main);
    window.addEventListener('resize', () => this.placeTitlebarCrumb());
  }
}
