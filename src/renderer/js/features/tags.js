// Tags: a page with every tag, the more used the larger, and the notes of the one chosen, and filtering the
// sidebar list by a tag. A tag is matched without case ("Work" and "work" are one tag).

import { i18n } from '../i18n.js';
import { fillHandLine } from './dashboard.js';

const TONES = ['amber', 'blue', 'green', 'rose', 'violet', 'teal'];
// The size of a tag's name on the page: of one used once, and of the most used
const SIZE_MIN = 27;
const SIZE_MAX = 44;
// The key of the tag for the notes without one (no real tag is made of spaces)
const NO_TAG = ' ';
// The notes a tag's card lists
const CARD_NOTES = 4;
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
    const box = cloud.closest('.tag-all');
    box.classList.toggle('is-empty', !tags.length);
    const grid = document.getElementById('tagGrid');
    if (!tags.length) {
      grid.classList.add('hidden');
      this.tagNotesSection.classList.add('hidden');
      cloud.innerHTML = `<div class="empty-state empty-state-large"><i class="fas fa-tags"></i><p>${i18n.t('tags.empty')}</p></div>`;
      return;
    }
    box.querySelector('.tag-all-count').textContent = i18n.t('tags.tagsCount', {
      count: tags.length,
    });
    const notes = this.tagPageNotes();
    // Each tag in a color given in turn down the list, so tags side by side differ
    const all = tags.map((tag, i) => ({
      ...tag,
      tone: TONES[i % TONES.length],
      notes: notes.filter((note) => this.noteHasTag(note, tag.key)),
    }));
    const loose = notes.filter((note) => !(note.tags || []).some((t) => this.tagKey(t)));
    if (loose.length)
      all.push({
        key: NO_TAG,
        name: i18n.t('tags.none'),
        count: loose.length,
        tone: 'slate',
        notes: loose,
      });
    // The one told below (the list's filter); with none chosen, a card for each
    const chosen =
      (this.tagPageLoose && all.find((t) => t.key === NO_TAG)) ||
      all.find((t) => t.key === this.currentTag);
    grid.classList.toggle('hidden', !!chosen);
    this.tagNotesSection.classList.toggle('hidden', !chosen);
    this.drawTagCloud(all, chosen);
    if (!chosen) {
      grid.replaceChildren(...all.map((tag) => this.tagGridCard(tag)));
      return;
    }
    if (this.tagPageShown !== chosen.key) this.tagPageAlso = null;
    this.tagPageShown = chosen.key;
    this.renderTagNotes(chosen, all);
    this.renderTagSide(chosen, all);
  }

  // Every tag written by hand and gone over with a highlighter in its color, the more used the
  // larger, the most used in the middle. A click chooses the tag; a second one clears the filter
  drawTagCloud(all, chosen) {
    const most = Math.max(...all.filter((t) => t.key !== NO_TAG).map((t) => t.count));
    this.tagsCloud.replaceChildren(
      ...all.map((tag, i) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `tag-card tone-${tag.tone}`;
        card.classList.toggle('active', tag === chosen);
        card.setAttribute('aria-pressed', String(tag === chosen));
        const isNone = tag.key === NO_TAG;
        card.classList.toggle('is-none', isNone);
        // By turns to the right and to the left of the most used; the notes without a tag last
        card.style.order = isNone ? all.length : i % 2 ? (i + 1) / 2 : -i / 2;
        const share = isNone || most < 2 ? 0 : Math.sqrt((tag.count - 1) / (most - 1));
        card.style.fontSize = `${Math.round(SIZE_MIN + (SIZE_MAX - SIZE_MIN) * share)}px`;
        card.innerHTML =
          '<span class="tag-card-name"></span><small class="tag-card-count"></small>';
        card.querySelector('.tag-card-name').textContent = tag.name;
        card.querySelector('.tag-card-count').textContent = tag.count;
        card.title = `${tag.name} · ${i18n.t('tags.notesCount', { count: tag.count })}`;
        card.addEventListener('click', () => this.chooseTag(tag));
        return card;
      })
    );
  }

  // Null for none: every tag again
  chooseTag(tag) {
    // The notes without a tag have no filter of the list
    const loose = tag?.key === NO_TAG;
    const clear = !tag || loose || tag.key === this.currentTag;
    this.tagPageLoose = loose && !this.tagPageLoose;
    if (clear && !this.currentTag) this.renderTagsScreen();
    else this.setTagFilter(clear ? null : tag.name);
  }

  // A tag's card, with its notes edited last; its name and what is under the notes choose it
  tagGridCard(tag) {
    const card = document.createElement('section');
    card.className = `tag-grid-card tone-${tag.tone}`;
    card.innerHTML =
      '<button type="button" class="tag-grid-head"><h3><span></span></h3><span class="tag-hint"></span><i class="fas fa-chevron-right"></i></button>';
    card.querySelector('h3 span').textContent =
      tag.key === NO_TAG ? i18n.t('tags.noneTitle') : `#${tag.name}`;
    card.querySelector('.tag-hint').textContent = i18n.t('tags.notesCount', {
      count: tag.notes.length,
    });
    card.querySelector('button').addEventListener('click', () => this.chooseTag(tag));
    card.append(...tag.notes.slice(0, CARD_NOTES).map((note) => this.tagNoteRow(note)));
    if (tag.notes.length > CARD_NOTES) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'tag-grid-more';
      more.textContent = i18n.t('tags.moreNotes', { count: tag.notes.length - CARD_NOTES });
      more.addEventListener('click', () => this.chooseTag(tag));
      card.appendChild(more);
    }
    return card;
  }

  // A tag as a chip in its color
  tagChip(tag, element = 'span') {
    const chip = document.createElement(element);
    chip.className = `tag-chip tone-${tag.tone}`;
    chip.textContent = `#${tag.name}`;
    return chip;
  }

  // The notes of the chosen tag (only those with a second tag too, when one is chosen beside it)
  renderTagNotes(chosen, all) {
    const locale = this.getLocale();
    const also = this.tagPageAlso && all.find((t) => t.key === this.tagPageAlso);
    const notes = also
      ? chosen.notes.filter((note) => this.noteHasTag(note, also.key))
      : chosen.notes;
    const head = this.tagNotesLabel;
    head.innerHTML =
      '<button type="button" class="btn-icon-sm tag-back"><i class="fas fa-arrow-left"></i></button><h3></h3><span class="tag-hint"></span><button type="button" class="btn-tinted btn-small"><i class="fas fa-plus"></i><span></span></button>';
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
    const back = head.querySelector('.tag-back');
    back.title = i18n.t('tags.back');
    back.setAttribute('aria-label', back.title);
    back.addEventListener('click', () => this.chooseTag(null));
    const add = head.querySelector('.btn-tinted');
    if (isNone) add.remove();
    else {
      add.querySelector('span').textContent = i18n.t('tags.newNote');
      add.addEventListener('click', () => {
        this.askNewNote({
          onCreate: () => {
            this.tags = [chosen.name];
            this.updateTagsDisplay();
          },
        });
      });
    }

    this.tagNotesList.replaceChildren(
      ...notes.map((note) =>
        this.tagNoteRow(
          note,
          all.filter((t) => t !== chosen && t.key !== NO_TAG && this.noteHasTag(note, t.key))
        )
      )
    );
  }

  // A note: its icon, title and beginning, the first two of the tags given and its day; a click
  // opens it
  tagNoteRow(note, tags = []) {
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
    row.querySelector('.tag-note-tags').append(...tags.slice(0, 2).map((t) => this.tagChip(t)));
    row.querySelector('time').textContent = this.tagNoteDay(note);
    row.addEventListener('click', () => this.selectNote(note));
    return row;
  }

  // The day a note was edited last: "Today", "Yesterday" or its date
  tagNoteDay(note) {
    const now = this.dashboardNow();
    const at = new Date(note.updatedAt || note.createdAt);
    const key = this.dayKey(at);
    if (key === this.dayKey(now)) return i18n.t('routines.today');
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (key === this.dayKey(yesterday)) return i18n.t('routines.yesterday');
    return at.toLocaleDateString(this.getLocale(), {
      day: 'numeric',
      month: 'short',
      ...(at.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
    });
  }

  // The beginning of a note on one line, its paragraphs and list items a space apart
  tagNotePreview(note, length = 140) {
    const text = note.isMarkdown
      ? note.content || ''
      : this.getPlainText(
          (note.content || '').replace(
            /<\/(?:p|div|li|h[1-6]|blockquote|td|pre)>|<br[^>]*>/gi,
            '$& '
          )
        );
    return text.replace(/\s+/g, ' ').trim().slice(0, length);
  }

  // Beside the notes: the last twelve months (a dot a note), what the tag is used with, by hand
  // and as chips that narrow the list, and the folders its notes are in
  renderTagSide(chosen, all) {
    const side = document.getElementById('tagSide');
    const locale = this.getLocale();
    const now = this.dashboardNow();
    side.innerHTML =
      '<div class="tag-head"><h3></h3><span class="tag-hint"></span></div><div class="tag-months"></div><p class="hand-line"></p>';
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
      : all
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
            el.style.setProperty('--part', this.toneColor(folder.color))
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
  }
}
