// The tasks page: every task of every note in one place. It keeps no list of its own: it reads the
// task lists written in the notes, grouped by note (the note opens from its group), and ticking a
// task here ticks it in its note. Notes that cannot be read now (locked, in a locked folder),
// archived notes and file notes are left out. The header's icon counts the tasks still open.
//
// The older to-do page kept its own sections; what was in them moves into a note on start.

import { i18n } from '../i18n.js';

// The fold key of the group of tasks that belong to no note
const LOOSE_GROUP = '__loose__';
// The page this wide lays the groups in two columns
const TWO_COLUMNS = 640;
// The colors of the groups without one of their own: the tasks without a note, and a note without
// a color or a folder
const LOOSE_TONE = 'var(--accent-color)';
const PLAIN_TONE = 'var(--tone-violet)';
// How full a group's reminder ring is: a day before it, whole
const RING_MS = 24 * 60 * 60 * 1000;
// The pen's line under a group's name, over 400 x 8
const PEN =
  'M2 4Q19 1.8 36 4T70 4T104 4.4T138 3.6T172 4T206 4.4T240 3.6T274 4T308 4.4T342 3.6T376 4L398 4';

export class TodosFeature {
  // The notes whose tasks show here
  taskNotes() {
    return this.notes.filter(
      (note) =>
        !note.isArchived &&
        !note.filePath &&
        !note.isMarkdown &&
        !this.isNoteLockedForView(note) &&
        !this.isNoteHiddenByFolderLock(note) &&
        (note.content || '').includes('checklist-item')
    );
  }

  // A note's tasks, in order: { index, text, done, priority, label }
  tasksOfNote(note) {
    const body = this.parseInertHtml(note.content || '');
    return [...body.querySelectorAll('.checklist-item')].map((item, index) => ({
      index,
      label: item.querySelector('label'),
      text: (item.querySelector('label')?.textContent || '').trim(),
      done: !!item.querySelector('input[type="checkbox"]')?.hasAttribute('checked'),
      priority: item.dataset.priority || '',
    }));
  }

