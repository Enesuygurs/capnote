// What the rows of the note list tell besides a title: a dot in the folder's color that fades as
// the note gets older, at the right the nearest reminder as a small ring or the state of its tasks
// (the date takes their place under the pointer), and a closed folder's notes as small marks beside
// its name. Also what the search shows when nothing is found.

import { i18n } from '../i18n.js';

const DAY_MS = 86400000;
const RING_LENGTH = 2 * Math.PI * 5.6;
const MAX_MINIS = 9;
const REFRESH_MS = 60000;

// How many letters have to change to make one word of the other
function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

export class NoteRowsFeature {
  setupNoteRows() {
    // The rings empty as their time comes, and a passed reminder leaves its row
    setInterval(() => {
      if (!document.hidden) this.refreshNoteRows();
    }, REFRESH_MS);
  }

  // A short date for a row: the hour today, "Yesterday", else the day (with its year when past)
  noteListDate(value) {
    const date = new Date(value);
    if (isNaN(date)) return '';
    const now = new Date();
    const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((day(now) - day(date)) / DAY_MS);
    const locale = this.getLocale();
    if (days === 0) {
      return date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    }
    if (days === 1) return i18n.t('noteList.yesterday');
    return date.toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
    });
  }

  // Done and all tasks of a note, counted again only when its text changes; none for a locked note
  noteTaskCount(note) {
    if (note.isLocked || !(note.content || '').includes('checklist-item')) return null;
    this._taskCounts = this._taskCounts || new WeakMap();
    let count = this._taskCounts.get(note);
    if (count?.content !== note.content) {
      const tasks = this.tasksOfNote(note).filter((t) => t.text);
      count = {
        content: note.content,
        done: tasks.filter((t) => t.done).length,
        all: tasks.length,
      };
      this._taskCounts.set(note, count);
    }
    return count.all ? count : null;
  }

  nextReminderOf(note) {
    return this.remindersToCome().find((r) => r.noteId === note.id) || null;
  }

  isReminderToday(reminder) {
    return new Date(reminder.datetime).toDateString() === new Date().toDateString();
  }

  // Everything a row tells, for its tooltip
  noteRowTooltip(note) {
    const lines = [this.displayTitle(note)];
    if (note.filePath) lines.push(note.filePath);
    lines.push(
      i18n.t('noteList.lastEdited', { date: this.noteListDate(note.updatedAt || note.createdAt) })
    );
    const reminder = this.nextReminderOf(note);
    if (reminder) {
      const at = new Date(reminder.datetime);
      const time = at.toLocaleTimeString(this.getLocale(), { hour: '2-digit', minute: '2-digit' });
      lines.push(i18n.t('noteList.reminderAt', { date: `${this.relativeDayLabel(at)} ${time}` }));
    }
    const tasks = this.noteTaskCount(note);
    if (tasks) lines.push(i18n.t('noteList.tasksDone', tasks));
    return lines.join('\n');
  }

  // How old the note's last edit is: 0 this week, 1 this month, 2 older
  noteAge(note) {
    const days = (Date.now() - new Date(note.updatedAt || note.createdAt)) / DAY_MS;
    return days <= 7 ? 0 : days <= 30 ? 1 : 2;
  }

  // The right side of a row: the ring of the nearest reminder, else the tasks; then the heart
  dressNoteRow(row, note) {
    row.title = this.noteRowTooltip(note);
    row.dataset.age = this.noteAge(note);
    const own = this.noteColor(note);
    if (own) row.style.setProperty('--row-tone', own);
    row.querySelector('.note-item-side')?.remove();
    row.querySelector('.note-item-date')?.remove();

    const side = document.createElement('span');
    side.className = 'note-item-side';
    const reminder = this.nextReminderOf(note);
    const tasks = !reminder && this.noteTaskCount(note);
    if (reminder) {
      const left = Math.min(1, Math.max(0.04, (new Date(reminder.datetime) - new Date()) / DAY_MS));
      side.innerHTML = `<svg class="note-item-ring${this.isReminderToday(reminder) ? ' is-today' : ''}" viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="5.6"/><circle cx="7" cy="7" r="5.6" stroke-dasharray="${(RING_LENGTH * left).toFixed(2)} ${RING_LENGTH.toFixed(2)}"/></svg>`;
    } else if (tasks) {
      side.innerHTML =
        tasks.done === tasks.all
          ? '<i class="fas fa-check note-item-done" aria-hidden="true"></i>'
          : `<span class="note-item-tasks">${tasks.done}/${tasks.all}</span>`;
    }
    if (note.isFavorite) {
      side.insertAdjacentHTML(
        'beforeend',
        '<i class="fas fa-heart note-item-favorite tone-heart" aria-hidden="true"></i>'
      );
    }
    const date = document.createElement('span');
    date.className = 'note-item-date';
    date.textContent = this.noteListDate(note.updatedAt || note.createdAt);
    if (side.childElementCount) row.append(side);
    row.append(date);
  }

  // The rows and the closed folders' marks already in the list follow a reminder or a task that
  // changed, without drawing the list again
  refreshNoteRows() {
    const byId = new Map(this.notes.map((n) => [String(n.id), n]));
    document.querySelectorAll('.sidebar-nav .note-item[data-note-id]').forEach((row) => {
      const note = byId.get(row.dataset.noteId);
      if (note && !row.classList.contains('is-renaming')) this.dressNoteRow(row, note);
    });
    document.querySelectorAll('.sidebar-nav .folder-item[data-folder-id]').forEach((header) => {
      const folder = this.folders.find((f) => String(f.id) === header.dataset.folderId);
      if (folder) this.fillFolderMinis(header.querySelector('.folder-minis'), folder);
    });
  }

  // A closed folder's own notes as small marks beside its name; a click opens the note. Nothing for
  // a folder that is locked now.
  fillFolderMinis(box, folder) {
    if (!box) return;
    if (this.isFolderLockedForView(folder.id)) {
      box.replaceChildren();
      return;
    }
    const notes = this.getSortedNotes(this.visibleFolderNotes(folder.id)).slice(0, MAX_MINIS);
    box.replaceChildren(
      ...notes.map((note) => {
        const mini = document.createElement('span');
        mini.className = 'folder-mini';
        mini.dataset.noteId = note.id;
        mini.dataset.age = this.noteAge(note);
        mini.title = this.noteRowTooltip(note);
        const own = this.noteColor(note);
        if (own) mini.style.setProperty('--row-tone', own);
        const reminder = this.nextReminderOf(note);
        mini.classList.toggle('has-reminder', !!reminder && this.isReminderToday(reminder));
        const icon = document.createElement('i');
        icon.className =
          note.isLocked && !note.lockedByFolder
            ? 'fas fa-lock'
            : note.filePath
              ? this.fileNoteIcon(note)
              : this.noteIconClass(note);
        mini.append(icon);
        mini.addEventListener('click', (e) => {
          // Ctrl/Cmd+click picks the folder, as anywhere else on its row
          if (e.ctrlKey || e.metaKey) return;
          e.preventDefault();
          e.stopPropagation();
          this.clearSelection();
          this.selectNote(note);
        });
        mini.addEventListener('dblclick', (e) => e.stopPropagation());
        mini.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.showNoteContextMenu(e.clientX, e.clientY, note.id);
        });
        return mini;
      })
    );
  }

  // ============ Nothing found ============
  // A word of the titles and tags in the list that is close to what was searched, or null
  searchSuggestion(term) {
    const word = term.replace(/^#/, '');
    if (word.length < 3) return null;
    const words = new Set(
      this.notes
        .filter((n) => !n.isArchived && !this.isNoteHiddenByFolderLock(n))
        .flatMap((n) => [n.title || '', ...(n.tags || [])])
        .flatMap((s) => String(s).split(/[^\p{L}\p{N}]+/u))
        .filter((w) => w.length > 3)
    );
    let best = null;
    let least = Math.max(1, Math.floor(word.length / 3)) + 1;
    words.forEach((candidate) => {
      if (Math.abs(candidate.length - word.length) >= least) return;
      const distance = editDistance(word, this.foldCase(candidate));
      if (distance && distance < least) {
        least = distance;
        best = candidate;
      }
    });
    return best && best.toLocaleLowerCase(this.getLocale());
  }

  // Nothing found: says so, offers a close word and a new note with the searched title, then the
  // notes edited last
  nothingFound(term) {
    const typed = this.searchInput.value.trim();
    const box = document.createElement('div');
    box.className = 'search-none';
    box.innerHTML = `
      <svg viewBox="0 0 112 84" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path class="search-none-paper" d="M27 11C44 9 60 10 76 9c2 21 0 42 1 64-17 1-33-1-50 1-2-21 1-42 0-63z"/>
        <path class="search-none-lines" d="M36 25c9-2 20 1 31-1M36 36c8-1 14 1 21 0M36 47c5-1 9 0 13 0"/>
        <circle class="search-none-glass" cx="72" cy="50" r="14"/>
        <path class="search-none-glass" d="M82.5 60.5L94 72"/>
        <path class="search-none-mouth" d="M66 50c3-3 5 3 8 0 1.500-1.500 3-1 4 0"/>
      </svg>
      <h3></h3>
      <p></p>`;
    box.querySelector('h3').textContent = i18n.t('search.none');
    const narrowed = this.currentFilter !== 'all' || !!this.currentTag;
    box.querySelector('p').textContent = i18n.t(
      narrowed ? 'search.noneInView' : 'search.noneHint',
      {
        term: typed,
      }
    );
    const search = (value) => {
      this.searchInput.value = value;
      this.searchNotes();
      this.searchInput.focus();
    };
    const close = this.searchSuggestion(term);
    if (close) {
      const p = document.createElement('p');
      p.append(`${i18n.t('search.didYouMean')} `);
      const word = document.createElement('button');
      word.type = 'button';
      word.className = 'search-none-word';
      word.textContent = close;
      word.addEventListener('click', () => search(close));
      p.append(word);
      box.append(p);
    }
    if (!typed.startsWith('#')) {
      const create = document.createElement('button');
      create.type = 'button';
      create.className = 'btn-tinted btn-small search-none-create';
      create.innerHTML = '<i class="fas fa-plus"></i><span></span>';
      create.querySelector('span').textContent = i18n.t('search.create', { term: typed });
      create.addEventListener('click', () => {
        this.createNewNote();
        this.noteTitle.value = typed;
        this.noteTitle.dispatchEvent(new Event('input', { bubbles: true }));
        this.richEditor?.focus();
      });
      box.append(create);
    }
    const parts = [box];
    const recent = this.notes
      .filter((n) => !n.isArchived && !this.isNoteHiddenByFolderLock(n))
      .sort((x, y) => new Date(y.updatedAt || y.createdAt) - new Date(x.updatedAt || x.createdAt))
      .slice(0, 4);
    if (recent.length) {
      const title = document.createElement('div');
      title.className = 'search-results-group is-recent';
      title.textContent = i18n.t('search.recent');
      parts.push(title, ...recent.map((note) => this.searchResultRow(note, '', { brief: true })));
    }
    return parts;
  }
}
