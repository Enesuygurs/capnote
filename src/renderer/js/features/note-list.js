// Sidebar note list: rendering, filtering, sorting and search

import { i18n } from '../i18n.js';
import { MOOD_KEYWORDS, WEATHER_KEYWORDS } from '../data/moods.js';
import { MAX_PINNED_NOTES } from '../constants.js';

// The blocks a note's text is read in for the map of a search, and how many the map has room for
const SEARCH_BLOCK = /^(P|DIV|H[1-6]|LI|TD|TH|PRE|BLOCKQUOTE|SUMMARY|DETAILS|FIGCAPTION|HR)$/;
const SEARCH_MAP_BLOCKS = 13;

export class NoteListFeature {
  updateNotesList() {
    // Skip rendering during window resize for better performance; redone when resizing ends
    if (this.isResizing) {
      this.renderPendingAfterResize = true;
      return;
    }
    // The open note may have another color or folder now
    this.applyNoteAccent?.();
    // The note graph on screen follows once the list is drawn
    queueMicrotask(() => this.refreshNoteGraph?.());

    this.notesList.innerHTML = '';
    const pinnedList = document.getElementById('pinnedList');
    if (pinnedList) pinnedList.innerHTML = '';

    const filteredNotes = this.getFilteredNotes();
    const sortedNotes = this.getSortedNotes(filteredNotes);

    // Update nav count for visible notes (include folder-contained notes)
    const navCountEl = document.getElementById('navNotesCount');
    this.setCount(navCountEl, this.getVisibleNotesCount(), { alwaysShow: true });

    // The custom order: the notes and the unpinned folders share one list; in the other orders the
    // unpinned folders have their own list below the notes
    const items =
      this.currentSort === 'manual'
        ? this.rootListItems(sortedNotes)
        : sortedNotes.map((note) => ({ note }));
    // On top, the pinned notes and pinned folders together, in the order they were pinned
    const pinned = this.pinnedListItems([
      ...items.filter((item) => item.note?.isPinned),
      ...this.listedFolders(null)
        .filter((folder) => folder.isPinned)
        .map((folder) => ({ folder })),
    ]);
    const rest = items.filter((item) => !item.note?.isPinned);
    let hasFolders = false;
    // The pinned ones have their own section above the notes
    const place =
      (list) =>
      ({ note, folder }) => {
        if (note) {
          list.appendChild(this.createNoteItem(note));
          return true;
        }
        if (!this.folderHiddenByView(folder.id)) {
          list.appendChild(this.createFolderElement(folder));
          hasFolders = true;
          return true;
        }
        return false;
      };
    const pinnedShown = pinned.filter(place(pinnedList || this.notesList)).length;
    rest.forEach(place(this.notesList));
    document
      .getElementById('pinnedSection')
      ?.classList.toggle('hidden', !pinnedList || !pinnedShown);
    this.setCount(document.getElementById('navPinnedCount'), pinnedShown);
    // The notes' count leaves out what the pinned section shows: the pinned notes and the notes in
    // pinned folders (and the folders inside them)
    const pinnedNoteIds = new Set(pinned.filter((item) => item.note).map((item) => item.note.id));
    const pinnedFolderIds = new Set(
      pinned.filter((item) => item.folder).map((item) => item.folder.id)
    );
    const inPinnedFolder = (note) =>
      !!note.folderId &&
      (this.folderChain?.(note.folderId) || []).some((f) => pinnedFolderIds.has(f.id));
    const listed = this.notes.filter(
      (note) =>
        this.matchesCurrentView(note) &&
        !(pinnedList && (pinnedNoteIds.has(note.id) || inPinnedFolder(note)))
    ).length;
    this.setCount(navCountEl, listed, { alwaysShow: true });
    if (hasFolders) this.restoreFolderExpansion();
    this.renderEmptyNotesList();
    this.renderSearchResults();

    // Also update folder notes for custom folders
    this.updateFolderNotes();
    // The open note's side panel follows the list (a deleted or moved note leaves its links)
    if (this.currentNote && this.isViewerOpen?.() && !this.currentNote.isVersionPreview) {
      this.renderNoteSide?.(this.currentNote);
    }
  }

  // While searching, the list makes way for the notes found: those with the search in their title
  // first, then by how often it is in them, then newest; each with a map of where it is
  renderSearchResults() {
    const box = document.getElementById('searchResults');
    const nav = document.querySelector('.sidebar-nav');
    if (!box || !nav) return;
    const term = this.currentSearchTerm();
    box.classList.toggle('hidden', !term);
    nav.classList.toggle('hidden', !!term);
    if (!term) {
      box.replaceChildren();
      return;
    }
    const found = this.notes
      .filter((note) => this.matchesCurrentView(note, term))
      .map((note) => ({ note, map: this.searchMap(note, term) }))
      .sort(
        (x, y) =>
          y.map.weight - x.map.weight ||
          new Date(y.note.updatedAt || y.note.createdAt) -
            new Date(x.note.updatedAt || x.note.createdAt)
      );
    if (!found.length) {
      box.replaceChildren(...this.nothingFound(term));
      return;
    }
    const title = document.createElement('div');
    title.className = 'search-results-group';
    title.innerHTML = '<b></b><span></span>';
    title.querySelector('b').textContent = i18n.t('search.found');
    title.querySelector('span').textContent = found.length;
    box.replaceChildren(title, ...found.map(({ note, map }) => this.searchResultRow(note, map)));
  }

