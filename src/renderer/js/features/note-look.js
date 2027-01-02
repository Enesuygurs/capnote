// A note's own icon and color, chosen from its right-click menu ("Icon and color"): a small box
// beside the note with the usual colors and icons, and the rest a click away. A choice is on the
// note at once. The icon and color then show
// wherever the note is: the note list, the task groups, the note bar, the search and link menus,
// the archive and the gallery; the color also tints the note in the day flow and the calendar
// (over its folder's color).

import { i18n } from '../i18n.js';

export const NOTE_ICONS = [
  'fa-circle',
  'fa-book',
  'fa-bookmark',
  'fa-lightbulb',
  'fa-star',
  'fa-heart',
  'fa-briefcase',
  'fa-graduation-cap',
  'fa-code',
  'fa-flask',
  'fa-music',
  'fa-film',
  'fa-camera',
  'fa-palette',
  'fa-pen-nib',
  'fa-feather',
  'fa-plane',
  'fa-house',
  'fa-cart-shopping',
  'fa-utensils',
  'fa-dumbbell',
  'fa-heart-pulse',
  'fa-leaf',
  'fa-sun',
  'fa-moon',
  'fa-calendar-days',
  'fa-clock',
  'fa-list-check',
  'fa-bullseye',
  'fa-flag',
  'fa-rocket',
  'fa-wallet',
  'fa-gift',
  'fa-users',
  'fa-key',
  'fa-gamepad',
];

export const NOTE_COLORS = [
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#a855f7',
  '#6366f1',
  '#3b82f6',
  '#0ea5e9',
  '#14b8a6',
  '#22c55e',
  '#84cc16',
  '#78716c',
];

// The ones shown before "All icons and colors" is opened
const USUAL_ICONS = new Set([
  'fa-circle',
  'fa-book',
  'fa-bookmark',
  'fa-lightbulb',
  'fa-star',
  'fa-heart',
  'fa-briefcase',
  'fa-code',
  'fa-flask',
  'fa-music',
  'fa-camera',
  'fa-palette',
  'fa-plane',
  'fa-house',
  'fa-cart-shopping',
  'fa-utensils',
  'fa-dumbbell',
  'fa-calendar-days',
]);
const USUAL_COLORS = new Set([
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#a855f7',
  '#3b82f6',
  '#14b8a6',
  '#22c55e',
]);

// A note without its own icon is a small dot (.note-dot shrinks the circle)
const DEFAULT_ICON = 'fa-circle';
const iconClass = (name) => `fas ${name}${name === DEFAULT_ICON ? ' note-dot' : ''}`;

export class NoteLookFeature {
  // The note's icon as a class list ("fas fa-book"), or the dot when it has none of its own
  noteIconClass(note) {
    return iconClass(NOTE_ICONS.includes(note?.icon) ? note.icon : DEFAULT_ICON);
  }

  // The note's own color (a safe value), or null
  noteColor(note) {
    return note?.color ? this.toneColor(note.color) : null;
  }

  // A tint for the note: its own color, else its folder's, else null
  noteTone(note) {
    const own = this.noteColor(note);
    if (own) return own;
    const folder = note?.folderId ? this.folderById?.(note.folderId) : null;
    return folder?.color ? this.toneColor(folder.color) : null;
  }

  // With the setting on, the accent inside the open note (read or edited) is the note's tint; a
  // note without one keeps the app's accent
  applyNoteAccent(note = this.currentNote) {
    // The editor's toolbar marks what the caret has in the note's own color whatever the setting says
    const own = note ? this.noteTone(note) : null;
    if (own) this.noteEditor?.style.setProperty('--tool-tone', own);
    else this.noteEditor?.style.removeProperty('--tool-tone');
    const tone = this.settings?.noteAccent && note ? this.noteTone(note) : null;
    [this.noteViewer, this.noteEditor, this.minimap?.map].forEach((page) => {
      page?.classList.toggle('has-note-accent', !!tone);
      if (tone) page?.style.setProperty('--accent-color', tone);
      else page?.style.removeProperty('--accent-color');
    });
  }

  // An <i> showing the note's icon in its color (the dot and the text color without)
  paintNoteIcon(icon, note) {
    if (!icon) return icon;
    const extra = [...icon.classList].filter((c) => !/^fa[srb]?$|^fa-|^note-dot$/.test(c));
    icon.className = [this.noteIconClass(note), ...extra].join(' ');
    const color = this.noteColor(note);
    if (color) icon.style.color = color;
    else icon.style.removeProperty('color');
    return icon;
  }

  // The character of an icon (as its ::before content), to draw it in CSS; kept once found
  noteIconGlyph(name) {
    this.noteGlyphs = this.noteGlyphs || new Map();
    if (!this.noteGlyphs.has(name)) {
      const probe = document.createElement('i');
      probe.className = `fas ${name}`;
      probe.style.position = 'absolute';
      probe.style.visibility = 'hidden';
      document.body.appendChild(probe);
      const content = getComputedStyle(probe, '::before').content;
      probe.remove();
      this.noteGlyphs.set(name, content && content !== 'none' ? content : null);
    }
    return this.noteGlyphs.get(name);
  }

