// Tags: a page with every tag hung on a rope and the notes of the one chosen, and filtering the
// sidebar list by a tag. A tag is matched without case ("Work" and "work" are one tag).

import { i18n } from '../i18n.js';
import { fillHandLine } from './dashboard.js';

const TONES = ['amber', 'blue', 'green', 'rose', 'violet', 'teal'];
// A hung tag's width with the room beside it, and the notes it shows a line for at most
const TAG_SLOT = 86;
const TAG_LINES = 7;
// The key of the tag for the notes without one (no real tag is made of spaces)
const NO_TAG = ' ';
// The dots a month shows at most, and at least room for
const DOTS_MAX = 8;
const DOTS_MIN = 4;

export class TagsFeature {
  // The same folding as the search, so "İş" and "iş" are one tag in every UI language
  tagKey(tag) {
    return this.foldCase(String(tag || '').trim());
  }

  // Every tag with how many notes have it, most used first
  allTags() {
    const tags = new Map();
    this.notes.forEach((note) => {
      if (this.isNoteHiddenByFolderLock(note) || this.isNoteTitleHidden(note)) return;
      new Set((note.tags || []).map((t) => this.tagKey(t))).forEach((key) => {
        if (!key) return;
        const name = note.tags.find((t) => this.tagKey(t) === key);
        const entry = tags.get(key) || { key, name, count: 0 };
        entry.count += 1;
        tags.set(key, entry);
      });
    });
    return [...tags.values()].sort(
      (x, y) => y.count - x.count || x.name.localeCompare(y.name, this.getLocale())
    );
  }

  noteHasTag(note, key) {
    return (note.tags || []).some((t) => this.tagKey(t) === key);
  }

  // Filter the sidebar list by a tag (null: no tag filter)
  setTagFilter(tag) {
    this.currentTag = tag ? this.tagKey(tag) : null;
    const entry = this.currentTag && this.allTags().find((t) => t.key === this.currentTag);
    this.tagFilter.classList.toggle('hidden', !this.currentTag);
    this.tagFilter.querySelector('span').textContent = entry ? entry.name : tag || '';
    this.updateNotesList();
    this.updateFoldersList();
    if (this.tagsScreen && !this.tagsScreen.classList.contains('hidden')) this.renderTagsScreen();
  }

  showTagsScreen(tag) {
    this.showScreen('tags');
    this.tagPageLoose = false;
    if (tag !== undefined) this.setTagFilter(tag);
    this.renderTagsScreen();
  }

  // The notes the page counts: not those in a folder locked now or whose title is hidden, the
  // last edited first
  tagPageNotes() {
    return this.notes
      .filter((note) => !this.isNoteHiddenByFolderLock(note) && !this.isNoteTitleHidden(note))
      .sort((x, y) => new Date(y.updatedAt || y.createdAt) - new Date(x.updatedAt || x.createdAt));
  }

  renderTagsScreen() {
    const tags = this.allTags();
    const cloud = this.tagsCloud;
    const rope = cloud.closest('.tag-rope');
    rope.classList.toggle('is-empty', !tags.length);
    this.tagNotesSection.classList.toggle('hidden', !tags.length);
    if (!tags.length) {
      cloud.style.height = '';
      cloud.innerHTML = `<div class="empty-state empty-state-large"><i class="fas fa-tags"></i><p>${i18n.t('tags.empty')}</p></div>`;
      return;
    }
    rope.querySelector('.tag-rope-count').textContent = i18n.t('tags.tagsCount', {
      count: tags.length,
    });
    const notes = this.tagPageNotes();
    // Each tag in a color given in turn down the list, so tags side by side differ
    const hung = tags.map((tag, i) => ({
      ...tag,
      tone: TONES[i % TONES.length],
      notes: notes.filter((note) => this.noteHasTag(note, tag.key)),
    }));
    const loose = notes.filter((note) => !(note.tags || []).some((t) => this.tagKey(t)));
    if (loose.length)
      hung.push({
        key: NO_TAG,
        name: i18n.t('tags.none'),
        count: loose.length,
        tone: 'slate',
        notes: loose,
      });
    // The one told below: the list's filter, else the most used
    const chosen =
      (this.tagPageLoose && hung.find((t) => t.key === NO_TAG)) ||
      hung.find((t) => t.key === this.currentTag) ||
      hung[0];
    if (this.tagPageShown !== chosen.key) this.tagPageAlso = null;
    this.tagPageShown = chosen.key;
    this.hangTags(hung, chosen);
    this.renderTagNotes(chosen, hung);
    this.renderTagSide(chosen, hung);
  }