  // A note found: its icon, title and date, and under them its map (none without one)
  searchResultRow(note, map = null) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'search-result';
    row.dataset.noteId = note.id;
    row.dataset.age = this.noteAge(note);
    row.classList.toggle('active', note.id === this.currentNote?.id);
    const tone = this.noteTone(note);
    if (tone) row.style.setProperty('--row-tone', tone);
    row.innerHTML =
      '<i class="search-result-icon" aria-hidden="true"></i><span class="search-result-title"></span><span class="search-result-date"></span>';
    const icon = row.querySelector('.search-result-icon');
    if (note.isLocked) icon.classList.add('fas', 'fa-lock');
    else if (note.filePath) icon.className += ` ${this.fileNoteIcon(note)}`;
    else icon.className += ` ${this.noteIconClass(note)}`;
    row.querySelector('.search-result-title').textContent = this.displayTitle(note);
    row.querySelector('.search-result-date').textContent = this.noteListDate(
      note.updatedAt || note.createdAt
    );
    if (map) {
      const line = document.createElement('span');
      line.className = 'search-map';
      line.setAttribute('aria-hidden', 'true');
      line.append(
        ...map.parts.map((part) => {
          const piece = document.createElement('span');
          piece.style.flexGrow = Math.max(part.length, 9);
          // Places too close to tell apart share a notch
          const places = new Set(
            part.hits.map((at) =>
              Math.min(94, Math.max(6, Math.round((at / part.length) * 25) * 4))
            )
          );
          places.forEach((left) => {
            const notch = document.createElement('i');
            notch.style.left = `${left}%`;
            piece.append(notch);
          });
          return piece;
        })
      );
      row.append(line);
      if (map.count) {
        const count = document.createElement('span');
        count.className = 'search-result-count';
        count.textContent = map.count;
        count.setAttribute('aria-label', i18n.t('search.places', { count: map.count }));
        row.append(count);
      }
    }
    row.addEventListener('click', () => this.selectNote(note));
    return row;
  }

  // Where the search is in a note: its title, the blocks of its text and the tags found, each with
  // its length and the places; blocks beyond the map's room are drawn together
  searchMap(note, term) {
    const words = term.split(/\s+/).filter((w) => w.length > 1 && w.startsWith('#'));
    const text = term
      .split(/\s+/)
      .filter((w) => w && !w.startsWith('#'))
      .join(' ');
    if (text) words.push(text);
    const part = (value, wanted = words) => {
      const hits = [];
      wanted.forEach((word) => {
        for (let at = value.indexOf(word); at >= 0; at = value.indexOf(word, at + word.length))
          hits.push(at);
      });
      return { length: value.length, hits };
    };
    const title = part(this.foldCase(note.title));
    const blocks = note.isLocked ? [] : this.searchBlocks(note).map((block) => part(block));
    const size = Math.max(1, blocks.reduce((sum, b) => sum + b.length, 0) / SEARCH_MAP_BLOCKS);
    const joined = [];
    blocks.forEach((block) => {
      const last = joined[joined.length - 1];
      if (!last || blocks.length <= SEARCH_MAP_BLOCKS || last.length + block.length > size * 1.4)
        joined.push(block);
      else {
        last.hits.push(...block.hits.map((at) => at + last.length));
        last.length += block.length;
      }
    });
    const tags = (note.tags || [])
      .map((tag) =>
        part(
          this.foldCase(tag),
          words.map((w) => w.replace(/^#/, ''))
        )
      )
      .filter((tag) => tag.hits.length);
    const parts = [title, ...joined, ...tags].filter((p) => p.length);
    const count = parts.reduce((sum, p) => sum + p.hits.length, 0);
    return { parts, count, weight: count + (title.hits.length ? 100 : 0) };
  }

  // A note's text in its blocks (paragraphs, headings, list items, table cells), folded for
  // search; cached until the content changes
  searchBlocks(note) {
    const entry = this.cachedNoteText(note);
    if (entry.blocks) return entry.blocks;
    const blocks = [''];
    if (note.isMarkdown) blocks.push(...String(note.content || '').split('\n'));
    else {
      const read = (node) => {
        if (node.nodeType === Node.TEXT_NODE) blocks[blocks.length - 1] += node.data;
        else if (node.nodeName === 'BR') blocks.push('');
        else {
          const isBlock = SEARCH_BLOCK.test(node.nodeName);
          if (isBlock) blocks.push('');
          node.childNodes.forEach(read);
          if (isBlock) blocks.push('');
        }
      };
      read(this.parseInertHtml(note.content || ''));
    }
    entry.blocks = blocks.map((b) => this.foldCase(b).trim()).filter(Boolean);
    return entry.blocks;
  }

  // Text as safe HTML with each place the search is found wrapped in <mark>
  markSearch(value, text) {
    const plain = String(value || '');
    if (!text) return this.escapeHtml(plain);
    const folded = this.foldCase(plain);
    let html = '';
    let from = 0;
    let at = folded.indexOf(text);
    while (at >= 0) {
      html += `${this.escapeHtml(plain.slice(from, at))}<mark>${this.escapeHtml(plain.slice(at, at + text.length))}</mark>`;
      from = at + text.length;
      at = folded.indexOf(text, from);
    }
    return html + this.escapeHtml(plain.slice(from));
  }

  // Nothing in the list: no notes yet (a way to write the first one), or none matching the
  // search and filters
  renderEmptyNotesList() {
    if (this.getVisibleNotesCount() > 0) return;
    const hasNotes = this.notes.some((note) => !note.isArchived);
    const empty = document.createElement('div');
    empty.className = 'notes-list-empty';
    if (hasNotes) {
      empty.textContent = i18n.t('noteList.noMatch');
    } else {
      empty.innerHTML =
        '<p></p><button type="button" class="btn-tinted btn-small"><i class="fas fa-pen"></i> <span></span></button>';
      empty.querySelector('p').textContent = i18n.t('noteList.empty');
      empty.querySelector('span').textContent = i18n.t('noteList.writeFirst');
      empty.querySelector('button').addEventListener('click', () => this.createNewNote());
    }
    this.notesList.appendChild(empty);
  }

  // A folder clicked outside the list (a note's path, the graph) is shown in it: open, with the
  // folders it is in, its row in sight and lit for a moment. A locked one asks its password.
  revealFolderInList(folder) {
    if (this.isFolderLockedForView(folder.id)) {
      this.showFolderLockPage(folder);
      return;
    }
    if (document.getElementById('sidebar')?.classList.contains('hidden')) this.toggleSidebar();
    const closed = this.folderChain(folder.id).filter((f) => !f.expanded);
    if (closed.length) {
      closed.forEach((f) => (f.expanded = true));
      this.saveFolders();
      this.updateFoldersList();
    }
    const row = document.querySelector(
      `.sidebar-nav .folder-item[data-folder-id="${CSS.escape(folder.id)}"]`
    );
    row?.scrollIntoView({ block: 'nearest' });
    const tone = this.toneColor(folder.color);
    row?.animate(
      [
        { background: `color-mix(in srgb, ${tone} 26%, transparent)` },
        { background: 'transparent' },
      ],
      { duration: 900, easing: 'ease-in' }
    );
  }

  // A note that opens is shown in the list: the folders it is in open (a closed one would hide
  // it), and its row scrolls into view
  revealNoteInList(note) {
    if (!note) return;
    const closed = note.folderId
      ? this.folderChain(note.folderId).filter((f) => !f.expanded && !f.isArchived)
      : [];
    if (closed.length && !this.isNoteHiddenByFolderLock(note)) {
      closed.forEach((f) => (f.expanded = true));
      this.saveFolders();
      this.updateFoldersList();
      this.setActiveNoteInList(note.id);
    }
    const row = document.querySelector(`.sidebar-nav .note-item[data-note-id="${note.id}"]`);
    row?.scrollIntoView({ block: 'nearest' });
  }

  // The open note is the active row, in every list it shows in (the pinned section, the notes,
  // folders); every other row loses it (a list redrawn meanwhile may have left more than one)
  setActiveNoteInList(noteId) {
    const id = noteId == null ? null : String(noteId);
    // Opening a note marks its row again
    document.body.classList.remove('open-note-unmarked');
    const mark = () => {
      document
        .querySelectorAll(
          '.sidebar .note-item[data-note-id], .sidebar .search-result[data-note-id]'
        )
        .forEach((row) => {
          row.classList.toggle('active', row.getAttribute('data-note-id') === id);
        });
    };
    mark();
    // A folder's notes drawn a moment later (render timing): marked then too
    requestAnimationFrame(mark);
  }

  clearActiveNoteInList() {
    // Clear active from main notes list
    const activeNote = this.notesList.querySelector('.note-item.active');
    if (activeNote) {
      activeNote.classList.remove('active');
    }

    // Clear active from folder note lists
    document.querySelectorAll('.folder-notes-container[data-folder-id]').forEach((container) => {
      const activeInFolder = container.querySelector('.folder-note-item.active');
      if (activeInFolder) {
        activeInFolder.classList.remove('active');
      }
    });
  }

  updateFolderNotes() {
    // Skip rendering during window resize for better performance; redone when resizing ends
    if (this.isResizing) {
      this.renderPendingAfterResize = true;
      return;
    }
    // The top folders' containers: each one draws the folders inside it (and their notes)
    document.querySelectorAll('.folder-notes-container[data-folder-id]').forEach((container) => {
      if (!container.parentElement.closest('.folder-notes-container')) {
        this.renderFolderNotes(container);
      }
    });
  }

  isCreatedToday(note) {
    return new Date(note.createdAt).toDateString() === new Date().toDateString();
  }

  currentSearchTerm() {
    return this.normalizeForSearch(this.searchInput ? this.searchInput.value : '');
  }

  // Whether a note passes the selected filter (today / favorites) and the search term.
  // Folder membership is up to the caller.
  matchesCurrentView(note, searchTerm = this.currentSearchTerm()) {
    // Archived notes stay out of the list; the archive page shows them
    if (note.isArchived) return false;
    // So do the notes of a folder that is locked now
    if (this.isNoteHiddenByFolderLock(note)) return false;
    if (this.currentFilter === 'today' && !this.isCreatedToday(note)) return false;
    // A favorite folder brings all that is in it (its folders too) into the favorites
    if (
      this.currentFilter === 'favorites' &&
      !note.isFavorite &&
      !this.inFavoriteFolder(note.folderId)
    )
      return false;
    if (this.currentTag && !this.noteHasTag(note, this.currentTag)) return false;
    return !searchTerm || this.noteMatchesSearch(note, searchTerm);
  }

  // Whether a folder, or one it is in, is a favorite
  inFavoriteFolder(folderId) {
    if (!folderId) return false;
    return (this.folderChain?.(folderId) || []).some((f) => f.isFavorite);
  }

  // While filtering or searching, folders without matching notes are hidden; a favorite folder
  // still shows in the favorites when it is empty (with no search or tag narrowing it)
  folderHiddenByView(folderId) {
    if (!this.isViewFiltered() || this.getVisibleCountForFolder(folderId)) return false;
    return !(
      this.currentFilter === 'favorites' &&
      !this.currentTag &&
      !this.currentSearchTerm() &&
      this.inFavoriteFolder(folderId)
    );
  }

  // While filtering or searching, folders without matching notes are hidden
  isViewFiltered() {
    return this.currentFilter !== 'all' || !!this.currentTag || !!this.currentSearchTerm();
  }

  // Notes shown in the root list (folderless ones)
  getFilteredNotes() {
    return this.notes.filter((note) => !note.folderId && this.matchesCurrentView(note));
  }

  // Compute how many notes match the current filter/search including notes inside folders
  getVisibleNotesCount() {
    return this.notes.filter((note) => this.matchesCurrentView(note)).length;
  }

  // Lowercase that is the same in every UI language, by Turkish rules (İ → i, I → ı): "izmir" finds
  // "İzmir" in English too, while "ilik" and "ılık" stay different words. Every letter stays one
  // letter, so a place in the folded text is the same place in the original.
  foldCase(text) {
    return String(text || '').toLocaleLowerCase('tr');
  }

  // Normalize strings for search (folded case, trimmed)
  normalizeForSearch(text) {
    return this.foldCase(text).trim();
  }

  // Visible text of a note (no HTML markup) as it is written, and folded for search; both cached
  // until the content changes, so searching does not read every note's HTML on each key
  plainTextOf(note) {
    return this.cachedNoteText(note).plain;
  }

  searchableText(note) {
    return this.cachedNoteText(note).text;
  }

  cachedNoteText(note) {
    if (!this.searchTextCache) this.searchTextCache = new WeakMap();
    const cached = this.searchTextCache.get(note);
    if (cached && cached.content === note.content) return cached;
    const plain = note.isMarkdown ? note.content || '' : this.getPlainText(note.content);
    const entry = { content: note.content, plain, text: this.normalizeForSearch(plain) };
    this.searchTextCache.set(note, entry);
    return entry;
  }

  // Words describing a note's mood and weather: their names in the UI language plus English keywords
  moodWeatherSearchWords(note) {
    const words = [
      this.findMoodButton(note.mood)?.title,
      this.findWeatherButton(note.weather)?.title,
      ...(MOOD_KEYWORDS[note.mood] || []),
      ...(WEATHER_KEYWORDS[note.weather] || []),
    ];
    return words.map((word) => this.normalizeForSearch(word || '')).filter(Boolean);
  }

  // "#word" in the search must match one of the note's tags (a tag starting with the word, so "#wo"
  // finds "work") or a "#word" written in its text; the rest of the search is matched as usual
  noteMatchesSearch(note, searchTerm) {
    // A locked note with a hidden title is not found by its title or tags
    if (this.isNoteTitleHidden?.(note)) return false;
    const words = searchTerm.split(/\s+/).filter(Boolean);
    const hashtags = words.filter((w) => w.length > 1 && w.startsWith('#'));
    const rest = words.filter((w) => !w.startsWith('#')).join(' ');
    if (!hashtags.every((tag) => this.noteMatchesHashtag(note, tag))) return false;
    return !rest || this.noteMatchesText(note, rest);
  }

  noteMatchesHashtag(note, hashtag) {
    const word = hashtag.slice(1);
    return (
      (note.tags || []).some((tag) =>
        this.normalizeForSearch(tag).replace(/^#/, '').startsWith(word)
      ) || this.searchableText(note).includes(hashtag)
    );
  }

  // Decide if a note matches searchTerm, including mood/weather keyword mapping
  noteMatchesText(note, searchTerm) {
    if (this.normalizeForSearch(note.title).includes(searchTerm)) return true;
    if (this.searchableText(note).includes(searchTerm)) return true;
    if ((note.tags || []).some((tag) => this.normalizeForSearch(tag).includes(searchTerm)))
      return true;

    // Mood and weather match a word that starts with the search term
    return (
      searchTerm.length >= 2 &&
      this.moodWeatherSearchWords(note).some((word) => word.startsWith(searchTerm))
    );
  }

  // Titles in the UI language's alphabetical order (a note without a title sorts as empty)
  compareTitles(a, b) {
    return String(a.title || '').localeCompare(String(b.title || ''), this.getLocale());
  }

  getSortedNotes(notes) {
    return notes.sort((a, b) => {
      // Always show pinned notes first, in their own order
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      if (a.isPinned && b.isPinned) return this.pinKey(a) - this.pinKey(b);

      // Then sort by selected criteria
      switch (this.currentSort) {
        case 'date-asc':
          return new Date(a.createdAt) - new Date(b.createdAt);
        case 'date-desc':
          return new Date(b.createdAt) - new Date(a.createdAt);
        case 'updated-asc':
          return new Date(a.updatedAt || a.createdAt) - new Date(b.updatedAt || b.createdAt);
        case 'updated-desc':
          return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
        case 'title-asc':
          return this.compareTitles(a, b);
        case 'title-desc':
          return this.compareTitles(b, a);
        case 'manual':
          // Dragged notes keep their place; newer notes without one come first
          return (a.order ?? -1) - (b.order ?? -1) || new Date(b.createdAt) - new Date(a.createdAt);
        default:
          return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
      }
    });
  }

  // The open note's entry in the list follows its title as it is typed, before it is saved
  showTitleInList(title = this.noteTitle.value.trim()) {
    if (!this.currentNote) return;
    const text = title || i18n.t('messages.untitledNote');
    document
      .querySelectorAll(`.note-item[data-note-id="${CSS.escape(this.currentNote.id)}"]`)
      .forEach((item) => {
        item.title = text;
        const label = item.querySelector('.note-item-title');
        if (label) label.textContent = text;
      });
  }

  // One sidebar entry for a note, used by the root list and inside folders.
  // The icon shows a locked note, a file note's file, else the note's own icon in its color (a pin
  // for a pinned note without one); at the right its nearest reminder or its tasks, and a heart for
  // a favorite (dressNoteRow).
  createNoteItem(note, inFolder = false) {
    const div = document.createElement('div');
    div.className = inFolder ? 'nav-subitem folder-note-item note-item' : 'note-item';
    // Only a note new to the list fades in: the list is drawn again on every change, and the rows
    // already there must not blink (nor anything on the app's first drawing)
    if (!this.listedNoteIds) {
      this.listedNoteIds = new Set();
      // The first drawing (this one) shows its rows at once; later ones animate only new notes
      setTimeout(() => (this.listedNoteIdsReady = true));
    }
    if (this.listedNoteIdsReady && !this.listedNoteIds.has(note.id)) div.classList.add('fade-in');
    this.listedNoteIds.add(note.id);
    div.draggable = true;
    div.setAttribute('data-note-id', note.id);
    div.classList.toggle(
      'active',
      !!this.currentNote &&
        this.currentNote.id === note.id &&
        ['viewer', 'editor'].includes(this.currentScreen)
    );
    div.classList.toggle('pinned', !!note.isPinned);
    div.classList.toggle('locked', !!note.isLocked);

    const title = this.displayTitle(note);
    // A locked note shows its lock, open while it is opened for this session
    const icon =
      note.isLocked && !note.lockedByFolder
        ? this.unlockedNotes.has(String(note.id))
          ? 'fas fa-lock-open tone-lock'
          : 'fas fa-lock tone-lock'
        : note.filePath
          ? this.fileNoteIcon(note)
          : note.icon
            ? this.noteIconClass(note)
            : note.isPinned
              ? 'fas fa-thumbtack tone-gold'
              : this.noteIconClass(note);
    const ownLook = !note.filePath && !(note.isLocked && !note.lockedByFolder);
    const iconColor = ownLook && this.noteColor(note);
    div.innerHTML = `
            <i class="${icon} nav-icon"${iconColor ? ` style="color: ${iconColor}"` : ''}></i>
            <span class="nav-text note-item-title">${this.escapeHtml(title)}</span>
        `;
    this.dressNoteRow(div, note);

    div.classList.toggle('is-selected', this.selectedNoteIds.has(note.id));
    // Ctrl/Cmd+click picks the note for a selection; a plain click opens it
    div.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey) {
        this.toggleSelection('note', note.id);
        return;
      }
      this.clearSelection();
      this.selectNote(note);
    });
    div.addEventListener('dblclick', (e) => {
      if (e.ctrlKey || e.metaKey) return;
      if (!this.isOnTextOf(div.querySelector('.note-item-title'), e)) return;
      this.startRenameNote(note, div);
    });
    div.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.showSelectionMenuIfSelected(e.clientX, e.clientY, 'note', note.id)) return;
      this.showNoteContextMenu(e.clientX, e.clientY, note.id);
    });

    div.addEventListener('dragstart', (e) => {
      // A pinned note moves only among the pinned ones of its list
      e.dataTransfer.setData('text/plain', note.id);
      this.draggedNoteId = note.id;
      div.classList.add('dragging');
      if (note.isPinned) this.showPinZone({ note });
      // A note in a folder can be dropped on the root list, which then needs room even if empty.
      // Changing the layout during dragstart cancels the drag, so wait a frame.
      if (note.folderId) {
        requestAnimationFrame(() => document.body.classList.add('dragging-folder-note'));
      }
    });
    div.addEventListener('dragend', () => {
      this.hidePinZone();
      this.draggedNoteId = null;
      div.classList.remove('dragging');
      document.body.classList.remove('dragging-folder-note');
      document.getElementById('notesListContainer')?.classList.remove('drag-over');
    });

    // Dropping another note on this row places it before or after this one
    const dropBefore = (e) => {
      const rect = div.getBoundingClientRect();
      return e.clientY < rect.top + rect.height / 2;
    };
    // A folder dragged over a note of the root list goes before or after it (a pinned folder only
    // among the pinned notes and folders)
    const takesFolder = () => {
      if (!this.draggedFolderId || note.isPinned || this.pinnedDragItem()) return false;
      if (!note.folderId) return true;
      // Beside a note of a folder: into that folder (not into itself or one inside it)
      const folder = this.folders.find((f) => f.id === this.draggedFolderId);
      return (
        this.folderParentId(folder) === note.folderId ||
        this.canNestFolder(this.draggedFolderId, note.folderId)
      );
    };
    div.addEventListener('dragover', (e) => {
      // A note dragged from the notes onto a note of the pinned section: it is pinned there
      if (this.pinsOnDrop(note)) {
        e.preventDefault();
        e.stopPropagation();
        const before = dropBefore(e);
        div.classList.toggle('insert-before', before);
        div.classList.toggle('insert-after', !before);
        return;
      }
      // A pinned note or folder dragged: it goes before or after a pinned note of its list only
      const pinned = this.pinnedDragItem();
      if (pinned) {
        if (!this.canPlaceAmongPinned(pinned, { note })) return;
        e.preventDefault();
        e.stopPropagation();
        const before = dropBefore(e);
        div.classList.toggle('insert-before', before);
        div.classList.toggle('insert-after', !before);
        return;
      }
      if (takesFolder()) {
        e.preventDefault();
        e.stopPropagation();
        const before = dropBefore(e);
        div.classList.toggle('insert-before', before);
        div.classList.toggle('insert-after', !before);
        return;
      }
      if (!this.draggedNoteId || this.draggedNoteId === note.id) return;
      e.preventDefault();
      e.stopPropagation();
      document.getElementById('notesListContainer')?.classList.remove('drag-over');
      const before = dropBefore(e);
      div.classList.toggle('insert-before', before);
      div.classList.toggle('insert-after', !before);
    });
    div.addEventListener('dragleave', () => div.classList.remove('insert-before', 'insert-after'));
    div.addEventListener('drop', (e) => {
      div.classList.remove('insert-before', 'insert-after');
      if (this.pinsOnDrop(note)) {
        e.preventDefault();
        e.stopPropagation();
        this.pinAndPlace(this.draggedNoteId, { note }, dropBefore(e));
        return;
      }
      const pinned = this.pinnedDragItem();
      if (pinned) {
        if (!this.canPlaceAmongPinned(pinned, { note })) return;
        e.preventDefault();
        e.stopPropagation();
        this.placeAmongPinned(pinned, { note }, dropBefore(e));
        return;
      }
      if (takesFolder()) {
        e.preventDefault();
        e.stopPropagation();
        const folder = this.folders.find((f) => f.id === this.draggedFolderId);
        const parentId = note.folderId || null;
        if (
          !folder ||
          (this.folderParentId(folder) !== parentId && this.blockedByFolderLock(parentId))
        )
          return;
        if (this.folderParentId(folder) !== parentId) {
          // A folder taken out of another one (or put into the note's) starts from its new list
          if (parentId) {
            folder.parentId = parentId;
            if (folder.isPinned) this.setPinned(folder, false);
          } else delete folder.parentId;
          delete folder.order;
        }
        this.placeInList([{ folder }], { note }, dropBefore(e), parentId);
        return;
      }
      if (!this.draggedNoteId || this.draggedNoteId === note.id) return;
      e.preventDefault();
      e.stopPropagation();
      const ids = this.draggedNoteIds(this.draggedNoteId);
      if (!ids.includes(note.id)) this.reorderNote(ids, note.id, dropBefore(e));
    });

    return div;
  }

  // The root list in the custom order: the given notes (no folder, sorted) and the unpinned
  // folders. A note or folder dragged into place has an order; notes without one come first (the
  // newest on top), folders without one after everything, in their own order.
  // Pin or unpin a note or folder. When it was pinned is kept, so the pinned notes and folders
  // stay in the order they were pinned in (a newly pinned one comes after the others).
  setPinned(item, pinned) {
    item.isPinned = pinned;
    delete item.pinOrder;
    if (pinned) item.pinnedAt = new Date().toISOString();
    else delete item.pinnedAt;
  }

  // Where a pinned note or folder stands among the pinned ones: its place once they were put in
  // order by dragging, else when it was pinned (ones pinned before this was kept come first)
  pinKey(item) {
    return item.pinOrder ?? (Date.parse(item.pinnedAt) || 0);
  }

  // The pinned notes and folders of the root list together, in their order
  pinnedListItems(items) {
    return items.sort((x, y) => this.pinKey(x.note || x.folder) - this.pinKey(y.note || y.folder));
  }

  // How many more can be pinned (notes and folders together count to the limit). Says so when
  // `wanted` do not fit; true when they do.
  canPinMore(wanted = 1) {
    const pinned =
      this.notes.filter((n) => n.isPinned).length + this.folders.filter((f) => f.isPinned).length;
    if (pinned + wanted <= MAX_PINNED_NOTES) return true;
    this.showNotification(
      i18n.t('messages.maxPinnedNotes', { count: MAX_PINNED_NOTES }),
      'warning'
    );
    return false;
  }

  // A note of the notes (not pinned) dragged over a note of the pinned section
  pinsOnDrop(target) {
    if (!target?.isPinned || target.folderId || !this.draggedNoteId) return false;
    const dragged = this.notes.find((n) => n.id === this.draggedNoteId);
    return !!dragged && !dragged.isPinned && !dragged.isArchived;
  }

  // Pin a note dropped on the pinned section and put it where it was dropped (before or after a
  // pinned one, or last). A note from a folder comes out of it into the root list's pinned ones.
  async pinAndPlace(noteId, target, before) {
    const note = this.notes.find((n) => n.id === noteId);
    if (!note || note.isPinned || !this.canPinMore()) return;
    if (note.folderId) note.folderId = null;
    this.setPinned(note, true);
    if (target) {
      await this.placeAmongPinned({ note }, target, before);
    } else {
      await this.saveNotes();
      this.updateNotesList();
      this.updateFoldersList();
    }
  }

  // ============ Opening and closing the sections ============
  // A click on a section's header (Pinned, Notes; not on its buttons) folds its list away or opens
  // it again, as a menu. Which ones are closed is remembered on this computer.
  setupSectionCollapse() {
    const KEY = 'capnote-closed-sections';
    let closed = [];
    try {
      const stored = JSON.parse(localStorage.getItem(KEY) || '[]');
      if (Array.isArray(stored)) closed = stored;
    } catch {}
    const sections = [...document.querySelectorAll('.sidebar-nav .nav-section[data-section]')];
    sections.forEach((section) => {
      section.classList.toggle('is-collapsed', closed.includes(section.dataset.section));
      const header = section.querySelector('.nav-section-header');
      header.addEventListener('click', (e) => {
        if (e.target.closest('.nav-section-controls, button')) return;
        section.classList.toggle('is-collapsed');
        const now = sections
          .filter((s) => s.classList.contains('is-collapsed'))
          .map((s) => s.dataset.section);
        try {
          localStorage.setItem(KEY, JSON.stringify(now));
        } catch {}
      });
    });
  }

  // The pinned section takes a dragged note dropped on it (not on a row): pinned, last
  setupPinnedSectionDrop() {
    const section = document.getElementById('pinnedSection');
    if (!section) return;
    const takes = () => {
      const dragged = this.draggedNoteId && this.notes.find((n) => n.id === this.draggedNoteId);
      return !!dragged && !dragged.isPinned && !dragged.isArchived;
    };
    section.addEventListener('dragover', (e) => {
      if (!takes()) return;
      e.preventDefault();
      section.classList.add('drag-over');
    });
    section.addEventListener('dragleave', (e) => {
      if (!section.contains(e.relatedTarget)) section.classList.remove('drag-over');
    });
    section.addEventListener('drop', (e) => {
      section.classList.remove('drag-over');
      if (!takes()) return;
      e.preventDefault();
      this.pinAndPlace(this.draggedNoteId, null);
    });
  }

  // ============ Reordering the pinned ones ============
  // A pinned note or folder is dragged only among the pinned ones of its list: the root list (its
  // pinned notes and folders) or a folder (its pinned notes).

  // The pinned note or folder being dragged, if it is one: { note } or { folder }
  pinnedDragItem() {
    if (this.draggedFolderId) {
      const folder = this.folders.find((f) => f.id === this.draggedFolderId);
      return folder?.isPinned ? { folder } : null;
    }
    if (this.draggedNoteId) {
      const note = this.notes.find((n) => n.id === this.draggedNoteId);
      return note?.isPinned ? { note } : null;
    }
    return null;
  }

  // Which pinned group an item is in: a folder's id, or the root list
  pinGroupOf(item) {
    return item.folder ? 'root' : item.note.folderId || 'root';
  }

  // The rows of a pinned group: the pinned notes (and, in the root list, folders) of a list
  pinZoneRows(item) {
    const group = this.pinGroupOf(item);
    if (group === 'root') {
      // A pinned folder counts whole: with what is in it, when it is open
      return [...this.notesList.children].filter((el) => {
        if (el.classList.contains('note-item')) return el.classList.contains('pinned');
        const id =
          el.classList.contains('folder-container') && el.firstElementChild?.dataset.folderId;
        return !!id && !!this.folders.find((f) => f.id === id)?.isPinned;
      });
    }
    const box = document.querySelector(`.folder-notes-container[data-folder-id="${group}"]`);
    return box ? [...box.children].filter((el) => el.matches('.note-item.pinned')) : [];
  }

  // While a pinned note or folder is dragged, the pinned ones of its list (the only place it can
  // go) are marked with a frame that follows the list as it scrolls
  showPinZone(item) {
    this.hidePinZone();
    const zone = document.createElement('div');
    zone.className = 'pin-zone';
    zone.dataset.label = i18n.t('noteList.pinnedZone');
    const place = () => {
      const rects = this.pinZoneRows(item).map((row) => row.getBoundingClientRect());
      if (!rects.length) {
        zone.hidden = true;
        return;
      }
      const top = Math.min(...rects.map((r) => r.top));
      const bottom = Math.max(...rects.map((r) => r.bottom));
      const left = Math.min(...rects.map((r) => r.left));
      const right = Math.max(...rects.map((r) => r.right));
      Object.assign(zone.style, {
        top: `${top - 3}px`,
        left: `${left - 3}px`,
        width: `${right - left + 6}px`,
        height: `${bottom - top + 6}px`,
      });
      zone.hidden = false;
      this.pinZoneFrame = requestAnimationFrame(place);
    };
    // Changing the page while the drag starts cancels it: the frame comes a moment later
    this.pinZoneFrame = requestAnimationFrame(() => {
      document.body.appendChild(zone);
      place();
    });
    this.pinZone = zone;
  }

  hidePinZone() {
    cancelAnimationFrame(this.pinZoneFrame);
    this.pinZone?.remove();
    this.pinZone = null;
  }

  // Whether the dragged pinned item can be placed before or after this pinned one
  canPlaceAmongPinned(dragged, target) {
    const targetItem = target.note || target.folder;
    if (!dragged || !targetItem?.isPinned) return false;
    if ((dragged.note || dragged.folder) === targetItem) return false;
    return this.pinGroupOf(dragged) === this.pinGroupOf(target);
  }

  // Put a pinned note or folder before or after another pinned one, and number the group in its
  // new order
  async placeAmongPinned(moving, target, before) {
    const group = this.pinGroupOf(moving);
    const items =
      group === 'root'
        ? this.pinnedListItems([
            ...this.notes
              .filter((n) => n.isPinned && !n.folderId && !n.isArchived)
              .map((note) => ({ note })),
            ...this.listedFolders(null)
              .filter((f) => f.isPinned)
              .map((folder) => ({ folder })),
          ])
        : this.notes
            .filter((n) => n.isPinned && n.folderId === group && !n.isArchived)
            .sort((x, y) => this.pinKey(x) - this.pinKey(y))
            .map((note) => ({ note }));
    const of = (item) => item.note || item.folder;
    const rest = items.filter((item) => of(item) !== of(moving));
    const at = rest.findIndex((item) => of(item) === of(target));
    if (at === -1) return;
    rest.splice(at + (before ? 0 : 1), 0, moving);
    rest.forEach((item, i) => {
      of(item).pinOrder = i;
    });
    await Promise.all([this.saveNotes(), this.saveFolders()]);
    this.updateNotesList();
    this.updateFoldersList();
  }

  rootListItems(notes) {
    return this.listItems(notes, null);
  }

  // A list in the custom order (the root list, or what is in a folder): its notes (sorted) and
  // its unpinned folders together. Pinned notes stay on top.
  listItems(notes, parentId = null) {
    const items = [
      ...notes.map((note) => ({ note, key: note.isPinned ? -Infinity : (note.order ?? -1) })),
      ...this.listedFolders(parentId)
        .filter((folder) => !folder.isPinned)
        .map((folder, i) => ({ folder, key: folder.order ?? 1e6 + i })),
    ];
    // A stable sort keeps the notes' own order among equal keys
    return items.sort((x, y) => x.key - y.key);
  }

  async placeInRootList(moving, target, before) {
    return this.placeInList(moving, target, before, null);
  }

  // Put notes and folders of a list (the root list, or a folder's) before or after a note or
  // folder of it, then number the whole list in its new order and switch to the custom order.
  // Each item is { note } or { folder }.
  async placeInList(moving, target, before, parentId = null) {
    const same = (x, y) => (x.note && x.note === y.note) || (x.folder && x.folder === y.folder);
    const listNotes = this.notes.filter((n) => (n.folderId || null) === parentId && !n.isArchived);
    // The list as it is shown now (in another order, the folders apart from the notes)
    const items =
      this.currentSort === 'manual'
        ? this.listItems(this.getSortedNotes(listNotes), parentId)
        : [
            ...this.getSortedNotes(listNotes).map((note) => ({ note })),
            ...this.listedFolders(parentId)
              .filter((f) => !f.isPinned)
              .map((folder) => ({ folder })),
          ];
    const rest = items.filter((item) => !moving.some((m) => same(m, item)));
    const at = rest.findIndex((item) => same(item, target));
    if (at === -1) return;
    rest.splice(at + (before ? 0 : 1), 0, ...moving);
    rest.forEach((item, i) => {
      (item.note || item.folder).order = i;
    });
    if (this.currentSort !== 'manual') this.changeSorting('manual');
    await Promise.all([this.saveNotes(), this.saveFolders()]);
    this.updateNotesList();
    this.updateFoldersList();
  }

  // Place a note before or after another one (moving it into that note's folder if needed) and
  // switch the list to the custom order
  // sourceId may be one id or several (a dragged selection, kept in its shown order)
  async reorderNote(sourceId, targetId, before) {
    const ids = Array.isArray(sourceId) ? sourceId : [sourceId];
    const target = this.notes.find((n) => n.id === targetId);
    const sources = this.notes.filter((n) => ids.includes(n.id) && n !== target);
    if (!sources.length || !target) return;

    // In the root list the folders take part in the order too
    if (!target.folderId) {
      sources.forEach((source) => {
        if (source.folderId) source.folderId = null;
      });
      const moving = this.getSortedNotes([...sources]).map((note) => ({ note }));
      return this.placeInRootList(moving, { note: target }, before);
    }

    const folderId = target.folderId || null;
    // Into a locked folder only as a move to it would be allowed
    if (
      sources.some((s) => (s.folderId || null) !== folderId) &&
      this.blockedByFolderLock(folderId)
    )
      return;
    sources.forEach((source) => {
      // Moving is not an edit: "last edited" stays as it was
      if ((source.folderId || null) !== folderId) source.folderId = folderId;
    });
    // In a folder too the folders inside it take part in the order
    const moving = this.getSortedNotes([...sources]).map((note) => ({ note }));
    return this.placeInList(moving, { note: target }, before, folderId);
  }

  // Notes dropped at the edge of a folder's row go before or after that folder, into the list it
  // is in (out of their own folder if need be)
  async placeNotesBesideFolder(ids, folder, before) {
    const parentId = this.folderParentId(folder);
    const sources = this.notes.filter((n) => ids.includes(n.id) && !n.isArchived);
    if (!sources.length) return;
    if (
      sources.some((s) => (s.folderId || null) !== parentId) &&
      this.blockedByFolderLock(parentId)
    )
      return;
    sources.forEach((source) => {
      if ((source.folderId || null) !== parentId) {
        source.folderId = parentId;
        delete source.order;
      }
    });
    const moving = this.getSortedNotes([...sources]).map((note) => ({ note }));
    return this.placeInList(moving, { folder }, before, parentId);
  }

  // Play the "cannot move" shake on a row
  shakeRow(row) {
    // The row's appear animation would replay when the shake ends and blink the row out
    row.classList.remove('fade-in', 'shake');
    void row.offsetWidth; // restart the animation if it is already running
    row.classList.add('shake');
    row.addEventListener('animationend', () => row.classList.remove('shake'), { once: true });
  }

  // The right-click menu of a note: its labels follow the note's current state
  showNoteContextMenu(x, y, noteId) {
    const note = this.notes.find((n) => n.id === noteId);
    if (!note) return;
    this.hideContextMenu();
    this.hideSelectionMenu?.();
    this.hideListContextMenu();
    this.contextNoteId = noteId;

    const label = (action, key) => {
      this.noteContextMenu.querySelector(`[data-action="${action}"] span`).textContent =
        i18n.t(key);
    };
    label('favorite', note.isFavorite ? 'messages.removeFromFavorites' : 'messages.addToFavorites');
    label('pin', note.isPinned ? 'messages.unpinNote' : 'messages.pinNote');
    label('lock', note.isLocked ? 'messages.unlockNote' : 'messages.lockNote');
    // An opened locked note can be locked again at once (one in a locked folder, with its folder)
    this.noteContextMenu.querySelector('[data-action="relock"]').hidden =
      !note.isLocked || this.isNoteLockedForView(note);
    // A locked note cannot be copied or renamed without its password
    this.noteContextMenu.querySelector('[data-action="duplicate"]').disabled =
      this.isNoteLockedForView(note);
    this.noteContextMenu.querySelector('[data-action="rename"]').disabled =
      this.isNoteLockedForView(note) || this.isFileNote(note);
    // A locked note's text never goes into a template (templates are not encrypted)
    this.noteContextMenu.querySelector('[data-action="saveTemplate"]').disabled = !!note.isLocked;
    // A file note is its file: it is not locked, copied, archived or made a template
    ['lock', 'duplicate', 'archive', 'saveTemplate'].forEach((action) => {
      this.noteContextMenu.querySelector(`[data-action="${action}"]`).hidden =
        this.isFileNote(note);
    });

    this.positionMenu(this.noteContextMenu, x, y);
  }

  hideListContextMenu() {
    this.listContextMenu?.classList.add('hidden');
  }

  hideNoteContextMenu() {
    this.noteContextMenu?.classList.add('hidden');
    this.contextNoteId = null;
  }

  // Show a fixed menu at the pointer, kept inside the window
  positionMenu(menu, x, y) {
    menu.classList.remove('hidden');
    const margin = 8;
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = Math.max(margin, Math.min(x, window.innerWidth - width - margin)) + 'px';
    menu.style.top = Math.max(margin, Math.min(y, window.innerHeight - height - margin)) + 'px';
  }

  // Typing in the search field: the results are drawn at once; the notes and folders under them
  // (hidden while searching) are drawn again once the typing stops, so a key costs only the results
  searchFromInput() {
    clearTimeout(this._searchListTimer);
    if (!this.currentSearchTerm()) {
      this.searchNotes();
      return;
    }
    this.renderSearchResults();
    this._searchListTimer = setTimeout(() => this.searchNotes(), 300);
  }

  searchNotes() {
    clearTimeout(this._searchListTimer);
    this.updateNotesList();
    // Rebuild folders so search results hide/show folders correctly
    this.updateFoldersList();
  }

  // The list lets go of what is picked and of the open note's mark; the note stays open
  unmarkList() {
    this.clearSelection?.();
    if (this.currentNote) document.body.classList.add('open-note-unmarked');
  }

  changeFilter(filter) {
    this.currentFilter = filter;

    // Update active tab
    this.filterTabs.forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.filter === filter);
    });

    this.updateNotesList();
    // Folders hidden by the previous filter come back (and empty ones hide)
    this.updateFoldersList();
  }

  changeSorting(sort) {
    this.currentSort = sort;
    this.markSortOption(sort);
    if (this.settings.noteSort !== sort) this.setSetting('noteSort', sort);
    // The custom order puts the folders among the notes, the others below them
    this.updateNotesList();
    this.updateFoldersList();
  }

  markSortOption(sort) {
    document.querySelectorAll('.sort-option').forEach((option) => {
      option.classList.toggle('active', option.dataset.value === sort);
    });
  }

  setSortOrder(sort) {
    this.changeSorting(sort);
  }

  // The search field is always visible; this moves the cursor into it
  toggleSearch() {
    this.sortDropdown.classList.add('hidden');
    this.sortBtn.classList.remove('active');
    this.searchInput.focus();
    this.searchInput.select();
  }

  toggleSort() {
    const isHidden = this.sortDropdown.classList.contains('hidden');

    if (isHidden) {
      // Position dropdown relative to sort button
      const buttonRect = this.sortBtn.getBoundingClientRect();
      const containerRect = this.sortBtn.offsetParent.getBoundingClientRect();

      this.sortDropdown.style.position = 'absolute';
      this.sortDropdown.style.top = buttonRect.bottom - containerRect.top + 4 + 'px';
      this.sortDropdown.style.left = 'auto';
      this.sortDropdown.style.right = containerRect.right - buttonRect.right + 'px';

      this.sortDropdown.classList.remove('hidden');
      this.sortBtn.classList.add('active');
    } else {
      this.sortDropdown.classList.add('hidden');
      this.sortBtn.classList.remove('active');
    }
  }

  // Search, sort, filters and closing open menus/dropdowns
  setupNoteListEvents() {
    // The note context menu: run the chosen action, then close
    this.noteContextMenu.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action]');
      if (!item || item.disabled) return;
      e.stopPropagation();
      const noteId = this.contextNoteId;
      const note = this.notes.find((n) => n.id === noteId);
      this.hideNoteContextMenu();
      if (!note) return;
      const actions = {
        favorite: () => this.toggleFavorite(noteId),
        pin: () => this.togglePin(noteId),
        lock: () => this.toggleLock(noteId),
        relock: () => this.relockNote(note),
        // The title edited in place in the list, as with a double-click
        rename: () => {
          this.startRenameNote(
            note,
            document.querySelector(`.note-item[data-note-id="${noteId}"]`)
          );
        },
        look: () => this.openNoteLook(note),
        duplicate: () => this.duplicateNote(note),
        archive: () => this.setArchived([note], true),
        saveTemplate: () => this.saveNoteAsTemplate(note),
        delete: () => this.deleteNoteById(noteId),
      };
      actions[item.dataset.action]?.();
    });
    const closeNoteMenu = () => this.hideNoteContextMenu();
    document.addEventListener('click', closeNoteMenu);
    document.addEventListener('contextmenu', (e) => {
      if (!e.target.closest('.note-item')) closeNoteMenu();
    });
    window.addEventListener('blur', closeNoteMenu);
    window.addEventListener('resize', closeNoteMenu);
    this.sidebarContent?.addEventListener('scroll', closeNoteMenu, { passive: true });

    // A click on an empty spot of the notes area lets go of the selection and the open note's mark
    this.sidebarContent?.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (
        e.target.closest(
          '.note-item, .folder-item, button, a, input, textarea, select, .menu, .nav-section-header, [contenteditable]'
        )
      )
        return;
      this.unmarkList();
    });

    // Right-click on an empty spot of the notes area: a new note or a new folder
    this.sidebarContent?.addEventListener('contextmenu', (e) => {
      if (e.target.closest('.note-item, .folder-item, input, textarea')) return;
      e.preventDefault();
      this.hideNoteContextMenu();
      this.hideContextMenu();
      this.hideSelectionMenu?.();
      this.positionMenu(this.listContextMenu, e.clientX, e.clientY);
    });
    this.listContextMenu?.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action]');
      if (!item) return;
      e.stopPropagation();
      this.hideListContextMenu();
      if (item.dataset.action === 'newNote') this.createNewNote();
      else if (item.dataset.action === 'newFolder') this.showFolderModal();
    });
    const closeListMenu = () => this.hideListContextMenu();
    document.addEventListener('click', closeListMenu);
    document.addEventListener('contextmenu', (e) => {
      if (!this.sidebarContent?.contains(e.target) || e.target.closest('.note-item, .folder-item'))
        closeListMenu();
    });
    window.addEventListener('blur', closeListMenu);
    window.addEventListener('resize', closeListMenu);
    this.sidebarContent?.addEventListener('scroll', closeListMenu, { passive: true });

    // Search and filters
    this.searchInput.addEventListener('input', () => this.searchFromInput());
    // The cross in the field empties the search and keeps the field in use
    const clear = document.getElementById('searchClear');
    clear?.addEventListener('mousedown', (e) => e.preventDefault());
    clear?.addEventListener('click', () => {
      this.searchInput.value = '';
      this.searchNotes();
      this.searchInput.focus();
    });

    this.sortBtn?.addEventListener('click', () => this.toggleSort());

    // Sort dropdown options
    document.querySelectorAll('.sort-option').forEach((option) => {
      option.addEventListener('click', (e) => {
        // Apply sort (marks the chosen option)
        this.setSortOrder(e.currentTarget.dataset.value);
        // Close dropdown
        this.sortDropdown.classList.add('hidden');
        this.sortBtn.classList.remove('active');
      });
    });

    // List filters (all / today / favorites)
    this.filterTabs.forEach((item) => {
      item.addEventListener('click', (e) => {
        const clickedFilter = e.currentTarget.dataset.filter;
        // Only "Tümü" lets go of the selection and the open note's mark
        if (clickedFilter === 'all') this.unmarkList();

        // Toggle functionality: if clicking the same filter, deactivate it
        if (this.currentFilter === clickedFilter) {
          this.changeFilter('all');
        } else {
          this.changeFilter(clickedFilter);
        }
      });
    });

    // Close dropdowns when clicking outside
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.nav-section-controls') && !e.target.closest('.sort-dropdown')) {
        this.sortDropdown?.classList.add('hidden');
        this.sortBtn?.classList.remove('active');
      }
    });
  }
}
