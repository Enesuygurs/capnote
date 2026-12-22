// A folder's page: the folder drawn open with its notes standing in it as papers, the one worked on
// last at the front and the older ones deeper; under it, where the chosen note was left (its last
// written line, to go on from there) and what waits in the folder: reminders, open tasks, files
// and tags. The notes of the folders inside it are among them.

import { i18n } from '../i18n.js';
import { fillHandLine } from './dashboard.js';

const DAY_MS = 24 * 60 * 60 * 1000;
// A note not written for this many days is said to wait
const WAITING_DAYS = 14;
// How deep a paper stands: from just inside to nearly gone
const NEAR = 12;
const DEEP = 104;
const DEEP_DAYS = 60;
const MAX_REMINDERS = 3;
const MAX_TASKS = 5;
const MAX_FILES = 4;
const MAX_TAGS = 8;
// How much of the text before the last written line shows
const BEFORE_LENGTH = 210;
const LAST_LENGTH = 150;
const HEADING = /^H[1-6]$/;
// A text's words, a line break in it a space
const plainText = (el) =>
  [...el.childNodes]
    .map((node) => {
      if (node.nodeType === Node.TEXT_NODE) return node.data;
      return node.nodeName === 'BR' ? ' ' : plainText(node);
    })
    .join('');
const BLOCKS = 'h1, h2, h3, h4, h5, h6, tr, .checklist-item, p, li, blockquote, pre, div, img';

