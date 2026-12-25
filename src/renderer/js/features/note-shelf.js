// The archive and the deleted notes, laid out as the routines page: at the top a band with a figure,
// a line by hand and the page's own drawing (an archive box for each folder, or the deleted notes as
// crumpled papers on their way to the basket), under it a card for each note with its columns and
// what can be done with it. A click on a box shows only what is in it, a second one all again.

import { i18n } from '../i18n.js';
import { fillHandLine } from './dashboard.js';
import { bandHead, bandLabel, bandScroll, columnHead } from './page-band.js';

const PLAIN_TONE = 'var(--text-muted)';
// The papers drawn on their way to the basket (as many as fit), the room of each and of the words
// before them
const MAX_PAPERS = 12;
const PAPER_STEP = 92;
const PAPERS_FROM = 254;
const PAPER_Y = 50;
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
      else this.renderBoxesBand(band, page, state);
      band.querySelector('.thread-scroll').scrollLeft = scrolled;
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
  // The archive: a box for each folder with archived notes and for each archived folder
  renderBoxesBand(band, page, state) {
    const { items } = page;
    const notes = items.filter((item) => !item.folder);
    const folders = items.length - notes.length;
    const { head, line } = bandHead(
      notes.length || folders,
      !notes.length
        ? i18n.t('archive.shelfFolders')
        : folders
          ? i18n.t('archive.shelfBoth', { count: folders })
          : i18n.t('archive.shelfNotes')
    );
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
    this.fillShelfLine(line, i18n.t(`archive.${key}`), named, page);

    const boxes = new Map();
    items.forEach((item) => {
      const box = boxes.get(item.box) || {
        id: item.box,
        name: item.folder ? item.title : item.place || i18n.t('dashboard.weekNoFolder'),
        tone: item.boxTone,
        folder: !!item.folder,
        count: 0,
      };
      box.count += item.folder ? item.inside.length : 1;
      boxes.set(item.box, box);
    });
    const lane = document.createElement('div');
    lane.className = 'thread-lane shelf-lane';
    [...boxes.values()]
      .sort((a, b) => a.folder - b.folder || b.count - a.count)
      .forEach((box) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'shelf-box';
        el.style.setProperty('--tone', box.tone);
        el.classList.toggle('is-on', state.filter === box.id);
        el.classList.toggle('is-dim', state.filter !== null && state.filter !== box.id);
        el.setAttribute('aria-pressed', String(state.filter === box.id));
        // A paper more looks out of it for each note, three at most
        const papers = ['M15 21V9L31 7V21', 'M27 21L30 4 47 7 45 21', 'M40 21L45 9 56 13 53 21']
          .slice(0, box.count)
          .map((d) => `<path class="shelf-box-paper" d="${d}"/>`)
          .join('');
        el.innerHTML = `<svg width="68" height="66" aria-hidden="true">${papers}<path class="shelf-box-body" d="M8 31V57Q8 61 12 61H56Q60 61 60 57V31"/><path class="shelf-box-lid" d="M6 21H62Q64 21 64 23V29Q64 31 62 31H6Q4 31 4 29V23Q4 21 6 21Z"/><rect class="shelf-box-plate" x="22" y="38" width="24" height="15" rx="4"/><text x="34" y="49.500" text-anchor="middle">${box.count}</text></svg>`;
        el.appendChild(
          bandLabel(
            box.name,
            i18n.t(box.folder ? 'archive.archivedFolder' : 'archive.folderMeta', {
              count: box.count,
            })
          )
        );
        el.addEventListener('click', () => {
          state.filter = state.filter === box.id ? null : box.id;
          if (box.folder && state.filter) state.open.add(box.id);
          this.renderNoteShelf(page);
        });
        lane.appendChild(el);
      });
    band.append(head, bandScroll(lane));
  }

  // The deleted notes: crumpled papers, the last one first, hopping to the basket
  renderPapersBand(band, page) {
    const { items } = page;
    const { head, line } = bandHead(items.length, i18n.t('trash.shelfCount'));
    this.fillShelfLine(line, i18n.t('trash.shelfLine'), { last: items[0] }, page);
    const width = band.clientWidth;
    this._papersWidth = width;
    const fit = width ? Math.floor((width - PAPERS_FROM) / PAPER_STEP) - 1 : MAX_PAPERS;
    const papers = items.slice(0, Math.max(1, Math.min(MAX_PAPERS, fit)));
    const x = (i) => PAPER_STEP / 2 + i * PAPER_STEP;
    const end = x(papers.length);
    let hops = '';
    papers.forEach((item, i) => {
      const last = i === papers.length - 1;
      const from = x(i) + 17;
      const to = last ? end - 4 : x(i + 1) - 17;
      hops += `<path class="paper-hop" d="M${from} ${PAPER_Y - 12}Q${(from + to) / 2} ${last ? 0 : 14} ${to} ${last ? 26 : PAPER_Y - 12}"/>`;
    });
    const basket = `<g class="paper-basket" transform="translate(${end} 0)"><path d="M-20 34L-15 65Q-14.500 68-11 68H11Q14.500 68 15 65L20 34"/><path d="M-23 34H23"/><path class="is-thin" d="M-10 34L-7 68M0 34V68M10 34L7 68M-18 45H18M-16 56H16"/></g>`;
    const lane = document.createElement('div');
    lane.className = 'thread-lane paper-lane';
    lane.style.width = `${end + PAPER_STEP / 2}px`;
    lane.innerHTML = `<svg aria-hidden="true" width="100%" height="80">${hops}${basket}</svg>`;
    const label = (i, name, text) => {
      const el = bandLabel(name, text);
      el.style.left = `${x(i)}px`;
      lane.appendChild(el);
    };
    papers.forEach((item, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'paper-ball';
      el.style.left = `${x(i)}px`;
      el.style.setProperty('--tone', item.tone);
      el.innerHTML = `<svg viewBox="-18 -18 36 36" width="36" height="36" aria-hidden="true"><path d="${PAPERS[i % PAPERS.length]}"/></svg>`;
      el.disabled = item.hidden;
      el.title = item.hidden ? i18n.t('trash.lockedNoView') : `${item.title} · ${page.openLabel}`;
      el.setAttribute('aria-label', `${item.title} · ${page.openLabel}`);
      el.addEventListener('click', () => page.open(item));
      lane.appendChild(el);
      label(i, item.title, this.shelfDate(item.date));
    });
    label(papers.length, i18n.t('trash.basket'), i18n.t('trash.basketKept'));
    band.append(head, bandScroll(lane));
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
