// The command palette (Ctrl+K): one field over the page that finds notes (by title or text), the
// pages of the rail and a few commands; the arrows move through what it found, Enter opens it and
// Escape closes it.

import { i18n } from '../i18n.js';

const MAX_NOTES = 6;

export class CommandPaletteFeature {
  isPaletteOpen() {
    return !!this.paletteEl && !this.paletteEl.classList.contains('hidden');
  }

  openPalette() {
    if (!this.paletteEl) this.buildPalette();
    this.paletteEl.classList.remove('hidden');
    this.paletteInput.value = '';
    this.renderPalette();
    this.paletteInput.focus();
  }

  closePalette() {
    if (!this.isPaletteOpen()) return;
    this.paletteEl.classList.add('hidden');
    this.paletteInput.blur();
  }

  buildPalette() {
    const veil = document.createElement('div');
    veil.className = 'palette-veil hidden';
    veil.id = 'commandPalette';
    veil.innerHTML = `<div class="palette" role="dialog" aria-modal="true">
        <div class="palette-field"><i class="fas fa-magnifying-glass"></i><input type="text" class="palette-input" spellcheck="false" /><kbd>Esc</kbd></div>
        <div class="palette-list" role="listbox"></div>
        <div class="palette-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd><span data-k="navigate"></span></span>
          <span><kbd>Enter</kbd><span data-k="open"></span></span>
          <span><kbd>Esc</kbd><span data-k="close"></span></span>
        </div>
      </div>`;
    document.body.appendChild(veil);
    this.paletteEl = veil;
    this.paletteInput = veil.querySelector('.palette-input');
    this.paletteList = veil.querySelector('.palette-list');
    // A click outside the box closes it
    veil.addEventListener('mousedown', (e) => {
      if (e.target === veil) this.closePalette();
    });
    this.paletteInput.addEventListener('input', () => this.renderPalette());
    this.paletteInput.addEventListener('keydown', (e) => {
      // The palette's keys stay in the palette (Escape does not also leave the editor)
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        this.closePalette();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        this.movePaletteFocus(e.key === 'ArrowDown' ? 1 : -1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this.runPaletteItem(this.paletteFocus);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.closePalette();
      }
    });
  }

  // The rail's pages: the overview, the notes and each page button, with its name and icon
  palettePages() {
    return [...document.querySelectorAll('#appRail .rail-item')]
      .filter((button) => button.id !== 'railQuickNoteBtn' && button.id !== 'settingsNav')
      .filter((button) => !button.classList.contains('hidden'))
      .map((button) => ({
        kind: 'page',
        id: button.id,
        label: button.title || button.getAttribute('aria-label') || '',
        icon: button.querySelector('i')?.className || 'fas fa-circle',
        run: () => button.click(),
      }))
      .filter((page) => page.label);
  }

  paletteCommands() {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    return [
      {
        label: i18n.t('palette.newNote'),
        icon: 'fas fa-pen-to-square',
        keys: ['Ctrl', 'N'],
        run: () => this.createNewNote(),
      },
      {
        label: i18n.t('palette.quickNote'),
        icon: 'fas fa-note-sticky',
        run: () => window.electronAPI?.openQuickNote?.(),
      },
      {
        label: i18n.t('palette.toggleTheme'),
        icon: 'fas fa-circle-half-stroke',
        run: () => this.chooseTheme(dark ? 'light' : 'dark'),
      },
      {
        label: i18n.t('palette.yearSummary'),
        icon: 'fas fa-star',
        run: () => this.showYearSummary(),
      },
      {
        label: i18n.t('palette.settings'),
        icon: 'fas fa-gear',
        run: () => this.showSettingsModal(),
      },
    ].map((command) => ({ kind: 'command', ...command }));
  }