export class FolderPageFeature {
  setupFolderPage() {
    this.folderScreen = document.getElementById('folderScreen');
    this.folderPageAddBtn = document.getElementById('folderPageAddBtn');
    this.folderPageMoreBtn = document.getElementById('folderPageMoreBtn');
    this.folderPageAddBtn?.addEventListener('click', () => {
      if (this.folderPageId) this.askNewNote({ folderId: this.folderPageId });
    });
    this.folderPageMoreBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const rect = this.folderPageMoreBtn.getBoundingClientRect();
      this.showFolderContextMenu(rect.left, rect.bottom + 4, this.folderPageId);
    });
    this.openFolderPageMenuItem = document.getElementById('openFolderPageMenuItem');
    this.openFolderPageMenuItem?.addEventListener('click', () => {
      const folder = this.folderById(this.selectedFolderId);
      this.hideContextMenu();
      if (folder) this.showFolderPage(folder);
    });
    // The arrow to the last written line follows the text when its lines change
    const card = document.getElementById('folderLeft');
    if (card) new ResizeObserver(() => this.placeFolderHere()).observe(card);
  }

  showFolderPage(folder) {
    if (!folder || !this.folderScreen) return;
    if (this.isFolderLockedForView(folder.id)) {
      this.showFolderLockPage(folder);
      return;
    }
    // The open note's edits are kept as when another note opens
    this.leaveCurrentNote?.();
    this.folderPageId = folder.id;
    this.folderPageNoteId = null;
    this.showScreen('folder');
    this.renderFolderPage();
    this.folderScreen.querySelector('.page-body').scrollTop = 0;
    this.folderScreen.querySelector('.folder-papers').scrollLeft = 0;
  }

  // The row of the folder whose page is on screen is marked in the list
  markFolderPageRow() {
    document.querySelectorAll('.sidebar-nav .folder-item').forEach((row) => {
      row.classList.toggle('is-on-page', this.isFolderPageOf(row.dataset.folderId));
    });
  }

  isFolderPageOf(folderId) {
    return this.currentScreen === 'folder' && this.folderPageId === folderId;
  }

  // The list changed (a note, a name, a color, a lock): the page on screen follows
  refreshFolderPage() {
    if (this.currentScreen !== 'folder') return;
    const folder = this.folderById(this.folderPageId);
    if (!folder) this.showWelcome();
    else if (this.isFolderLockedForView(folder.id)) this.showFolderLockPage(folder);
    else this.renderFolderPage();
  }

  // The notes in the folder and in the folders inside it, the one written last first
  folderPageNotes(folderId) {
    const ids = new Set([folderId, ...this.folderDescendantIds(folderId)]);
    const time = (note) => new Date(note.updatedAt || note.createdAt).getTime();
    return this.notes
      .filter(
        (note) => ids.has(note.folderId) && !note.isArchived && !this.isNoteHiddenByFolderLock(note)
      )
      .sort((a, b) => time(b) - time(a));
  }

  // The blocks of a text in order: { kind, el, text } with kind heading, task, done, row, image or
  // text; a block that only holds other blocks is left out
  textBlocks(root) {
    const blocks = [...root.querySelectorAll(BLOCKS)]
      .filter(
        (el) =>
          !el.parentElement.closest('tr, .checklist-item') &&
          (el.matches('tr, .checklist-item, img') ||
            ![...el.querySelectorAll(BLOCKS)].some((inner) => inner.tagName !== 'IMG'))
      )
      .map((el) => {
        const text = (
          el.tagName === 'TR'
            ? [...el.cells].map((cell) => plainText(cell).trim()).join(' · ')
            : plainText(el)
        )
          .replace(/\s+/g, ' ')
          .trim();
        let kind = 'text';
        if (HEADING.test(el.tagName)) kind = 'heading';
        else if (el.tagName === 'TR') kind = 'row';
        else if (el.tagName === 'IMG') kind = 'image';
        else if (el.matches('.checklist-item'))
          kind = el.querySelector('input[type="checkbox"]')?.hasAttribute('checked')
            ? 'done'
            : 'task';
        return { kind, el, text };
      })
      .filter(({ kind, text }) => text || kind === 'image');
    const all = plainText(root).replace(/\s+/g, ' ').trim();
    return blocks.length || !all ? blocks : [{ kind: 'text', el: root, text: all }];
  }

  noteBlocks(content, isMarkdown) {
    if (!isMarkdown) return this.textBlocks(this.parseInertHtml(content || ''));
    return (content || '')
      .split('\n')
      .map((line) => ({
        kind: /^\s*#/.test(line) ? 'heading' : 'text',
        text: line
          .replace(/^\s*(#+|[-*>]|\d+\.)\s+/, '')
          .replace(/[*_`]/g, '')
          .trim(),
      }))
      .filter(({ text }) => text);
  }

  // The block written last: the last one that is not in the note's text from before its last
  // edit; the note's last text when that is not known. -1: nothing written
  lastWrittenBlock(note, blocks) {
    const edit = (note.history || []).filter((h) => h.type === 'updated' && h.version).pop();
    const written = ({ kind }) => kind !== 'image';
    if (edit) {
      const before = new Set(
        this.noteBlocks(edit.version.content, edit.version.isMarkdown).map(({ text }) => text)
      );
      const last = blocks.findLastIndex((b) => written(b) && !before.has(b.text));
      if (last >= 0) return last;
    }
    return blocks.findLastIndex(written);
  }

  renderFolderPage() {
    const folder = this.folderById(this.folderPageId);
    if (!folder || !this.folderScreen) return;
    this.markFolderPageRow();
    const screen = this.folderScreen;
    const tone = this.safeColor(folder.color);
    screen.style.setProperty('--folder', tone);
    const title = screen.querySelector('.page-title');
    title.textContent = this.folderDisplayName(folder);
    title.title = title.textContent;

    const notes = this.folderPageNotes(folder.id);
    const readable = notes.filter((note) => !this.isNoteLockedForView(note));
    const tasks = readable
      .filter((note) => !note.filePath && !note.isMarkdown)
      .flatMap((note) =>
        (note.content || '').includes('checklist-item')
          ? this.tasksOfNote(note)
              .filter((task) => !task.done && task.text)
              .map((task) => ({ note, task }))
          : []
      );
    const reminders = notes
      .flatMap((note) => this.upcomingNoteReminders(note).map((reminder) => ({ note, reminder })))
      .sort((a, b) => new Date(a.reminder.datetime) - new Date(b.reminder.datetime));

    const counts = [
      ['notes', notes.length],
      ['tasks', tasks.length],
      ['reminders', reminders.length],
    ]
      .filter(([, count]) => count)
      .map(([key, count]) => i18n.t(`folderPage.${key}`, { count }));
    screen.querySelector('.page-subtitle').textContent = counts.length
      ? [counts.slice(0, -1).join(', '), counts.at(-1)]
          .filter(Boolean)
          .join(i18n.t('dashboard.helloAnd'))
      : i18n.t('folderPage.none');

    this.fillFolderTabs(folder);
    screen.classList.toggle('is-empty', !notes.length);
    screen.querySelector('.folder-papers-empty')?.remove();
    if (!notes.length) {
      screen.querySelector('.folder-papers').replaceChildren();
      const empty = document.createElement('div');
      empty.className = 'folder-papers-empty';
      empty.innerHTML = '<h3></h3><p></p>';
      empty.querySelector('h3').textContent = i18n.t('folderPage.emptyTitle');
      empty.querySelector('p').textContent = i18n.t('folderPage.emptyHint');
      screen.querySelector('.folder-draw').appendChild(empty);
      return;
    }
    this.fillFolderPapers(notes);
    this.fillFolderFront(notes);
    const chosen = notes.find((note) => note.id === this.folderPageNoteId) || notes[0];
    this.chooseFolderPaper(chosen);
    this.fillFolderWaiting(notes, readable, tasks, reminders);
  }

  // Beside the tab, the folders inside this one; each opens its own page
  fillFolderTabs(folder) {
    const box = this.folderScreen.querySelector('.folder-subs');
    box.replaceChildren(
      ...this.childFolders(folder.id).map((child) => {
        const locked = this.isFolderLockedForView(child.id);
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'folder-sub';
        chip.style.setProperty('--folder', this.safeColor(child.color));
        chip.innerHTML = `<i class="${locked ? 'fas fa-lock' : this.folderIconClass(child)}"></i><span></span>`;
        chip.querySelector('span').textContent = this.folderDisplayName(child);
        if (!locked) chip.append(String(this.folderPageNotes(child.id).length));
        chip.addEventListener('click', () => this.showFolderPage(child));
        return chip;
      })
    );
  }

  // Whole days since a note was written, and those days in words ("today", "2 days ago")
  daysSince(date) {
    const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return Math.max(0, Math.round((day(this.dashboardNow()) - day(new Date(date))) / DAY_MS));
  }

  daysAgoText(days) {
    const text = new Intl.RelativeTimeFormat(this.getLocale(), { numeric: 'auto' }).format(
      -days,
      'day'
    );
    return text.charAt(0).toLocaleUpperCase(this.getLocale()) + text.slice(1);
  }

  fillFolderPapers(notes) {
    const box = this.folderScreen.querySelector('.folder-papers');
    const scrolled = box.scrollLeft;
    // A paper's lines are drawn when it comes into view: a folder may hold hundreds
    this.folderPaperWatch?.disconnect();
    this.folderPaperWatch = new IntersectionObserver(
      (entries) =>
        entries.forEach(({ isIntersecting, target }) => {
          if (!isIntersecting) return;
          this.folderPaperWatch.unobserve(target);
          target.append(...this.paperLines(target.note));
        }),
      { root: box, rootMargin: '0px 200px' }
    );
    box.replaceChildren(
      ...notes.map((note) => {
        const days = this.daysSince(note.updatedAt || note.createdAt);
        const depth = Math.min(1, Math.log(1 + days) / Math.log(1 + DEEP_DAYS));
        const paper = document.createElement('button');
        paper.type = 'button';
        paper.className = 'folder-paper';
        paper.dataset.noteId = note.id;
        paper.note = note;
        paper.style.setProperty('--deep', `${Math.round(NEAR + depth * (DEEP - NEAR))}px`);
        paper.innerHTML =
          '<span class="paper-when"><b></b></span><span class="paper-title"></span>';
        paper.querySelector('b').textContent = this.daysAgoText(days);
        if (note.isFavorite)
          paper
            .querySelector('.paper-when')
            .insertAdjacentHTML('beforeend', '<i class="fas fa-heart tone-heart"></i>');
        const title = paper.querySelector('.paper-title');
        title.textContent = this.displayTitle(note);
        if (note.icon) title.prepend(this.paintNoteIcon(document.createElement('i'), note));
        paper.title = this.displayTitle(note);
        paper.addEventListener('click', () => this.chooseFolderPaper(note));
        paper.addEventListener('dblclick', () => this.selectNote(note));
        paper.addEventListener('keydown', (e) => {
          const next = { ArrowRight: 'nextElementSibling', ArrowLeft: 'previousElementSibling' };
          const to = paper[next[e.key]];
          if (!to) return;
          e.preventDefault();
          to.focus();
          this.chooseFolderPaper(to.note);
        });
        this.folderPaperWatch.observe(paper);
        return paper;
      })
    );
    box.scrollLeft = scrolled;
    // More papers than fit: the wheel moves along them
    box.onwheel = (e) => {
      if (box.scrollWidth <= box.clientWidth || e.deltaX) return;
      const before = box.scrollLeft;
      box.scrollLeft += e.deltaY;
      if (box.scrollLeft !== before) e.preventDefault();
    };
  }

  // What is written on a note, as bars: a heading, a line, a task, a table row, an image, and the
  // line written last in the accent. A locked note shows its lock
  paperLines(note) {
    if (this.isNoteLockedForView(note)) {
      const lock = document.createElement('i');
      lock.className = 'fas fa-lock paper-lock tone-lock';
      return [lock];
    }
    const blocks = this.noteBlocks(note.content, note.isMarkdown);
    const last = this.lastWrittenBlock(note, blocks);
    // The last written line stays among those that fit on the paper
    const from = Math.max(0, Math.min(last - 5, blocks.length - 9));
    return blocks.slice(from, from + 9).map(({ kind, text }, i) => {
      const line = document.createElement('span');
      const isLast = from + i === last;
      line.className = `paper-line is-${isLast ? 'last' : kind}`;
      line.style.setProperty('--w', `${Math.min(95, Math.max(24, text.length * 1.7))}%`);
      line.innerHTML = kind === 'row' && !isLast ? '<s></s><s></s><s></s>' : '<s></s>';
      return line;
    });
  }

  // On the folder's front: how much was written in it lately, and the note that waits longest
  fillFolderFront(notes) {
    const now = this.dashboardNow();
    const weekday = (now.getDay() + 6) % 7;
    const days = notes.map((note) => this.daysSince(note.updatedAt || note.createdAt));
    const week = days.filter((d) => d <= weekday).length;
    const recent = days.filter((d) => d < 14).length;
    const count = (n) => i18n.t('folderPage.notesWritten', { count: n });
    let key = 'frontNone';
    if (week && recent > week) key = 'frontBoth';
    else if (week) key = 'frontWeek';
    else if (recent) key = 'frontRecent';
    const lines = this.folderScreen.querySelectorAll('.folder-front p');
    lines.forEach((line) => line.replaceChildren());
    fillHandLine(lines[0], i18n.t(`folderPage.${key}`), {
      week: count(week),
      recent: count(recent),
    });
    const oldest = notes.at(-1);
    const waited = days.at(-1);
    if (notes.length < 2 || waited < WAITING_DAYS) return;
    const title = this.displayTitle(oldest);
    fillHandLine(lines[1], i18n.t('folderPage.waiting', { count: waited }), { note: title });
    const name = document.createElement('button');
    name.type = 'button';
    name.textContent = title;
    name.title = title;
    name.addEventListener('click', () => {
      this.chooseFolderPaper(oldest);
      this.folderScreen
        .querySelector('.folder-paper.is-chosen')
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    });
    lines[1].querySelector('.is-note')?.replaceWith(name);
  }

  // A paper chosen: where that note was left, its last written line marked
  chooseFolderPaper(note) {
    this.folderPageNoteId = note.id;
    this.folderScreen.querySelectorAll('.folder-paper').forEach((paper) => {
      const on = paper.note === note;
      paper.classList.toggle('is-chosen', on);
      paper.setAttribute('aria-pressed', String(on));
    });
    const card = document.getElementById('folderLeft');
    const locked = this.isNoteLockedForView(note);
    const at = new Date(note.updatedAt || note.createdAt);
    const days = this.daysSince(at);
    const locale = this.getLocale();
    const day =
      days < 2
        ? this.daysAgoText(days)
        : at.toLocaleDateString(locale, {
            day: 'numeric',
            month: 'long',
            year: at.getFullYear() === this.dashboardNow().getFullYear() ? undefined : 'numeric',
          });
    const words = locked ? 0 : this.wordsAddedToNote(note, at);
    card.innerHTML =
      '<div class="folder-card-head"><h3></h3><span></span><small></small></div><h2><span></span></h2><div class="folder-left-text"></div><div class="folder-left-foot"><button type="button" class="btn-primary" data-act="edit"><i class="fas fa-pen"></i><span></span></button><button type="button" class="btn-tinted" data-act="view"><i class="fas fa-eye"></i><span></span></button><small></small></div>';
    card.querySelector('h3').textContent = i18n.t('folderPage.left');
    card.querySelector('.folder-card-head span').textContent =
      `${day} ${at.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`;
    if (words)
      card.querySelector('.folder-card-head small').textContent = i18n.t(
        days ? 'folderPage.wordsThatDay' : 'folderPage.wordsToday',
        { count: words.toLocaleString(locale) }
      );
    card.querySelector('h2 span').textContent = this.displayTitle(note);
    card.querySelector('h2').title = this.displayTitle(note);
    const edit = card.querySelector('[data-act="edit"]');
    edit.querySelector('span').textContent = i18n.t('folderPage.goOn');
    const view = card.querySelector('[data-act="view"]');
    view.querySelector('span').textContent = i18n.t('folderPage.view');
    view.addEventListener('click', () => this.selectNote(note));

    const text = card.querySelector('.folder-left-text');
    if (locked) {
      edit.remove();
      text.classList.add('is-locked');
      text.innerHTML = '<i class="fas fa-lock tone-lock"></i><span></span>';
      text.querySelector('span').textContent = i18n.t('folderPage.locked');
      return;
    }
    card.querySelector('.folder-left-foot small').textContent = i18n.t('history.words', {
      count: (note.wordCount || 0).toLocaleString(locale),
    });
    const blocks = this.noteBlocks(note.content, note.isMarkdown);
    const last = this.lastWrittenBlock(note, blocks);
    edit.addEventListener('click', () => this.goOnWriting(note, last, blocks[last]?.text));
    if (last < 0) {
      text.classList.add('is-blank');
      text.textContent = i18n.t('folderPage.blank');
      return;
    }
    // The heading it is under, the text before it, and the line itself
    const heading = blocks.findLastIndex((b, i) => i < last && b.kind === 'heading');
    if (heading >= 0) {
      const section = document.createElement('div');
      section.className = 'folder-left-section';
      section.textContent = blocks[heading].text;
      text.appendChild(section);
    }
    let before = blocks
      .slice(heading + 1, last)
      .filter(({ kind }) => kind !== 'image')
      .map((b) => b.text)
      .join(' ');
    if (before.length > BEFORE_LENGTH) {
      const cut = before.slice(-BEFORE_LENGTH);
      before = `…${cut.slice(cut.indexOf(' ') + 1)}`;
    }
    const line = blocks[last].text;
    const mark = document.createElement('mark');
    mark.textContent =
      line.length > LAST_LENGTH ? `…${line.slice(-LAST_LENGTH).replace(/^\S*\s/, '')}` : line;
    const caret = document.createElement('span');
    caret.className = 'folder-left-caret';
    const paragraph = document.createElement('p');
    paragraph.append(before, before ? ' ' : '', mark, caret);
    const here = document.createElement('div');
    here.className = 'folder-left-here';
    here.innerHTML =
      '<svg viewBox="0 0 26 22" aria-hidden="true"><path d="M24 17C13 19 5 14 4 4M.8 8.2L4 3l4.6 4"/></svg><span></span>';
    here.querySelector('span').textContent = i18n.t('folderPage.here');
    text.append(paragraph, here);
    this.placeFolderHere();
  }

  // "The last line you wrote" stands under the caret, its arrow toward it: at its right, or at
  // its left when the caret is near the card's right edge
  placeFolderHere() {
    const text = this.folderScreen?.querySelector('.folder-left-text');
    const here = text?.querySelector('.folder-left-here');
    if (!here || !text.clientWidth) return;
    const x =
      text.querySelector('.folder-left-caret').getBoundingClientRect().left -
      text.getBoundingClientRect().left;
    const flip = x + here.offsetWidth > text.clientWidth;
    here.classList.toggle('is-flipped', flip);
    here.style.marginLeft = `${Math.max(0, flip ? x + 5 - here.offsetWidth : x - 4)}px`;
  }

  // The note open for writing, the caret at the end of its last written line
  async goOnWriting(note, index, text) {
    this.selectNote(note);
    if (this.currentNote !== note || this.currentScreen !== 'viewer') return;
    await this.editCurrentNote();
    if (note.isMarkdown || this.isFileNote(note) || index < 0) return;
    setTimeout(() => {
      if (this.currentNote !== note || !this.isEditorOpen()) return;
      const block = this.textBlocks(this.richEditor)[index];
      if (!block || block.text !== text) return;
      const { el } = block;
      const end = el.querySelector('label') || (el.tagName === 'TR' ? [...el.cells].at(-1) : el);
      this.placeCaretAtEnd(end);
      el.scrollIntoView({ block: 'center' });
    }, 60);
  }

  // What waits in the folder: its coming reminders and open tasks, then its files and tags
  fillFolderWaiting(notes, readable, tasks, reminders) {
    const card = document.getElementById('folderWaiting');
    card.innerHTML = '<div class="folder-card-head"><h3></h3><small></small></div>';
    card.querySelector('h3').textContent = i18n.t('folderPage.waits');
    const total = reminders.length + tasks.length;
    if (total) card.querySelector('small').textContent = total;
    const pad = (n) => String(n).padStart(2, '0');

    reminders.slice(0, MAX_REMINDERS).forEach(({ note, reminder }) => {
      const date = new Date(reminder.datetime);
      const left = Math.min(1, Math.max(0, (date - new Date()) / DAY_MS));
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'folder-wait';
      row.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8"/><circle cx="10" cy="10" r="8" pathLength="100" stroke-dasharray="${left * 100} 100"/></svg><span class="folder-wait-text"><b></b><small></small></span><em></em>`;
      row.querySelector('b').textContent = this.displayTitle(note);
      row.querySelector('small').textContent =
        `${this.relativeDayLabel(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
      row.querySelector('em').textContent = this.noteSideTimeLeft(date);
      row.addEventListener('click', () => this.selectNote(note));
      card.appendChild(row);
    });
    if (reminders.length > MAX_REMINDERS)
      card.appendChild(
        this.noteSideMore(
          i18n.t('folderPage.moreReminders', { count: reminders.length - MAX_REMINDERS }),
          () => this.showRemindersScreen()
        )
      );

    // The box ticks a task; the rest of the row opens its note
    tasks.slice(0, MAX_TASKS).forEach(({ note, task }) => {
      const row = document.createElement('div');
      row.className = 'folder-wait is-task';
      if (task.priority) row.dataset.priority = task.priority;
      row.innerHTML =
        '<input type="checkbox"><button type="button" class="folder-wait-text"><b></b><small></small></button>';
      row.querySelector('b').textContent = task.text;
      row.querySelector('small').textContent = this.displayTitle(note);
      const box = row.querySelector('input');
      box.setAttribute('aria-label', task.text);
      box.addEventListener('change', async () => {
        row.classList.toggle('is-done', box.checked);
        await this.setTaskDone(note, task, box.checked);
        setTimeout(() => this.refreshFolderPage(), 450);
      });
      row.querySelector('button').addEventListener('click', () => this.selectNote(note));
      card.appendChild(row);
    });
    if (tasks.length > MAX_TASKS)
      card.appendChild(
        this.noteSideMore(i18n.t('folderPage.moreTasks', { count: tasks.length - MAX_TASKS }), () =>
          this.showTodosScreen()
        )
      );
    if (!total) {
      const none = document.createElement('p');
      none.className = 'folder-wait-none';
      none.textContent = i18n.t('folderPage.nothingWaits');
      card.appendChild(none);
    }

    const section = (key, className) => {
      const label = document.createElement('div');
      label.className = 'agenda-label';
      label.innerHTML = '<span></span>';
      label.firstChild.textContent = i18n.t(`folderPage.${key}`);
      const list = document.createElement('div');
      list.className = className;
      card.append(label, list);
      return list;
    };
    const files = readable
      .filter((note) => this.canAttachFiles(note))
      .flatMap((note) => this.noteFiles(note));
    if (files.length) {
      const list = section('files', 'folder-files');
      files.slice(0, MAX_FILES).forEach((file) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.title = file.title;
        chip.innerHTML = '<i></i><b></b><small></small>';
        chip.querySelector('i').className =
          `${this.noteFileIcon(file.title)} ${this.noteFileTone(file.title)}`;
        chip.querySelector('b').textContent = file.title;
        chip.querySelector('small').textContent = this.formatFileSize(file.size);
        chip.addEventListener('click', () => this.openNoteFile(file));
        list.appendChild(chip);
      });
      if (files.length > MAX_FILES)
        card.appendChild(
          this.noteSideMore(i18n.t('folderPage.moreFiles', { count: files.length - MAX_FILES }))
        );
    }
    const tags = new Map();
    readable.forEach((note) =>
      (note.tags || []).forEach((tag) => tags.set(tag, (tags.get(tag) || 0) + 1))
    );
    if (tags.size) {
      const list = section('tags', 'folder-tags');
      [...tags]
        .sort((a, b) => b[1] - a[1])
        .slice(0, MAX_TAGS)
        .forEach(([tag, count]) => {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'chip note-side-tag';
          chip.textContent = `${tag} ${count}`;
          chip.addEventListener('click', () => this.showTagsScreen(tag));
          list.appendChild(chip);
        });
    }
  }
}