  // The tags on their rope (another rope under it when they do not fit), hanging a little askew,
  // a line on each for each of its notes. A click chooses the tag; a second one clears the filter
  hangTags(hung, chosen) {
    const cloud = this.tagsCloud;
    const width = cloud.clientWidth;
    cloud.replaceChildren();
    if (!width) return;
    const perRope = Math.max(1, Math.floor((width - 24) / TAG_SLOT));
    const ropes = Math.ceil(hung.length / perRope);
    // As many on each rope as on the others
    const each = Math.ceil(hung.length / ropes);
    const half = width / 2;
    const sag = (x) => 6 + 16 * (1 - ((x - half) / (half - 6)) ** 2);
    let top = 0;
    for (let r = 0; r < ropes; r++) {
      const row = hung.slice(r * each, (r + 1) * each);
      let path = '';
      for (let i = 0; i <= 40; i++) {
        const x = 6 + ((width - 12) * i) / 40;
        path += `${i ? 'L' : 'M'}${x.toFixed(1)} ${sag(x).toFixed(1)}`;
      }
      cloud.insertAdjacentHTML(
        'beforeend',
        `<svg class="tag-rope-line" style="top:${top}px" width="${width}" height="26" aria-hidden="true"><path d="${path}"/><circle cx="6" cy="6" r="3.5"/><circle cx="${width - 6}" cy="6" r="3.5"/></svg>`
      );
      const slot = Math.min(TAG_SLOT * 1.5, (width - 24) / row.length);
      const left = (width - slot * row.length) / 2;
      let low = 0;
      row.forEach((tag, i) => {
        const lines = Math.min(tag.count, TAG_LINES);
        const body = 42 + lines * 11 + (tag.count > lines ? 13 : 0);
        const middle = left + slot * (i + 0.5);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `tag-card tone-${tag.tone}`;
        card.classList.toggle('active', tag === chosen);
        card.classList.toggle('is-none', tag.key === NO_TAG);
        card.setAttribute('aria-pressed', String(tag === chosen));
        card.style.left = `${middle - 39}px`;
        card.style.top = `${top + sag(middle)}px`;
        card.style.height = `${body + 14}px`;
        card.style.setProperty('--askew', `${[-1.2, 0.9, -0.7, 1.1][i % 4]}deg`);
        card.innerHTML = `<svg width="78" height="${body + 14}" aria-hidden="true"><path class="tag-card-body" d="M17 12H61L77 25V${body + 6}q0 6-6 6H7q-6 0-6-6V25Z"/><circle class="tag-card-hole" cx="39" cy="21" r="3.5"/><path class="tag-card-loop" d="M39 0C35 6 36 13 39 21C42 13 43 6 39 0"/></svg><span class="tag-card-name"></span><span class="tag-card-count"></span><span class="tag-card-notes"></span>`;
        card.querySelector('.tag-card-name').textContent = tag.name;
        const count = i18n.t('tags.notesCount', { count: tag.count });
        card.querySelector('.tag-card-count').textContent = count;
        card.title = `${tag.name} · ${count}`;
        const list = card.querySelector('.tag-card-notes');
        tag.notes.slice(0, lines).forEach((note) => {
          const line = document.createElement('span');
          line.className = 'tag-card-note';
          line.title = this.displayTitle(note);
          line.style.width = `${18 + Math.min(34, (note.wordCount || 0) / 8)}px`;
          list.appendChild(line);
        });
        if (tag.count > lines) {
          const more = document.createElement('small');
          more.textContent = `+${tag.count - lines}`;
          list.appendChild(more);
        }
        card.addEventListener('click', () => this.chooseTag(tag));
        cloud.appendChild(card);
        low = Math.max(low, sag(middle) + body + 14);
      });
      top += low + 16;
    }
    cloud.style.height = `${top - 8}px`;
    this._tagRopeWidth = width;
  }

  chooseTag(tag) {
    this.tagPageLoose = tag.key === NO_TAG;
    // The notes without a tag have no filter of the list
    const clear = this.tagPageLoose || tag.key === this.currentTag;
    if (clear && !this.currentTag) this.renderTagsScreen();
    else this.setTagFilter(clear ? null : tag.name);
  }

  // A tag as a chip in its color
  tagChip(tag, element = 'span') {
    const chip = document.createElement(element);
    chip.className = `tag-chip tone-${tag.tone}`;
    chip.textContent = `#${tag.name}`;
    return chip;
  }

