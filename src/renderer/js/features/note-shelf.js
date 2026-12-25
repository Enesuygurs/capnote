// The archive and the deleted notes: at the top the page's own drawing (a drawer with a file for each
// folder and its notes as cards in it, or the deleted notes as crumpled papers by a basket), under it
// a card for each note with its columns and what can be done with it. A click on a file shows only
// what is in it, a second one all again.

import { i18n } from '../i18n.js';
import { fillHandLine } from './dashboard.js';
import { bandCount, bandLabel, bandScroll, columnHead } from './page-band.js';

const PLAIN_TONE = 'var(--text-muted)';
// The files in the archive's drawer and the cards standing in each
const FILE_WIDTH = 136;
const CARD_WIDTH = 34;
const MAX_CARDS = 7;
const CARD_TOPS = [14, 6, 18, 9, 3, 15, 8];
// The papers beside the basket (as many as fit), where they begin and the room of each
const MAX_PAPERS = 12;
const PAPER_STEP = 104;
const PAPERS_FROM = 132;
const PAPER_SIZES = [44, 36, 40, 33, 42];
const PAPERS = [
  'M-9-13L-1-16 9-12 15-5 13 3 16 9 7 15-2 13-10 16-16 7-13 0-16-7ZM-9-13L-3-4 9-12M-3-4L-13 0M-3-4L4 4 13 3M4 4L-2 13M4 4L7 15',
  'M-12-11L-3-15 6-13 14-9 15 2 11 11 3 16-7 13-15 9-14-1ZM-12-11L-4-2 6-13M-4-2L-15 9M-4-2L6 3 15 2M6 3L3 16',
  'M-7-15L3-14 12-12 16-3 12 5 13 12 2 15-9 14-13 6-16-2-13-9ZM-13-9L-2-5 3-14M-2-5L2 5 12 5M2 5L-13 6M2 5L2 15M-2-5L16-3',
];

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
      tone: this.noteTone(note) || PLAIN_TONE,
      words: note.wordCount || 0,
      edited: note.updatedAt || note.createdAt,
      hidden: !!this.isNoteLockedForView(note),
      ...extra,
    };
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
    const scrolled = band.querySelector('.thread-scroll')?.scrollLeft || 0;
    band.replaceChildren();
    if (items.length) {
      if (kind === 'trash') this.renderPapersBand(band, page);
      else this.renderDrawerBand(band, page, state);
      const scroll = band.querySelector('.thread-scroll');
      if (scroll) scroll.scrollLeft = scrolled;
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
  // The archive: a drawer of files, one for each folder with archived notes and for each archived
  // folder. Its notes are the cards standing in it, each in its own color; a click on one opens it.
  renderDrawerBand(band, page, state) {
    const { items } = page;
    const notes = items.filter((item) => !item.folder);
    const folders = items.length - notes.length;
    const line = document.createElement('p');
    line.className = 'thread-line';
    // By hand: the longest and the oldest archived note, each to open
    const named = {};
    if (notes.length) {
      named.long = notes.reduce((a, b) => (b.words > a.words ? b : a));
      named.old = notes.reduce((a, b) => (new Date(b.edited) < new Date(a.edited) ? b : a));
    }
    const key = !notes.length
      ? 'shelfOnlyFolders'
      : notes.length === 1
        ? 'shelfOne'
        : named.long === named.old
          ? 'shelfSame'
          : 'shelfLine';
    this.fillShelfLine(line, i18n.t(`archive.${key}`).replace(/\n/g, ' '), named, page);

    const files = new Map();
    items.forEach((item) => {
      const file = files.get(item.box) || {
        id: item.box,
        name: item.folder ? item.title : item.place || i18n.t('dashboard.weekNoFolder'),
        tone: item.boxTone,
        folder: !!item.folder,
        notes: [],
      };
      file.notes.push(...(item.folder ? item.inside : [item.note]));
      files.set(item.box, file);
    });
    const lane = document.createElement('div');
    lane.className = 'drawer-lane';
    [...files.values()]
      .sort((a, b) => a.folder - b.folder || b.notes.length - a.notes.length)
      .forEach((file) => {
        const el = document.createElement('div');
        el.className = 'drawer-file';
        el.style.setProperty('--tone', file.tone);
        el.classList.toggle('is-on', state.filter === file.id);
        el.classList.toggle('is-dim', state.filter !== null && state.filter !== file.id);
        const cards = file.notes.slice(0, MAX_CARDS);
        const step = cards.length > 1 ? (FILE_WIDTH - CARD_WIDTH - 12) / (cards.length - 1) : 0;
        cards.forEach((note, i) => {
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'drawer-card';
          card.style.setProperty('--tone', this.noteTone(note) || file.tone);
          card.style.left = `${6 + i * Math.min(step, CARD_WIDTH + 4)}px`;
          card.style.top = `${CARD_TOPS[i % CARD_TOPS.length]}px`;
          card.title = `${this.displayTitle(note)} · ${page.openLabel}`;
          card.setAttribute('aria-label', card.title);
          card.addEventListener('click', () => this.openNote(note));
          el.appendChild(card);
        });
        const front = document.createElement('button');
        front.type = 'button';
        front.className = 'drawer-front';
        front.innerHTML = '<b></b><span></span>';
        front.querySelector('b').textContent = file.name;
        front.querySelector('span').textContent = i18n.t(
          file.folder ? 'archive.archivedFolder' : 'archive.folderMeta',
          { count: file.notes.length }
        );
        front.title = file.name;
        front.setAttribute('aria-pressed', String(state.filter === file.id));
        front.addEventListener('click', () => {
          state.filter = state.filter === file.id ? null : file.id;
          if (file.folder && state.filter) state.open.add(file.id);
          this.renderNoteShelf(page);
        });
        el.appendChild(front);
        lane.appendChild(el);
      });
    const face = document.createElement('div');
    face.className = 'drawer-face';
    face.append(
      bandCount(
        notes.length || folders,
        !notes.length
          ? i18n.t('archive.shelfFolders')
          : folders
            ? i18n.t('archive.shelfBoth', { count: folders })
            : i18n.t('archive.shelfNotes')
      ),
      line
    );
    face.insertAdjacentHTML('beforeend', '<i class="drawer-handle" aria-hidden="true"></i>');
    band.append(bandScroll(lane), face);
  }

  // The deleted notes: a full basket on a line for the floor, and beside it the last deleted ones
  // as crumpled papers, each in its color
  renderPapersBand(band, page) {
    const { items } = page;
    const line = document.createElement('p');
    line.className = 'thread-line';
    this.fillShelfLine(line, i18n.t('trash.shelfLine'), { last: items[0] }, page);
    const width = band.clientWidth;
    this._papersWidth = width;
    const fit = width ? Math.floor((width - PAPERS_FROM) / PAPER_STEP) : MAX_PAPERS;
    const papers = items.slice(0, Math.max(1, Math.min(MAX_PAPERS, fit)));
    // The papers in the basket: the ones that lie on the floor no longer, else the oldest
    const rest = items.slice(papers.length);
    const heap = (rest.length ? rest : items.slice(-3)).slice(0, 3);
    const inside = heap
      .map(
        (item, i) =>
          `<g transform="translate(${[44, 70, 57][i]} ${[34, 33, 22][i]}) rotate(${i * 50})"><path class="basket-paper" style="--tone: ${item.tone}" d="${PAPERS[i]}"/></g>`
      )
      .join('');
    band.innerHTML = `<svg class="basket" width="114" height="130" aria-hidden="true">${inside}<path class="basket-body" d="M20 40L30 112Q31 118 37 118H77Q83 118 84 112L94 40Z"/><path class="is-thin" d="M38 40L45 118M57 40V118M76 40L69 118M23 60H91M26 80H88M28 99H86"/><path d="M15 40H99"/></svg><svg class="floor" viewBox="0 0 1000 8" preserveAspectRatio="none" aria-hidden="true"><path d="M0 4Q120 1 250 4T500 4T750 3.500T1000 4.500"/></svg>`;
    const words = document.createElement('div');
    words.className = 'basket-words';
    words.append(bandCount(items.length, i18n.t('trash.shelfCount')), line);
    band.appendChild(words);
    papers.forEach((item, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'paper-ball';
      el.style.left = `${PAPERS_FROM + i * PAPER_STEP}px`;
      el.style.setProperty('--tone', item.tone);
      const turn = (i * 67) % 360;
      el.innerHTML = `<svg viewBox="-18 -18 36 36" aria-hidden="true"><path transform="rotate(${turn})" d="${PAPERS[i % PAPERS.length]}"/></svg>`;
      const size = PAPER_SIZES[i % PAPER_SIZES.length];
      el.style.setProperty('--size', `${size}px`);
      el.appendChild(bandLabel(item.title, this.shelfDate(item.date)));
      el.disabled = item.hidden;
      el.title = item.hidden ? i18n.t('trash.lockedNoView') : `${item.title} · ${page.openLabel}`;
      el.setAttribute('aria-label', el.title);
      el.addEventListener('click', () => page.open(item));
      band.appendChild(el);
    });
  }

  // The line by hand; the notes named in it open with a click
  fillShelfLine(line, text, named, page) {
    const name = ({ title }) => (title.length > 26 ? `${title.slice(0, 25).trim()}…` : title);
    fillHandLine(
      line,
      text,
      Object.fromEntries(Object.entries(named).map(([key, item]) => [key, name(item)]))
    );
    Object.entries(named).forEach(([key, item]) => {
      const part = line.querySelector(`.is-${key}`);
      if (!part) return;
      part.classList.add('is-named');
      part.style.setProperty('--tone', item.tone);
      if (item.hidden && page.kind === 'trash') return;
      part.classList.add('is-link');
      part.title = page.openLabel;
      part.addEventListener('click', () => page.open(item));
    });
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
      row.style.setProperty('--tone', this.noteTone(note) || item.tone);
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
    // Another width: the papers that fit change
    const band = document.getElementById('trashBand');
    if (!band) return;
    new ResizeObserver(() =>
      requestAnimationFrame(() => {
        const page = this._shelves?.trash?.page;
        if (!page || !band.clientWidth || band.clientWidth === this._papersWidth) return;
        this.renderNoteShelf(page);
      })
    ).observe(band);
  }
}
