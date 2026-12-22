// The archive and the deleted notes, drawn the same way: at the top a shelf with a book for each
// archived note (thicker for a longer one, in its folder's color, a box for an archived folder), or
// the last deleted notes as papers in a basket; under it the list, and the chosen note beside it
// with what can be done with it. A click on a book, a paper or a row chooses it; a folder's name on
// the shelf shows only that folder's.

import { i18n } from '../i18n.js';
import { fillHandLine } from './dashboard.js';

// Where the books and papers begin, after the figures and the line
const SHELF_FROM = 318;
const SHELF_END = 22;
const BOOK_GAP = 2;
const GROUP_GAP = 16;
const BOX_WIDTH = 72;
const SHEET_STEP = 90;
const MAX_SHEETS = 10;
const TILTS = [-3, 2, -1.5, 3, -2, 2.5];
const PLAIN_TONE = 'var(--text-muted)';
const PEN = 'M.5 4.5C25 1 60 2 99.5 4.2M12 7C34 5 58 5.4 78 6.4';

const bookWidth = (item) =>
  item.folder ? BOX_WIDTH : Math.round(24 + Math.min(16, item.words / 75));
const newest = (key) => (a, b) => new Date(b[key] || 0) - new Date(a[key] || 0);

export class NoteShelfFeature {
  // A note as the shelf shows it
  shelfNote(note, extra = {}) {
    const folder = note.folderId ? this.folderById?.(note.folderId) : null;
    return {
      id: note.id,
      note,
      title: this.displayTitle(note),
      place: folder ? this.folderDisplayName(folder) : extra.place || '',
      tone: folder?.color ? this.toneColor(folder.color) : PLAIN_TONE,
      words: note.wordCount || 0,
      edited: note.updatedAt || note.createdAt,
      tags: note.tags || [],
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

  // page: { kind: 'archive' | 'trash', box, items, actions(item) -> [{ key, icon, label, look, run }],
  // restore: { icon, label, run }, open(item) }
  renderNoteShelf(page) {
    const { kind, box, items } = page;
    this._shelves = this._shelves || {};
    const state = (this._shelves[kind] = this._shelves[kind] || { filter: '', query: '' });
    state.page = page;
    if (state.filter && !items.some((item) => item.place === state.filter)) state.filter = '';
    const query = this.normalizeForSearch(state.query);
    const shown = items.filter(
      (item) =>
        (!state.filter || item.place === state.filter) &&
        (!query ||
          this.normalizeForSearch(item.title).includes(query) ||
          (!item.hidden && this.normalizeForSearch(this.shelfText(item, Infinity)).includes(query)))
    );
    const chosen = shown.find((item) => item.id === state.chosen) || shown[0];
    state.chosen = chosen?.id;

    // The search keeps its caret while the page is drawn again
    const field = box.querySelector('.shelf-search input');
    const caret = field && document.activeElement === field ? field.selectionStart : null;
    const scroll = box.querySelector('.shelf-rows')?.scrollTop || 0;
    box.innerHTML = `<section class="note-shelf is-${kind}"><div class="garden-count"><b></b><span></span></div><p class="hand-line garden-line"></p><div class="shelf-stand"></div><div class="shelf-ledge"></div></section>
      <div class="shelf-columns">
        <section class="shelf-list"><div class="shelf-list-head"><b></b><small></small><button type="button" class="shelf-all"></button><label class="shelf-search"><i class="fas fa-magnifying-glass"></i><input type="text" /></label></div><div class="shelf-rows"></div></section>
        <section class="shelf-preview"></section>
      </div>`;
    this.renderShelfBand(box.querySelector('.note-shelf'), page, state, shown);
    const head = box.querySelector('.shelf-list-head');
    head.querySelector('b').textContent = state.filter || i18n.t(`${kind}.listed`);
    head.querySelector('small').textContent = shown.length;
    const all = head.querySelector('.shelf-all');
    all.textContent = i18n.t('archive.showAll');
    all.hidden = !state.filter;
    all.addEventListener('click', () => {
      state.filter = '';
      this.renderNoteShelf(page);
    });
    const input = head.querySelector('input');
    input.placeholder = i18n.t(`${kind}.search`);
    input.setAttribute('aria-label', input.placeholder);
    input.value = state.query;
    input.addEventListener('input', () => {
      state.query = input.value;
      this.renderNoteShelf(page);
    });
    const rows = box.querySelector('.shelf-rows');
    rows.append(...shown.map((item) => this.shelfRow(item, page, item === chosen)));
    if (!shown.length) {
      rows.innerHTML = '<p class="shelf-none"></p>';
      rows.firstChild.textContent = i18n.t('archive.noMatch');
    }
    rows.scrollTop = scroll;
    this.renderShelfPreview(box.querySelector('.shelf-preview'), chosen, page);
    if (caret !== null) {
      input.focus();
      input.setSelectionRange(caret, caret);
    }
  }

  shelfText(item, length) {
    if (item.folder) return item.inside.map((note) => this.displayTitle(note)).join(', ');
    return this.noteExcerpt(item.note, length);
  }

  chooseOnShelf(kind, id, scroll = true) {
    const state = this._shelves[kind];
    const item = state.page.items.find((x) => x.id === id);
    if (!item) return;
    state.chosen = id;
    // Chosen on the shelf while the list shows others: the list shows all again
    if (state.filter && item.place !== state.filter) state.filter = '';
    if (scroll) state.query = '';
    this.renderNoteShelf(state.page);
    if (scroll)
      state.page.box.querySelector('.shelf-row.is-chosen')?.scrollIntoView({ block: 'nearest' });
  }

  // ============ The shelf ============
  renderShelfBand(band, page, state, shown) {
    const { kind, items } = page;
    const notes = items.filter((item) => !item.folder);
    const folders = items.length - notes.length;
    const isTrash = kind === 'trash';
    band.querySelector('.garden-count b').textContent = notes.length || folders;
    band.querySelector('.garden-count span').textContent = isTrash
      ? i18n.t('trash.shelfCount')
      : !notes.length
        ? i18n.t('archive.shelfFolders')
        : folders
          ? i18n.t('archive.shelfBoth', { count: folders })
          : i18n.t('archive.shelfNotes');

    // By hand: the longest and the oldest archived note, or the last one deleted (each to choose)
    const line = band.querySelector('.garden-line');
    const name = (item) =>
      item.title.length > 26 ? `${item.title.slice(0, 25).trim()}…` : item.title;
    const named = {};
    let text;
    if (isTrash) {
      named.last = items[0];
      text = i18n.t('trash.shelfLine');
    } else if (!notes.length) text = i18n.t('archive.shelfOnlyFolders');
    else {
      named.long = notes.reduce((a, b) => (b.words > a.words ? b : a));
      named.old = [...notes].sort(newest('edited')).at(-1);
      text = i18n.t(
        notes.length === 1
          ? 'archive.shelfOne'
          : named.long === named.old
            ? 'archive.shelfSame'
            : 'archive.shelfLine'
      );
    }
    fillHandLine(
      line,
      text,
      Object.fromEntries(Object.entries(named).map(([key, item]) => [key, name(item)]))
    );
    Object.entries(named).forEach(([key, item]) => {
      const part = line.querySelector(`.is-${key}`);
      if (!part) return;
      part.style.setProperty('--group-tone', item.tone);
      part.addEventListener('click', () => this.chooseOnShelf(kind, item.id));
    });

    const width = page.box.clientWidth;
    page.box.dataset.width = width;
    const room = width - SHELF_FROM - SHELF_END;
    const stand = band.querySelector('.shelf-stand');
    const ledge = band.querySelector('.shelf-ledge');
    const button = (item, className) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = className;
      el.title = item.folder
        ? item.title
        : `${item.title}, ${i18n.t('archive.words', { count: item.words.toLocaleString(this.getLocale()) })}`;
      el.style.setProperty('--group-tone', item.tone);
      el.classList.toggle('is-chosen', item.id === state.chosen);
      el.classList.toggle('is-dim', !shown.includes(item));
      el.addEventListener('click', () => this.chooseOnShelf(kind, item.id));
      return el;
    };
    if (isTrash) {
      const fit = Math.max(1, Math.min(MAX_SHEETS, Math.floor(room / SHEET_STEP)));
      items.slice(0, fit).forEach((item, i) => {
        const sheet = button(item, 'shelf-sheet');
        sheet.style.setProperty('--tilt', `${TILTS[i % TILTS.length]}deg`);
        sheet.innerHTML = '<span></span><u></u><u></u><u></u>';
        sheet.querySelector('span').textContent = item.title;
        stand.appendChild(sheet);
      });
      return;
    }
    if (notes.length) {
      const hint = document.createElement('p');
      hint.textContent = i18n.t('archive.shelfHint');
      ledge.appendChild(hint);
    }
    this.layShelf(items, room).forEach(({ place, tone, books, count, width: size }) => {
      const group = document.createElement('div');
      group.className = 'shelf-group';
      group.style.setProperty('--group-tone', tone);
      group.style.width = `${size}px`;
      books.forEach((item) => {
        const book = button(item, item.folder ? 'shelf-box' : 'shelf-book');
        book.style.width = `${bookWidth(item)}px`;
        book.innerHTML = '<span></span>';
        book.querySelector('span').textContent = item.title;
        if (!item.folder && item.note.icon) {
          const icon = document.createElement('i');
          icon.className = this.noteIconClass(item.note);
          book.appendChild(icon);
        }
        group.appendChild(book);
      });
      const label = document.createElement('button');
      label.type = 'button';
      label.className = 'shelf-label';
      label.classList.toggle('is-on', state.filter === place);
      label.setAttribute('aria-pressed', String(state.filter === place));
      label.innerHTML = '<span></span><small></small>';
      label.querySelector('span').textContent = place;
      label.querySelector('small').textContent = count;
      label.title = place;
      label.addEventListener('click', () => {
        state.filter = state.filter === place ? '' : place;
        this.renderNoteShelf(page);
      });
      group.appendChild(label);
      stand.appendChild(group);
    });
  }

  // The books that fit on the shelf, by folder (the fullest first, archived folders last)
  layShelf(items, room) {
    const groups = new Map();
    items.forEach((item) => {
      const group = groups.get(item.place) || {
        place: item.place,
        tone: item.folder ? PLAIN_TONE : item.tone,
        folders: !!item.folder,
        books: [],
      };
      group.books.push(item);
      groups.set(item.place, group);
    });
    let laid = [...groups.values()]
      .map((group) => ({ ...group, count: group.books.length }))
      .sort((a, b) => a.folders - b.folders || b.count - a.count);
    const label = (group) => Math.min(120, group.place.length * 6.6 + 42);
    const size = (group) =>
      Math.max(
        label(group),
        group.books.reduce((sum, item) => sum + bookWidth(item) + BOOK_GAP, -BOOK_GAP)
      );
    const total = () =>
      laid.reduce((sum, group) => sum + size(group), GROUP_GAP * (laid.length - 1));
    // Too many: the widest group gives its oldest book up, then whole groups go
    while (total() > room) {
      const wide = laid
        .filter((group) => group.books.length > 1 && size(group) > label(group))
        .sort((a, b) => size(b) - size(a))[0];
      if (wide) wide.books.pop();
      else if (laid.length > 1) laid = laid.slice(0, -1);
      else break;
    }
    return laid.map((group) => ({ ...group, width: Math.ceil(size(group)) }));
  }

  // ============ The list and the chosen note ============
  shelfRow(item, page, chosen) {
    const { kind, restore } = page;
    const row = document.createElement('div');
    row.className = `shelf-row ${kind}-${item.folder ? 'folder' : 'note'}`;
    row.classList.toggle('is-chosen', chosen);
    row.dataset.itemId = item.id;
    row.style.setProperty('--group-tone', item.tone);
    row.innerHTML = `<button type="button" class="shelf-row-main"><span class="shelf-tile"><i></i></span><span class="shelf-row-text"><b class="shelf-row-title"></b><small></small></span><time></time></button><button type="button" class="shelf-restore ${kind}-restore"><i class="fas ${restore.icon}"></i></button>`;
    this.paintShelfIcon(row.querySelector('.shelf-tile i'), item);
    row.querySelector('.shelf-row-title').textContent = item.title;
    row.querySelector('small').textContent = item.folder
      ? [i18n.t('archive.folderMeta', { count: item.inside.length }), this.shelfText(item)]
          .filter(Boolean)
          .join(': ')
      : item.hidden
        ? i18n.t('trash.lockedNoView')
        : this.shelfText(item, 140);
    row.querySelector('time').textContent = this.shelfDate(item.date);
    const main = row.querySelector('.shelf-row-main');
    main.addEventListener('click', () => this.chooseOnShelf(kind, item.id, false));
    if (page.open && !item.folder) main.addEventListener('dblclick', () => page.open(item));
    const back = row.querySelector('.shelf-restore');
    back.title = restore.label;
    back.setAttribute('aria-label', restore.label);
    back.addEventListener('click', () => restore.run(item));
    return row;
  }

  paintShelfIcon(icon, item) {
    if (item.folder) icon.className = this.folderIconClass(item.folder);
    else if (item.note.isLocked) icon.className = 'fas fa-lock';
    else this.paintNoteIcon(icon, item.note);
  }

  // "11 Oct", with the year when it is another one (or when asked)
  shelfDate(value, long = false) {
    const date = new Date(value);
    if (!value || isNaN(date)) return '';
    const other = date.getFullYear() !== new Date().getFullYear();
    return date.toLocaleDateString(this.getLocale(), {
      day: 'numeric',
      month: long ? 'long' : 'short',
      ...(long || other ? { year: 'numeric' } : {}),
    });
  }

  renderShelfPreview(box, item, page) {
    if (!item) {
      box.innerHTML = '<p class="shelf-none"></p>';
      box.firstChild.textContent = i18n.t('archive.noneChosen');
      return;
    }
    box.style.setProperty('--group-tone', item.tone);
    box.innerHTML = `<div class="shelf-meta"><b></b><span></span></div><h3><span></span><svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><path d="${PEN}"/></svg></h3><div class="shelf-body"></div><div class="shelf-facts"><div class="shelf-tags"></div><small></small></div><div class="shelf-actions"></div>`;
    const place = box.querySelector('.shelf-meta b');
    place.textContent = item.folder
      ? i18n.t('archive.folder')
      : item.place || i18n.t('dashboard.weekNoFolder');
    box.querySelector('.shelf-meta span').textContent = i18n.t(
      page.kind === 'trash'
        ? 'trash.deletedAt'
        : item.folder
          ? 'archive.archivedAt'
          : 'archive.editedAt',
      { date: this.shelfDate(item.date, true) }
    );
    const title = box.querySelector('h3 span');
    title.textContent = item.title;
    title.title = item.title;
    const body = box.querySelector('.shelf-body');
    if (item.folder) {
      item.inside.forEach((note) => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'shelf-inside';
        row.innerHTML = '<i></i><span></span><time></time>';
        this.paintNoteIcon(row.querySelector('i'), note);
        row.querySelector('span').textContent = this.displayTitle(note);
        row.querySelector('time').textContent = this.shelfDate(note.updatedAt || note.createdAt);
        row.addEventListener('click', () => this.openNote(note));
        body.appendChild(row);
      });
    } else if (item.hidden) body.textContent = i18n.t('trash.lockedNoView');
    else {
      body.classList.add('formatted-content');
      this.fillReadOnlyNote(body, item.note);
    }
    box.querySelector('.shelf-tags').append(
      ...item.tags.map((tag) => {
        const chip = document.createElement('span');
        chip.textContent = `#${String(tag).replace(/^#/, '')}`;
        return chip;
      })
    );
    box.querySelector('.shelf-facts small').textContent = [
      item.folder
        ? i18n.t('archive.folderMeta', { count: item.inside.length })
        : item.hidden
          ? ''
          : i18n.t('archive.words', { count: item.words.toLocaleString(this.getLocale()) }),
      item.fact,
    ]
      .filter(Boolean)
      .join(' · ');
    const actions = box.querySelector('.shelf-actions');
    page.actions(item).forEach(({ key, icon, label, look, iconOnly, disabled, run }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `${look} btn-small ${page.kind}-${key}`;
      btn.innerHTML = `<i class="fas ${icon}"></i>`;
      if (iconOnly) {
        btn.title = label;
        btn.setAttribute('aria-label', label);
      } else {
        const text = document.createElement('span');
        text.textContent = label;
        btn.append(' ', text);
      }
      btn.disabled = !!disabled;
      btn.addEventListener('click', run);
      actions.appendChild(btn);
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

  // Another width of the page: the books and papers that fit change
  setupNoteShelf() {
    const watch = new ResizeObserver((entries) =>
      requestAnimationFrame(() =>
        entries.forEach(({ target }) => {
          const state = Object.values(this._shelves || {}).find((s) => s.page.box === target);
          if (!state || !target.clientWidth || !target.querySelector('.note-shelf')) return;
          if (Number(target.dataset.width) !== target.clientWidth) this.renderNoteShelf(state.page);
        })
      )
    );
    [this.archiveList, document.getElementById('trashList')]
      .filter(Boolean)
      .forEach((box) => watch.observe(box));
  }
}