  // ============ The box ============
  setupNoteLook() {
    const box = document.createElement('div');
    box.id = 'noteLookBox';
    box.className = 'note-look menu hidden';
    box.setAttribute('role', 'dialog');
    box.innerHTML = `
      <div class="note-look-colors"></div>
      <div class="note-look-icons"></div>
      <button type="button" class="menu-item note-look-all">
        <span></span><i class="fas fa-chevron-down"></i>
      </button>`;
    document.body.appendChild(box);
    this.noteLookBox = box;

    const colors = box.querySelector('.note-look-colors');
    const swatch = (value) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'note-look-swatch';
      btn.dataset.color = value || '';
      if (value) btn.style.setProperty('--swatch', value);
      else btn.classList.add('is-none');
      btn.classList.toggle('is-more', !!value && !USUAL_COLORS.has(value));
      btn.addEventListener('click', () => this.setNoteLook({ color: value }));
      return btn;
    };
    colors.append(swatch(null), ...NOTE_COLORS.map(swatch));
    // Any other color: shown while it is being picked, kept once it is chosen
    const custom = document.createElement('label');
    custom.className = 'note-look-swatch is-custom is-more';
    custom.innerHTML = '<i class="fas fa-eye-dropper"></i><input type="color" />';
    const picker = custom.querySelector('input');
    picker.addEventListener('input', () => custom.style.setProperty('--swatch', picker.value));
    picker.addEventListener('change', () => this.setNoteLook({ color: picker.value }));
    colors.appendChild(custom);

    box.querySelector('.note-look-icons').append(
      ...NOTE_ICONS.map((name) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'note-look-icon';
        btn.classList.toggle('is-more', !USUAL_ICONS.has(name));
        btn.dataset.icon = name;
        btn.innerHTML = `<i class="${iconClass(name)}"></i>`;
        btn.addEventListener('click', () => this.setNoteLook({ icon: name }));
        return btn;
      })
    );

    box.querySelector('.note-look-all').addEventListener('click', () => {
      this.showAllNoteLooks(!box.classList.contains('is-full'));
      this.placeNoteLook();
    });
    document.addEventListener('mousedown', (e) => {
      if (!box.contains(e.target)) this.closeNoteLook();
    });
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape' || box.classList.contains('hidden')) return;
        e.preventDefault();
        e.stopPropagation();
        this.closeNoteLook();
      },
      true
    );
    window.addEventListener('resize', () => this.closeNoteLook());
    this.sidebarContent?.addEventListener('scroll', () => this.closeNoteLook(), { passive: true });
  }

  openNoteLook(note) {
    const box = this.noteLookBox;
    if (!note || !box) return;
    box.setAttribute('aria-label', i18n.t('noteLook.menu'));
    box.querySelector('.is-none').title = i18n.t('noteLook.noColor');
    box.querySelector('.is-custom').title = i18n.t('noteLook.customColor');
    this.noteLookTarget = note.id;
    this.markNoteLook(note);
    // Opened in full when what the note has is not among the usual ones
    this.showAllNoteLooks(
      (!!note.icon && !USUAL_ICONS.has(note.icon)) ||
        (!!note.color && !USUAL_COLORS.has(note.color))
    );
    box.classList.remove('hidden');
    const row = document.querySelector(`.note-item[data-note-id="${note.id}"]`);
    const rect = row?.getBoundingClientRect();
    this.noteLookSpot = rect ? [rect.right + 8, rect.top - 8] : [innerWidth / 2, innerHeight / 3];
    this.placeNoteLook();
    box.querySelector('.note-look-swatch.active')?.focus({ preventScroll: true });
  }

  placeNoteLook() {
    this.positionMenu(this.noteLookBox, ...this.noteLookSpot);
  }

  closeNoteLook() {
    this.noteLookBox?.classList.add('hidden');
  }

  showAllNoteLooks(full) {
    this.noteLookBox.classList.toggle('is-full', full);
    this.noteLookBox.querySelector('.note-look-all span').textContent = i18n.t(
      full ? 'noteLook.less' : 'noteLook.all'
    );
  }

  // The note's icon and color marked in the box
  markNoteLook({ icon, color }) {
    const box = this.noteLookBox;
    const safe = color ? this.toneColor(color) : null;
    const known = NOTE_COLORS.includes(color);
    box.querySelectorAll('.note-look-swatch[data-color]').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.color || null) === (color || null));
    });
    const custom = box.querySelector('.is-custom');
    custom.classList.toggle('active', !!color && !known);
    if (color && !known) custom.style.setProperty('--swatch', safe);
    else custom.style.removeProperty('--swatch');
    custom.querySelector('input').value = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#f59e0b';
    box.querySelectorAll('.note-look-icon').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.icon === (icon || DEFAULT_ICON));
    });
    box.querySelector('.note-look-icons').style.setProperty('--look', safe || 'var(--text-strong)');
  }

  async setNoteLook(change) {
    const note = this.notes.find((n) => n.id === this.noteLookTarget);
    if (!note) return;
    const { icon, color } = { icon: note.icon, color: note.color, ...change };
    if (icon && icon !== DEFAULT_ICON) note.icon = icon;
    else delete note.icon;
    if (color) note.color = color;
    else delete note.color;
    this.markNoteLook(note);
    this.refreshNoteLook(note);
    // Not an edit: "last edited" stays as it was
    await this.saveNotes();
  }

  // Everything showing the note draws it again with its new look
  refreshNoteLook(note) {
    this.updateNotesList();
    this.updateFoldersList();
    if (this.currentNote?.id === note.id && this.isViewerOpen?.()) {
      this.renderViewerCrumb?.(this.currentNote);
      this.renderViewerTone?.(this.currentNote);
    }
    this.redrawColoredScreen();
  }

  // The page on screen draws its notes' and folders' colors and icons again
  redrawColoredScreen() {
    if (this.isViewerOpen?.()) this.refreshNoteLinks?.(this.viewerText);
    const redraw = {
      todos: () => this.renderTodosSections?.(),
      welcome: () => this.renderDashboard?.(),
      calendar: () => this.renderCalendarPage?.(),
      gallery: () => this.renderGallery?.(),
      archive: () => this.renderArchiveScreen?.(),
    };
    redraw[this.currentScreen]?.();
  }
}