  // The notes of the chosen tag (only those with a second tag too, when one is chosen beside it)
  renderTagNotes(chosen, hung) {
    const locale = this.getLocale();
    const also = this.tagPageAlso && hung.find((t) => t.key === this.tagPageAlso);
    const notes = also
      ? chosen.notes.filter((note) => this.noteHasTag(note, also.key))
      : chosen.notes;
    const head = this.tagNotesLabel;
    head.innerHTML =
      '<h3></h3><span class="tag-hint"></span><button type="button" class="btn-tinted btn-small"><i class="fas fa-plus"></i><span></span></button>';
    const isNone = chosen.key === NO_TAG;
    head.querySelector('h3').textContent = isNone ? i18n.t('tags.noneTitle') : `#${chosen.name}`;
    if (also) {
      const second = document.createElement('span');
      second.className = `tone-${also.tone}`;
      second.textContent = ` + #${also.name}`;
      head.querySelector('h3').appendChild(second);
    }
    head.querySelector('.tag-hint').textContent = [
      i18n.t('tags.notesCount', { count: notes.length }),
      i18n.t('dashboard.weekDayWords', {
        count: notes.reduce((sum, n) => sum + (n.wordCount || 0), 0).toLocaleString(locale),
      }),
    ].join(' · ');
    const add = head.querySelector('button');
    if (isNone) add.remove();
    else {
      add.querySelector('span').textContent = i18n.t('tags.newNote');
      add.addEventListener('click', () => {
        this.createNewNote();
        this.tags = [chosen.name];
        this.updateTagsDisplay();
      });
    }

    const list = this.tagNotesList;
    list.replaceChildren();
    const today = this.dayKey(this.dashboardNow());
    const now = this.dashboardNow();
    const yesterday = this.dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    notes.forEach((note) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'tag-note';
      row.innerHTML =
        '<span class="tag-note-icon"><i></i></span><span class="tag-note-text"><span class="list-card-title"></span><small></small></span><span class="tag-note-tags"></span><time></time>';
      const tone = this.noteTone(note);
      if (tone) row.style.setProperty('--note-tone', tone);
      row.querySelector('i').className = this.noteIconClass(note);
      row.querySelector('.list-card-title').textContent = this.displayTitle(note);
      row.querySelector('small').textContent = this.isNoteLockedForView(note)
        ? ''
        : this.tagNotePreview(note);
      hung
        .filter((t) => t !== chosen && t.key !== NO_TAG && this.noteHasTag(note, t.key))
        .slice(0, 2)
        .forEach((t) => row.querySelector('.tag-note-tags').appendChild(this.tagChip(t)));
      const at = new Date(note.updatedAt || note.createdAt);
      const key = this.dayKey(at);
      row.querySelector('time').textContent =
        key === today
          ? i18n.t('routines.today')
          : key === yesterday
            ? i18n.t('routines.yesterday')
            : at.toLocaleDateString(locale, {
                day: 'numeric',
                month: 'short',
                ...(at.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
              });
      row.addEventListener('click', () => this.selectNote(note));
      list.appendChild(row);
    });
  }

  // The beginning of a note on one line, its paragraphs and list items a space apart
  tagNotePreview(note) {
    const text = note.isMarkdown
      ? note.content || ''
      : this.getPlainText(
          (note.content || '').replace(
            /<\/(?:p|div|li|h[1-6]|blockquote|td|pre)>|<br[^>]*>/gi,
            '$& '
          )
        );
    return text.replace(/\s+/g, ' ').trim().slice(0, 140);
  }

