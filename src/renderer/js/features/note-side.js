// The open note's side panel: a column at the right of the note with what is in it (its headings,
// a click goes there and the one being read is marked), its mood and weather, its coming reminders, its attached files, the notes it links to and that link to it, its last
// versions, its tags, and a few facts (when it was written, its tasks done, its images). A button
// beside the "more" button opens and closes it; the choice is kept in the settings.

import { i18n } from '../i18n.js';

const HEADINGS = 'h1, h2, h3, h4, h5, h6';
// At most this many reminders and earlier versions; the rest are counted
const MAX_REMINDERS = 3;
const MAX_VERSIONS = 4;
// A reminder's ring empties over its last day; it is full before that
const RING_MS = 24 * 60 * 60 * 1000;
const RING_LENGTH = 2 * Math.PI * 13.5;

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
    this.viewerScroll?.addEventListener(
      'scroll',
      () => {
        if (this.noteSideMoved) this.noteSideChosen = null;
        this.markNoteSideHeading();
      },
      { passive: true }
    );
    // A heading chosen in the panel stays marked until the reader scrolls on themselves, not by
    // the scrolling that goes to it
    ['wheel', 'touchmove', 'pointerdown', 'keydown'].forEach((type) =>
      document.addEventListener(type, () => (this.noteSideMoved = true), {
        capture: true,
        passive: true,
      })
    );
    // A task ticked in the note changes its count
    this.viewerText?.addEventListener('change', (e) => {
      if (e.target.matches?.('input[type="checkbox"]')) setTimeout(() => this.renderNoteSide());
    });
    // The time left until a reminder goes on while the note stays open
    setInterval(() => this.updateNoteSideReminders(), 30000);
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
    const scroll = this.noteSide.scrollTop;
    this.noteSide.innerHTML = '';
    // A locked note shows nothing of itself until it is opened
    if (!note || this.isNoteLockedForView(note)) return;
    this.noteSide.append(
      ...[
        this.noteSideHeadings(),
        this.noteSideProps(note),
        this.noteSideReminders(note),
        this.noteSideFiles(note),
        this.noteSideLinks(note),
        this.noteSideVersions(note),
        this.noteSideTags(note),
        this.noteSideInfoSection(note),
      ].filter(Boolean)
    );
    this.noteSide.scrollTop = scroll;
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
        this.noteSideChosen = heading;
        this.noteSideMoved = false;
        this.markNoteSideHeading();
        heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      item.heading = heading;
      list.appendChild(item);
    });
    section.appendChild(list);
    return section;
  }

  // The note's mood and weather in a sentence, each word in its color
  noteSideProps(note) {
    const buttons = {
      mood: this.findMoodButton(note.mood),
      weather: this.findWeatherButton(note.weather),
    };
    const given = Object.keys(buttons).filter((kind) => buttons[kind]);
    if (!given.length) return null;
    const kind = given.length > 1 ? 'moodWeather' : given[0];
    const section = this.noteSideSection(kind);
    const sentence = document.createElement('p');
    sentence.className = 'note-side-day';
    // "{mood}" and "{weather}" in the sentence give way to the icon and the word in its color
    i18n
      .t(`noteSide.day.${kind}`)
      .split(/\{(mood|weather)\}/)
      .forEach((part, i) => {
        sentence.append(i % 2 ? this.noteSideDayWord(buttons[part]) : part);
      });
    section.appendChild(sentence);
    return section;
  }

  noteSideDayWord(button) {
    const key = button.dataset.mood || button.dataset.weather;
    const word = document.createElement('span');
    word.className = 'note-side-day-word';
    word.dataset.tone = key;
    word.title = button.title;
    word.append(button.querySelector('i').cloneNode(), i18n.t(`noteSide.dayWords.${key}`));
    return word;
  }

  // The note's tags; a click opens the tags page with that tag chosen
  noteSideTags(note) {
    const tags = note.tags || [];
    if (!tags.length) return null;
    const section = this.noteSideSection('tags');
    const list = document.createElement('div');
    list.className = 'note-side-tags';
    tags.forEach((tag) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip note-side-tag';
      chip.textContent = tag;
      chip.title = tag;
      chip.addEventListener('click', () => this.showTagsScreen(tag));
      list.appendChild(chip);
    });
    section.appendChild(list);
    return section;
  }

  // The heading at the top of what is on screen (the first one until the note is scrolled past it),
  // or the one chosen in the panel: one near the note's end cannot come up to the top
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
    current = items.find((item) => item.heading === this.noteSideChosen) || current;
    items.forEach((item) => item.classList.toggle('active', item === current));
  }

  // A line of muted text under a list: "3 more", or a link to all of them
  noteSideMore(text, onClick) {
    const more = document.createElement(onClick ? 'button' : 'div');
    more.className = 'note-side-more';
    more.textContent = text;
    if (onClick) {
      more.type = 'button';
      more.addEventListener('click', onClick);
    }
    return more;
  }

  // "40 dk kaldı", "15 sa 50 dk kaldı", "3 gün 4 sa kaldı"
  noteSideTimeLeft(date) {
    const minutes = Math.max(1, Math.ceil((date - new Date()) / 60000));
    const days = Math.floor(minutes / (24 * 60));
    const hours = Math.floor(minutes / 60) % 24;
    const parts = days
      ? [
          ['days', days],
          ['hours', hours],
        ]
      : [
          ['hours', hours],
          ['minutes', minutes % 60],
        ];
    const time = parts
      .filter(([, count]) => count)
      .map(([unit, count]) => i18n.t(`noteSide.${unit}`, { count }))
      .join(' ');
    return i18n.t('noteSide.timeLeft', { time });
  }

  // A reminder's time left, in words and on its ring
  paintNoteSideReminder(row) {
    const left = Math.min(1, Math.max(0, (row.date - new Date()) / RING_MS));
    row.querySelector('small').textContent = this.noteSideTimeLeft(row.date);
    row
      .querySelector('.note-side-ring-left')
      .setAttribute('stroke-dasharray', `${left * RING_LENGTH} ${RING_LENGTH}`);
  }

  updateNoteSideReminders() {
    const rows = [...(this.noteSide?.querySelectorAll('.note-side-reminder') || [])];
    // One came due: it leaves the panel
    if (rows.some((row) => row.date <= new Date())) this.renderNoteSide();
    else rows.forEach((row) => this.paintNoteSideReminder(row));
  }

  // The note's coming reminders: when, and the time left with a ring; a click opens the reminders page
  noteSideReminders(note) {
    const reminders = note.isVersionPreview ? [] : this.upcomingNoteReminders(note);
    if (!reminders.length) return null;
    const section = this.noteSideSection('reminder');
    const pad = (n) => String(n).padStart(2, '0');
    reminders.slice(0, MAX_REMINDERS).forEach((reminder) => {
      const date = new Date(reminder.datetime);
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'note-side-reminder';
      row.innerHTML =
        '<svg class="note-side-ring" viewBox="0 0 30 30" aria-hidden="true">' +
        '<circle cx="15" cy="15" r="13.5"/>' +
        '<circle class="note-side-ring-left" cx="15" cy="15" r="13.5"/></svg>' +
        '<span class="note-side-reminder-text"><b></b><small></small></span>';
      row.querySelector('b').textContent =
        `${this.relativeDayLabel(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
      row.date = date;
      this.paintNoteSideReminder(row);
      row.addEventListener('click', () => this.showNotificationsScreen());
      section.appendChild(row);
    });
    if (reminders.length > MAX_REMINDERS) {
      section.appendChild(
        this.noteSideMore(
          i18n.t('noteSide.moreReminders', { count: reminders.length - MAX_REMINDERS })
        )
      );
    }
    return section;
  }

  // The note's last versions (as in its history): when each was saved and its length; a click
  // shows that version, the one shown is marked
  noteSideVersions(shown) {
    const note = this.versionPreview?.note || shown;
    if (!note || this.isFileNote(note)) return null;
    const updates = (note.history || []).filter((h) => h.type !== 'created');
    const earlier = updates
      .map((h, i) => ({ version: h.version, savedAt: i > 0 ? updates[i - 1].ts : note.createdAt }))
      .filter(({ version }) => version)
      .reverse();
    if (!earlier.length) return null;
    const section = this.noteSideSection('versions');
    const list = document.createElement('div');
    list.className = 'note-side-versions';
    earlier.slice(0, MAX_VERSIONS).forEach(({ version, savedAt }) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'note-side-version';
      row.classList.toggle('active', this.versionPreview?.version === version);
      row.innerHTML = '<span class="note-side-version-dot"></span><span></span><small></small>';
      row.querySelector('span:nth-child(2)').textContent = new Date(savedAt).toLocaleString(
        this.getLocale(),
        { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
      );
      row.querySelector('small').textContent = i18n.t('history.words', {
        count: this.countWordsAndCharsFromHtml(version.content || '').words,
      });
      row.addEventListener('click', () => this.previewNoteVersion(note, version, savedAt));
      list.appendChild(row);
    });
    section.appendChild(list);
    section.appendChild(
      this.noteSideMore(i18n.t('noteSide.allVersions'), () => this.openNoteHistory())
    );
    return section;
  }

  noteSideFiles(note) {
    const files = note.isVersionPreview || !this.canAttachFiles(note) ? [] : this.noteFiles(note);
    if (!files.length) return null;
    const section = this.noteSideSection('files');
    const count = document.createElement('span');
    count.className = 'note-side-count';
    count.textContent = i18n.t('noteSide.fileCount', { count: files.length });
    section.querySelector('.note-side-title').appendChild(count);
    files.forEach((file) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'note-side-file';
      row.title = file.title;
      row.innerHTML =
        '<span class="note-side-file-icon"><i></i></span><span class="note-side-file-text">' +
        '<span class="note-side-file-name"></span><small></small></span>';
      const tone = this.noteFileTone(file.title);
      if (tone) row.querySelector('.note-side-file-icon').classList.add(tone);
      row.querySelector('i').className = this.noteFileIcon(file.title);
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
      // The note's icon (a page for the plain dot) in its color; an arrow in from a note linking here
      row.innerHTML = '<i></i><span></span>';
      const icon = this.noteIconClass(target);
      row.querySelector('i').className = icon.includes('note-dot') ? 'fas fa-file-lines' : icon;
      const tone = this.noteTone(target);
      if (tone) row.style.setProperty('--note-tone', tone);
      if (back)
        row.insertAdjacentHTML(
          'beforeend',
          '<i class="fas fa-arrow-left note-side-link-back" aria-hidden="true"></i>'
        );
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
