// Find and replace in the open note. Ctrl+F finds in the note (in the viewer or the editor), Ctrl+H
// also replaces (a note being read opens for editing). The search takes the free space over the
// note's title, so opening it moves nothing: the words are written on a pen line in the note's
// color, and the line is the note from its start to its end, every match a stroke of the
// highlighter on it (a click goes to the nearest). The replacement is a second row under it.
//
// The matches in the text are strokes of the highlighter too, drawn over it on a layer of their own
// (the note's HTML never changes for it); the current one is darker, with a pen line under it, and is
// scrolled into view. In a plain text note (a file note, Markdown) the current match is the text
// area's selection. Enter / Shift+Enter (and F3 / Shift+F3) go to the next / previous match, Escape
// closes. A replacement is one undo step. The search follows the note: another note, or the same
// note in the editor, is searched again.

import { i18n } from '../i18n.js';

const MAX_MATCHES = 5000;
const RESEARCH_DELAY_MS = 120;
// Text in two of these is on two lines: a match never runs from one into the other
const LINES = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, td, th, div, pre, label';

const icon = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" /></svg>`;

// ============ The highlighter's strokes ============
// A small unevenness, always the same for the same word
const wobble = (seed, i) => {
  const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
};
const at1 = (n) => n.toFixed(1);

// One stroke behind a word
function strokePath({ x, y, w, h }) {
  x -= 3;
  w += 6;
  y -= 1;
  h += 2;
  const seed = Math.round(w);
  const steps = Math.max(2, Math.round(w / 45));
  const along = (i) => at1(x + 1.5 + ((w - 3) * i) / steps);
  let d = `M${at1(x + 1.5)} ${at1(y + 2.5)}`;
  for (let i = 1; i <= steps; i++) d += `L${along(i)} ${at1(y + 1.4 + wobble(seed, i))}`;
  d += `Q${at1(x + w + 1)} ${at1(y + h * 0.4)} ${at1(x + w - 2.5)} ${at1(y + h - 1.4 + wobble(seed, steps + 40))}`;
  for (let i = steps - 1; i >= 0; i--)
    d += `L${along(i)} ${at1(y + h - 1.4 + wobble(seed, i + 40))}`;
  return `${d}Q${at1(x - 1)} ${at1(y + h * 0.6)} ${at1(x + 1.5)} ${at1(y + 2.5)}Z`;
}

// The pen line under a word
const penPath = ({ x, y, w, h }) =>
  `<path class="find-mark-pen" pathLength="1" d="M${at1(x - 1)} ${at1(y + h + 2.2)}C${at1(x + w * 0.3)} ${at1(y + h + 0.6)} ${at1(x + w * 0.65)} ${at1(y + h + 2.8)} ${at1(x + w + 1)} ${at1(y + h + 1.4)}" />`;

// Every character in lower case, one for one, so positions in the folded text are positions in the
// text (a Turkish dotted capital I lowers to two characters without its locale). The four Turkish
// i's (i, ı, I, İ) are one letter: "istanbul" finds ISTANBUL and İstanbul alike.
function foldText(text, lang) {
  let out = '';
  for (const ch of text) {
    let low = ch.toLocaleLowerCase(lang);
    if (low.length !== ch.length) low = ch.toLowerCase();
    if (low.length !== ch.length) low = ch;
    out += low === 'ı' ? 'i' : low;
  }
  return out;
}