  // A task's text in its row as it is in its note: what is gone over with the highlighter stays so,
  // what is written by hand goes to the row's right
  fillTaskText(row, task) {
    const text = row.querySelector('span');
    const hand = [...(task.label?.querySelectorAll('.hand-text') || [])];
    const marks = [...(task.label?.querySelectorAll('.hand-mark') || [])];
    if (!hand.length && !marks.length) {
      text.textContent = task.text || '…';
      return;
    }
    const label = task.label.cloneNode(true);
    label.querySelectorAll('.hand-text').forEach((el) => el.remove());
    const walk = (node, marked) => {
      node.childNodes.forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          const part = marked ? document.createElement('mark') : null;
          if (part) {
            part.className = 'hand-mark';
            part.textContent = child.textContent;
          }
          text.append(part || child.textContent);
        } else walk(child, marked || child.classList?.contains('hand-mark'));
      });
    };
    walk(label, false);
    if (!hand.length) return;
    const note = document.createElement('em');
    note.className = 'task-row-hand';
    note.textContent = hand
      .map((el) => el.textContent.replace(/^\s*[—–-]\s*/, '').trim())
      .join(' ');
    row.appendChild(note);
  }

  // No tasks: a small picture of a task list, what the page gathers, and two ways to start (a
  // task here, or a new note with a task list); the whole in the middle of the page
  tasksEmptyState() {
    const box = document.createElement('div');
    box.className = 'empty-state empty-state-large tasks-empty';
    const row = (done, width) =>
      `<span class="tasks-empty-row"><b class="${done ? 'is-done' : ''}"></b><s style="width:${width}px"></s></span>`;
    box.innerHTML = `<div class="tasks-empty-art" aria-hidden="true"><div class="tasks-empty-card is-back">${row(false, 70)}${row(false, 50)}${row(false, 60)}</div><div class="tasks-empty-card">${row(true, 80)}${row(true, 56)}${row(false, 70)}</div></div><h3></h3><p></p><div class="tasks-empty-actions"><button type="button" class="btn-primary btn-small" data-act="task"><i class="fas fa-plus"></i><span></span></button><button type="button" class="btn-tinted btn-small" data-act="note"><i class="fas fa-file-lines"></i><span></span></button></div>`;
    // Tasks all done (and hidden) is not "no tasks yet"
    const allDone =
      !this.showDoneTasks &&
      ((this.looseTasks || []).some((t) => t.done) ||
        this.taskNotes().some((note) => this.tasksOfNote(note).some((t) => t.done)));
    box.querySelector('h3').textContent = i18n.t(allDone ? 'todos.allDone' : 'todos.noTodos');
    box.querySelector('p').innerHTML = this.escapeHtml(i18n.t('todos.noTodosHint')).replace(
      '[]',
      '<kbd>[]</kbd>'
    );
    box.querySelector('[data-act="task"] span').textContent = i18n.t('todos.emptyAddTask');
    box.querySelector('[data-act="note"] span').textContent = i18n.t('todos.emptyAddNote');
    box.querySelector('[data-act="task"]').addEventListener('click', () => this.openTaskDraft());
    box.querySelector('[data-act="note"]').addEventListener('click', () => {
      this.askNewNote({
        onCreate: () => {
          this.richEditor?.focus();
          this.insertChecklist?.();
        },
      });
    });
    return box;
  }

  renderTodosSections() {
    const box = this.todosSectionsContainer;
    if (!box) return;
    if (this.showDoneTasksBtn) {
      this.showDoneTasksBtn.classList.toggle('active', !!this.showDoneTasks);
      this.showDoneTasksBtn.querySelector('span').textContent = i18n.t(
        this.showDoneTasks ? 'todos.hideDone' : 'todos.showDone'
      );
    }
    const groups = this.taskNotes()
      .map((note) => {
        const tasks = this.tasksOfNote(note).filter((t) => t.text || !t.done);
        // The most urgent first (P1, P2, P3, then the rest), in their order otherwise
        const rank = (t) => (t.priority ? Number(t.priority) : 9);
        const shown = tasks
          .filter((t) => this.showDoneTasks || !t.done)
          .sort((a, b) => rank(a) - rank(b) || a.index - b.index);
        return { note, tasks: shown, all: tasks };
      })
      .filter((group) => group.tasks.length)
      .sort(
        (a, b) =>
          new Date(b.note.updatedAt || b.note.createdAt) -
          new Date(a.note.updatedAt || a.note.createdAt)
      );
    box.innerHTML = '';
    this.renderTaskGarden(this.gardenGroups());
    // Each group goes into the column with less in it (so far)
    this._taskColumns = this.taskColumnCount();
    const columns = Array.from({ length: this._taskColumns }, () => {
      const column = document.createElement('div');
      column.className = 'task-column';
      return { column, rows: 0 };
    });
    const place = (section, rows) => {
      const into = columns.reduce((a, b) => (b.rows < a.rows ? b : a));
      into.column.appendChild(section);
      into.rows += section.classList.contains('is-folded') ? 2 : rows + 3;
      if (!into.column.isConnected) box.append(...columns.map((c) => c.column));
    };
    // Tasks being written stay above everything while the page is drawn again
    if (this._taskDraft) place(this._taskDraft, 2);
    const loose = (this.looseTasks || []).filter((t) => this.showDoneTasks || !t.done);
    // The group stays while it has tasks, all done too: more are added to it at its foot
    const hasLoose = (this.looseTasks || []).length > 0;
    if (hasLoose) place(this.looseTaskGroup(loose), loose.length + 1);
    if (!groups.length && !hasLoose) {
      if (this._taskDraft) return;
      box.appendChild(this.tasksEmptyState());
      return;
    }
    groups.forEach(({ note, tasks, all }) => {
      const section = document.createElement('section');
      section.className = 'list-card task-group';
      section.dataset.noteId = note.id;
      const open = all.filter((t) => !t.done).length;
      // The group's head is one bar: its note's name opens the note, a click anywhere else on
      // the bar (its chevron at the right too) folds the group to the bar. Folded groups are kept.
      const folded = this.foldedTaskGroups().has(note.id);
      section.classList.toggle('is-folded', folded);
      section.innerHTML = `<div class="task-group-title"><i></i><button type="button" class="task-group-name"></button><small></small><button type="button" class="task-group-toggle"><i class="fas fa-chevron-down"></i></button></div>${this.taskPenHtml()}<div class="task-group-list"></div>`;
      const head = section.querySelector('.task-group-title');
      // The note's own icon (its color is the group's tone, below)
      head.querySelector(':scope > i').className = this.noteIconClass(note);
      const toggle = section.querySelector('.task-group-toggle');
      const label = () => {
        const text = i18n.t(
          section.classList.contains('is-folded') ? 'todos.expand' : 'todos.collapse'
        );
        head.title = text;
        toggle.setAttribute('aria-label', text);
        toggle.setAttribute('aria-expanded', String(!section.classList.contains('is-folded')));
      };
      label();
      const name = section.querySelector('.task-group-name');
      name.textContent = this.displayTitle(note);
      name.title = i18n.t('todos.openNote');
      name.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectNote(note);
      });
      head.addEventListener('click', () => {
        const now = section.classList.toggle('is-folded');
        this.setTaskGroupFolded(note.id, now);
        label();
      });
      // Its icon and count in the note's own color, else its folder's; the folder's name beside it
      const folder = note.folderId ? this.folderById?.(note.folderId) : null;
      section.style.setProperty('--group-tone', this.noteTone(note) || PLAIN_TONE);
      if (folder) {
        section.classList.add('has-folder');
        const place = document.createElement('span');
        place.className = 'task-group-folder';
        place.textContent = this.folderDisplayName?.(folder) || folder.name;
        name.after(place);
      }
      this.setTaskGroupProgress(section, all.length - open, all.length);
      // The note's next reminder: its time left, with a ring that empties over the last day
      const [reminder] = this.upcomingNoteReminders(note);
      if (reminder) {
        const at = new Date(reminder.datetime);
        const left = document.createElement('span');
        left.className = 'task-group-reminder';
        left.title = this.routineWhenText(at);
        left.innerHTML = `<svg viewBox="0 0 15 15" aria-hidden="true"><circle cx="7.5" cy="7.5" r="6"/><circle cx="7.5" cy="7.5" r="6" pathLength="1" stroke-dasharray="${Math.min(1, (at - new Date()) / RING_MS)} 1"/></svg><span></span>`;
        left.querySelector('span').textContent = this.noteSideTimeLeft(at);
        section.querySelector('.task-group-title small').before(left);
      }
      const list = section.querySelector('.task-group-list');
      tasks.forEach((task) => {
        const row = document.createElement('label');
        row.className = 'task-row';
        row.classList.toggle('is-done', task.done);
        row.dataset.noteId = note.id;
        row.dataset.index = task.index;
        row.dataset.task = `${note.id}:${task.index}`;
        if (task.priority) row.dataset.priority = task.priority;
        row.innerHTML = '<input type="checkbox"><span></span>';
        const box = row.querySelector('input');
        box.checked = task.done;
        this.fillTaskText(row, task);
        this.inkText(row.querySelector('span'));
        box.addEventListener('change', () => {
          row.classList.toggle('is-done', box.checked);
          this.setFlowerDone(row.dataset.task, box.checked);
          this.setTaskDone(note, task, box.checked);
        });
        list.appendChild(row);
      });
      place(section, tasks.length);
    });
  }

  taskColumnCount() {
    const width = document.getElementById('todosSectionsContainer')?.clientWidth || 0;
    return width && width < TWO_COLUMNS ? 1 : 2;
  }

  // Every task of the page for its garden, done ones too, note by note (the newest note first, so
  // a tick does not move the flowers)
  gardenGroups() {
    const loose = this.looseTasks || [];
    const groups = this.taskNotes()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((note) => {
        const folder = note.folderId ? this.folderById?.(note.folderId) : null;
        return {
          title: this.displayTitle(note),
          place: folder
            ? this.folderDisplayName?.(folder) || folder.name
            : i18n.t('dashboard.weekNoFolder'),
          placeTone: folder?.color ? this.safeColor(folder.color) : PLAIN_TONE,
          tone: this.noteTone(note) || PLAIN_TONE,
          tasks: this.tasksOfNote(note)
            .filter((t) => t.text || !t.done)
            .map((task) => ({
              key: `${note.id}:${task.index}`,
              text: task.text,
              done: task.done,
              toggle: () => this.setTaskDone(note, task, !task.done),
            })),
        };
      });
    groups.unshift({
      title: i18n.t('todos.looseTitle'),
      place: i18n.t('todos.gardenLoose'),
      placeTone: LOOSE_TONE,
      tone: LOOSE_TONE,
      tasks: loose.map((task) => ({
        key: `loose:${task.id}`,
        text: task.text,
        done: task.done,
        toggle: () => this.setLooseTaskDone(task, !task.done),
      })),
    });
    return groups.filter((g) => g.tasks.length);
  }

  // The line under a group's name, drawn with a pen as far as the group is done
  taskPenHtml() {
    return `<svg class="task-pen" viewBox="0 0 400 8" preserveAspectRatio="none" aria-hidden="true"><path d="${PEN}"/><path class="is-done" d="${PEN}"/></svg>`;
  }

  // A group's progress: "1/3" at the right of its bar, and the pen's line under it
  setTaskGroupProgress(section, done, total) {
    const pen = section.querySelector('.task-pen .is-done');
    if (pen) pen.style.clipPath = `inset(-4px ${total ? 100 - (done / total) * 100 : 100}% -4px 0)`;
    const small = section.querySelector('.task-group-title small');
    small.className = 'task-group-progress';
    small.innerHTML = '<span class="task-group-count"></span>';
    small.firstChild.textContent = `${done}/${total}`;
    small.title = i18n.t('todos.progress', { done, total });
  }

  // The tasks without a note: one group like a note's, its name not a link, each task removable
  looseTaskGroup(tasks) {
    const section = document.createElement('section');
    section.className = 'list-card task-group is-loose';
    section.style.setProperty('--group-tone', LOOSE_TONE);
    const folded = this.foldedTaskGroups().has(LOOSE_GROUP);
    section.classList.toggle('is-folded', folded);
    section.innerHTML = `<div class="task-group-title"><i class="fas fa-list-check"></i><span class="task-group-name"></span><small></small><button type="button" class="task-group-toggle"><i class="fas fa-chevron-down"></i></button></div>${this.taskPenHtml()}<div class="task-group-list"></div>`;
    const head = section.querySelector('.task-group-title');
    const toggle = section.querySelector('.task-group-toggle');
    const label = () => {
      const text = i18n.t(
        section.classList.contains('is-folded') ? 'todos.expand' : 'todos.collapse'
      );
      head.title = text;
      toggle.setAttribute('aria-label', text);
      toggle.setAttribute('aria-expanded', String(!section.classList.contains('is-folded')));
    };
    label();
    section.querySelector('.task-group-name').textContent = i18n.t('todos.looseTitle');
    head.addEventListener('click', () => {
      this.setTaskGroupFolded(LOOSE_GROUP, section.classList.toggle('is-folded'));
      label();
    });
    const all = this.looseTasks || [];
    this.setTaskGroupProgress(section, all.filter((t) => t.done).length, all.length);
    const list = section.querySelector('.task-group-list');
    tasks.forEach((task) => {
      const row = document.createElement('label');
      row.className = 'task-row';
      row.dataset.task = `loose:${task.id}`;
      row.classList.toggle('is-done', task.done);
      row.innerHTML =
        '<input type="checkbox"><span></span><button type="button" class="task-row-remove"><i class="fas fa-xmark"></i></button>';
      const check = row.querySelector('input');
      check.checked = task.done;
      row.querySelector('span').textContent = task.text;
      this.inkText(row.querySelector('span'));
      const remove = row.querySelector('.task-row-remove');
      remove.title = i18n.t('todos.removeTask');
      remove.setAttribute('aria-label', remove.title);
      remove.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.looseTasks = this.looseTasks.filter((t) => t.id !== task.id);
        await this.saveLooseTasks();
        this.updateTodosCount();
        this.renderTodosSections();
      });
      check.addEventListener('change', () => {
        row.classList.toggle('is-done', check.checked);
        this.setLooseTaskDone(task, check.checked);
      });
      list.appendChild(row);
    });
    list.appendChild(this.looseTaskAddRow());
    return section;
  }

  async setLooseTaskDone(task, done) {
    task.done = done;
    this.setFlowerDone(`loose:${task.id}`, done);
    await this.saveLooseTasks();
    this.updateTodosCount();
    setTimeout(() => this.renderTodosSections(), done && !this.showDoneTasks ? 450 : 0);
  }

  // The last row of the tasks without a note: a task typed there and Enter adds it to them
  looseTaskAddRow() {
    const row = document.createElement('div');
    row.className = 'task-row task-draft-row task-add-row';
    row.innerHTML = '<i class="fas fa-plus"></i><input type="text" maxlength="500">';
    const field = row.querySelector('input');
    field.placeholder = i18n.t('todos.addLooseTask');
    field.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      const text = field.value.trim();
      if (!text) return;
      this.looseTasks = this.looseTasks || [];
      this.looseTasks.push({
        id: this.newId(),
        text,
        done: false,
        createdAt: new Date().toISOString(),
      });
      await this.saveLooseTasks();
      this.updateTodosCount();
      this.renderTodosSections();
      // Ready for the next one
      this.todosSectionsContainer?.querySelector('.task-add-row input')?.focus();
    });
    return row;
  }

  // "Yeni görev": a group like a note's at the top, its title and tasks typed in place. With a
  // title it becomes a note holding the tasks; without one the tasks belong to no note.
  openTaskDraft() {
    if (this._taskDraft) {
      this._taskDraft.querySelector('.task-draft-row input')?.focus();
      return;
    }
    const card = document.createElement('section');
    card.className = 'list-card task-group task-draft';
    card.innerHTML = `<div class="task-group-title"><i class="${this.noteIconClass(null)}"></i><input type="text" class="task-draft-title" maxlength="200"></div><div class="task-group-list"></div><div class="task-draft-actions"><button type="button" class="btn-secondary btn-small task-draft-cancel"></button><button type="button" class="btn-primary btn-small task-draft-save"></button></div>`;
    const title = card.querySelector('.task-draft-title');
    title.placeholder = i18n.t('todos.draftTitle');
    const list = card.querySelector('.task-group-list');
    const cancel = card.querySelector('.task-draft-cancel');
    const save = card.querySelector('.task-draft-save');
    cancel.textContent = i18n.t('buttons.cancel');
    save.textContent = i18n.t('todos.addTasks');

    const addRow = (after) => {
      const row = document.createElement('div');
      row.className = 'task-row task-draft-row';
      row.innerHTML =
        '<input type="checkbox" disabled tabindex="-1"><input type="text" maxlength="500">';
      const field = row.querySelector('input[type="text"]');
      field.placeholder = i18n.t('todos.draftTask');
      field.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          if (e.ctrlKey || e.metaKey) return this.saveTaskDraft();
          addRow(row).focus();
        } else if (e.key === 'Backspace' && !field.value && list.children.length > 1) {
          e.preventDefault();
          const prev = row.previousElementSibling || row.nextElementSibling;
          row.remove();
          const target = prev.querySelector('input[type="text"]');
          target.focus();
          target.setSelectionRange(target.value.length, target.value.length);
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          const next = e.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
          if (next) {
            e.preventDefault();
            next.querySelector('input[type="text"]').focus();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            title.focus();
          }
        }
      });
      if (after) after.after(row);
      else list.appendChild(row);
      return field;
    };
    addRow();

    title.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' && !e.isComposing) || e.key === 'ArrowDown') {
        e.preventDefault();
        list.querySelector('input[type="text"]').focus();
      }
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.closeTaskDraft();
      }
    });
    cancel.addEventListener('click', () => this.closeTaskDraft());
    save.addEventListener('click', () => this.saveTaskDraft());

    this._taskDraft = card;
    this.renderTodosSections();
    list.querySelector('input[type="text"]').focus();
  }

  closeTaskDraft() {
    if (!this._taskDraft) return;
    this._taskDraft.remove();
    this._taskDraft = null;
    this.renderTodosSections();
  }

  async saveTaskDraft() {
    const card = this._taskDraft;
    if (!card) return;
    const title = card.querySelector('.task-draft-title').value.trim();
    const texts = [...card.querySelectorAll('.task-draft-row input[type="text"]')]
      .map((field) => field.value.trim())
      .filter(Boolean);
    if (!texts.length) {
      card.querySelector('.task-draft-row input[type="text"]')?.focus();
      return;
    }
    const now = new Date().toISOString();
    if (title) {
      // A title makes a note of its own holding the tasks
      const items = texts.map((text) => this.checklistItemHtml(this.escapeHtml(text))).join('');
      this.notes.unshift({
        id: this.newId(),
        title,
        content: `<div class="checklist">${items}</div><p><br></p>`,
        createdAt: now,
        updatedAt: now,
        isFavorite: false,
        mood: null,
        weather: null,
        tags: [],
        isLocked: false,
        folderId: null,
        history: [{ type: 'created', ts: now }],
      });
      await this.saveNotes();
      this.updateNotesList();
      this.updateStats();
    } else {
      this.looseTasks = this.looseTasks || [];
      texts.forEach((text) =>
        this.looseTasks.push({ id: this.newId(), text, done: false, createdAt: now })
      );
      await this.saveLooseTasks();
    }
    this._taskDraft.remove();
    this._taskDraft = null;
    this.updateTodosCount();
    this.renderTodosSections();
  }

  // The notes whose groups are folded on the tasks page (kept on this computer)
  foldedTaskGroups() {
    if (!this._foldedTaskGroups) {
      let ids;
      try {
        ids = JSON.parse(localStorage.getItem('capnote-folded-task-groups') || '[]');
      } catch {
        ids = [];
      }
      this._foldedTaskGroups = new Set(Array.isArray(ids) ? ids : []);
    }
    return this._foldedTaskGroups;
  }

  setTaskGroupFolded(noteId, folded) {
    const set = this.foldedTaskGroups();
    if (folded) set.add(noteId);
    else set.delete(noteId);
    // Notes that are gone are forgotten
    const ids = [...set].filter((id) => id === LOOSE_GROUP || this.notes.some((n) => n.id === id));
    localStorage.setItem('capnote-folded-task-groups', JSON.stringify(ids));
  }

  // Tick (or untick) a task in its note
  async setTaskDone(note, task, done) {
    const body = this.parseInertHtml(note.content || '');
    const item = body.querySelectorAll('.checklist-item')[task.index];
    const label = (item?.querySelector('label')?.textContent || '').trim();
    const input = item?.querySelector('input[type="checkbox"]');
    // The note changed since the page was drawn: drawn again, nothing changed
    if (!item || !input || label !== task.text) {
      this.renderTodosSections();
      return;
    }
    if (done) input.setAttribute('checked', 'checked');
    else input.removeAttribute('checked');
    note.content = body.innerHTML;
    note.updatedAt = new Date().toISOString();
    // A note open in the editor shows the change too
    if (note === this.currentNote && this.isEditorOpen?.()) {
      const live = this.richEditor.querySelectorAll('.checklist-item input[type="checkbox"]')[
        task.index
      ];
      if (live) live.checked = done;
    }
    if (note.isLocked) this.resealNote(note);
    await this.saveNotes();
    this.updateTodosCount();
    // The row stays a moment (its tick seen), then the list follows
    setTimeout(() => this.renderTodosSections(), done && !this.showDoneTasks ? 450 : 0);
  }

  // The header icon's count: the tasks still open (in notes and without a note)
  updateTodosCount() {
    this.refreshNoteRows?.();
    if (!this.todosCount) return;
    this.setCount(this.todosCount, this.openTaskCount());
  }

  // The tasks still open, in notes and without a note (an empty one too: the page lists it)
  openTaskCount() {
    return this.taskNotes().reduce(
      (sum, note) => sum + this.tasksOfNote(note).filter((t) => !t.done).length,
      (this.looseTasks || []).filter((t) => !t.done).length
    );
  }

  // The older to-do page's sections go into a note ("Yapılacaklar"), a heading and a task list
  // per section, ticked ones still ticked; then they are cleared
  async migrateTodoSections() {
    const sections = (this.todoSections || []).filter((s) => (s.todos || []).length);
    if (!sections.length) return false;
    const html = sections
      .map((section) => {
        const items = section.todos
          .map((todo) => {
            const box = document.createElement('div');
            box.innerHTML = this.checklistItemHtml(this.escapeHtml(todo.text || ''));
            if (todo.completed) box.querySelector('input').setAttribute('checked', 'checked');
            return box.innerHTML;
          })
          .join('');
        return `<h3>${this.escapeHtml(section.name || '')}</h3><div class="checklist">${items}</div>`;
      })
      .join('');
    const now = new Date().toISOString();
    this.notes.unshift({
      id: this.newId(),
      title: i18n.t('todos.migratedTitle'),
      content: html + '<p><br></p>',
      createdAt: now,
      updatedAt: now,
      isFavorite: false,
      mood: null,
      weather: null,
      tags: [],
      isLocked: false,
      folderId: null,
      history: [{ type: 'created', ts: now }],
    });
    this.todoSections = [];
    await this.saveNotes();
    await this.saveTodos();
    return true;
  }

  setupTasksPage() {
    this.setupTaskGarden();
    document.getElementById('newTaskBtn')?.addEventListener('click', () => this.openTaskDraft());
    this.showDoneTasksBtn?.addEventListener('click', () => {
      this.showDoneTasks = !this.showDoneTasks;
      this.renderTodosSections();
    });
  }
}
