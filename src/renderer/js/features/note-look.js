// A note's own icon and color, chosen from its right-click menu ("Icon and color"): a small window
// with a row of colors, a grid of icons and how the note will look. The icon and color then show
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
    // The editor's toolbar lies in the note's own light whatever the setting says
    const light = note ? this.noteTone(note) : null;
    this.noteEditor?.classList.toggle('has-tool-tone', !!light);
    if (light) this.noteEditor?.style.setProperty('--tool-tone', light);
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

  // ============ The window ============
  setupNoteLook() {
    const modal = document.createElement('div');
    modal.id = 'noteLookModal';
    modal.className = 'modal hidden';
    modal.innerHTML = `
      <div class="modal-content modal-sm note-look">
        <div class="modal-header">
          <div class="modal-title"><h3></h3></div>
          <button class="modal-close" data-look="close"><i class="fas fa-times"></i></button>
        </div>
        <div class="modal-body">
          <div class="note-look-preview"><span class="note-look-badge"><i></i></span><span class="note-look-name"></span></div>
          <div class="note-look-label" data-label="color"></div>
          <div class="note-look-colors"></div>
          <div class="note-look-label" data-label="icon"></div>
          <div class="note-look-icons"></div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary note-look-reset" data-look="reset"></button>
          <span class="note-look-gap"></span>
          <button class="btn btn-secondary" data-look="close"></button>
          <button class="btn btn-primary" data-look="save"></button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    this.noteLookModal = modal;

    const colors = modal.querySelector('.note-look-colors');
    const swatch = (value) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'note-look-swatch';
      btn.dataset.color = value || '';
      if (value) btn.style.setProperty('--swatch', value);
      else btn.classList.add('is-none');
      btn.addEventListener('click', () => this.setNoteLookDraft({ color: value }));
      return btn;
    };
    colors.appendChild(swatch(null));
    NOTE_COLORS.forEach((value) => colors.appendChild(swatch(value)));
    // Any other color
    const custom = document.createElement('label');
    custom.className = 'note-look-swatch is-custom';
    custom.innerHTML = '<i class="fas fa-eye-dropper"></i><input type="color" />';
    custom.querySelector('input').addEventListener('input', (e) => {
      this.setNoteLookDraft({ color: e.target.value });
    });
    colors.appendChild(custom);

    const icons = modal.querySelector('.note-look-icons');
    NOTE_ICONS.forEach((name) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'note-look-icon';
      btn.dataset.icon = name;
      btn.innerHTML = `<i class="${iconClass(name)}"></i>`;
      btn.addEventListener('click', () => this.setNoteLookDraft({ icon: name }));
      icons.appendChild(btn);
    });

    modal.addEventListener('click', (e) => {
      const act = e.target.closest('[data-look]')?.dataset.look;
      if (act === 'close') this.hideModal(modal);
      else if (act === 'reset') this.setNoteLookDraft({ icon: null, color: null });
      else if (act === 'save') this.saveNoteLook();
      else if (e.target === modal) this.hideModal(modal);
    });
  }

  openNoteLook(note) {
    if (!note || !this.noteLookModal) return;
    const modal = this.noteLookModal;
    modal.querySelector('h3').textContent = i18n.t('noteLook.title');
    modal.querySelector('[data-label="color"]').textContent = i18n.t('noteLook.color');
    modal.querySelector('[data-label="icon"]').textContent = i18n.t('noteLook.icon');
    modal.querySelector('.note-look-reset').textContent = i18n.t('noteLook.reset');
    modal.querySelector('.modal-footer [data-look="close"]').textContent = i18n.t('buttons.cancel');
    modal.querySelector('[data-look="save"]').textContent = i18n.t('buttons.save');
    modal.querySelector('.is-none').title = i18n.t('noteLook.noColor');
    modal.querySelector('.is-custom').title = i18n.t('noteLook.customColor');
    modal.querySelector('.note-look-name').textContent = this.displayTitle(note);
    this.noteLookTarget = note.id;
    this.noteLookDraft = { icon: note.icon || null, color: note.color || null };
    this.renderNoteLookDraft();
    this.showModal(modal);
  }

  setNoteLookDraft(change) {
    this.noteLookDraft = { ...this.noteLookDraft, ...change };
    this.renderNoteLookDraft();
  }

  renderNoteLookDraft() {
    const modal = this.noteLookModal;
    const { icon, color } = this.noteLookDraft;
    const safe = color ? this.toneColor(color) : null;
    const badge = modal.querySelector('.note-look-badge');
    badge.style.setProperty('--look', safe || 'var(--text-secondary)');
    badge.querySelector('i').className = iconClass(icon || DEFAULT_ICON);
    const known = NOTE_COLORS.includes(color);
    modal.querySelectorAll('.note-look-swatch[data-color]').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.color || null) === (color || null));
    });
    const custom = modal.querySelector('.is-custom');
    custom.classList.toggle('active', !!color && !known);
    if (color && !known) custom.style.setProperty('--swatch', safe);
    else custom.style.removeProperty('--swatch');
    custom.querySelector('input').value = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#f59e0b';
    modal.querySelectorAll('.note-look-icon').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.icon === (icon || DEFAULT_ICON));
    });
    modal
      .querySelector('.note-look-icons')
      .style.setProperty('--look', safe || 'var(--accent-color)');
  }

  async saveNoteLook() {
    const note = this.notes.find((n) => n.id === this.noteLookTarget);
    this.hideModal(this.noteLookModal);
    if (!note) return;
    const { icon, color } = this.noteLookDraft;
    if (icon && icon !== DEFAULT_ICON) note.icon = icon;
    else delete note.icon;
    if (color) note.color = color;
    else delete note.color;
    // Not an edit: "last edited" stays as it was
    await this.saveNotes();
    this.refreshNoteLook(note);
  }

  // Everything showing the note draws it again with its new look
  refreshNoteLook(note) {
    this.updateNotesList();
    this.updateFoldersList();
    if (this.currentNote?.id === note.id && this.isViewerOpen?.()) {
      this.renderViewerCrumb?.(this.currentNote);
      this.renderViewerGlow?.(this.currentNote);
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
