// Editor tools for lines and links: text style (paragraph, heading 1-6), quote, divider, links,
// and the Markdown-style shortcuts typed at the start of a line ("## ", "- ", "[] ", "```", ...)

import { i18n } from '../i18n.js';

// Lines a style or a shortcut can change: plain paragraphs and headings directly in the note
const LINE = /^(P|DIV|H[1-6])$/;

export class EditorToolsFeature {
  // The line at the caret, if it is one a tool can restyle
  styledLine() {
    const range = this.caretRange();
    const line = range && this.topBlockOf(range.startContainer);
    return line && LINE.test(line.tagName) && !line.classList.contains('checklist') ? line : null;
  }

  // Give a line another tag (p, h1 to h6, blockquote) keeping its content, alignment and caret
  retagLine(line, tag) {
    const range = this.caretRange();
    const offset = range ? this.textOffsetIn(line, range) : 0;
    const next = document.createElement(tag);
    next.innerHTML = line.innerHTML || '<br>';
    if (line.getAttribute('style')) next.setAttribute('style', line.getAttribute('style'));
    line.replaceWith(next);
    this.placeCaretAtTextOffset(next, offset);
    return next;
  }

  // ============ Text style ============
  // Every line the selection touches takes the style (a list item or a quote's line comes out of
  // it); the selection stays
  applyBlockStyle(tag) {
    this.restoreEditorSelection();
    this.richEditor.focus();
    this.ensureEditorLine();
    if (!this.convertLines(tag)) return;
    this.updateLineTools();
  }

  // The heading of the line at the caret ('h1' to 'h6'), or null for any other line
  caretHeading() {
    const range = this.caretRange();
    const line = range && this.topBlockOf(range.startContainer);
    return line && /^H[1-6]$/.test(line.tagName) ? line.tagName.toLowerCase() : null;
  }

  // A heading button: the line becomes that heading, or text again when it already is one
  toggleHeading(tag) {
    this.restoreEditorSelection();
    this.applyBlockStyle(this.caretHeading() === tag ? 'p' : tag);
  }

  // The heading, list and link buttons follow the caret: what its line is stays marked
  updateLineTools() {
    const range = this.caretRange();
    const at = range?.startContainer;
    const el = at?.nodeType === Node.ELEMENT_NODE ? at : at?.parentElement;
    const inside = (selector) => {
      const found = el?.closest(selector);
      return found && found !== this.richEditor && this.richEditor.contains(found) ? found : null;
    };
    const list = inside('.checklist-item, ul, ol');
    this.showLineTools({
      heading: this.caretHeading(),
      list: list && (list.matches('ul') ? 'ul' : list.matches('ol') ? 'ol' : 'task'),
      link: !!inside('a[href]'),
    });
  }

