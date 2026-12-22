// The open note's side panel: a column at the right of the note with what is in it (its headings,
// a click goes there and the one being read is marked), its attached files, the notes it links to
// and that link to it, and a few facts (when it was written, its tasks done, its images). A button
// beside the "more" button opens and closes it; the choice is kept in the settings.

import { i18n } from '../i18n.js';

const HEADINGS = 'h1, h2, h3';

export class NoteSideFeature {
  setupNoteSide() {
    this.noteSide = document.getElementById('noteSide');
    this.noteSideBtn = document.getElementById('noteSideBtn');
    if (!this.noteSide || !this.noteSideBtn) return;
    this.noteSideBtn.addEventListener('click', () => {
      this.setSetting('noteSidePanel', !this.isNoteSideOpen());
      this.applyNoteSide();
    });
    // The heading being read follows the note's scrolling
    this.viewerScroll = this.viewerText?.closest('.viewer-content');
    this.viewerScroll?.addEventListener('scroll', () => this.markNoteSideHeading(), {
      passive: true,
    });
    // A task ticked in the note changes its count
    this.viewerText?.addEventListener('change', (e) => {
      if (e.target.matches?.('input[type="checkbox"]')) setTimeout(() => this.renderNoteSideInfo());
    });
    this.applyNoteSide();
  }

  isNoteSideOpen() {
    return this.settings?.noteSidePanel !== false;
  }

  applyNoteSide() {
    const open = this.isNoteSideOpen();
    this.noteViewer?.classList.toggle('side-open', open);
    this.noteSideBtn?.classList.toggle('active', open);
    this.noteSideBtn?.setAttribute('aria-pressed', String(open));
    if (open) this.renderNoteSide();
    // The text's width changed: the note map follows it
    this.refreshMinimap?.();
  }

  renderNoteSide(note = this.currentNote) {
    if (!this.noteSide || !this.isNoteSideOpen()) return;
    this.noteSide.innerHTML = '';
    // A locked note shows nothing of itself until it is opened
    if (!note || this.isNoteLockedForView(note)) return;
    this.noteSide.append(
      ...[
        this.noteSideHeadings(),
        this.noteSideFiles(note),
        this.noteSideLinks(note),
        this.noteSideInfoSection(note),
      ].filter(Boolean)
    );
    this.markNoteSideHeading();
  }

  noteSideSection(key) {
    const section = document.createElement('section');
    section.className = 'note-side-section';
    const title = document.createElement('h4');
    title.className = 'note-side-title';
    title.textContent = i18n.t(`noteSide.${key}`);
    section.appendChild(title);
    return section;
  }

  // The note's headings; the second and third levels step in
  noteSideHeadings() {
    const headings = [...this.viewerText.querySelectorAll(HEADINGS)].filter((h) =>
      h.textContent.trim()
    );
    if (!headings.length) return null;
    const section = this.noteSideSection('inNote');
    const list = document.createElement('div');
    list.className = 'note-side-toc';
    headings.forEach((heading) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `note-side-toc-item is-${heading.tagName.toLowerCase()}`;
      item.textContent = heading.textContent.trim();
      item.addEventListener('click', () => {
        heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      item.heading = heading;
      list.appendChild(item);
    });
    section.appendChild(list);
    return section;
  }

  // The heading at the top of what is on screen (the first one until the note is scrolled past it)
  markNoteSideHeading() {
    const items = [...(this.noteSide?.querySelectorAll('.note-side-toc-item') || [])];
    if (!items.length || !this.viewerScroll) return;
    const top = this.viewerScroll.getBoundingClientRect().top + 72;
    let current = items[0];
    items.forEach((item) => {
      if (item.heading.getBoundingClientRect().top <= top) current = item;
    });
    // At the end of the note the last heading is the one being read
    const scroller = this.viewerScroll;
    if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) {
      current = items[items.length - 1];
    }
    items.forEach((item) => item.classList.toggle('active', item === current));
  }

  noteSideFiles(note) {
    const files = note.isVersionPreview || !this.canAttachFiles(note) ? [] : this.noteFiles(note);
    if (!files.length) return null;
    const section = this.noteSideSection('files');
    files.forEach((file) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'note-side-file';
      row.title = file.title;
      const ext = (file.title.split('.').pop() || '').slice(0, 4).toUpperCase();
      row.innerHTML =
        '<span class="note-side-file-ext"></span><span class="note-side-file-text">' +
        '<span class="note-side-file-name"></span><small></small></span>';
      row.querySelector('.note-side-file-ext').textContent = file.title.includes('.') ? ext : '';
      row.querySelector('.note-side-file-name').textContent = file.title;
      row.querySelector('small').textContent = this.formatFileSize(file.size);
      row.addEventListener('click', () => this.openNoteFile(file));
      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this.showNoteFileMenu(note, file, e.clientX, e.clientY);
      });
      section.appendChild(row);
    });
    return section;
  }

  // The notes this one links to, then the ones that link to it (each once)
  noteSideLinks(note) {
    const seen = new Set([note.id]);
    const linked = [];
    this.viewerText.querySelectorAll('a.note-link').forEach((link) => {
      const target = this.notes.find((n) => n.id === link.dataset.noteId);
      if (target && !seen.has(target.id) && !this.isNoteHiddenByFolderLock(target)) {
        seen.add(target.id);
        linked.push({ note: target, back: false });
      }
    });
    if (!note.isVersionPreview) {
      this.backlinksOf(note).forEach((source) => {
        if (seen.has(source.id)) return;
        seen.add(source.id);
        linked.push({ note: source, back: true });
      });
    }
    if (!linked.length) return null;
    const section = this.noteSideSection('links');
    linked.forEach(({ note: target, back }) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'note-side-link';
      row.title = i18n.t(back ? 'noteSide.linksHere' : 'noteSide.linksTo');
      row.innerHTML = `<i class="fas ${back ? 'fa-reply' : 'fa-link'}"></i><span></span>`;
      row.querySelector('span').textContent = this.displayTitle(target);
      row.addEventListener('click', () => this.openLinkedNoteById(target.id));
      section.appendChild(row);
    });
    return section;
  }

  noteSideInfoSection(note) {
    const section = this.noteSideSection('info');
    section.classList.add('note-side-info');
    this.fillNoteSideInfo(section, note);
    return section;
  }

  renderNoteSideInfo() {
    const section = this.noteSide?.querySelector('.note-side-info');
    if (section && this.currentNote) this.fillNoteSideInfo(section, this.currentNote);
  }

  fillNoteSideInfo(section, note) {
    section.querySelectorAll('.note-side-fact').forEach((row) => row.remove());
    const locale = this.getLocale();
    const facts = [];
    if (note.createdAt) {
      facts.push([
        'created',
        new Date(note.createdAt).toLocaleDateString(locale, { day: 'numeric', month: 'short' }),
      ]);
    }
    const boxes = [...this.viewerText.querySelectorAll('input[type="checkbox"]')];
    if (boxes.length) {
      const done = boxes.filter((box) => box.checked).length;
      facts.push(['tasks', `${done} / ${boxes.length}`]);
    }
    const images = this.viewerText.querySelectorAll('img').length;
    if (images) facts.push(['images', String(images)]);
    facts.forEach(([key, value]) => {
      const row = document.createElement('div');
      row.className = 'note-side-fact';
      row.innerHTML = '<span></span><b></b>';
      row.querySelector('span').textContent = i18n.t(`noteSide.${key}`);
      row.querySelector('b').textContent = value;
      section.appendChild(row);
    });
  }
}
