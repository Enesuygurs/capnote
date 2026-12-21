// The icon rail at the window's left edge: the user's photo, the app's pages (overview, notes,
// to-dos, reminders, tags, archive, the note graph), a quick note and the settings. The page on
// screen is marked. Next to it the notes panel: the user's name with how many notes and folders. The title bar shows where the open note is.

import { i18n } from '../i18n.js';

export class RailFeature {
  // The rail's button for the screen on screen is marked
  markRail(name) {
    document.querySelectorAll('.rail-item[data-screens]').forEach((item) => {
      item.classList.toggle('active', item.dataset.screens.split(' ').includes(name));
    });
  }

  // Above the name a greeting for the time of day ("Good morning,"); beside it the writing
  // streak (a click on it opens the overview)
  renderPanelStats() {
    const greeting = document.getElementById('panelGreeting');
    if (greeting) {
      const hour = this.dashboardNow?.().getHours() ?? new Date().getHours();
      const part =
        hour >= 5 && hour < 12
          ? 'morning'
          : hour >= 12 && hour < 18
            ? 'afternoon'
            : hour >= 18 && hour < 22
              ? 'evening'
              : 'night';
      greeting.textContent = i18n.t(`profile.greeting.${part}`);
    }
    const stats = document.getElementById('sidebarStats');
    if (!stats) return;
    const notes = (this.notes || []).filter((n) => !n.isArchived).length;
    const folders = (this.folders || []).length;
    let streak;
    try {
      streak = this.writingStreaks?.().current || 0;
    } catch {
      streak = 0;
    }
    // The last seven days, today last: whether there was writing that day
    const now = this.dashboardNow?.() || new Date();
    const written = this.writingDays?.() || new Set();
    const week = [];
    for (let i = 6; i >= 0; i--) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = this.dayKey?.(day);
      week.push({
        on: written.has(key),
        today: i === 0,
      });
    }
    this.drawPanelStreak(stats, { streak, notes, folders, week });
  }

  // At the right of the name, still: the writing streak in days over the last seven days as
  // beads (the written ones red, today ringed). The notes and folders are in its tooltip. It
  // used to turn through the notes, the folders and the streak every few seconds; it no longer
  // moves at all.
  drawPanelStreak(box, { streak, notes, folders, week }) {
    box.dataset.kind = 'streak';
    box.title = [
      i18n.t('profile.statStreak', { count: streak }),
      i18n.t('profile.statNotes', { count: notes }),
      i18n.t('profile.statFolders', { count: folders }),
    ].join(' · ');
    const head = document.createElement('div');
    head.className = 'chain-head';
    head.innerHTML = '<i class="fas fa-fire"></i><b></b><span></span>';
    head.querySelector('b').textContent = streak.toLocaleString(this.getLocale());
    head.querySelector('span').textContent = i18n.t('profile.streakWord');
    const beads = document.createElement('div');
    beads.className = 'chain-beads';
    week.forEach((day) => {
      const bead = document.createElement('span');
      bead.classList.toggle('is-on', day.on);
      bead.classList.toggle('is-today', day.today);
      beads.appendChild(bead);
    });
    box.replaceChildren(head, beads);
  }

  // The window is on screen and the one being used
  windowInUse() {
    return !document.hidden && document.hasFocus();
  }

  // ============ Where the note is, in the title bar ============

  // The note being edited: its folders and its title ("Work › Meeting notes"), at the left edge of
  // the page; only for a note in a folder
  updateTitlebarCrumb() {
    const crumb = document.getElementById('titlebarCrumb');
    if (!crumb) return;
    const note = this.currentNote;
    // The viewer shows the path in its own bar over the note
    const onNote = this.currentScreen === 'editor' && note;
    crumb.replaceChildren();
    if (!onNote) return;
    const locked = this.isNoteLockedForView?.(note);
    const folders = note.folderId ? [...(this.folderChain?.(note.folderId) || [])].reverse() : [];
    // A note in no folder needs no path: its title is on the page already
    if (!folders.some((f) => f.name)) return;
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
    // A page's button on its own page shows or hides the notes panel (as Notes does on a note),
    // rather than going anywhere
    document.getElementById('appRail')?.addEventListener(
      'click',
      (e) => {
        const item = e.target.closest('.rail-item[data-screens]');
        if (!item || item.id === 'railNotesBtn') return;
        if (!item.dataset.screens.split(' ').includes(this.currentScreen)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.toggleSidebar();
      },
      true
    );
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

    this.renderPanelStats();
    // The greeting follows the time of day
    setInterval(() => this.renderPanelStats(), 5 * 60 * 1000);
    this.markRail(this.currentScreen || 'welcome');
    this.noteTitle?.addEventListener('input', () => this.updateTitlebarCrumb());
    const main = document.querySelector('.main-content');
    if (main) new ResizeObserver(() => this.placeTitlebarCrumb()).observe(main);
    window.addEventListener('resize', () => this.placeTitlebarCrumb());
  }
}