// The nearest element around a node that scrolls
function scrollParentOf(el) {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

export class FindReplaceFeature {
  setupFindReplace() {
    const bar = document.createElement('div');
    bar.className = 'find-bar hidden';
    bar.setAttribute('role', 'search');
    bar.innerHTML = `
      <div class="find-row">
        <button type="button" class="find-btn find-toggle" data-find="toggle">
          ${icon('M9 6l6 6-6 6')}
        </button>
        <input type="text" class="find-input" data-find="query" spellcheck="false" autocomplete="off" />
        <span class="find-count" aria-live="polite"></span>
        <button type="button" class="find-btn find-case" data-find="case" aria-pressed="false">Aa</button>
        <button type="button" class="find-btn" data-find="prev">${icon('M6 15l6-6 6 6')}</button>
        <button type="button" class="find-btn" data-find="next">${icon('M6 9l6 6 6-6')}</button>
        <button type="button" class="find-btn" data-find="close">${icon('M6 6l12 12M18 6L6 18')}</button>
        <svg class="find-line" aria-hidden="true"></svg>
      </div>
      <div class="find-row find-replace-row hidden">
        <input type="text" class="find-input" data-find="replacement" spellcheck="false" autocomplete="off" />
        <button type="button" class="find-text-btn" data-find="replace"></button>
        <button type="button" class="find-text-btn" data-find="replaceAll"></button>
        <span class="find-under" aria-hidden="true"></span>
      </div>`;
    document.body.appendChild(bar);
    const part = (name) => bar.querySelector(`[data-find="${name}"]`);
    this.find = {
      bar,
      query: part('query'),
      replacement: part('replacement'),
      replaceRow: bar.querySelector('.find-replace-row'),
      toggle: part('toggle'),
      caseBtn: part('case'),
      count: bar.querySelector('.find-count'),
      line: bar.querySelector('.find-line'),
      marks: null,
      matchCase: false,
      // { start, end } in the text, with a range in a rich text
      matches: [],
      index: -1,
      length: 1,
      // After Replace all: how many, the way back and where the new words are
      replaced: null,
      // After the last single replacement: nothing is left to find
      finished: false,
      target: null,
      timer: null,
    };
    this.translateFindBar();

    bar.addEventListener('mousedown', (e) => {
      // The buttons and the line keep the caret where it is (in the search field)
      if (e.target.closest('button, .find-line')) e.preventDefault();
    });
    bar.addEventListener('click', (e) => {
      const action = e.target.closest('button')?.dataset.find;
      if (e.target.closest('.find-line')) this.findNearLine(e.clientX);
      else if (action === 'toggle') {
        const shown = !this.isFindReplaceShown();
        this.setFindReplace(shown);
        this.find[shown ? 'replacement' : 'query'].focus();
      } else if (action === 'case') this.setFindCase(!this.find.matchCase);
      else if (action === 'undo') this.undoReplaceAll();
      else if (action === 'prev') this.findStep(-1);
      else if (action === 'next') this.findStep(1);
      else if (action === 'close') this.closeFind();
      else if (action === 'replace') this.replaceCurrentMatch();
      else if (action === 'replaceAll') this.replaceAllMatches();
    });
    this.find.query.addEventListener('input', () => this.runFind({ keepNear: true }));
    this.find.query.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.findStep(e.shiftKey ? -1 : 1);
      }
    });
    this.find.replacement.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if ((e.ctrlKey || e.metaKey) && e.altKey) this.replaceAllMatches();
      else this.replaceCurrentMatch();
    });
    bar.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.closeFind();
      }
    });
    // F3 / Shift+F3 anywhere while the bar is open
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'F3' || !this.isFindOpen()) return;
      e.preventDefault();
      this.findStep(e.shiftKey ? -1 : 1);
    });
    // The note being edited changes: its matches are found again
    this.richEditor?.addEventListener('input', () => this.scheduleFind());
    this.markdownEditor?.addEventListener('input', () => this.scheduleFind());
    // The text or the bar takes another width: the strokes follow
    this.find.sizes = new ResizeObserver(() => this.drawFind());
    document.fonts?.ready.then(() => this.drawFind());
  }

  translateFindBar() {
    const f = this.find;
    if (!f) return;
    f.query.placeholder = i18n.t('find.placeholder');
    f.replacement.placeholder = i18n.t('find.replacePlaceholder');
    const titles = {
      case: 'find.matchCase',
      prev: 'find.previous',
      next: 'find.next',
      close: 'find.close',
    };
    Object.entries(titles).forEach(([name, key]) => {
      const btn = f.bar.querySelector(`[data-find="${name}"]`);
      btn.title = i18n.t(key);
      btn.setAttribute('aria-label', i18n.t(key));
    });
    f.query.setAttribute('aria-label', f.query.placeholder);
    f.replacement.setAttribute('aria-label', f.replacement.placeholder);
    this.nameFindToggle();
    f.bar.querySelector('[data-find="replace"]').textContent = i18n.t('find.replace');
    f.bar.querySelector('[data-find="replaceAll"]').textContent = i18n.t('find.replaceAll');
    if (this.isFindOpen()) this.showFindCount();
  }

  isFindOpen() {
    return !!this.find && !this.find.bar.classList.contains('hidden');
  }

  isFindReplaceShown() {
    return !!this.find && !this.find.replaceRow.classList.contains('hidden');
  }

  setFindReplace(shown) {
    const f = this.find;
    f.replaceRow.classList.toggle('hidden', !shown);
    f.bar.classList.toggle('is-replacing', shown);
    f.host?.classList.toggle('is-find-replacing', shown);
    this.nameFindToggle();
  }

  // The arrow says what it does now
  nameFindToggle() {
    const { toggle } = this.find;
    const shown = this.isFindReplaceShown();
    toggle.title = i18n.t(shown ? 'find.hideReplace' : 'find.toggleReplace');
    toggle.setAttribute('aria-label', toggle.title);
    toggle.setAttribute('aria-expanded', String(shown));
  }

  setFindCase(on) {
    const f = this.find;
    f.matchCase = on;
    f.caseBtn.classList.toggle('active', on);
    f.caseBtn.setAttribute('aria-pressed', String(on));
    this.runFind({ keepNear: true });
  }

  // Where to search: the editor's text (rich or plain) while editing, the note's text while reading
  findTarget() {
    if (this.isEditorOpen?.()) {
      if (this.isMarkdownEditing?.() && !this.markdownEditor.classList.contains('hidden')) {
        return { kind: 'plain', el: this.markdownEditor, readOnly: false };
      }
      if (this.richEditor && !this.richEditor.classList.contains('hidden')) {
        return { kind: 'rich', el: this.richEditor, readOnly: false };
      }
      return null;
    }
    if (this.isViewerOpen?.() && this.currentNote && this.viewerText) {
      return { kind: 'rich', el: this.viewerText, readOnly: true };
    }
    return null;
  }

  // Ctrl+F (find) and Ctrl+H (find and replace) in the open note
  openFind({ replace = false } = {}) {
    const target = this.findTarget();
    if (!target) return false;
    const f = this.find;
    f.target = target;
    // The selected text (one short line) is what to find
    const picked =
      target.kind === 'plain'
        ? target.el.value.slice(target.el.selectionStart, target.el.selectionEnd)
        : String(window.getSelection() || '');
    if (picked && !picked.includes('\n') && picked.length <= 200) f.query.value = picked;
    f.bar.classList.remove('hidden');
    this.placeFindBar();
    this.setFindReplace(replace);
    f.query.focus();
    f.query.select();
    this.runFind();
    return true;
  }

  // A note being read opens for editing, to replace in it (not a locked one)
  editForReplace() {
    if (!this.currentNote || this.isNoteLockedForView?.(this.currentNote)) return false;
    if (!this.isEditorOpen?.()) this.editCurrentNote();
    this.find.target = this.findTarget();
    return !!this.find.target && !this.find.target.readOnly;
  }

  closeFind() {
    const f = this.find;
    if (!f || !this.isFindOpen()) return;
    const match = f.matches[f.index];
    const inBar = f.bar.contains(document.activeElement);
    f.bar.classList.add('hidden');
    f.host?.classList.remove('is-finding', 'is-find-replacing');
    f.host = null;
    f.sizes.disconnect();
    clearTimeout(f.timer);
    this.clearFindMarks();
    f.matches = [];
    f.index = -1;
    f.replaced = null;
    f.finished = false;
    // Back to writing, on the current match
    if (f.target && !f.target.readOnly && inBar) {
      f.target.el.focus({ preventScroll: true });
      if (match?.range) {
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(match.range);
      }
    }
    f.target = null;
  }

  // The note on screen changed (another note, the editor, the viewer, another screen): the open
  // bar searches it again, or closes when there is no note
  refreshFind() {
    if (!this.isFindOpen()) return;
    requestAnimationFrame(() => {
      const target = this.findTarget();
      if (!target) {
        this.closeFind();
        return;
      }
      // The editor was just opened to replace: its matches are already found
      if (this.find.skipRefresh) {
        this.find.skipRefresh = false;
        this.find.target = target;
        this.placeFindBar();
        return;
      }
      this.find.target = target;
      this.placeFindBar();
      this.runFind();
    });
  }

  scheduleFind() {
    if (!this.isFindOpen()) return;
    clearTimeout(this.find.timer);
    // Until then the strokes stay on their words
    this.drawFind();
    this.find.timer = setTimeout(
      () => this.runFind({ keepNear: true, scroll: false }),
      RESEARCH_DELAY_MS
    );
  }

  // The search in the header of the note on screen, over its title, in the note's color
  placeFindBar() {
    const f = this.find;
    if (!this.isFindOpen() || !f.target) return;
    const host = f.target.el.closest('.note-editor, .note-viewer');
    const header = host.querySelector('.page-header');
    if (f.host !== host) {
      f.host?.classList.remove('is-finding', 'is-find-replacing');
      f.host = host;
    }
    if (f.bar.parentElement !== header) {
      // Moved to another page, the field being written in keeps the keyboard
      const active = f.bar.contains(document.activeElement) ? document.activeElement : null;
      header.append(f.bar);
      active?.focus({ preventScroll: true });
    }
    host.classList.add('is-finding');
    host.classList.toggle('is-find-replacing', this.isFindReplaceShown());
    host.style.setProperty('--find-tone', this.noteTone(this.currentNote) || 'var(--accent-color)');
    f.sizes.disconnect();
    f.sizes.observe(f.target.el);
    f.sizes.observe(f.bar);
  }

  // The text pieces of a rich text, with where each starts in the whole text; a line break stands
  // between two lines
  findTextNodes(root) {
    const nodes = [];
    let text = '';
    let line = null;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: (node) => {
        if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
        if (node.matches('button, [aria-hidden="true"]')) return NodeFilter.FILTER_REJECT;
        return node.nodeName === 'BR' ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeName === 'BR') {
        text += '\n';
        continue;
      }
      const own = node.parentElement.closest(LINES);
      if (line && own !== line) text += '\n';
      line = own;
      nodes.push({ node, start: text.length });
      text += node.data;
    }
    return { nodes, text };
  }

  // Where every match of the search is, from the start of the text
  findOffsets(text, query, matchCase = this.find.matchCase) {
    const lang = i18n.getLanguage?.() === 'en' ? 'en' : 'tr';
    const hay = matchCase ? text : foldText(text, lang);
    const needle = matchCase ? query : foldText(query, lang);
    const found = [];
    for (let at = hay.indexOf(needle); at !== -1 && found.length < MAX_MATCHES;) {
      found.push([at, at + needle.length]);
      at = hay.indexOf(needle, at + needle.length);
    }
    return found;
  }

  // The matches of these places in the open note: in a rich text each with its range
  findMatches(places, nodes) {
    if (!nodes) return places.map(([start, end]) => ({ start, end }));
    const at = (offset, isEnd) => {
      // The text piece that holds this position (an end at a piece's end stays in it)
      let lo = 0;
      let hi = nodes.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        const { start } = nodes[mid];
        if (start < offset || (!isEnd && start === offset)) lo = mid;
        else hi = mid - 1;
      }
      const { node, start } = nodes[lo];
      return [node, Math.min(offset - start, node.length)];
    };
    return places.map(([start, end]) => {
      const range = document.createRange();
      range.setStart(...at(start, false));
      range.setEnd(...at(end, true));
      return { start, end, range };
    });
  }

  // from: the current match is the first one at or after this place in the text (keepNear: where
  // the current one is); spots: the places of the words Replace all wrote, underlined
  runFind({ keepNear = false, scroll = true, from = 0, replaced = null, finished = false } = {}) {
    const f = this.find;
    if (!f?.target) return;
    clearTimeout(f.timer);
    const query = f.query.value;
    if (keepNear) from = f.matches[f.index]?.start ?? 0;
    const { nodes, text } =
      f.target.kind === 'plain' ? { text: f.target.el.value } : this.findTextNodes(f.target.el);
    f.length = Math.max(1, text.length);
    f.matches = query ? this.findMatches(this.findOffsets(text, query), nodes) : [];
    f.index = f.matches.length
      ? Math.max(
          0,
          f.matches.findIndex((m) => m.start >= from)
        )
      : -1;
    // Nothing with these very letters: how many there are with others
    f.otherCase =
      query && f.matchCase && !f.matches.length ? this.findOffsets(text, query, false).length : 0;
    f.replaced = replaced && { ...replaced, marks: this.findMatches(replaced.spots, nodes) };
    f.finished = finished && !f.matches.length;
    this.showFindMatches(scroll);
  }

  findStep(step) {
    const f = this.find;
    if (!f.matches.length) return;
    // After Replace all the first step shows the match it stands on
    if (f.replaced) step = 0;
    f.replaced = null;
    f.index = (f.index + step + f.matches.length) % f.matches.length;
    this.showFindMatches(true);
  }

  // A click on the line goes to the match nearest to it
  findNearLine(x) {
    const f = this.find;
    if (!f.matches.length) return;
    const box = f.line.getBoundingClientRect();
    const far = (m) => Math.abs(this.findLinePlace(m, box.width) - (x - box.left));
    f.replaced = null;
    f.index = f.matches.reduce((best, m, i) => (far(m) < far(f.matches[best]) ? i : best), 0);
    this.showFindMatches(true);
  }

  clearFindMarks() {
    this.find?.marks?.remove();
    if (globalThis.CSS?.highlights) {
      CSS.highlights.delete('find-match');
      CSS.highlights.delete('find-current');
    }
  }

  showFindCount() {
    const f = this.find;
    const total = f.matches.length;
    const button = (action, label) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.find = action;
      btn.textContent = label;
      return btn;
    };
    const none = !!f.query.value && !total && !f.replaced && !f.finished && !f.otherCase;
    f.count.classList.toggle('is-none', none);
    if (f.replaced) {
      f.count.replaceChildren(
        i18n.t('find.replaced', { count: f.replaced.count }),
        button('undo', i18n.t('find.undo'))
      );
    } else if (!f.query.value) f.count.replaceChildren();
    else if (total) f.count.textContent = i18n.t('find.count', { current: f.index + 1, total });
    else if (f.finished) f.count.textContent = i18n.t('find.finished');
    else if (f.otherCase)
      f.count.replaceChildren(button('case', i18n.t('find.otherCase', { count: f.otherCase })));
    else f.count.textContent = i18n.t('find.noResults');
    f.bar
      .querySelectorAll('[data-find="prev"], [data-find="next"]')
      .forEach((btn) => (btn.disabled = !total));
    // A note being read can be replaced in (it opens for editing then), unless it is locked
    const replaceable = !!total && !!f.target && !this.isNoteLockedForView?.(this.currentNote);
    f.bar.querySelectorAll('.find-text-btn').forEach((btn) => (btn.disabled = !replaceable));
  }

  showFindMatches(scroll) {
    const f = this.find;
    this.showFindCount();
    const current = f.replaced ? null : f.matches[f.index];
    if (f.target.kind === 'plain' && current) {
      const ta = f.target.el;
      ta.setSelectionRange(current.start, current.end);
      if (scroll) {
        const line = ta.value.slice(0, current.start).split('\n').length - 1;
        const lineHeight = parseFloat(getComputedStyle(ta).lineHeight) || 20;
        const host = scrollParentOf(ta) || ta;
        host.scrollTop = Math.max(0, line * lineHeight - host.clientHeight / 3);
      }
    }
    if (current?.range && scroll) this.scrollMatchIntoView(current.range);
    this.drawFind(true);
  }

  // The strokes in the text and on the line
  // fresh: the pen line under the current match is drawn as it is come to
  drawFind(fresh = false) {
    if (!this.isFindOpen() || !this.find.target) return;
    this.drawFindMarks();
    this.find.marks?.classList.toggle('is-fresh', fresh);
    this.drawFindLine();
  }

  drawFindMarks() {
    const f = this.find;
    const current = f.replaced ? null : f.matches[f.index];
    const done = f.replaced?.marks || [];
    if (f.target.kind === 'plain' || !(f.matches.length || done.length)) {
      this.clearFindMarks();
      return;
    }
    const others = f.matches.filter((m) => m !== current);
    // On the page that scrolls, so the strokes move with the text
    const page = f.target.el.parentElement;
    f.marks ||= document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    f.marks.setAttribute('class', 'find-marks');
    f.marks.setAttribute('aria-hidden', 'true');
    if (f.marks.parentElement !== page) page.append(f.marks);
    const origin = page.getBoundingClientRect();
    const boxes = (match) =>
      [...match.range.getClientRects()]
        .filter((r) => r.width >= 1)
        .map((r) => ({
          x: r.left - origin.left + page.scrollLeft,
          y: r.top - origin.top + page.scrollTop,
          w: r.width,
          h: r.height,
        }));
    const strokes = (matches) => matches.flatMap(boxes).map(strokePath).join('');
    const now = current ? [current] : [];
    f.marks.innerHTML =
      `<path class="find-mark" d="${strokes(others)}" />` +
      `<path class="find-mark is-current" d="${strokes(now)}" />` +
      [...now, ...done].flatMap(boxes).map(penPath).join('');
    if (globalThis.CSS?.highlights && typeof Highlight === 'function') {
      CSS.highlights.set('find-match', new Highlight(...others.map((m) => m.range)));
      CSS.highlights.set('find-current', new Highlight(...now.map((m) => m.range)));
    }
  }

  // Where on the line a match is: the line is the note's text from its start to its end
  findLinePlace(match, width) {
    return 4 + (match.start / this.find.length) * (width - 8);
  }

  drawFindLine() {
    const f = this.find;
    const w = f.line.clientWidth;
    if (!w) return;
    const current = f.replaced ? null : f.matches[f.index];
    const tick = (match, r, top, foot) => {
      const x = this.findLinePlace(match, w);
      return `M${at1(x - r + 0.8)} ${top}L${at1(x + r + 0.6)} ${top - 0.6}L${at1(x + r - 0.6)} ${foot}L${at1(x - r - 0.4)} ${foot + 0.5}Z`;
    };
    // Matches in the same place of the line are one stroke
    const seen = new Set();
    const others = f.matches.filter((m) => {
      const x = Math.round(this.findLinePlace(m, w));
      return m !== current && !seen.has(x) && seen.add(x);
    });
    const ticks = (matches, ...size) => matches.map((m) => tick(m, ...size)).join('');
    f.line.innerHTML =
      `<path class="find-line-pen" d="M1 8.5C${at1(w * 0.2)} 6.8 ${at1(w * 0.42)} 9.4 ${at1(w * 0.62)} 8.2S${at1(w * 0.9)} 7.4 ${at1(w - 1)} 8.7" />` +
      `<path class="find-tick" d="${ticks(others, 2.4, 3, 13)}" />` +
      `<path class="find-tick is-done" d="${ticks(f.replaced?.marks || [], 1.6, 4, 12)}" />` +
      `<path class="find-tick is-current" d="${ticks(current ? [current] : [], 3.4, 0.6, 14)}" />`;
    f.line.classList.toggle('is-clickable', !!f.matches.length);
  }

  scrollMatchIntoView(range) {
    const rect = range.getBoundingClientRect();
    const host = scrollParentOf(range.startContainer.parentElement);
    if (!host || (!rect.width && !rect.height)) return;
    const box = host.getBoundingClientRect();
    // Clear of the page's edges
    if (rect.top < box.top + 6 || rect.bottom > box.bottom - 48) {
      host.scrollTop += rect.top - box.top - box.height / 3;
    }
  }

  // Replacing in a note being read opens it for editing first (only then), on the same match
  ensureEditableForReplace() {
    const f = this.find;
    if (!f.target?.readOnly) return true;
    const index = f.index;
    const active = f.bar.contains(document.activeElement) ? document.activeElement : f.replacement;
    if (!this.editForReplace()) return false;
    f.skipRefresh = true;
    this.placeFindBar();
    active.focus({ preventScroll: true });
    this.runFind({ scroll: false });
    if (f.matches.length) f.index = Math.min(Math.max(index, 0), f.matches.length - 1);
    return !!f.matches.length;
  }

  // Writes the replacement in place of a match of a rich text
  writeReplacement({ range }, text) {
    range.deleteContents();
    if (text) range.insertNode(document.createTextNode(text));
  }

  // Replace the current match (and go on to the next)
  replaceCurrentMatch() {
    const f = this.find;
    if (!f.matches.length || !f.target || !this.ensureEditableForReplace()) return;
    const text = f.replacement.value;
    const match = f.matches[f.index];
    if (f.target.kind === 'plain') {
      f.target.el.setRangeText(text, match.start, match.end, 'end');
      f.target.el.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      // The note as it was is the step Ctrl+Z goes back to
      this.recordEditorHistory?.('step');
      this.writeReplacement(match, text);
      f.target.el.normalize();
      this.trackContentChanges();
    }
    this.runFind({ from: match.start + text.length, finished: true });
  }

  // Replace every match, as one step
  replaceAllMatches() {
    const f = this.find;
    if (!f.matches.length || !f.target || !this.ensureEditableForReplace()) return;
    const text = f.replacement.value;
    const { matches } = f;
    const count = matches.length;
    // Where the new words come to stand
    let moved = 0;
    const spots = text
      ? matches.map(({ start, end }) => {
          const from = start + moved;
          moved += text.length - (end - start);
          return [from, from + text.length];
        })
      : [];
    let before = null;
    if (f.target.kind === 'plain') {
      const ta = f.target.el;
      before = ta.value;
      let value = before;
      [...matches].reverse().forEach((m) => {
        value = value.slice(0, m.start) + text + value.slice(m.end);
      });
      ta.value = value;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      this.recordEditorHistory?.('step');
      [...matches].reverse().forEach((match) => this.writeReplacement(match, text));
      f.target.el.normalize();
      this.trackContentChanges();
    }
    this.runFind({ scroll: false, replaced: { count, spots, before } });
  }

  // "Undo" beside what Replace all did
  undoReplaceAll() {
    const f = this.find;
    if (!f.replaced || !f.target) return;
    const { before } = f.replaced;
    if (f.target.kind === 'plain') {
      f.target.el.value = before;
      f.target.el.dispatchEvent(new Event('input', { bubbles: true }));
    } else this.undoEditor();
    f.query.focus({ preventScroll: true });
    this.runFind();
  }
}
