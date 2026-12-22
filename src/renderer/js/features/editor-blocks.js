// Blocks in the rich editor (lists, task lists, code blocks, tables): inserting them, typing in
// them and getting out of them. The caret can always reach a line above or below any block.

const BLOCKS = 'pre, table, ul, ol, blockquote, hr, .checklist';
// Lines with a look of their own: past the last one the caret gets a plain line too
const STYLED_LINES = 'p.hand-note, h1, h2, h3, h4, h5, h6';
const ZW = '​';

export class EditorBlocksFeature {
  // The editor's direct child that holds a node
  topBlockOf(node) {
    let el = node && node.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
    while (el && el.parentElement !== this.richEditor) el = el.parentElement;
    return el && el.parentElement === this.richEditor ? el : null;
  }

  caretRange() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    return this.richEditor.contains(range.startContainer) ? range : null;
  }

  placeCaret(node, offset = 0) {
    const range = document.createRange();
    range.setStart(node, offset);
    range.collapse(true);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    this.richEditor.focus();
    this.captureEditorSelection();
  }

  placeCaretAtEnd(el) {
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    this.richEditor.focus();
    this.captureEditorSelection();
  }

  newParagraph() {
    const p = document.createElement('p');
    p.innerHTML = '<br>';
    return p;
  }

  // A paragraph right after (or before) a block, reusing an empty one that is already there
  paragraphNextTo(block, before = false) {
    const sibling = before ? block.previousElementSibling : block.nextElementSibling;
    if (sibling && sibling.tagName === 'P' && !sibling.textContent.trim()) {
      if (!sibling.firstChild) sibling.innerHTML = '<br>';
      return sibling;
    }
    const p = this.newParagraph();
    block.parentNode.insertBefore(p, before ? block : block.nextSibling);
    return p;
  }

  // Insert a block at the caret on its own line: the line it is in is split around it (an empty
  // line is replaced), and a line follows it. Done by hand: the browser's insertHTML turns a
  // block inside a paragraph into styled inline text.
  // Put a block (a table, a divider, a code block, a task list) where the caret is. Nothing written
  // is deleted or split: an empty line becomes the block, else the block goes below the line the
  // selection ends in (below its whole list or task list).
  insertBlockAtCaret(html) {
    this.restoreEditorSelection();
    this.richEditor.focus();
    if (!this.caretRange()) this.placeCaretAtEnd(this.richEditor);
    const range = this.caretRange();

    const holder = document.createElement('div');
    holder.innerHTML = html;
    const block = holder.firstElementChild;
    const line = this.topBlockOf(range.endContainer);
    // In a list or a task list the block goes after the caret's item: the list is split there
    if (line && line.matches('ul, ol, .checklist')) {
      const el =
        range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer.parentElement;
      let item = el.closest('.checklist-item, li');
      while (item && item.parentElement !== line) item = item.parentElement?.closest('li');
      if (item && item.nextElementSibling) {
        const tail = line.cloneNode(false);
        while (item.nextElementSibling) tail.appendChild(item.nextElementSibling);
        line.after(tail);
      }
    }
    const isEmptyLine = (el) =>
      /^(P|DIV|H[1-6])$/.test(el.tagName) &&
      !el.matches(BLOCKS) &&
      !el.textContent.replace(/\u200b/g, '').trim() &&
      !el.querySelector('img, input, table, hr');

    if (!line) {
      this.richEditor.appendChild(block);
    } else if (isEmptyLine(line)) {
      line.replaceWith(block);
    } else {
      line.after(block);
    }
    // A line to type in below it, unless a line of text already follows
    const next = block.nextElementSibling;
    if (!next || next.matches(BLOCKS)) this.paragraphNextTo(block);
    return block;
  }

  // Text left directly in the editor (e.g. a list item turned back into a line) goes into a
  // paragraph, so every line is a block
  wrapLooseText() {
    let run = [];
    const flush = () => {
      if (
        run.some((n) => n.textContent.trim() || n.nodeName === 'IMG' || n.querySelector?.('img'))
      ) {
        const p = document.createElement('p');
        run[0].before(p);
        run.forEach((n) => p.appendChild(n));
      }
      run = [];
    };
    [...this.richEditor.childNodes].forEach((node) => {
      const inline =
        node.nodeType === Node.TEXT_NODE ||
        (node.nodeType === Node.ELEMENT_NODE &&
          getComputedStyle(node).display.startsWith('inline'));
      if (inline) run.push(node);
      else {
        // A <br> right after loose text belongs to that line
        if (node.nodeName === 'BR' && run.length) {
          run.push(node);
          flush();
          return;
        }
        flush();
      }
    });
    flush();
  }

  // How many characters of `el` come before the caret
  textOffsetIn(el, range) {
    const before = document.createRange();
    before.setStart(el, 0);
    before.setEnd(range.startContainer, range.startOffset);
    return before.toString().length;
  }

  placeCaretAtTextOffset(el, offset) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let left = offset;
    let node = walker.nextNode();
    while (node) {
      if (left <= node.length) {
        this.placeCaret(node, left);
        return;
      }
      left -= node.length;
      node = walker.nextNode();
    }
    this.placeCaretAtEnd(el);
  }

  // The caret's place in `el` counting each line break (<br>) as a character too, so a place
  // around a break comes back on the right line: for undo, Tab and opening the editor at a click
  pointOffsetIn(el, range) {
    const before = document.createRange();
    before.setStart(el, 0);
    before.setEnd(range.startContainer, range.startOffset);
    return before.toString().length + before.cloneContents().querySelectorAll('br').length;
  }

  placeCaretAtPointOffset(el, offset) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: (n) =>
        n.nodeType === Node.TEXT_NODE || n.tagName === 'BR'
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP,
    });
    let left = offset;
    let node = walker.nextNode();
    while (node) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (left <= node.length) {
          this.placeCaret(node, left);
          return;
        }
        left -= node.length;
      } else {
        // Just before the break: the end of its line, or an empty line
        if (left === 0) {
          this.placeCaret(node.parentNode, [...node.parentNode.childNodes].indexOf(node));
          return;
        }
        left -= 1;
      }
      node = walker.nextNode();
    }
    this.placeCaretAtEnd(el);
  }

  // Joining two lines (Backspace, Delete) makes Chromium wrap the joined text in a <span> with the
  // styles it had (caret color, letter spacing): hidden formatting that stays in the note. Style
  // the text already gets from its line is taken off, and a span left with nothing goes.
  dropRedundantSpans() {
    const range = this.caretRange();
    if (!range) return;
    const block = this.topBlockOf(range.startContainer) || this.richEditor;
    const spans = [...block.querySelectorAll('span[style]')].filter(
      (span) => span.attributes.length === 1
    );
    if (!spans.length) return;
    const at = this.pointOffsetIn(block, range);
    let unwrapped = false;
    spans.forEach((span) => {
      const own = getComputedStyle(span);
      const parent = getComputedStyle(span.parentElement);
      [...span.style].forEach((prop) => {
        if (own.getPropertyValue(prop) === parent.getPropertyValue(prop)) {
          span.style.removeProperty(prop);
        }
      });
      if (span.style.length) return;
      span.replaceWith(...span.childNodes);
      unwrapped = true;
    });
    if (unwrapped) {
      block.normalize();
      this.placeCaretAtPointOffset(block, at);
    }
  }

  // Chromium puts a list made from a paragraph inside that paragraph; lift it out
  liftListsOutOfParagraphs() {
    this.richEditor.querySelectorAll('p > ul, p > ol').forEach((list) => {
      const p = list.parentElement;
      const before = p.cloneNode(false);
      const after = p.cloneNode(false);
      let seen = false;
      [...p.childNodes].forEach((child) => {
        if (child === list) seen = true;
        else (seen ? after : before).appendChild(child);
      });
      p.replaceWith(...[before, list, after].filter((el) => el === list || el.textContent.trim()));
    });
  }

  // ============ Code block ============
  insertCodeBlockInRich() {
    // Selected lines go into the code block, a line each; else an empty one is added. In a code
    // block it becomes lines of text again.
    this.restoreEditorSelection();
    const at = this.caretRange();
    const inCode =
      at &&
      (at.startContainer.nodeType === 1
        ? at.startContainer
        : at.startContainer.parentElement
      )?.closest('pre');
    if (inCode && this.richEditor.contains(inCode)) {
      this.codeToLines(inCode, at);
      return;
    }
    if (this.caretRange() && !this.caretRange().collapsed && this.convertLines('code')) return;
    const block = this.insertBlockAtCaret(`<pre><code>${ZW}</code></pre>`);
    if (!block) return;
    this.placeCaret(block.querySelector('code').firstChild, 1);
    this.trackContentChanges();
  }

  // A code block back to lines of text, one paragraph per line, the caret on its line
  codeToLines(pre, range) {
    const text = pre.textContent.replace(new RegExp(ZW, 'g'), '');
    const before = document.createRange();
    before.setStart(pre, 0);
    before.setEnd(range.startContainer, range.startOffset);
    const head = before.toString().replace(new RegExp(ZW, 'g'), '');
    const lineIndex = head.split('\n').length - 1;
    const column = head.length - head.lastIndexOf('\n') - 1;
    const lines = text
      .replace(/\n$/, '')
      .split('\n')
      .map((line) => {
        const p = document.createElement('p');
        if (line) p.textContent = line;
        else p.innerHTML = '<br>';
        return p;
      });
    pre.replaceWith(...lines);
    const target = lines[Math.min(lineIndex, lines.length - 1)];
    this.placeCaretAtTextOffset(target, Math.min(column, target.textContent.length));
    this.trackContentChanges();
  }

  // Enter on an empty last line of a code block leaves it; Backspace in an empty one removes it
  handleCodeKeys(e, range) {
    const pre =
      range.startContainer.parentElement?.closest('pre') ||
      (range.startContainer.nodeType === Node.ELEMENT_NODE && range.startContainer.closest('pre'));
    if (!pre || !this.richEditor.contains(pre)) return false;
    const text = pre.textContent.replace(new RegExp(ZW, 'g'), '');

    if (e.key === 'Backspace' && !text) {
      e.preventDefault();
      // The caret goes back to the end of the line above, or to the line below
      const prev = pre.previousElementSibling;
      const next = pre.nextElementSibling;
      pre.remove();
      // The empty line that came with the block goes with it
      if (prev && next && next.tagName === 'P' && !next.textContent.trim()) next.remove();
      if (prev && !prev.matches(BLOCKS)) this.placeCaretAtEnd(prev);
      else if (next && next.tagName === 'P') this.placeCaret(next, 0);
      else {
        const p = this.newParagraph();
        if (prev) prev.after(p);
        else this.richEditor.prepend(p);
        this.placeCaret(p, 0);
      }
      this.trackContentChanges();
      return true;
    }

    // Backspace at the very start of the code (or Delete at its very end) would pull the code
    // into the line above, or that line into the block: an empty line there goes instead, and
    // a line with text stays where it is
    if (
      (e.key === 'Backspace' || e.key === 'Delete') &&
      range.collapsed &&
      !(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey)
    ) {
      const backwards = e.key === 'Backspace';
      const zw = new RegExp(ZW, 'g');
      const side = document.createRange();
      if (backwards) {
        side.setStart(pre, 0);
        side.setEnd(range.startContainer, range.startOffset);
      } else {
        side.setStart(range.endContainer, range.endOffset);
        side.setEnd(pre, pre.childNodes.length);
      }
      if (!side.toString().replace(zw, '')) {
        e.preventDefault();
        const line = backwards ? pre.previousElementSibling : pre.nextElementSibling;
        if (line && this.isEmptyLine(line)) {
          line.remove();
          this.trackContentChanges();
        }
        return true;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey && !(e.ctrlKey || e.metaKey)) {
      // Text after the caret, without markers: nothing means the caret is on the last line
      const after = document.createRange();
      after.setStart(range.endContainer, range.endOffset);
      after.setEnd(pre, pre.childNodes.length);
      const rest = after.toString().replace(new RegExp(ZW, 'g'), '');
      const before = document.createRange();
      before.setStart(pre, 0);
      before.setEnd(range.startContainer, range.startOffset);
      const head = before.toString().replace(new RegExp(ZW, 'g'), '');
      if (!rest && (head.endsWith('\n') || !head)) {
        e.preventDefault();
        // Drop the empty last line and continue below the block
        const code = pre.querySelector('code') || pre;
        code.textContent = head.replace(/\n$/, '') || ZW;
        const p = this.paragraphNextTo(pre);
        this.placeCaret(p, 0);
        this.trackContentChanges();
        return true;
      }
    }
    return false;
  }

  // ============ Lists ============
  insertList(type) {
    this.restoreEditorSelection();
    this.richEditor.focus();
    if (!this.caretRange()) this.placeCaretAtEnd(this.richEditor);
    // Every selected line becomes an item (or a line again); the browser's command only for a
    // table cell or a code block
    if (this.convertLines(type)) return;
    // A code block holds no list
    const spot = this.caretRange()?.startContainer;
    if ((spot?.nodeType === 1 ? spot : spot?.parentElement)?.closest('pre')) return;
    // The caret's place in its line, as a text position: the command moves it to the start
    const lineOf = (r) =>
      r && (r.startContainer.parentElement?.closest('li') || this.topBlockOf(r.startContainer));
    const before = this.caretRange();
    const at = lineOf(before) ? this.textOffsetIn(lineOf(before), before) : 0;
    // The line(s) at the caret become a list, or stop being one
    document.execCommand(type === 'ol' ? 'insertOrderedList' : 'insertUnorderedList');
    const line = lineOf(this.caretRange());
    this.liftListsOutOfParagraphs();
    this.wrapLooseText();
    if (line && this.richEditor.contains(line)) this.placeCaretAtTextOffset(line, at);
    this.trackContentChanges();
    this.captureEditorSelection();
  }

  // Enter on an empty list item ends the list there with a line below it
  handleListKeys(e, range) {
    if (e.key !== 'Enter' || e.shiftKey) return false;
    const li =
      range.startContainer.parentElement?.closest('li') ||
      (range.startContainer.nodeType === Node.ELEMENT_NODE && range.startContainer.closest('li'));
    if (!li || !this.richEditor.contains(li) || li.textContent.trim()) return false;
    const list = li.parentElement;
    // Only a list directly in the note; nested lists keep the browser's outdent
    if (list.parentElement !== this.richEditor) return false;
    e.preventDefault();
    const rest = [];
    let next = li.nextElementSibling;
    while (next) {
      rest.push(next);
      next = next.nextElementSibling;
    }
    const p = this.newParagraph();
    list.after(p);
    if (rest.length) {
      const tail = list.cloneNode(false);
      rest.forEach((item) => tail.appendChild(item));
      p.after(tail);
    }
    li.remove();
    if (!list.children.length) list.remove();
    this.placeCaret(p, 0);
    this.trackContentChanges();
    return true;
  }

  // Enter at the end of a handwritten remark: a plain line below it (Shift+Enter goes on in the
  // remark); before some of its text, a line break there; in an empty one, a plain line again
  handleHandNoteKeys(e, range) {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false;
    const line = this.topBlockOf(range.startContainer);
    if (!line?.matches('p.hand-note')) return false;
    const hasText = (r) => !!r.toString().replace(new RegExp(ZW, 'g'), '').trim();
    const rest = document.createRange();
    rest.selectNodeContents(line);
    const empty = !hasText(rest);
    rest.setStart(range.endContainer, range.endOffset);
    e.preventDefault();
    if (!range.collapsed || hasText(rest)) {
      document.execCommand('insertLineBreak');
    } else {
      const p = this.paragraphNextTo(line);
      if (empty) line.remove();
      else {
        // The empty lines left at its end go
        while (
          line.lastChild &&
          (line.lastChild.nodeName === 'BR' || !line.lastChild.textContent.trim())
        ) {
          line.lastChild.remove();
        }
      }
      this.placeCaret(p, 0);
    }
    this.trackContentChanges();
    return true;
  }

  // Text typed right after highlighted or circled words is plain: only what was marked is covered
  typeAfterHighlight(e) {
    if (e.inputType !== 'insertText' || !e.data || e.isComposing) return;
    const range = this.caretRange();
    if (!range?.collapsed) return;
    const at = range.startContainer;
    // Right after the highlighted words the browser would type into them as well
    const before = at.childNodes[range.startOffset - 1];
    const MARKS = '.hand-mark, .hand-ring';
    const mark = before?.matches?.(MARKS)
      ? before
      : (at.nodeType === Node.ELEMENT_NODE ? at : at.parentElement).closest(MARKS);
    if (!mark || !this.richEditor.contains(mark)) return;
    const rest = document.createRange();
    rest.selectNodeContents(mark);
    if (mark !== before) rest.setStart(range.endContainer, range.endOffset);
    if (mark !== before && rest.toString()) return;
    e.preventDefault();
    let next = mark.nextSibling;
    if (next?.nodeType !== Node.TEXT_NODE) {
      next = document.createTextNode('');
      mark.after(next);
    }
    // A plain space at the end of a line would not show
    const text = e.data === ' ' && !next.data ? '\u00a0' : e.data;
    next.insertData(0, text);
    this.placeCaret(next, text.length);
    this.richEditor.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertText', data: e.data })
    );
  }

  // Enter in a quote goes to a new line of it (where who said it can be written); on
  // an empty last line, or after who said it, it leaves the quote, with a line below it
  handleQuoteKeys(e, range) {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false;
    const quote = this.topBlockOf(range.startContainer);
    if (!quote?.matches('blockquote')) return false;
    const part = (fromStart) => {
      const r = document.createRange();
      r.selectNodeContents(quote);
      if (fromStart) r.setEnd(range.startContainer, range.startOffset);
      else r.setStart(range.endContainer, range.endOffset);
      return r.cloneContents();
    };
    const filled = (node) =>
      !!node.textContent.replace(new RegExp(ZW, 'g'), '').trim() || !!node.querySelector?.('img');
    const blocks = quote.querySelector('p, div, ul, ol, pre, table');
    const before = part(true);
    const tail = [...before.childNodes].filter((n) => n.nodeName === 'BR' || filled(n)).pop();
    const onEmptyLine = blocks
      ? quote.lastElementChild?.contains(range.startContainer) && !filled(quote.lastElementChild)
      : !tail || tail.nodeName === 'BR';

    const at = range.endContainer;
    const inAuthor = (at.nodeType === 1 ? at : at.parentElement).closest('.quote-author');
    if (range.collapsed && inAuthor && !filled(part(false))) {
      e.preventDefault();
      this.placeCaret(this.paragraphNextTo(quote), 0);
      this.trackContentChanges();
      return true;
    }
    if (range.collapsed && onEmptyLine && !filled(part(false))) {
      e.preventDefault();
      const p = this.paragraphNextTo(quote);
      if (!filled(before)) quote.remove();
      else if (blocks) quote.lastElementChild.remove();
      else {
        while (quote.lastChild && (quote.lastChild.nodeName === 'BR' || !filled(quote.lastChild))) {
          quote.lastChild.remove();
        }
      }
      this.placeCaret(p, 0);
      this.trackContentChanges();
      return true;
    }
    // Paragraphs inside a quote are split by the browser
    if (blocks) return false;
    e.preventDefault();
    document.execCommand('insertLineBreak');
    this.trackContentChanges();
    return true;
  }

  // ============ Cutting a line ============
  // Ctrl+X with nothing selected cuts the line the caret is on, as code editors do: it goes to the
  // clipboard (with its formatting) and out of the note, and the caret moves to the next line. A
  // line is a paragraph or heading, one item of a list or task list, or one line of a code block;
  // in a table nothing is cut (the whole table would go).
  handleCutLine(e, range) {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return false;
    if (e.key.toLowerCase() !== 'x' || !range.collapsed) return false;
    const el =
      range.startContainer.nodeType === Node.ELEMENT_NODE
        ? range.startContainer
        : range.startContainer.parentElement;
    if (!el || el.closest('table')) return false;
    const pre = el.closest('pre');
    if (pre && this.richEditor.contains(pre)) return this.cutCodeLine(e, range);
    const item = el.closest('li, .checklist-item');
    const line = item && this.richEditor.contains(item) ? item : this.topBlockOf(el);
    if (!line) return false;
    e.preventDefault();

    // Copy it as the browser copies a selection (text and formatting)
    const sel = window.getSelection();
    const all = document.createRange();
    all.selectNodeContents(
      line.matches('.checklist-item') ? line.querySelector('label') || line : line
    );
    sel.removeAllRanges();
    sel.addRange(all);
    document.execCommand('copy');

    // Remove it, and a list or task list it leaves empty; the caret goes to the next line
    const next = line.nextElementSibling;
    const previous = line.previousElementSibling;
    let container = line.parentElement;
    let after = next;
    let before = previous;
    line.remove();
    while (
      container &&
      container !== this.richEditor &&
      container.matches('ul, ol, .checklist') &&
      !container.children.length
    ) {
      const parent = container.parentElement;
      after = after || container.nextElementSibling;
      before = before || container.previousElementSibling;
      container.remove();
      container = parent;
    }
    if (!this.richEditor.textContent.trim() && !this.richEditor.querySelector('img, hr, table')) {
      this.richEditor.innerHTML = '<p><br></p>';
      after = this.richEditor.firstChild;
    }
    const target = (after?.isConnected && after) || (before?.isConnected && before) || null;
    if (target) {
      // Into the line itself: the first item of a list, the text of a task
      const inner = target.matches('ul, ol, .checklist')
        ? target.querySelector('li, .checklist-item') || target
        : target;
      const spot = inner.matches('.checklist-item') ? inner.querySelector('label') || inner : inner;
      if (target === after) this.placeCaret(spot, 0);
      else this.placeCaretAtEnd(spot);
    }
    this.updateWordCount?.();
    this.trackContentChanges();
    return true;
  }

  // One line of a code block: its text up to and with its line break, cut by the browser (so it
  // goes to the clipboard and can be undone)
  cutCodeLine(e, range) {
    const node = range.startContainer;
    if (node.nodeType !== Node.TEXT_NODE) return false;
    const text = node.nodeValue;
    const start = text.lastIndexOf('\n', range.startOffset - 1) + 1;
    let end = text.indexOf('\n', range.startOffset);
    end = end < 0 ? text.length : end + 1;
    if (start === end) return false;
    const line = document.createRange();
    line.setStart(node, start);
    line.setEnd(node, end);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(line);
    // The browser's own cut follows the key press, on this selection
    return false;
  }

  // ============ Task list ============
  checklistItemHtml(content = '<br>') {
    const id = 'task_' + Date.now() + '_' + Math.random().toString(36).slice(2, 11);
    return `<div class="checklist-item"><input type="checkbox" id="${id}"><label for="${id}">${content}</label></div>`;
  }

  // The line at the caret becomes a task; in a task, it becomes a line again
  insertChecklist() {
    this.restoreEditorSelection();
    this.richEditor.focus();
    if (!this.caretRange()) this.placeCaretAtEnd(this.richEditor);
    // Every selected line becomes a task (or a line again)
    if (this.convertLines('task')) return;
    const range = this.caretRange();
    const item = range && range.startContainer.parentElement?.closest('.checklist-item');
    if (item) {
      this.checklistItemToParagraph(item);
      return;
    }
    const line = range && this.topBlockOf(range.startContainer);
    if (line && (line.tagName === 'P' || line.tagName === 'DIV') && !line.matches(BLOCKS)) {
      const content = line.innerHTML.trim() && line.textContent.trim() ? line.innerHTML : '<br>';
      const list = document.createElement('div');
      list.className = 'checklist';
      list.innerHTML = this.checklistItemHtml(content);
      line.replaceWith(list);
      this.paragraphNextTo(list);
      this.placeCaretAtEnd(list.querySelector('label'));
    } else {
      const list = this.insertBlockAtCaret(
        `<div class="checklist">${this.checklistItemHtml()}</div>`
      );
      if (list) this.placeCaret(list.querySelector('label'), 0);
    }
    this.trackContentChanges();
  }

  // Deleting across tasks (everything selected and deleted, a cut) can leave a task without its
  // checkbox or its text, or a task list with no tasks; what is typed next would go into that
  // half task. Such leftovers become plain lines again, where they were, the caret kept in them.
  repairBrokenChecklists() {
    const ed = this.richEditor;
    const broken = [...ed.querySelectorAll('.checklist-item')].filter(
      (item) =>
        !item.querySelector(':scope > input[type="checkbox"]') ||
        !item.querySelector(':scope > label')
    );
    const emptyLists = () =>
      [...ed.querySelectorAll('.checklist')].filter((l) => !l.querySelector('.checklist-item'));
    if (!broken.length && !emptyLists().length) return;
    const sel = window.getSelection();
    const range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    let caretLine = null;
    broken.forEach((item) => {
      const line = document.createElement('p');
      const source = item.querySelector(':scope > label') || item;
      [...source.childNodes].forEach((node) => {
        if (!(node.nodeType === Node.ELEMENT_NODE && node.matches('input[type="checkbox"]'))) {
          line.appendChild(node);
        }
      });
      if (!line.textContent.trim() && !line.querySelector('img')) line.innerHTML = '<br>';
      if (range && item.contains(range.startContainer)) caretLine = line;
      const list = item.parentElement?.classList.contains('checklist') ? item.parentElement : null;
      if (!list) {
        item.replaceWith(line);
        return;
      }
      // The tasks after it stay a task list, below the line
      const after = [];
      for (let next = item.nextSibling; next; next = next.nextSibling) after.push(next);
      list.after(line);
      if (after.length) {
        const rest = list.cloneNode(false);
        after.forEach((node) => rest.appendChild(node));
        line.after(rest);
      }
      item.remove();
    });
    // A task list left with no tasks gives up what is in it (or goes)
    emptyLists().forEach((list) => list.replaceWith(...list.childNodes));
    // Nothing left but empty lines (everything was deleted): one empty line, as in a new note
    const blankLine = (el) =>
      el.nodeType === Node.ELEMENT_NODE && el.tagName === 'P' && !el.querySelector(':not(br)');
    if (!ed.textContent.trim() && [...ed.childNodes].every(blankLine)) {
      ed.innerHTML = '<p><br></p>';
      caretLine = ed.firstChild;
    }
    if (caretLine && caretLine.isConnected) this.placeCaretAtEnd(caretLine);
  }

  checklistItemToParagraph(item) {
    const list = item.closest('.checklist');
    const p = document.createElement('p');
    const label = item.querySelector('label');
    p.innerHTML = label && label.textContent.trim() ? label.innerHTML : '<br>';
    // Items after this one stay a task list below the new line
    const after = [];
    let next = item.nextElementSibling;
    while (next) {
      after.push(next);
      next = next.nextElementSibling;
    }
    // An empty line already below the list is used instead of adding another
    const below = list.nextElementSibling;
    if (!after.length && below && below.tagName === 'P' && !below.textContent.trim()) {
      below.remove();
    }
    list.parentNode.insertBefore(p, list.nextSibling);
    if (after.length) {
      const rest = document.createElement('div');
      rest.className = 'checklist';
      after.forEach((el) => rest.appendChild(el));
      p.after(rest);
    }
    item.remove();
    if (!list.querySelector('.checklist-item')) list.remove();
    this.placeCaretAtEnd(p);
    this.trackContentChanges();
  }

  // Enter in a task makes the next task (an empty one ends the list); Backspace at the start of
  // an empty task turns it into a line
  handleChecklistKeys(e, range) {
    const item =
      range.startContainer.parentElement?.closest('.checklist-item') ||
      (range.startContainer.nodeType === Node.ELEMENT_NODE &&
        range.startContainer.closest('.checklist-item'));
    if (!item || !this.richEditor.contains(item)) return false;
    const label = item.querySelector('label');
    const empty = !label || !label.textContent.trim();

    if (e.key === 'Backspace' && empty && range.collapsed) {
      e.preventDefault();
      this.checklistItemToParagraph(item);
      return true;
    }
    if (e.key !== 'Enter' || e.shiftKey) return false;
    e.preventDefault();
    if (empty) {
      this.checklistItemToParagraph(item);
      return true;
    }
    // Split the task at the caret: what is after it goes into the new task
    const tail = document.createRange();
    tail.setStart(range.endContainer, range.endOffset);
    tail.setEnd(label, label.childNodes.length);
    const moved = tail.extractContents();
    range.deleteContents();
    const holder = document.createElement('div');
    holder.innerHTML = this.checklistItemHtml();
    const next = holder.firstElementChild;
    const nextLabel = next.querySelector('label');
    if (moved.textContent) {
      nextLabel.innerHTML = '';
      nextLabel.appendChild(moved);
    }
    if (!label.textContent) label.innerHTML = '<br>';
    item.after(next);
    this.placeCaret(nextLabel, 0);
    this.trackContentChanges();
    return true;
  }

  // ============ Indenting ============
  // Tab never takes the caret out of the note. In a list it moves the item (with what is under it)
  // into the item above, Shift+Tab out again; elsewhere (code too) Tab indents with four spaces and
  // Shift+Tab takes them back. Table cells have their own Tab.
  handleIndentKeys(e, range) {
    if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return false;
    e.preventDefault();
    const start = range.startContainer;
    const el = start.nodeType === Node.ELEMENT_NODE ? start : start.parentElement;
    const li = el?.closest('li');
    if (li && this.richEditor.contains(li)) {
      // The caret keeps its place in the item's text, wherever the item goes
      const at = this.pointOffsetIn(li, range);
      const moved = e.shiftKey ? this.outdentListItem(li) : this.indentListItem(li);
      if (moved) {
        this.placeCaretAtPointOffset(moved, at);
        this.trackContentChanges();
      }
      return true;
    }
    if (el?.closest('.checklist-item')) return true;
    if (e.shiftKey) {
      // Up to four spaces just before the caret go
      if (!range.collapsed || start.nodeType !== Node.TEXT_NODE) return true;
      const before = start.nodeValue.slice(0, range.startOffset);
      const spaces = before.match(/[ \u00A0]{1,4}$/);
      if (!spaces) return true;
      const cut = document.createRange();
      cut.setStart(start, range.startOffset - spaces[0].length);
      cut.setEnd(start, range.startOffset);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(cut);
      document.execCommand('delete');
    } else {
      // Code keeps plain spaces; elsewhere they would be squeezed into one
      const space = el?.closest('pre') ? ' ' : '\u00A0';
      document.execCommand('insertText', false, space.repeat(4));
    }
    this.trackContentChanges();
    return true;
  }

  // The item goes into the item above it, at the end of that item's own list (made when it has
  // none); the first item of a list stays. Returns the item when it moved.
  indentListItem(li) {
    const prev = li.previousElementSibling;
    if (!prev || prev.tagName !== 'LI') return false;
    const list = li.parentElement;
    let sub = [...prev.children].reverse().find((c) => c.tagName === 'UL' || c.tagName === 'OL');
    if (!sub) {
      sub = document.createElement(list.tagName);
      prev.appendChild(sub);
    }
    sub.appendChild(li);
    // Its own items come up to its level, so they do not end two levels deeper
    const own = [...li.children].find((c) => c.tagName === 'UL' || c.tagName === 'OL');
    if (own && own !== sub) {
      [...own.children].forEach((item) => sub.appendChild(item));
      own.remove();
    }
    return li;
  }

  // The item comes out of the list it is in to follow the item that holds that list; the items
  // after it go under it. An item of a list in the note itself becomes a line. Returns what holds
  // its text now.
  outdentListItem(li) {
    const list = li.parentElement;
    const parentItem = list.parentElement?.closest('li');
    if (!parentItem || list.parentElement !== parentItem) {
      if (list.parentElement !== this.richEditor) return false;
      // Out of the list: a line between the items before and after it
      const rest = [];
      let next = li.nextElementSibling;
      while (next) {
        rest.push(next);
        next = next.nextElementSibling;
      }
      const p = document.createElement('p');
      const nested = [...li.children].filter((c) => c.tagName === 'UL' || c.tagName === 'OL');
      nested.forEach((n) => n.remove());
      while (li.firstChild) p.appendChild(li.firstChild);
      if (!p.textContent && !p.querySelector('img, br')) p.innerHTML = '<br>';
      list.after(p);
      let after = p;
      nested.forEach((n) => {
        const copy = document.createElement(list.tagName);
        while (n.firstChild) copy.appendChild(n.firstChild);
        after.after(copy);
        after = copy;
      });
      if (rest.length) {
        const tail = list.cloneNode(false);
        rest.forEach((item) => tail.appendChild(item));
        after.after(tail);
      }
      li.remove();
      if (!list.children.length) list.remove();
      return p;
    }
    const rest = [];
    let next = li.nextElementSibling;
    while (next) {
      rest.push(next);
      next = next.nextElementSibling;
    }
    if (rest.length) {
      let own = [...li.children].find((c) => c.tagName === 'UL' || c.tagName === 'OL');
      if (!own) {
        own = document.createElement(list.tagName);
        li.appendChild(own);
      }
      rest.forEach((item) => own.appendChild(item));
    }
    parentItem.after(li);
    if (!list.children.length) list.remove();
    return li;
  }

  // ============ Table ============
  // Tab moves to the next cell (a new row after the last one), Shift+Tab to the previous one
  handleTableKeys(e, range) {
    if (e.key !== 'Tab') return false;
    const cell =
      range.startContainer.parentElement?.closest('td, th') ||
      (range.startContainer.nodeType === Node.ELEMENT_NODE &&
        range.startContainer.closest('td, th'));
    if (!cell || !this.richEditor.contains(cell)) return false;
    e.preventDefault();
    const table = cell.closest('table');
    const cells = [...table.querySelectorAll('td, th')];
    let index = cells.indexOf(cell) + (e.shiftKey ? -1 : 1);
    if (index < 0) return true;
    if (index >= cells.length) {
      const lastRow = cell.closest('tr');
      const row = lastRow.cloneNode(true);
      row.querySelectorAll('td, th').forEach((c) => {
        const td = document.createElement('td');
        td.setAttribute('style', c.getAttribute('style') || 'padding:6px');
        td.innerHTML = '<br>';
        c.replaceWith(td);
      });
      lastRow.after(row);
      this.placeCaret(row.firstElementChild, 0);
      this.trackContentChanges();
      return true;
    }
    this.placeCaretAtEnd(cells[index]);
    return true;
  }

  // ============ Blocks that are one piece (a divider, a code block, a table) ============
  // Backspace at the start of the line right after such a block (or Delete at the end of the line
  // right before it) does not delete it at once: the first press selects it (an outline shows
  // it), the second deletes it. Any other key or a click lets it go.
  atomicBlockNextTo(range, backwards) {
    if (!range.collapsed) return null;
    // The caret at the very start (or end) of whatever block it is in: a line, a heading, a quote,
    // a list or a task list (its first or last item)
    const top = this.topBlockOf(range.startContainer);
    if (!top || top.matches('hr, pre, table')) return null;
    const text = top.textContent.replace(new RegExp(ZW, 'g'), '');
    const offset = this.textOffsetIn(top, range);
    if (backwards ? offset !== 0 : offset < text.length) return null;
    const block = backwards ? top.previousElementSibling : top.nextElementSibling;
    return block && block.matches('hr, pre, table') ? block : null;
  }

  // An empty line (nothing but its line break)
  isEmptyLine(el) {
    return (
      el.tagName === 'P' &&
      !el.textContent.replace(new RegExp(ZW, 'g'), '').trim() &&
      !el.querySelector('img, hr, table, pre, input')
    );
  }

  // An empty line right after a code block or a table (Backspace) or right before one (Delete)
  // goes, as an empty line does anywhere else, and the caret goes into the block's edge: the
  // block is selected only from a line with text
  leaveEmptyLineByBlock(range, backwards) {
    if (!range.collapsed) return false;
    const line = this.topBlockOf(range.startContainer);
    if (!line || !this.isEmptyLine(line)) return false;
    const block = backwards ? line.previousElementSibling : line.nextElementSibling;
    if (!block || !block.matches('pre, table')) return false;
    line.remove();
    const spot = block.matches('pre')
      ? block.querySelector('code') || block
      : [...block.querySelectorAll('td, th')].at(backwards ? -1 : 0);
    if (!spot) return false;
    if (backwards) this.placeCaretAtEnd(spot);
    else this.placeCaret(spot, 0);
    this.trackContentChanges();
    return true;
  }

  selectAtomicBlock(block) {
    this.selectedBlock = block;
    let mark = this.blockSelectionMark;
    if (!mark) {
      mark = document.createElement('div');
      mark.className = 'block-selection';
      this.blockSelectionMark = mark;
    }
    const holder = this.richEditor.parentElement;
    holder.appendChild(mark);
    const box = block.getBoundingClientRect();
    const area = holder.getBoundingClientRect();
    mark.style.top = `${box.top - area.top + holder.scrollTop - 4}px`;
    mark.style.left = `${box.left - area.left + holder.scrollLeft - 4}px`;
    mark.style.width = `${box.width + 8}px`;
    mark.style.height = `${box.height + 8}px`;
    mark.hidden = false;
  }

  clearAtomicBlockSelection() {
    this.selectedBlock = null;
    if (this.blockSelectionMark) this.blockSelectionMark.hidden = true;
  }

  handleAtomicBlockKeys(e, range) {
    const selected = this.selectedBlock?.isConnected ? this.selectedBlock : null;
    if (e.key !== 'Backspace' && e.key !== 'Delete') {
      // Arrows, typing and anything else leave the block as it is
      if (selected && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key))
        this.clearAtomicBlockSelection();
      return false;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;
    if (selected) {
      // Second press: the selected block goes; the caret stays on its line
      e.preventDefault();
      this.clearAtomicBlockSelection();
      selected.remove();
      this.trackContentChanges();
      return true;
    }
    if (this.leaveEmptyLineByBlock(range, e.key === 'Backspace')) {
      e.preventDefault();
      return true;
    }
    const block = this.atomicBlockNextTo(range, e.key === 'Backspace');
    if (block) {
      e.preventDefault();
      this.selectAtomicBlock(block);
      return true;
    }
    return this.mergeTextLines(e, range);
  }

  // The text holder of a line the caret is in: a task's text, a list item (top-level, without a
  // list inside it) or a line of the note (paragraph, heading, quote)
  textUnitOf(node) {
    const el = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
    if (!el || !this.richEditor.contains(el)) return null;
    const label = el.closest('.checklist-item > label');
    if (label && label.closest('.checklist')?.parentElement === this.richEditor) return label;
    const li = el.closest('li');
    if (li) {
      return li.parentElement.parentElement === this.richEditor && !li.querySelector('ul, ol')
        ? li
        : null;
    }
    const top = this.topBlockOf(node);
    return this.isTextLine(top) ? top : null;
  }

  isTextLine(el) {
    return (
      !!el &&
      /^(P|H[1-6]|BLOCKQUOTE)$/.test(el.tagName) &&
      !el.querySelector('p, div, ul, ol, table, pre, blockquote, .checklist, img, hr')
    );
  }

  // The line next to a unit across its block's edge (null inside a list: the browser joins items)
  neighbourUnit(unit, backwards) {
    let block = unit;
    if (unit.matches('label')) {
      const item = unit.parentElement;
      if (backwards ? item.previousElementSibling : item.nextElementSibling) return null;
      block = item.parentElement;
    } else if (unit.matches('li')) {
      if (backwards ? unit.previousElementSibling : unit.nextElementSibling) return null;
      block = unit.parentElement;
    }
    const other = backwards ? block.previousElementSibling : block.nextElementSibling;
    if (!other) return null;
    if (this.isTextLine(other)) return other;
    if (other.matches('.checklist')) {
      const items = other.querySelectorAll(':scope > .checklist-item > label');
      return items[backwards ? items.length - 1 : 0] || null;
    }
    if (other.matches('ul, ol')) {
      const items = other.querySelectorAll(':scope > li');
      const li = items[backwards ? items.length - 1 : 0];
      return li && !li.querySelector('ul, ol') ? li : null;
    }
    return null;
  }

  // Backspace at the start of a line (or Delete at the end of one) joins it with the line across
  // the edge. The browser does it for plain lines and list items, but when a heading or a quote is
  // one of them it copies that line's look (size, weight, color) into the text as inline styles:
  // then the text alone moves, and the upper line keeps its kind.
  mergeTextLines(e, range) {
    if (!range.collapsed) return false;
    const backwards = e.key === 'Backspace';
    const unit = this.textUnitOf(range.startContainer);
    if (!unit) return false;
    const text = unit.textContent.replace(new RegExp(ZW, 'g'), '');
    const offset = this.textOffsetIn(unit, range);
    if (backwards ? offset !== 0 : offset < text.length) return false;
    const other = this.neighbourUnit(unit, backwards);
    if (!other) return false;
    const [upper, lower] = backwards ? [other, unit] : [unit, other];
    const styled = (el) => !!el.closest('h1, h2, h3, h4, h5, h6, blockquote');
    const lines = this.isTextLine(upper) && this.isTextLine(lower);
    // Delete before a task list brings its first task up, as it does with a list item
    const taskBelow = !backwards && lower.matches('label');
    if (!styled(upper) && !styled(lower) && !taskBelow) return false;
    e.preventDefault();
    const empty = (el) => !el.textContent.replace(new RegExp(ZW, 'g'), '').trim();
    // An empty line above gives its place (and kind) to the line below
    if (lines && empty(upper) && upper.tagName === 'P') {
      upper.replaceWith(lower);
      this.placeCaret(lower, 0);
      this.trackContentChanges();
      return true;
    }
    upper.querySelectorAll(':scope > br:last-child').forEach((br) => br.remove());
    const join = upper.childNodes.length;
    if (!empty(lower)) [...lower.childNodes].forEach((node) => upper.appendChild(node));
    // The lower line goes (its task, its item; a list or task list left empty too)
    const gone = lower.matches('label') ? lower.parentElement : lower;
    const holder = gone.parentElement;
    gone.remove();
    if (
      holder !== this.richEditor &&
      holder.matches('ul, ol, .checklist') &&
      !holder.children.length
    )
      holder.remove();
    if (!upper.childNodes.length) upper.innerHTML = '<br>';
    this.placeCaret(upper, Math.min(join, upper.childNodes.length));
    this.trackContentChanges();
    return true;
  }

  // ============ Getting past a block ============
  // The last line of the note needs a plain one after it: a block, a styled line, or a line that
  // ends in handwritten or highlighted words
  needsLineBelow(block) {
    return (
      block.matches(`${BLOCKS}, ${STYLED_LINES}`) ||
      !!block.lastChild?.matches?.('.hand-text, .hand-mark, .hand-ring')
    );
  }

  // ArrowDown/ArrowUp that cannot move (the caret is in the last/first block) makes a line there
  handleEdgeArrows(e) {
    if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || e.shiftKey) return;
    const range = this.caretRange();
    if (!range) return;
    const down = e.key === 'ArrowDown';
    const block = this.topBlockOf(range.startContainer);
    if (!block || !(down ? this.needsLineBelow(block) : block.matches(BLOCKS))) return;
    const edge = down ? this.richEditor.lastElementChild : this.richEditor.firstElementChild;
    if (block !== edge) return;
    // Compared as a place in the text: the browser may name the same place by another node
    const before = this.pointOffsetIn(this.richEditor, range);
    // Let the caret move inside the block first; only when it stayed put add the line
    setTimeout(() => {
      const now = this.caretRange();
      if (!now || this.pointOffsetIn(this.richEditor, now) !== before) return;
      const p = this.paragraphNextTo(block, !down);
      this.placeCaret(p, 0);
    }, 0);
  }

  // A click in the empty space below the last block puts the caret on a new line there
  handleClickBelow(e) {
    if (e.target !== this.richEditor) return;
    const last = this.richEditor.lastElementChild;
    if (!last || !this.needsLineBelow(last)) return;
    if (e.clientY <= last.getBoundingClientRect().bottom) return;
    e.preventDefault();
    const p = this.paragraphNextTo(last);
    this.placeCaret(p, 0);
  }

  // Text typed straight into the note (an empty note, or older notes) goes into a paragraph, so
  // every line is a block the line tools and shortcuts can work on
  wrapLooseLineAtCaret() {
    const range = this.caretRange();
    if (!range || this.topBlockOf(range.startContainer)) return;
    const offset = this.pointOffsetIn(this.richEditor, range);
    this.wrapLooseText();
    this.placeCaretAtPointOffset(this.richEditor, offset);
  }

  setupBlockEvents() {
    // New lines are paragraphs (the browser's default is <div>)
    document.execCommand('defaultParagraphSeparator', false, 'p');
    // The first keystroke in an empty note goes into a paragraph
    this.richEditor.addEventListener('beforeinput', (e) => {
      // A format turned on by its shortcut (Ctrl+B...) in an empty note: the line first, so the
      // format waits in it for the text
      if (e.inputType.startsWith('format')) {
        this.ensureEditorLine();
        return;
      }
      if (!e.inputType.startsWith('insert') || this.richEditor.firstElementChild) return;
      if (this.richEditor.textContent.trim()) return;
      this.richEditor.innerHTML = '<p><br></p>';
      this.placeCaret(this.richEditor.firstChild, 0);
    });
    this.richEditor.addEventListener('beforeinput', (e) => this.typeAfterHighlight(e));
    this.richEditor.addEventListener('input', () => this.repairBrokenChecklists(), true);
    this.richEditor.addEventListener('input', () => this.wrapLooseLineAtCaret(), true);
    // Any change can leave them: joining lines, typing over a selection that spans lines
    this.richEditor.addEventListener('input', () => this.dropRedundantSpans());
    this.richEditor.addEventListener('input', (e) => {
      if (!e.isComposing) this.dressEditorQuotes();
    });

    // Toolbar buttons keep the caret in the note (a pressed button would take the focus)
    document.querySelectorAll('.formatting-toolbar button').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => e.preventDefault());
    });

    // Runs before the other key handlers of the editor
    this.richEditor.addEventListener(
      'keydown',
      (e) => {
        const range = this.caretRange();
        if (range) {
          const handled =
            this.handleAtomicBlockKeys(e, range) ||
            this.handleCutLine(e, range) ||
            this.handleCodeKeys(e, range) ||
            this.handleChecklistKeys(e, range) ||
            this.handleListKeys(e, range) ||
            this.handleHandNoteKeys(e, range) ||
            this.handleQuoteKeys(e, range) ||
            this.handleTableKeys(e, range) ||
            this.handleIndentKeys(e, range);
          if (handled) {
            e.stopImmediatePropagation();
            return;
          }
        }
        this.handleEdgeArrows(e);
      },
      true
    );

    this.richEditor.addEventListener('mousedown', (e) => this.handleClickBelow(e));
    // A click or leaving the editor lets a selected block go
    this.richEditor.addEventListener('mousedown', () => this.clearAtomicBlockSelection());
    this.richEditor.addEventListener('blur', () => this.clearAtomicBlockSelection());

    // Clicking a task's text places the caret; only the box itself ticks it
    this.richEditor.addEventListener('click', (e) => {
      if (e.target.closest('.checklist-item label')) e.preventDefault();
    });
  }
}
