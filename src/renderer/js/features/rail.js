// The icon rail at the window's left edge: the user's photo, the app's pages (overview, notes,
// to-dos, reminders, tags, archive, the note graph), a quick note and the settings. The page on
// screen is marked. Next to it the notes panel: the user's name with how many notes and folders. The title bar shows where the open note is.

import { i18n } from '../i18n.js';

// The panel's ticker: how long each figure shows, and how long the move up takes
const TICKER_SHOW_MS = 3600;
const TICKER_MOVE_MS = 520;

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
    this.panelStatItems = [
      {
        icon: 'fa-file-lines',
        value: notes,
        word: 'profile.numNotes',
        title: 'profile.statNotes',
        tone: 'amber',
      },
      {
        icon: 'fa-folder',
        value: folders,
        word: 'profile.numFolders',
        title: 'profile.statFolders',
        tone: 'blue',
      },
      {
        icon: 'fa-fire',
        value: streak,
        word: 'profile.numDays',
        title: 'profile.statStreak',
        tone: 'rose',
      },
    ];
    this.tickerIndex = (this.tickerIndex || 0) % this.panelStatItems.length;
    // The card on show is drawn again with the new figures, without moving
    this.showPanelStat(this.tickerIndex, { animate: false });
  }

  // One figure in the panel's head: its icon on a disc of its color, its number counting up, its
  // word under it
  showPanelStat(index, { animate = true } = {}) {
    const box = document.getElementById('sidebarStats');
    const item = this.panelStatItems?.[index];
    if (!box || !item) return;
    const card = document.createElement('div');
    card.className = `stat-reel-card tone-${item.tone}`;
    card.title = i18n.t(item.title, { count: item.value });
    const disc = document.createElement('span');
    disc.className = 'stat-reel-disc';
    disc.innerHTML = `<i class="fas ${item.icon}"></i>`;
    const text = document.createElement('span');
    text.className = 'stat-reel-text';
    const num = document.createElement('b');
    const word = document.createElement('small');
    word.textContent = i18n.t(item.word);
    text.append(num, word);
    card.append(disc, text);

    let stage = box.querySelector('.stat-reel-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.className = 'stat-reel-stage';
      box.replaceChildren(stage);
    }

    const locale = this.getLocale();
    const old = stage.querySelector('.stat-reel-card:not(.is-leaving)');
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!animate || !old || reduce) {
      num.textContent = item.value.toLocaleString(locale);
      stage.replaceChildren(card);
      return;
    }
    // The old card turns up and away, the new one turns in from below and counts up to its number
    old.classList.add('is-leaving');
    card.classList.add('is-entering');
    stage.appendChild(card);
    requestAnimationFrame(() => requestAnimationFrame(() => card.classList.remove('is-entering')));
    setTimeout(() => old.remove(), TICKER_MOVE_MS);
    const started = performance.now();
    const count = (now) => {
      const t = Math.min(1, (now - started) / 700);
      const eased = 1 - (1 - t) ** 3;
      num.textContent = Math.round(item.value * eased).toLocaleString(locale);
      if (t < 1) requestAnimationFrame(count);
    };
    num.textContent = '0';
    requestAnimationFrame(count);
  }

  // The next figure every few seconds (not while the pointer is on it or the window is hidden)
  advanceTicker() {
    const box = document.getElementById('sidebarStats');
    if (!box || !this.panelStatItems || box.matches(':hover') || document.hidden) return;
    this.tickerIndex = ((this.tickerIndex || 0) + 1) % this.panelStatItems.length;
    this.showPanelStat(this.tickerIndex);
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
    setInterval(() => this.advanceTicker(), TICKER_SHOW_MS);
    this.markRail(this.currentScreen || 'welcome');
    this.noteTitle?.addEventListener('input', () => this.updateTitlebarCrumb());
    const main = document.querySelector('.main-content');
    if (main) new ResizeObserver(() => this.placeTitlebarCrumb()).observe(main);
    window.addEventListener('resize', () => this.placeTitlebarCrumb());
  }
}