  // What the palette finds for the text typed: the notes (by title first, then by text; the
  // latest edited ones when nothing is typed), the pages and the commands whose names match
  paletteResults(query) {
    const term = this.normalizeForSearch(query);
    const newest = (x, y) =>
      new Date(y.updatedAt || y.createdAt) - new Date(x.updatedAt || x.createdAt);
    const visible = this.notes.filter(
      (n) => !n.isArchived && !this.isNoteHiddenByFolderLock(n) && !this.isNoteTitleHidden?.(n)
    );
    let notes;
    if (!term) {
      notes = visible.sort(newest).slice(0, MAX_NOTES);
    } else {
      const found = visible.filter((n) => this.noteMatchesSearch(n, term)).sort(newest);
      const byTitle = found.filter((n) => this.normalizeForSearch(n.title).includes(term));
      notes = [...byTitle, ...found.filter((n) => !byTitle.includes(n))].slice(0, MAX_NOTES);
    }
    const named = (item) => !term || this.foldCase(item.label).includes(term);
    return {
      term,
      notes: notes.map((note) => ({
        kind: 'note',
        note,
        inText: !!term && !this.normalizeForSearch(note.title).includes(term),
        run: () => this.selectNote(note),
      })),
      pages: this.palettePages().filter(named),
      commands: this.paletteCommands().filter(named),
    };
  }

  renderPalette() {
    const { term, notes, pages, commands } = this.paletteResults(this.paletteInput.value);
    this.paletteInput.placeholder = i18n.t('palette.placeholder');
    this.paletteEl.querySelectorAll('[data-k]').forEach((el) => {
      el.textContent = i18n.t(`palette.${el.dataset.k}`);
    });
    this.paletteItems = [];
    const list = this.paletteList;
    list.replaceChildren();
    const section = (key, items) => {
      if (!items.length) return;
      const title = document.createElement('div');
      title.className = 'palette-section';
      title.textContent = i18n.t(key);
      list.appendChild(title);
      items.forEach((item) => list.appendChild(this.paletteRow(item, term)));
    };
    section('palette.notes', notes);
    section('palette.pages', pages);
    section('palette.commands', commands);
    if (!this.paletteItems.length) {
      const empty = document.createElement('div');
      empty.className = 'palette-empty';
      empty.textContent = i18n.t('palette.empty');
      list.appendChild(empty);
    }
    this.setPaletteFocus(0);
  }

  paletteRow(item, term) {
    const index = this.paletteItems.push(item) - 1;
    const row = document.createElement('div');
    row.className = 'palette-row';
    row.setAttribute('role', 'option');
    row.dataset.index = index;
    row.dataset.kind = item.kind;
    const icon = document.createElement('span');
    icon.className = 'palette-icon';
    const label = document.createElement('span');
    label.className = 'palette-label';
    const side = document.createElement('span');
    side.className = 'palette-side';
    if (item.kind === 'note') {
      icon.innerHTML = '<i></i>';
      this.paintNoteIcon(icon.firstChild, item.note);
      label.innerHTML = this.markSearch(this.displayTitle(item.note), term);
      const folder = item.note.folderId && this.folders.find((f) => f.id === item.note.folderId);
      if (folder) {
        const name = document.createElement('span');
        name.className = 'palette-folder';
        name.innerHTML = '<i></i><span></span>';
        if (folder.color) name.querySelector('i').style.background = folder.color;
        name.querySelector('span').textContent = this.folderDisplayName(folder);
        side.appendChild(name);
      }
      if (item.inText) {
        if (folder) side.append(' · ');
        side.append(i18n.t('palette.foundInText'));
      }
    } else {
      icon.innerHTML = `<i class="${item.icon}"></i>`;
      if (item.kind === 'page') icon.dataset.page = item.id;
      label.innerHTML = this.markSearch(item.label, term);
      (item.keys || []).forEach((key) => {
        const kbd = document.createElement('kbd');
        kbd.textContent = key;
        side.appendChild(kbd);
      });
    }
    row.append(icon, label, side);
    row.addEventListener('mousemove', () => {
      if (this.paletteFocus !== index) this.setPaletteFocus(index, false);
    });
    row.addEventListener('click', () => this.runPaletteItem(index));
    return row;
  }

  setPaletteFocus(index, scroll = true) {
    this.paletteFocus = index;
    this.paletteList.querySelectorAll('.palette-row').forEach((row) => {
      const on = Number(row.dataset.index) === index;
      row.classList.toggle('active', on);
      row.setAttribute('aria-selected', String(on));
      if (on && scroll) row.scrollIntoView({ block: 'nearest' });
    });
  }

  movePaletteFocus(step) {
    const count = this.paletteItems?.length || 0;
    if (!count) return;
    this.setPaletteFocus((this.paletteFocus + step + count) % count);
  }

  runPaletteItem(index) {
    const item = this.paletteItems?.[index];
    if (!item) return;
    this.closePalette();
    item.run();
  }
}
