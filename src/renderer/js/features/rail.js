// The icon rail at the window's left edge: the user's photo, the app's pages (overview, notes,
// to-dos, reminders, tags, archive, the note graph), a quick note and the settings. The page on
// screen is marked. Next to it the notes panel: the user's name with how many notes and folders. The title bar shows where the open note is.

import { i18n } from '../i18n.js';

// The panel's figures: how long each one shows
const TICKER_SHOW_MS = 3600;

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
    // The last seven days, today last: whether there was writing that day, and how many notes
    // were made that day
    const now = this.dashboardNow?.() || new Date();
    const written = this.writingDays?.() || new Set();
    const week = [];
    for (let i = 6; i >= 0; i--) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = this.dayKey?.(day);
      week.push({
        on: written.has(key),
        today: i === 0,
        made: (this.notes || []).filter((n) => n.createdAt && this.dayKey(n.createdAt) === key)
          .length,
      });
    }
    this.panelStatItems = [
      {
        kind: 'streak',
        icon: 'fa-fire',
        value: streak,
        word: 'profile.streakWord',
        title: 'profile.statStreak',
        tone: 'rose',
      },
      {
        kind: 'notes',
        icon: 'fa-file-lines',
        value: notes,
        word: 'profile.numNotes',
        title: 'profile.statNotes',
        tone: 'amber',
      },
      {
        kind: 'folders',
        icon: 'fa-folder',
        value: folders,
        word: 'profile.numFolders',
        title: 'profile.statFolders',
        tone: 'blue',
      },
    ];
    this.panelWeek = week;
    this.tickerIndex = (this.tickerIndex || 0) % this.panelStatItems.length;
    this.showPanelStat(this.tickerIndex, { animate: false });
  }

  // The chain: a number with its icon and word on top, seven beads under it. For the streak the
  // beads are the last seven days (the written ones red, today ringed); for the notes they grow
  // into bars of the notes made each day; for the folders they turn into a row of blue squares,
  // one for each folder. Moving to the next figure, the chain fades out and back in.
  showPanelStat(index, { animate = true } = {}) {
    const box = document.getElementById('sidebarStats');
    const item = this.panelStatItems?.[index];
    if (!box || !item) return;
    let head = box.querySelector('.chain-head');
    let beads = box.querySelector('.chain-beads');
    if (!head || !beads) {
      head = document.createElement('div');
      head.className = 'chain-head';
      beads = document.createElement('div');
      beads.className = 'chain-beads';
      for (let i = 0; i < 7; i++) beads.appendChild(document.createElement('span'));
      box.replaceChildren(head, beads);
    }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const draw = () => this.drawPanelStat(box, head, beads, item);
    clearTimeout(this.panelStatSwap);
    if (animate && !reduce) {
      // The whole chain fades out, changes while unseen and fades back in. Only the opacity
      // moves: a number counted up frame by frame and beads growing one after another restyled
      // and redrew at every frame (on a fast screen hundreds of times a second), every few
      // seconds, for as long as the app ran
      box.classList.add('is-swapping');
      this.panelStatSwap = setTimeout(() => {
        draw();
        box.classList.remove('is-swapping');
      }, 160);
    } else {
      draw();
    }
  }

  drawPanelStat(box, head, beads, item) {
    box.dataset.kind = item.kind;
    box.className = `panel-stats tone-${item.tone}`;
    box.title = i18n.t(item.title, { count: item.value });
    head.innerHTML = `<i class="fas ${item.icon}"></i><b></b><span></span>`;
    head.querySelector('b').textContent = item.value.toLocaleString(this.getLocale());
    head.querySelector('span').textContent = i18n.t(item.word);

    const week = this.panelWeek || [];
    const most = Math.max(1, ...week.map((d) => d.made));
    [...beads.children].forEach((bead, i) => {
      const day = week[i] || {};
      bead.className = '';
      bead.style.height = '';
      if (item.kind === 'streak') {
        bead.classList.add('is-dot');
        bead.classList.toggle('is-on', !!day.on);
        bead.classList.toggle('is-today', !!day.today);
      } else if (item.kind === 'notes') {
        bead.classList.add('is-bar');
        bead.classList.toggle('is-on', day.made > 0);
        bead.style.height = `${Math.max(3, Math.round((day.made / most) * 12))}px`;
      } else {
        bead.classList.add('is-square');
        bead.classList.toggle('is-on', i < Math.min(7, item.value));
      }
    });
  }

  // The next figure every few seconds (not while the pointer is on it, nor while the window is
  // hidden or another window is in use: an app in the background does no work)
  advanceTicker() {
    const box = document.getElementById('sidebarStats');
    if (!box || !this.panelStatItems || box.matches(':hover') || !this.windowInUse()) return;
    this.tickerIndex = ((this.tickerIndex || 0) + 1) % this.panelStatItems.length;
    this.showPanelStat(this.tickerIndex);
  }

  // The window is on screen and the one being used
  windowInUse() {
    return !document.hidden && document.hasFocus();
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
