// The archive and the deleted notes: at the top names by hand (the folders, underlined with a stroke for
// each note, or the deleted notes, crossed out), under them a card for each note with its columns and
// what can be done with it. A click on a folder shows only what is in it, a second one all again.

import { i18n } from '../i18n.js';
import { bandCount, columnHead } from './page-band.js';

const PLAIN_TONE = 'var(--text-muted)';
// The strokes under a folder's name and the names crossed out, at most
const MAX_STROKES = 24;
const MAX_CROSSED = 14;
// A note without a color or a folder takes one of the app's own here, always the same one
const OWN_TONES = ['sky', 'violet', 'teal', 'rose', 'blue', 'green'];

export class NoteShelfFeature {
  // A note as these pages show it
  shelfNote(note, extra = {}) {
    const folder = note.folderId ? this.folderById?.(note.folderId) : null;
    return {
      id: note.id,
      note,
      title: this.displayTitle(note),
      box: folder?.id || '',
      place: folder ? this.folderDisplayName(folder) : '',
      boxTone: folder?.color ? this.toneColor(folder.color) : PLAIN_TONE,
      tone: this.shelfTone(note),
      words: note.wordCount || 0,
      edited: note.updatedAt || note.createdAt,
      hidden: !!this.isNoteLockedForView(note),
      ...extra,
    };
  }

  // A note's color on these pages: its own, its folder's, else one of the app's
  shelfTone(note) {
    const own = this.noteTone(note);
    if (own) return own;
    const sum = [...String(note.id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0);
    return `var(--tone-${OWN_TONES[sum % OWN_TONES.length]})`;
  }

  // The beginning of a note's text in one line
  noteExcerpt(note, length = 240) {
    const text = note.isMarkdown
      ? note.content || ''
      : this.countWordsAndCharsFromHtml(note.content).text;
    return text.replace(/\s+/g, ' ').trim().slice(0, length);
  }

  shelfText(item, length) {
    if (item.folder) return item.inside.map((note) => this.displayTitle(note)).join(', ');
    return this.noteExcerpt(item.note, length);
  }

  // page: { kind: 'archive' | 'trash', list, items, columns: [name], cells(item) -> [{ text, title }],
  // openLabel, open(item), actions(item) -> [{ key, icon, label, danger, run }] }
  renderNoteShelf(page) {
    const { kind, items } = page;
    this._shelves = this._shelves || {};
    const state = (this._shelves[kind] = this._shelves[kind] || {
      filter: null,
      query: '',
      open: new Set(),
    });
    state.page = page;
    if (state.filter !== null && !items.some((item) => item.box === state.filter))
      state.filter = null;
    const band = document.getElementById(`${kind}Band`);
    band.classList.toggle('hidden', !items.length);
    document.getElementById(`${kind}Search`).classList.toggle('hidden', !items.length);
    band.replaceChildren();
    if (items.length) {
      if (kind === 'trash') this.renderCrossedNames(band, page);
      else this.renderFolderNames(band, page, state);
    }
    this.renderShelfCards(page, state);
  }

  renderShelfCards(page, state) {
    const { list, items } = page;
    list.replaceChildren();
    if (!items.length) return;
    const query = this.normalizeForSearch(state.query);
    const has = (text) => this.normalizeForSearch(text).includes(query);
    const shown = items.filter(
      (item) =>
        (state.filter === null || item.box === state.filter) &&
        (!query ||
          has(item.title) ||
          has(item.place) ||
          (!item.hidden && has(this.shelfText(item, Infinity))))
    );
    if (!shown.length) {
      const none = document.createElement('p');
      none.className = 'shelf-none';
      none.textContent = i18n.t('archive.noMatch');
      list.appendChild(none);
      return;
    }
    list.append(
      columnHead([i18n.t('archive.columnNote'), ...page.columns, ''], 'shelf-head'),
      ...shown.map((item) => this.shelfCard(item, page, state))
    );
  }

  // ============ The band ============
  // The archive: the folders' names by hand, larger the more is in them, each underlined with a
  // stroke for every note in the note's own color. A click on one shows only its notes.
  renderFolderNames(band, page, state) {
    const { items } = page;
    const notes = items.filter((item) => !item.folder);
    const folders = items.length - notes.length;
    const names = new Map();
    items.forEach((item) => {
      const entry = names.get(item.box) || {
        id: item.box,
        name: item.folder ? item.title : item.place || i18n.t('dashboard.weekNoFolder'),
        folder: !!item.folder,
        tone: item.boxTone,
        tones: [],
      };
      entry.tones.push(
        ...(item.folder ? item.inside.map((note) => this.shelfTone(note)) : [item.tone])
      );
      names.set(item.box, entry);
    });
    const sorted = [...names.values()].sort((a, b) => b.tones.length - a.tones.length);
    const most = Math.max(1, sorted[0].tones.length);
    const words = document.createElement('div');
    words.className = 'folder-words';
    sorted.forEach((entry) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'folder-word';
      el.classList.toggle('is-on', state.filter === entry.id);
      el.classList.toggle('is-dim', state.filter !== null && state.filter !== entry.id);
      el.setAttribute('aria-pressed', String(state.filter === entry.id));
      el.style.setProperty('--tone', entry.tone);
      el.style.fontSize = `${Math.round(25 + 13 * Math.sqrt(entry.tones.length / most))}px`;
      el.innerHTML = '<span></span><small></small><u></u>';
      el.querySelector('span').textContent = entry.name;
      el.querySelector('small').textContent = entry.tones.length;
      el.title = `${entry.name} · ${i18n.t(
        entry.folder ? 'archive.archivedFolder' : 'archive.folderMeta',
        { count: entry.tones.length }
      )}`;
      el.querySelector('u').append(
        ...entry.tones.slice(0, MAX_STROKES).map((tone) => {
          const stroke = document.createElement('i');
          stroke.style.setProperty('--tone', tone);
          return stroke;
        })
      );
      el.addEventListener('click', () => {
        state.filter = state.filter === entry.id ? null : entry.id;
        if (entry.folder && state.filter) state.open.add(entry.id);
        this.renderNoteShelf(page);
      });
      words.appendChild(el);
    });
    this.lightBand(
      band,
      sorted.map((entry) => entry.tone)
    );
    band.append(
      bandCount(
        notes.length || folders,
        !notes.length
          ? i18n.t('archive.shelfFolders')
          : folders
            ? i18n.t('archive.shelfBoth', { count: folders })
            : i18n.t('archive.shelfNotes')
      ),
      words
    );
  }

