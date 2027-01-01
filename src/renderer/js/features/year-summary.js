// The year in review: the first sentence of the year's notes on one spiral line from January to
// today, every word in a color of its own. At its right the year in a few handwritten words, the
// chosen sentence (a click on it opens its note) and the months; "Read from the start" goes from
// sentence to sentence. The card can be saved as an image, with the sentences hidden or not.

import { i18n } from '../i18n.js';
import { fillHandLine } from './dashboard.js';

const DAY_MS = 24 * 60 * 60 * 1000;
// The colors the words take in turn
const WORD_TONES = ['rose', 'amber', 'green', 'sky', 'violet', 'gold', 'teal', 'blue'];
// The spiral: its inner and outer radius, the room of a line against its letters, the room
// between two sentences (in letters' heights) and the smallest and largest letters
const INNER = 66;
const OUTER = 255;
const LINE = 1.46;
const GAP = 1.05;
const MIN_FONT = 8.5;
const MAX_FONT = 19;
const SENTENCE_LENGTH = 64;
const READ_MS = 2600;

export class YearSummaryFeature {
  // The years with notes, the newest first (this year even without notes yet)
  summaryYears() {
    const years = new Set([this.dashboardNow().getFullYear()]);
    this.notes.forEach((note) => years.add(new Date(note.createdAt).getFullYear()));
    return [...years].sort((a, b) => b - a);
  }

  yearSummary(year) {
    const notes = this.notes.filter((n) => new Date(n.createdAt).getFullYear() === year);
    const months = Array.from({ length: 12 }, (_, month) => ({ month, notes: 0, words: 0 }));
    notes.forEach((n) => {
      const month = months[new Date(n.createdAt).getMonth()];
      month.notes += 1;
      month.words += n.wordCount || 0;
    });
    const topMonth = months.reduce((best, m) => (m.words > best.words ? m : best), months[0]);

    // The moods as the overview counts them: a locked note's only when the setting allows it
    const moods = this.spreadOf('mood', this.findMoodButton, notes);
    const withMood = moods.reduce((sum, m) => sum + m.count, 0);
    const topMood = moods[0] || null;

    // The longest run of writing days within the year
    const days = [...this.writingDays()].filter((key) => key.startsWith(`${year}-`)).sort();
    let streak = { length: 0, from: null, to: null };
    let runStart = null;
    let previous = null;
    days.forEach((key) => {
      const date = new Date(`${key}T12:00:00`);
      if (!previous || Math.round((date - previous) / DAY_MS) !== 1) runStart = date;
      const length = Math.round((date - runStart) / DAY_MS) + 1;
      if (length > streak.length) streak = { length, from: runStart, to: date };
      previous = date;
    });

    const tags = new Map();
    notes.forEach((n) =>
      (n.tags || []).forEach((tag) => {
        const key = this.tagKey(tag);
        const entry = tags.get(key) || { name: tag, count: 0 };
        entry.count += 1;
        tags.set(key, entry);
      })
    );

    return {
      year,
      notes: notes.length,
      words: notes.reduce((sum, n) => sum + (n.wordCount || 0), 0),
      days: days.length,
      months,
      topMonth: topMonth.words ? topMonth : null,
      topMood:
        topMood && withMood
          ? { ...topMood, share: Math.round((topMood.count / withMood) * 100) }
          : null,
      streak,
      tags: [...tags.values()].sort((a, b) => b.count - a.count).slice(0, 3),
    };
  }