  showLineTools({ heading = null, list = null, link = false }) {
    document.querySelectorAll('.heading-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.heading === heading);
    });
    const mark = (selector, on) =>
      document.querySelector(selector)?.classList.toggle('active', !!on);
    mark('#insertList', list === 'ul');
    mark('#insertNumberedList', list === 'ol');
    mark('#insertChecklist', list === 'task');
    mark('#insertLinkBtn', link);
    // Folded into menus, the menus' buttons say it
    mark('#headingMenu .toolbar-menu-trigger', heading);
    mark('#listMenu .toolbar-menu-trigger', list);
    const now = document.querySelector('.heading-now');
    if (now) now.textContent = heading?.toUpperCase() || 'H';
  }

  // ============ Quote ============
  // The lines the selection touches become one quote; lines already quoted become text again
  toggleQuote() {
    this.restoreEditorSelection();
    this.richEditor.focus();
    this.ensureEditorLine();
    this.convertLines('quote');
  }

  // ============ Handwritten remark ============
  // The line at the caret becomes a remark written by hand at the right of the text, or text again
  // when it already is one
  toggleHandNote() {
    this.restoreEditorSelection();
    this.richEditor.focus();
    this.ensureEditorLine();
    const was = this.styledLine()?.classList.contains('hand-note');
    if (!was && !this.convertLines('p')) return;
    const line = this.styledLine();
    line?.classList.toggle('hand-note', !was);
    if (line && !line.classList.length) line.removeAttribute('class');
    this.trackContentChanges();
  }

  // A heading with a handwritten number before it (1, 2, 3 down the note, counted by the page); a
  // line that is not a heading becomes one. Again on the same heading takes the number away.
  toggleHeadingNumber() {
    this.restoreEditorSelection();
    this.richEditor.focus();
    this.ensureEditorLine();
    if (!this.caretHeading()) this.applyBlockStyle('h2');
    const line = this.styledLine();
    if (!line || !/^H[1-6]$/.test(line.tagName)) return;
    line.classList.toggle('hand-number');
    if (!line.classList.length) line.removeAttribute('class');
    this.trackContentChanges();
  }

  // Words of a line: handwritten ("hand-text"), gone over with a highlighter ("hand-mark") or with
  // a circle drawn around them ("hand-ring"). The
  // selected text takes it, or loses it when it has it. With nothing selected the handwriting
  // starts at the caret after a dash (and ends, at its end), the other two take the word there.
  toggleHandSpan(className) {
    this.restoreEditorSelection();
    this.richEditor.focus();
    this.ensureEditorLine();
    const sel = window.getSelection();
    let range = this.caretRange();
    if (!range) return;
    const elementOf = (node) => (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement);
    if (elementOf(range.startContainer).closest('pre, code')) return;
    const span = elementOf(range.startContainer).closest(`span.${className}`);

    if (range.collapsed && className === 'hand-text') {
      if (!span) {
        const text = document.createElement('span');
        text.className = className;
        text.textContent = '—\u00a0';
        const before = document.createRange();
        before.selectNodeContents(this.topBlockOf(range.startContainer) || this.richEditor);
        before.setEnd(range.startContainer, range.startOffset);
        const gap = /\S$/.test(before.toString()) ? ' ' : '';
        range.insertNode(text);
        if (gap) text.before(gap);
        if (text.nextSibling?.nodeName === 'BR' && !text.nextSibling.nextSibling) {
          text.nextSibling.remove();
        }
        this.placeCaret(text.firstChild, text.firstChild.length);
        this.trackContentChanges();
        return;
      }
      const rest = document.createRange();
      rest.selectNodeContents(span);
      rest.setStart(range.endContainer, range.endOffset);
      if (!rest.toString()) {
        const out = document.createTextNode('\u00a0');
        span.after(out);
        this.placeCaret(out, 1);
        this.trackContentChanges();
        return;
      }
    }
    if (range.collapsed && !span) {
      sel.modify('move', 'forward', 'character');
      sel.modify('move', 'backward', 'word');
      sel.modify('extend', 'forward', 'word');
      while (/\s$/.test(sel.toString())) sel.modify('extend', 'backward', 'character');
      range = this.caretRange();
      if (!range || range.collapsed) return;
    }
    const inside = [...this.richEditor.querySelectorAll(`span.${className}`)].filter(
      (el) =>
        el === span || (!range.collapsed && range.intersectsNode(el) && this.holdsText(range, el))
    );
    if (!inside.length) {
      this.styleSelectedText(null, null, className);
      return;
    }
    const { startContainer, startOffset, endContainer, endOffset } = range;
    inside.forEach((el) => el.replaceWith(...el.childNodes));
    if (startContainer.isConnected && endContainer.isConnected) {
      sel.setBaseAndExtent(startContainer, startOffset, endContainer, endOffset);
    }
    this.trackContentChanges();
  }

  // Whether the range takes some of the element's text (not only touches its edge)
  holdsText(range, el) {
    const own = document.createRange();
    own.selectNodeContents(el);
    if (range.compareBoundaryPoints(Range.START_TO_START, own) > 0) {
      own.setStart(range.startContainer, range.startOffset);
    }
    if (range.compareBoundaryPoints(Range.END_TO_END, own) < 0) {
      own.setEnd(range.endContainer, range.endOffset);
    }
    return !!own.toString();
  }

  // Enter at the end of handwritten or highlighted words: the new line starts plain
  dropEmptyHandSpans(e) {
    if (e.inputType !== 'insertParagraph') return;
    const range = this.caretRange();
    const node = range?.startContainer;
    const line = node && this.topBlockOf(node);
    if (!line || line.textContent.trim()) return;
    const spans = line.querySelectorAll('span.hand-text, span.hand-mark, span.hand-ring');
    if (!spans.length) return;
    spans.forEach((span) => span.replaceWith(...span.childNodes));
    this.placeCaret(line, 0);
  }

  // ============ Divider ============
  insertDivider() {
    const hr = this.insertBlockAtCaret('<hr>');
    if (!hr) return;
    // The caret goes to an empty line below it, so what is typed next does not join a line
    this.placeCaret(this.paragraphNextTo(hr), 0);
    this.trackContentChanges();
  }

  // ============ Links ============
  // A typed address becomes a link: web addresses get https://, e-mail addresses mailto:
  normalizeLinkUrl(raw) {
    const value = String(raw || '').trim();
    if (!value) return null;
    if (/^(https?:|mailto:|tel:)/i.test(value)) return value;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return `mailto:${value}`;
    if (/^[\w-]+(\.[\w-]+)+([/?#:].*)?$/.test(value)) return `https://${value}`;
    return null;
  }

  linkAtCaret() {
    const range = this.caretRange();
    const node = range && range.startContainer;
    const link = (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement)?.closest('a');
    return link && this.richEditor.contains(link) && !link.classList.contains('note-link')
      ? link
      : null;
  }

  // The link dialog, filled with the selected text or the link at the caret
  showLinkModal() {
    this.restoreEditorSelection();
    this.richEditor.focus();
    this.captureEditorSelection();
    const link = this.linkAtCaret();
    this.editingLink = link;
    const selected = window.getSelection().toString();
    this.linkTextInput.value = link ? link.textContent : selected;
    this.linkUrlInput.value = link ? link.getAttribute('href') || '' : '';
    this.removeLinkBtn.classList.toggle('hidden', !link);
    this.showModal(this.linkModal);
    setTimeout(() => (link || selected ? this.linkUrlInput : this.linkTextInput).focus(), 50);
  }

  applyLink() {
    const url = this.normalizeLinkUrl(this.linkUrlInput.value);
    if (!url) {
      this.showNotification(i18n.t('messages.invalidLink'), 'warning');
      return;
    }
    const text = this.linkTextInput.value.trim() || url.replace(/^mailto:/, '');
    this.hideModal(this.linkModal);
    this.restoreEditorSelection();
    this.richEditor.focus();

    let link =
      this.editingLink && this.richEditor.contains(this.editingLink) ? this.editingLink : null;
    if (link) {
      link.setAttribute('href', url);
      if (link.textContent !== text) link.textContent = text;
    } else {
      const range = this.caretRange() || (this.placeCaretAtEnd(this.richEditor), this.caretRange());
      const selected = range.toString();
      if (selected && selected === text) {
        // Keep the selection's own formatting inside the link
        document.execCommand('createLink', false, url);
        link = this.linkAtCaret();
      } else {
        range.deleteContents();
        link = document.createElement('a');
        link.href = url;
        link.textContent = text;
        range.insertNode(link);
      }
    }
    if (link) {
      const after = document.createRange();
      after.setStartAfter(link);
      after.collapse(true);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(after);
    }
    this.editingLink = null;
    this.captureEditorSelection();
    this.trackContentChanges();
  }

  removeLink() {
    const link = this.editingLink;
    this.hideModal(this.linkModal);
    if (link && this.richEditor.contains(link)) {
      link.replaceWith(...link.childNodes);
      this.trackContentChanges();
    }
    this.editingLink = null;
  }

  // ============ Shortcuts typed at the start of a line ============
  // Delete the first `count` characters of an element's text
  removeLeadingText(el, count) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let left = count;
    let node = walker.nextNode();
    while (node && left > 0) {
      const take = Math.min(left, node.length);
      node.deleteData(0, take);
      left -= take;
      node = walker.nextNode();
    }
    if (!el.textContent) el.innerHTML = '<br>';
  }

  // "## " heading, "- " list, "1. " numbered list, "[] " task, "> " quote, "```" code block; the
  // settings can turn them off ("Format while typing")
  handleLineShortcut(e) {
    if (this.settings?.autoFormat === false) return;
    if (e.inputType !== 'insertText' || (e.data !== ' ' && e.data !== '`')) return;
    const line = this.styledLine();
    const range = this.caretRange();
    if (!line || !range || !range.collapsed || !/^(P|DIV)$/.test(line.tagName)) return;
    const before = line.textContent
      .slice(0, this.textOffsetIn(line, range))
      .replace(/\u00a0/g, ' ');

    if (e.data === '`') {
      if (before === '```' && line.textContent === '```') {
        line.innerHTML = '<br>';
        this.placeCaret(line, 0);
        const pre = this.insertBlockAtCaret('<pre><code>\u200B</code></pre>');
        if (pre) this.placeCaret(pre.querySelector('code').firstChild, 1);
        this.trackContentChanges();
      }
      return;
    }

    const shortcuts = {
      '# ': 'h1',
      '## ': 'h2',
      '### ': 'h3',
      '#### ': 'h4',
      '##### ': 'h5',
      '###### ': 'h6',
      '- ': 'ul',
      '* ': 'ul',
      '1. ': 'ol',
      '[] ': 'task',
      '[ ] ': 'task',
      '[x] ': 'done',
      '> ': 'blockquote',
    };
    const kind = shortcuts[before];
    if (!kind) return;
    this.removeLeadingText(line, before.length);

    if (/^h[1-6]$|^blockquote$/.test(kind)) {
      this.placeCaret(this.retagLine(line, kind), 0);
    } else if (kind === 'ul' || kind === 'ol') {
      const list = document.createElement(kind);
      const item = document.createElement('li');
      item.innerHTML = line.innerHTML;
      list.appendChild(item);
      line.replaceWith(list);
      this.placeCaret(item, 0);
    } else {
      const list = document.createElement('div');
      list.className = 'checklist';
      list.innerHTML = this.checklistItemHtml(line.innerHTML);
      if (kind === 'done') list.querySelector('input').setAttribute('checked', 'checked');
      this.restoreCheckboxStates();
      line.replaceWith(list);
      this.paragraphNextTo(list);
      const label = list.querySelector('label');
      this.placeCaret(label, 0);
    }
    this.trackContentChanges();
  }

  // "---" and Enter on a line of its own makes a divider
  handleDividerEnter(e) {
    if (this.settings?.autoFormat === false) return;
    if (e.key !== 'Enter' || e.shiftKey) return;
    const line = this.styledLine();
    if (!line || !/^(P|DIV)$/.test(line.tagName) || line.textContent.trim() !== '---') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const hr = document.createElement('hr');
    line.replaceWith(hr);
    this.placeCaret(this.paragraphNextTo(hr), 0);
    this.trackContentChanges();
  }

  setupEditorTools() {
    this.insertLinkBtn?.addEventListener('click', () => this.showLinkModal());
    this.insertQuoteBtn?.addEventListener('click', () => this.toggleQuote());
    this.richEditor.addEventListener('input', (e) => this.dropEmptyHandSpans(e));
    [
      ['handNumberBtn', () => this.toggleHeadingNumber()],
      ['handTextBtn', () => this.toggleHandSpan('hand-text')],
      ['handMarkBtn', () => this.toggleHandSpan('hand-mark')],
      ['handRingBtn', () => this.toggleHandSpan('hand-ring')],
    ].forEach(([id, run]) => document.getElementById(id)?.addEventListener('click', run));
    document
      .getElementById('insertHandNoteBtn')
      ?.addEventListener('click', () => this.toggleHandNote());
    this.insertDividerBtn?.addEventListener('click', () => this.insertDivider());
    this.applyLinkBtn?.addEventListener('click', () => this.applyLink());
    this.removeLinkBtn?.addEventListener('click', () => this.removeLink());
    this.cancelLinkBtn?.addEventListener('click', () => this.hideModal(this.linkModal));

    this.richEditor.addEventListener('input', (e) => this.handleLineShortcut(e));
    this.richEditor.addEventListener('keydown', (e) => this.handleDividerEnter(e), true);
    // Ctrl+K adds a link (or edits the one at the caret)
    this.richEditor.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.showLinkModal();
      }
    });
    // The heading buttons follow the caret
    this.richEditor.addEventListener('keyup', () => this.updateLineTools());
    this.richEditor.addEventListener('mouseup', () => this.updateLineTools());
  }
}
