// The icon rail at the window's left edge: the user's photo, the app's pages (overview, notes,
// to-dos, reminders, tags, archive, the note graph), a quick note and the settings. The page on
// screen is marked. Next to it the notes panel: the user's name with how many notes and folders. The title bar shows where the open note is.

import { i18n } from '../i18n.js';

// The panel's ticker: how long each figure shows, and how long the move up takes
const TICKER_SHOW_MS = 2800;
const TICKER_MOVE_MS = 450;

export class RailFeature {
  // The rail's button for the screen on screen is marked
  markRail(name) {
    document.querySelectorAll('.rail-item[data-screens]').forEach((item) => {
      item.classList.toggle('active', item.dataset.screens.split(' ').includes(name));
    });
  }

  // Above the name a greeting for the time of day ("Good morning,"); under it three small figures:
  // the notes, the folders and the writing streak in days (a click on it opens the overview)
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
    // One line each: its icon, its number and its word ("23 notes"); the first comes again at the
    // end, so the ticker always moves up and starts over without a jump back
    const line = ([icon, value, word, title, tone]) => {
      const el = document.createElement('div');
      el.className = `ticker-item tone-${tone}`;
      el.title = title;
      const i = document.createElement('i');
      i.className = `fas ${icon}`;
      const b = document.createElement('b');
      b.textContent = value.toLocaleString(this.getLocale());
      el.append(i, b, ` ${word}`);
      return el;
    };
    const items = [
      [
        'fa-file-lines',
        notes,
        i18n.t('profile.numNotes'),
        i18n.t('profile.statNotes', { count: notes }),
        'amber',
      ],
      [
        'fa-folder',
        folders,
        i18n.t('profile.numFolders'),
        i18n.t('profile.statFolders', { count: folders }),
        'blue',
      ],
      [
        'fa-fire',
        streak,
        i18n.t('profile.numDays'),
        i18n.t('profile.statStreak', { count: streak }),
        'rose',
      ],
    ];
    const track = document.createElement('div');
    track.className = 'ticker-track';
    track.append(...items.map(line), line(items[0]));
    stats.replaceChildren(track);
    this.tickerIndex = (this.tickerIndex || 0) % items.length;
    track.style.transform = `translateY(${(-this.tickerIndex / (items.length + 1)) * 100}%)`;
  }

  // The ticker moves up one line every few seconds (not while the pointer is on it)
  advanceTicker() {
    const box = document.getElementById('sidebarStats');
    const track = box?.querySelector('.ticker-track');
    if (!track || box.matches(':hover') || document.hidden) return;
    const count = track.children.length - 1;
    this.tickerIndex = (this.tickerIndex || 0) + 1;
    const step = this.tickerIndex / track.children.length;
    track.classList.add('is-moving');
    track.style.transform = `translateY(${-step * 100}%)`;
    // At the copy of the first line: back to the real first one, unseen
    if (this.tickerIndex === count) {
      setTimeout(() => {
        track.classList.remove('is-moving');
        this.tickerIndex = 0;
        track.style.transform = 'translateY(0)';
      }, TICKER_MOVE_MS + 20);
    }
  }

  // ============ Where the note is, in the title bar ============

  // The open note's folders and its title ("Work › Meeting notes"), at the left edge of the page;
  // only for a note in a folder
  updateTitlebarCrumb() {
    const crumb = document.getElementById('titlebarCrumb');
    if (!crumb) return;
    const note = this.currentNote;
    const onNote = ['viewer', 'editor'].includes(this.currentScreen) && note;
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
    setInterval(() => this.advanceTicker(), TICKER_SHOW_MS);
    this.markRail(this.currentScreen || 'welcome');
    this.noteTitle?.addEventListener('input', () => this.updateTitlebarCrumb());
    const main = document.querySelector('.main-content');
    if (main) new ResizeObserver(() => this.placeTitlebarCrumb()).observe(main);
    window.addEventListener('resize', () => this.placeTitlebarCrumb());
  }
}