  // A note's first sentence, cut at a word when it is long: from its text, or from a heading or
  // its title when it has no text
  firstSentence(note) {
    const clean = (text) => (text || '').replace(/\s+/g, ' ').trim();
    let text;
    if (note.isMarkdown) {
      const lines = (note.content || '').split('\n').filter((line) => line.trim());
      text = clean((lines.find((line) => !/^\s*#/.test(line)) || '').replace(/[*_`>#[\]]/g, ''));
    } else {
      const body = this.parseInertHtml(note.content || '');
      body.querySelectorAll('pre, table, .hand-text').forEach((el) => el.remove());
      body.querySelectorAll('br').forEach((el) => el.replaceWith(' '));
      const blocks = [...body.querySelectorAll('p, div, li, blockquote, label')]
        .filter((el) => !el.querySelector('p, div, li, ul, ol, blockquote, label, h1, h2, h3'))
        .map((el) => clean(el.textContent))
        .filter(Boolean);
      text = blocks[0] || clean(body.textContent);
    }
    text = text || this.displayTitle(note);
    const sentence = text.match(/^.*?[.!?…]+(?=\s|$)/)?.[0] || text;
    if (sentence.length <= SENTENCE_LENGTH) return sentence;
    const cut = sentence.slice(0, SENTENCE_LENGTH);
    return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 20)).replace(/[\s,;:.]+$/, '')}…`;
  }

  // The year's sentences in order: { note, date, text }; a locked note's stays out
  yearSentences(year) {
    return this.notes
      .filter(
        (n) =>
          new Date(n.createdAt).getFullYear() === year &&
          !this.isNoteLockedForView(n) &&
          !this.isNoteHiddenByFolderLock(n)
      )
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
      .map((note) => ({ note, date: new Date(note.createdAt), text: this.firstSentence(note) }));
  }

  // Lays the sentences on a spiral, the letters as large as lets them fill it. When they would
  // be too small to read, the shortest notes' sentences are left out. Draws them into `group` and
  // returns the ones drawn, each with its angle.
  drawYearSpiral(group, sentences) {
    const pen = document.createElement('canvas').getContext('2d');
    const family = getComputedStyle(document.body).fontFamily;
    const wide = (text, weight) => {
      pen.font = `${weight} 100px ${family}`;
      return pen.measureText(text).width / 100;
    };
    const locale = this.getLocale();
    const space = wide(' ', 500);
    const months = Array.from({ length: 12 }, (_, m) => {
      const name = new Date(2024, m, 1).toLocaleDateString(locale, { month: 'long' });
      return { name, wide: wide(name, 700) + 0.55 };
    });
    const parts = sentences.map((s) => {
      const words = s.text.split(' ').map((text) => ({ text, wide: wide(text, 500) }));
      const length = words.reduce((sum, w) => sum + w.wide, 0) + space * (words.length - 1);
      return { ...s, words, wide: length };
    });
    // How long the line is with letters of a size, and how long all the sentences are
    const room = (font) => (Math.PI * (OUTER ** 2 - INNER ** 2)) / (font * LINE);
    const needed = (list) =>
      list.reduce((sum, p) => sum + p.wide + GAP, 0) + months.reduce((sum, m) => sum + m.wide, 0);
    let shown = parts;
    const most = room(MIN_FONT) / MIN_FONT;
    if (needed(parts) > most) {
      const kept = new Set();
      let sum = needed([]);
      [...parts]
        .sort((a, b) => (b.note.wordCount || 0) - (a.note.wordCount || 0))
        .forEach((p) => {
          if (sum + p.wide + GAP > most) return;
          sum += p.wide + GAP;
          kept.add(p);
        });
      shown = parts.filter((p) => kept.has(p));
    }
    const total = shown.reduce((sum, p, i) => {
      const first = !i || shown[i - 1].date.getMonth() !== p.date.getMonth();
      p.month = first ? months[p.date.getMonth()] : null;
      return sum + p.wide + GAP + (p.month?.wide || 0);
    }, 0);
    const font = Math.min(
      MAX_FONT,
      Math.sqrt((Math.PI * (OUTER ** 2 - INNER ** 2)) / (LINE * total))
    );

    // The spiral: its radius grows by one line each turn; lengths along it are looked up
    const grow = (font * LINE) / (2 * Math.PI);
    const step = 0.01;
    const lengths = [0];
    while (lengths[lengths.length - 1] < (total + 3) * font) {
      const r = INNER + grow * step * lengths.length;
      lengths.push(lengths[lengths.length - 1] + Math.hypot(r, grow) * step);
    }
    const angleAt = (length) => {
      let low = 0;
      let high = lengths.length - 1;
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (lengths[middle] <= length) low = middle;
        else high = middle;
      }
      return (low + (length - lengths[low]) / (lengths[high] - lengths[low])) * step;
    };
    const pointAt = (angle, lift) => {
      const r = INNER + grow * angle + lift;
      return [r * Math.sin(angle), -r * Math.cos(angle)];
    };
    const path = (from, to, lift = 0) => {
      const a = angleAt(from);
      const b = angleAt(to);
      const pieces = Math.max(2, Math.ceil((b - a) / 0.05));
      let d = '';
      for (let i = 0; i <= pieces; i++) {
        const [x, y] = pointAt(a + ((b - a) * i) / pieces, lift);
        d += `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`;
      }
      return d;
    };

    const NS = 'http://www.w3.org/2000/svg';
    const make = (name, attrs, parent) => {
      const el = document.createElementNS(NS, name);
      Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
      parent.appendChild(el);
      return el;
    };
    const lift = font * 0.36;
    let at = 0;
    let tone = 0;
    group.replaceChildren();
    shown.forEach((p, i) => {
      const from = at + (p.month?.wide || 0) * font;
      const to = from + p.wide * font;
      const g = make('g', { class: 'year-sentence', 'data-index': i }, group);
      make(
        'path',
        { class: 'year-mark', 'stroke-width': (font * 1.3).toFixed(1), d: path(from, to, lift) },
        g
      );
      const write = (id, start, end, className) => {
        make('path', { id, fill: 'none', d: path(start, end + 20) }, g);
        const text = make('text', { 'font-size': font.toFixed(2), class: className }, g);
        return make('textPath', { href: `#${id}` }, text);
      };
      if (p.month) write(`yearMonth${i}`, at, from, 'year-month').textContent = p.month.name;
      const line = write(`yearLine${i}`, from, to, 'year-words');
      // Every word in the next color; the same words as strokes, for the image without sentences
      let x = from;
      p.words.forEach((word, k) => {
        const className = `tone-${WORD_TONES[tone++ % WORD_TONES.length]}`;
        const span = make('tspan', { class: className }, line);
        span.textContent = k < p.words.length - 1 ? `${word.text} ` : word.text;
        const end = x + word.wide * font;
        make(
          'path',
          {
            class: `year-stroke ${className}`,
            'stroke-width': (font * 0.36).toFixed(1),
            d: path(x + 2, Math.max(x + 3, end - 2), lift),
          },
          g
        );
        x = end + space * font;
      });
      p.angle = (angleAt(from) + angleAt(to)) / 2;
      at = to + GAP * font;
    });
    // Where the year stands: a dot at the end of the line
    const [x, y] = pointAt(angleAt(at + 2), lift);
    const end = make('g', { class: 'year-end', transform: `translate(${x} ${y})` }, group);
    make('circle', { r: 8 }, end);
    make('circle', { r: 4 }, end);
    // A short year leaves the spiral small: the picture closes in on it
    const reach = Math.min(270, INNER + grow * angleAt(at) + font + 14);
    group.ownerSVGElement.setAttribute(
      'viewBox',
      [-reach, -reach, reach * 2, reach * 2].map((n) => n.toFixed(1)).join(' ')
    );
    return shown;
  }

  showYearSummary(year = this.summaryYear || this.dashboardNow().getFullYear()) {
    this.summaryYear = year;
    this.showScreen('summary');
    this.renderYearSummary();
  }

  renderYearSummary() {
    const s = this.yearSummary(this.summaryYear);
    const locale = this.getLocale();
    const number = (n) => n.toLocaleString(locale);
    const monthName = (month, style = 'long') =>
      new Date(2024, month, 1).toLocaleDateString(locale, { month: style });
    const years = this.summaryYears();
    this.summaryTitle.textContent = i18n.t('summary.title', { year: s.year });
    this.summaryPrevBtn.disabled = s.year <= years[years.length - 1];
    this.summaryNextBtn.disabled = s.year >= years[0];

    const card = this.summaryCard;
    this.stopYearReading();
    card.innerHTML = '';
    card.classList.remove('is-private');
    const empty = !s.notes;
    this.summarySaveBtn.disabled = empty;
    this.summaryControls.classList.toggle('hidden', empty);
    card.classList.toggle('is-empty', empty);
    if (empty) {
      card.appendChild(
        this.emptyPage(
          'fa-star',
          i18n.t('summary.empty', { year: s.year }),
          i18n.t('summary.emptyHint'),
          [this.newNoteAction()]
        )
      );
      return;
    }
    card.innerHTML =
      '<svg class="year-disc" role="img"><g class="year-spiral"></g><circle class="year-core" r="54"/><text class="year-number" y="9"></text><text class="year-brand" y="27">Capnote</text></svg><div class="year-side"><p class="year-story"></p><button type="button" class="year-quote"><q></q><small><b></b><span></span></small></button><div class="year-months-box"><div class="year-months-head"><b></b><span></span></div><div class="year-months"></div></div></div>';
    card.querySelector('.year-disc').setAttribute('aria-label', i18n.t('summary.subtitle'));
    card.querySelector('.year-number').textContent = s.year;
    card.querySelector('.year-months-head b').textContent = i18n.t('summary.months');
    this.fillYearStory(card.querySelector('.year-story'), s, number, monthName);

    // The months: a column each by the words written; a click goes to its first sentence
    const columns = card.querySelector('.year-months');
    const max = Math.max(...s.months.map((m) => m.words), 1);
    s.months.forEach((m) => {
      const column = document.createElement('button');
      column.type = 'button';
      column.innerHTML = '<i></i><span></span>';
      column.querySelector('i').style.height = `${Math.max(2, Math.round((m.words / max) * 54))}px`;
      column.querySelector('span').textContent = monthName(m.month, 'short');
      column.title = `${monthName(m.month)} · ${i18n.t('history.words', { count: number(m.words) })}`;
      column.addEventListener('click', () => {
        const index = this.yearShown.findIndex((p) => p.date.getMonth() === m.month);
        if (index < 0) return;
        this.stopYearReading();
        this.chooseYearSentence(index);
      });
      const only = (on) =>
        card.querySelectorAll('.year-sentence').forEach((g) => {
          const dim = on && this.yearShown[g.dataset.index].date.getMonth() !== m.month;
          g.classList.toggle('is-dim', dim);
        });
      column.addEventListener('mouseenter', () => only(m.notes > 0));
      column.addEventListener('mouseleave', () => only(false));
      columns.appendChild(column);
    });
    this.yearMonthWords = s.months.map(
      (m) => `${monthName(m.month)}: ${i18n.t('history.words', { count: number(m.words) })}`
    );

    const spiral = card.querySelector('.year-spiral');
    this.yearShown = this.drawYearSpiral(spiral, this.yearSentences(s.year));
    this.yearTurn = 0;
    const none = !this.yearShown.length;
    card.querySelector('.year-quote').classList.toggle('hidden', none);
    this.summaryControls.classList.toggle('hidden', none);
    spiral.addEventListener('click', (e) => {
      const g = e.target.closest('.year-sentence');
      if (!g) return;
      this.stopYearReading();
      this.chooseYearSentence(Number(g.dataset.index));
    });
    card.querySelector('.year-quote').addEventListener('click', () => {
      const chosen = this.yearShown[this.yearChosen];
      if (chosen && this.notes.includes(chosen.note)) this.selectNote(chosen.note);
    });
    this.summaryPrivateToggle.checked = !!this.yearPrivate;
    card.classList.toggle('is-private', !!this.yearPrivate);
    if (!none) this.chooseYearSentence(this.yearShown.length - 1);
  }

  // The year in handwriting; what there is nothing of is left out
  fillYearStory(line, s, number, monthName) {
    const now = s.year === this.dashboardNow().getFullYear();
    const figures = {
      notes: number(s.notes),
      words: number(s.words),
      month: s.topMonth ? monthName(s.topMonth.month) : '',
      streak: i18n.t('summary.storyDays', { count: s.streak.length }),
      mood: s.topMood ? s.topMood.button.title.toLocaleLowerCase(this.getLocale()) : '',
      tag: s.tags.length ? `#${s.tags[0].name}` : '',
    };
    const streak = s.streak.length > 1;
    const keys = [now ? 'story' : 'storyPast'];
    if (s.topMonth) keys.push(streak ? 'storyMonthStreak' : 'storyMonth');
    else if (streak) keys.push('storyStreak');
    if (figures.mood) keys.push(figures.tag ? 'storyMoodTag' : 'storyMood');
    else if (figures.tag) keys.push('storyTag');
    const text = keys.map((key) => i18n.t(`summary.${key}`)).join(' ');
    fillHandLine(line, text.replace('{year}', s.year), figures);
  }

  // A sentence on the spiral: it turns to the top, marked, and stands large at the right
  chooseYearSentence(index) {
    const count = this.yearShown.length;
    const i = (index + count) % count;
    const { note, date, text, angle } = this.yearShown[i];
    this.yearChosen = i;
    const card = this.summaryCard;
    // The short way round
    const turn = (((-angle * 180) / Math.PI - this.yearTurn) % 360) + 540;
    this.yearTurn += (turn % 360) - 180;
    card.querySelector('.year-spiral').style.transform = `rotate(${this.yearTurn}deg)`;
    card
      .querySelectorAll('.year-sentence')
      .forEach((g, k) => g.classList.toggle('is-chosen', k === i));
    const quote = card.querySelector('.year-quote');
    quote.title = i18n.t('summary.openNote');
    const words = document.createElement('span');
    words.textContent = text;
    quote.querySelector('q').replaceChildren(words);
    const title = quote.querySelector('b');
    title.textContent = this.displayTitle(note);
    title.style.color = this.noteTone(note) || '';
    quote.querySelector('small span').textContent = date.toLocaleDateString(this.getLocale(), {
      day: 'numeric',
      month: 'long',
    });
    card
      .querySelectorAll('.year-months button')
      .forEach((b, m) => b.classList.toggle('is-on', m === date.getMonth()));
    card.querySelector('.year-months-head span').textContent = this.yearMonthWords[date.getMonth()];
    this.summaryCount.textContent = i18n.t('summary.count', { index: i + 1, count });
  }

  toggleYearReading() {
    if (this.yearReading) {
      this.stopYearReading();
      return;
    }
    this.chooseYearSentence(0);
    this.yearReading = setInterval(() => {
      const last = this.yearChosen >= this.yearShown.length - 1;
      if (last || this.currentScreen !== 'summary') this.stopYearReading();
      else this.chooseYearSentence(this.yearChosen + 1);
    }, READ_MS);
    this.markYearReading();
  }

  stopYearReading() {
    clearInterval(this.yearReading);
    this.yearReading = null;
    this.markYearReading();
  }

  markYearReading() {
    const on = !!this.yearReading;
    this.summaryReadBtn.querySelector('i').className = `fas ${on ? 'fa-pause' : 'fa-play'}`;
    this.summaryReadBtn.querySelector('span').textContent = i18n.t(
      on ? 'summary.pause' : 'summary.read'
    );
  }

  // The card as a PNG, captured as it is shown: for the moment, the page header steps aside and
  // the messages close, so the whole card is in view and nothing covers it
  async saveYearSummaryImage() {
    const card = this.summaryCard;
    this.hideNotification();
    this.stopYearReading();
    this.summaryScreen.classList.add('is-capturing');
    card.scrollIntoView({ block: 'start' });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const rect = card.getBoundingClientRect();
    let result;
    try {
      const data = await window.electronAPI.captureArea({
        x: Math.floor(rect.left),
        y: Math.floor(rect.top),
        width: Math.ceil(rect.width),
        height: Math.ceil(Math.min(rect.height, window.innerHeight - rect.top)),
      });
      this.summaryScreen.classList.remove('is-capturing');
      result = data
        ? await window.electronAPI.savePng({ data, fileName: `capnote-${this.summaryYear}.png` })
        : { ok: false };
    } catch (err) {
      console.error('Saving the summary failed:', err);
      result = { ok: false };
    }
    this.summaryScreen.classList.remove('is-capturing');
    this.reportSave(result, 'summary.saved');
  }

  setupYearSummary() {
    this.summaryOpenBtn?.addEventListener('click', () => this.showYearSummary());
    this.summaryPrevBtn?.addEventListener('click', () =>
      this.showYearSummary(this.summaryYear - 1)
    );
    this.summaryNextBtn?.addEventListener('click', () =>
      this.showYearSummary(this.summaryYear + 1)
    );
    this.summarySaveBtn?.addEventListener('click', () => this.saveYearSummaryImage());
    this.summaryBackBtn?.addEventListener('click', () => this.showWelcome());
    const go = (by) => {
      this.stopYearReading();
      this.chooseYearSentence(this.yearChosen + by);
    };
    this.summarySentencePrev?.addEventListener('click', () => go(-1));
    this.summarySentenceNext?.addEventListener('click', () => go(1));
    this.summaryReadBtn?.addEventListener('click', () => this.toggleYearReading());
    this.summaryPrivateToggle?.addEventListener('change', () => {
      this.yearPrivate = this.summaryPrivateToggle.checked;
      this.summaryCard.classList.toggle('is-private', this.yearPrivate);
    });
  }
}