  // The deleted notes: the last ones' names by hand, crossed out with a pen in the note's color and
  // paler the longer ago it was. A click on one reads it.
  renderCrossedNames(band, page) {
    const { items } = page;
    const words = document.createElement('div');
    words.className = 'crossed-words';
    items.slice(0, MAX_CROSSED).forEach((item, i, list) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'crossed-word';
      el.style.setProperty('--tone', item.tone);
      const age = i / Math.max(1, list.length - 1);
      el.style.fontSize = `${Math.round(32 - 10 * age)}px`;
      el.style.setProperty('--ink', `${Math.round(100 - 50 * age)}%`);
      el.innerHTML = '<span></span>';
      el.firstChild.textContent = item.title;
      el.disabled = item.hidden;
      el.title = [item.title, this.shelfDate(item.date), item.hidden ? '' : page.openLabel]
        .filter(Boolean)
        .join(' · ');
      el.addEventListener('click', () => page.open(item));
      words.appendChild(el);
    });
    if (items.length > MAX_CROSSED) {
      const more = document.createElement('span');
      more.className = 'crossed-more';
      more.textContent = `+${items.length - MAX_CROSSED}`;
      words.appendChild(more);
    }
    band.append(bandCount(items.length, i18n.t('trash.shelfCount')), words);
  }

  // A soft light from the top of the band in the colors under it
  lightBand(band, tones) {
    const shown = [...new Set(tones)].slice(0, 5);
    band.style.setProperty(
      '--light',
      shown
        .map((tone, i) => {
          const x = ((i + 0.5) / shown.length) * 100;
          return `radial-gradient(${shown.length > 1 ? 46 : 70}% 120% at ${x}% 0, color-mix(in srgb, ${tone} calc(20% + var(--tint-lift)), transparent), transparent)`;
        })
        .join(',')
    );
  }

  // ============ The cards ============
  shelfCard(item, page, state) {
    const { kind } = page;
    const card = document.createElement('div');
    card.className = `list-card routine-card shelf-card ${kind}-${item.folder ? 'folder' : 'note'}`;
    card.dataset.itemId = item.id;
    card.style.setProperty('--tone', item.tone);
    card.innerHTML = `<button type="button" class="routine-open ${kind}-open"><span class="routine-icon"><i></i></span><span class="routine-main"><span class="routine-name"></span><span class="routine-meta"><span class="shelf-place"></span><span class="shelf-excerpt"></span></span></span></button>`;
    this.paintShelfIcon(card.querySelector('.routine-icon i'), item);
    const name = card.querySelector('.routine-name');
    name.textContent = item.title;
    name.title = item.title;
    const place = card.querySelector('.shelf-place');
    place.textContent = item.folder
      ? i18n.t('archive.folderMeta', { count: item.inside.length })
      : item.place;
    place.hidden = !place.textContent;
    card.querySelector('.shelf-excerpt').textContent = item.hidden
      ? i18n.t('trash.lockedNoView')
      : this.shelfText(item, 160);
    const open = card.querySelector('.routine-open');
    page.cells(item).forEach(({ text, title = '' }) => {
      const cell = document.createElement('span');
      cell.className = 'shelf-cell';
      cell.textContent = text;
      cell.title = title;
      card.appendChild(cell);
    });
    const actions = document.createElement('span');
    actions.className = 'shelf-actions';
    page.actions(item).forEach(({ key, icon, label, danger, run }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn-icon btn-icon-sm ${danger ? 'btn-icon-danger ' : ''}${kind}-${key}`;
      btn.innerHTML = `<i class="fas ${icon}"></i>`;
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.addEventListener('click', run);
      actions.appendChild(btn);
    });
    card.appendChild(actions);
    if (!item.folder) {
      open.disabled = kind === 'trash' && item.hidden;
      open.addEventListener('click', () => page.open(item));
      return card;
    }
    // An archived folder's card opens on its notes
    const inside = document.createElement('div');
    inside.className = 'shelf-inside';
    item.inside.forEach((note) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.innerHTML = '<i></i><span></span><time></time>';
      row.style.setProperty('--tone', this.shelfTone(note));
      this.paintNoteIcon(row.querySelector('i'), note);
      row.querySelector('span').textContent = this.displayTitle(note);
      row.querySelector('time').textContent = this.shelfDate(note.updatedAt || note.createdAt);
      row.addEventListener('click', () => this.openNote(note));
      inside.appendChild(row);
    });
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'btn-icon btn-icon-sm shelf-toggle';
    toggle.innerHTML = '<i class="fas fa-chevron-down"></i>';
    toggle.disabled = !item.inside.length;
    actions.appendChild(toggle);
    card.appendChild(inside);
    const show = () => {
      const isOpen = state.open.has(item.id) && !!item.inside.length;
      card.classList.toggle('is-open', isOpen);
      toggle.title = i18n.t(isOpen ? 'todos.collapse' : 'todos.expand');
      toggle.setAttribute('aria-label', toggle.title);
      toggle.setAttribute('aria-expanded', String(isOpen));
    };
    const flip = () => {
      if (!state.open.delete(item.id)) state.open.add(item.id);
      show();
    };
    open.addEventListener('click', flip);
    toggle.addEventListener('click', flip);
    show();
    return card;
  }

  paintShelfIcon(icon, item) {
    if (item.folder) icon.className = this.folderIconClass(item.folder);
    else if (item.note.isLocked) icon.className = 'fas fa-lock';
    else this.paintNoteIcon(icon, item.note);
  }

  // "11 Oct", with the year when it is another one
  shelfDate(value) {
    const date = new Date(value);
    if (!value || isNaN(date)) return '';
    const other = date.getFullYear() !== new Date().getFullYear();
    return date.toLocaleDateString(this.getLocale(), {
      day: 'numeric',
      month: 'short',
      ...(other ? { year: 'numeric' } : {}),
    });
  }

  // A note's text to read only: nothing in it can be ticked, pressed or written in
  fillReadOnlyNote(body, note) {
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
  }

  // The search fields in the two pages' headers
  setupNoteShelf() {
    ['archive', 'trash'].forEach((kind) => {
      const field = document.querySelector(`#${kind}Search input`);
      field?.addEventListener('input', () => {
        const state = this._shelves?.[kind];
        if (!state) return;
        state.query = field.value;
        this.renderShelfCards(state.page, state);
      });
    });
  }
}