  // Beside the notes: the last twelve months (a dot a note), what the tag is used with, by hand
  // and as chips that narrow the list, and the folders its notes are in
  renderTagSide(chosen, hung) {
    const side = document.getElementById('tagSide');
    const locale = this.getLocale();
    const now = this.dashboardNow();
    side.innerHTML =
      '<div class="tag-rope-head"><h3></h3><span class="tag-hint"></span></div><div class="tag-months"></div><p class="hand-line"></p>';
    side.querySelector('h3').textContent = i18n.t('tags.months');
    side.querySelector('.tag-hint').textContent = i18n.t('tags.monthsHint');
    const months = Array.from({ length: 12 }, (_, i) => {
      const date = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
      const notes = chosen.notes.filter((note) => {
        const at = new Date(note.createdAt);
        return at.getFullYear() === date.getFullYear() && at.getMonth() === date.getMonth();
      });
      return { date, notes };
    });
    const most = Math.max(...months.map((m) => m.notes.length));
    const top = most ? months.findLast((m) => m.notes.length === most) : null;
    const dots = Math.min(DOTS_MAX, Math.max(DOTS_MIN, most));
    const box = side.querySelector('.tag-months');
    box.classList.add(`tone-${chosen.tone}`);
    months.forEach((month) => {
      const column = document.createElement('span');
      const name = month.date.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
      column.title = `${name} · ${i18n.t('tags.notesCount', { count: month.notes.length })}`;
      column.classList.toggle('is-top', month === top);
      for (let i = dots; i > 0; i--) {
        const dot = document.createElement('i');
        dot.classList.toggle('is-on', i <= month.notes.length);
        column.appendChild(dot);
      }
      column.append(month.date.toLocaleDateString(locale, { month: 'short' }).slice(0, 3));
      box.appendChild(column);
    });

    const isNone = chosen.key === NO_TAG;
    const together = isNone
      ? []
      : hung
          .filter((t) => t !== chosen && t.key !== NO_TAG)
          .map((tag) => ({
            tag,
            count: chosen.notes.filter((note) => this.noteHasTag(note, tag.key)).length,
          }))
          .filter(({ count }) => count)
          .sort((a, b) => b.count - a.count);
    const line = side.querySelector('.hand-line');
    const often = together[0]?.count > 1 ? together[0].tag : null;
    if (isNone) line.textContent = i18n.t('tags.lineNone');
    else if (!top) line.remove();
    else {
      const key = `${most > 1 ? 'lineMost' : 'lineLast'}${often ? 'With' : ''}`;
      fillHandLine(line, i18n.t(`tags.${key}`), {
        when: top.date.toLocaleDateString(locale, { month: 'long' }),
        tag: often?.name,
      });
      line.querySelector('.is-when').classList.add(`tone-${chosen.tone}`);
      line.querySelector('.is-tag')?.classList.add(`tone-${often.tone}`);
    }

    const section = (key) => {
      const label = document.createElement('h4');
      label.className = 'agenda-label';
      label.textContent = i18n.t(key);
      side.appendChild(label);
    };
    if (together.length) {
      section('tags.together');
      const chips = document.createElement('div');
      chips.className = 'tag-chips';
      together.slice(0, 8).forEach(({ tag, count }) => {
        const chip = this.tagChip(tag, 'button');
        chip.type = 'button';
        chip.classList.toggle('active', this.tagPageAlso === tag.key);
        chip.setAttribute('aria-pressed', String(this.tagPageAlso === tag.key));
        const small = document.createElement('small');
        small.textContent = count;
        chip.appendChild(small);
        chip.addEventListener('click', () => {
          this.tagPageAlso = this.tagPageAlso === tag.key ? null : tag.key;
          this.renderTagsScreen();
        });
        chips.appendChild(chip);
      });
      side.appendChild(chips);
    }

    const folders = new Map();
    chosen.notes.forEach((note) => {
      const folder = note.folderId ? this.folderById?.(note.folderId) : null;
      const id = folder ? folder.id : '';
      const entry = folders.get(id) || { folder, count: 0 };
      entry.count += 1;
      folders.set(id, entry);
    });
    section('tags.folders');
    const bar = document.createElement('div');
    bar.className = 'week-folder-bar';
    const names = document.createElement('div');
    names.className = 'tag-folders';
    [...folders.values()]
      .sort((a, b) => b.count - a.count)
      .forEach(({ folder, count }) => {
        const part = document.createElement('i');
        part.style.flexGrow = count;
        const name = document.createElement('span');
        name.innerHTML = '<i></i><span></span><small></small>';
        name.querySelector('span').textContent = folder
          ? this.folderDisplayName?.(folder) || folder.name
          : i18n.t('dashboard.weekNoFolder');
        name.querySelector('small').textContent = count;
        if (folder?.color)
          [part, name].forEach((el) =>
            el.style.setProperty('--part', this.safeColor(folder.color))
          );
        bar.appendChild(part);
        names.appendChild(name);
      });
    side.append(bar, names);
  }

  setupTags() {
    this.tagsNavBtn?.addEventListener('click', () =>
      this.toggleScreenFromButton('tags', () => this.showTagsScreen())
    );
    this.clearTagFilterBtn?.addEventListener('click', () => this.setTagFilter(null));
    // A page of another width hangs the tags again
    if (this.tagsCloud)
      new ResizeObserver(() =>
        requestAnimationFrame(() => {
          const width = this.tagsCloud.clientWidth;
          if (width && this._tagRopeWidth && width !== this._tagRopeWidth) this.renderTagsScreen();
        })
      ).observe(this.tagsCloud);
  }
}
