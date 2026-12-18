// Inserting content into the editor: images, code blocks, lists, tables, dates and pasted text

import { i18n } from '../i18n.js';

// What a note's copy carries on the clipboard besides plain text and HTML
const NOTE_CLIP = 'application/x-capnote-html';

export class EditorInsertFeature {
  // A picture in a .md file note lives in the file itself, as data in its Markdown image (the app's
  // uploads folder is not beside the file): an upload's name becomes its data
  async imageForFile(src) {
    const upload = String(src).match(/^capnote-file:\/\/upload\/(.+)$/);
    if (!upload) return src;
    let name;
    try {
      name = decodeURIComponent(upload[1]);
    } catch {
      name = upload[1];
    }
    const files = await window.electronAPI?.uploads?.read([name]);
    const data = files?.[name];
    if (!data) return src;
    const ext = (name.split('.').pop() || 'png').toLowerCase();
    const type = { jpg: 'jpeg', svg: 'svg+xml' }[ext] || ext;
    return `data:image/${type};base64,${data}`;
  }

  async insertImageAtSelection(src, name) {
    if (!this.richEditor) return;
    if (this.isLiveMarkdown?.()) src = await this.imageForFile(src);
    const img = document.createElement('img');
    img.src = src;
    img.alt = name || '';
    img.className = 'embedded-image';
    // On a scaled screen (125%, 150%...) a picture shown at its own size in CSS pixels is drawn
    // larger than it is and looks blurred: a new one is shown one image pixel to one screen pixel
    // (still no wider than the text)
    const dpr = window.devicePixelRatio || 1;
    if (dpr > 1) {
      img.addEventListener(
        'load',
        () => {
          if (img.style.width || !img.naturalWidth) return;
          img.style.width = `${Math.round(img.naturalWidth / dpr)}px`;
          this.trackContentChanges();
        },
        { once: true }
      );
    }

    const sel = window.getSelection();
    const range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    if (range && this.richEditor.contains(range.commonAncestorContainer)) {
      range.deleteContents();
      range.insertNode(img);
    } else {
      this.richEditor.appendChild(img);
    }

    // Wrap it with the resize handle and selection behaviour shared with loaded images
    this.ensureImageWrapper(img);

    // Continue typing after the image
    const wrapper = img.parentElement;
    const after = document.createRange();
    after.setStartAfter(wrapper);
    after.collapse(true);
    sel.removeAllRanges();
    sel.addRange(after);
  }

  // Ensure a given <img> element is wrapped in .img-wrap and has resize handlers
  ensureImageWrapper(img) {
    if (!img || !this.richEditor) return;
    let wrapper = img.parentElement;
    if (!wrapper || !wrapper.classList.contains('img-wrap')) {
      wrapper = document.createElement('span');
      wrapper.className = 'img-wrap';
      wrapper.contentEditable = 'false';
      img.replaceWith(wrapper);
      wrapper.appendChild(img);
    }
    // avoid wiring twice
    if (wrapper.dataset.resizeWired) return;
    wrapper.dataset.resizeWired = '1';

    // ensure handle exists
    let handle = wrapper.querySelector('.img-handle');
    if (!handle) {
      handle = document.createElement('span');
      handle.className = 'img-handle';
      wrapper.appendChild(handle);
    }

    // click to select
    wrapper.addEventListener('click', (e) => {
      e.stopPropagation();
      Array.from(this.richEditor.querySelectorAll('.img-wrap.selected')).forEach((n) =>
        n.classList.remove('selected')
      );
      wrapper.classList.add('selected');
    });

    // resize handling
    let isResizing = false;
    let startX = 0;
    let startW = 0;
    const imgEl = wrapper.querySelector('img');
    const onMouseMove = (ev) => {
      if (!isResizing) return;
      const dx = ev.clientX - startX;
      const newW = Math.max(24, startW + dx);
      if (imgEl) imgEl.style.width = newW + 'px';
    };
    const onMouseUp = () => {
      if (!isResizing) return;
      isResizing = false;
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      this.trackContentChanges();
    };
    handle.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      isResizing = true;
      startX = ev.clientX;
      startW = imgEl ? imgEl.getBoundingClientRect().width : 0;
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    });

    // ensure a single document click handler to deselect
    if (!this._imgDocListenerAdded) {
      this._imgDocListenerAdded = true;
      document.addEventListener('click', (e) => {
        if (!this.richEditor) return;
        Array.from(this.richEditor.querySelectorAll('.img-wrap.selected')).forEach((n) => {
          if (!n.contains(e.target)) n.classList.remove('selected');
        });
      });
      // A selected image goes with Delete or Backspace; the caret stays where it was
      document.addEventListener(
        'keydown',
        (e) => {
          if (e.key !== 'Delete' && e.key !== 'Backspace') return;
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          const picked = this.richEditor?.querySelector('.img-wrap.selected');
          if (!picked || !this.richEditor.offsetParent) return;
          const field = document.activeElement;
          if (field && field !== this.richEditor && field.closest('input, textarea, select'))
            return;
          e.preventDefault();
          e.stopPropagation();
          const caret = document.createRange();
          caret.setStartBefore(picked);
          caret.collapse(true);
          picked.remove();
          this.richEditor.focus();
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(caret);
          this.trackContentChanges();
        },
        true
      );
    }
  }

  upgradeImagesInEditor() {
    if (!this.richEditor) return;
    const imgs = Array.from(this.richEditor.querySelectorAll('img'));
    imgs.forEach((img) => {
      try {
        // If the image is already wrapped (saved HTML may include .img-wrap),
        // unwrap it so we can create a fresh wrapper and attach listeners.
        const parent = img.parentElement;
        if (parent && parent.classList && parent.classList.contains('img-wrap')) {
          try {
            // Replace the wrapper with the raw img node so ensureImageWrapper creates a new wrapper
            parent.replaceWith(img);
          } catch (unwrapErr) {
            // fallback: try to move the img out
            try {
              parent.parentNode.insertBefore(img, parent);
              parent.remove();
            } catch (e) {}
          }
        }
        this.ensureImageWrapper(img);
      } catch (e) {}
    });
  }

  insertCodeBlock() {
    // Insert a fenced code block at the current caret/selection in the appropriate editor.
    // Empty fenced block - caret will be placed inside the empty code area
    const fenceTemplate = '```language\n\n```\n';

    // If markdown editor is visible, insert into textarea at cursor
    if (this.markdownEditor && !this.markdownEditor.classList.contains('hidden')) {
      this.insertAtCursor(this.markdownEditor, fenceTemplate);
      // update preview if visible
      if (this.markdownPreview && !this.markdownPreview.classList.contains('hidden')) {
        this.renderMarkdownPreview(this.markdownEditor.value);
      }
      this.markdownEditor.focus();
      this.trackContentChanges();
      return;
    }

    // Otherwise, insert into rich contenteditable as a <pre><code> block on its own line
    if (this.richEditor) this.insertCodeBlockInRich();
  }

  insertAtCursor(textarea, text) {
    const start = textarea.selectionStart || 0;
    const end = textarea.selectionEnd || 0;
    const value = textarea.value || '';
    const before = value.substring(0, start);
    const after = value.substring(end);
    textarea.value = before + text + after;

    // If inserting a fenced code block, position caret inside the code area
    if (text.startsWith('```')) {
      // find position after the first newline following the opening fence
      const firstNewline = text.indexOf('\n');
      // place caret at the beginning of the code area (after the opening fence line)
      const caretPos = before.length + (firstNewline >= 0 ? firstNewline + 1 : 0);
      textarea.selectionStart = textarea.selectionEnd = caretPos;
    } else {
      // default: place caret at end of inserted text
      const caret = before.length + text.length;
      textarea.selectionStart = textarea.selectionEnd = caret;
    }

    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }

  insertDateTime(type) {
    const now = new Date();
    let text;

    if (type === 'date') {
      text = now.toLocaleDateString(this.getLocale(), {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } else {
      text = now.toLocaleTimeString(this.getLocale(), {
        hour: '2-digit',
        minute: '2-digit',
      });
    }

    this.insertTextAtCursor(text);
  }

  insertTextAtCursor(text) {
    // The text goes where the caret was in the note, even if a button took the focus
    this.restoreEditorSelection();
    this.richEditor.focus();
    if (!this.caretRange()) this.placeCaretAtEnd(this.richEditor);
    document.execCommand('insertText', false, text);
    this.captureEditorSelection();
    this.trackContentChanges();
  }

  // Images on the clipboard (a screenshot, an image copied from a page, or an image file copied in
  // the file manager) go into the uploads and into the note at the caret
  async pasteImages(files) {
    const extensions = { 'image/jpeg': 'jpg', 'image/svg+xml': 'svg' };
    for (const file of files) {
      let src = null;
      try {
        // A file copied in the file manager has a path: it is copied as a dropped file is
        src = await window.electronAPI.saveDroppedFile(file);
        if (!src) {
          // An image with no file of its own (a screenshot): its data is written to the uploads
          const ext = extensions[file.type] || file.type.split('/')[1]?.replace(/\W/g, '') || 'png';
          const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-pasted.${ext}`;
          const data = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(file);
          });
          if (await window.electronAPI.uploads.write({ [name]: data })) {
            src = `capnote-file://upload/${encodeURIComponent(name)}`;
          }
        }
      } catch (err) {
        console.error('Failed to paste image', err);
      }
      if (src) this.insertImageAtSelection(src, file.name || '');
    }
    this.trackContentChanges();
  }

  handlePaste(e) {
    e.preventDefault();
    // An image on the clipboard is pasted as an image (a copied web image also carries its text)
    const images = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (images.length) {
      this.pasteImages(images);
      return;
    }
    const text = e.clipboardData.getData('text/plain');

    // If there's no selection or no richEditor, fallback to default insert
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) {
      document.execCommand('insertText', false, text);
      this.trackContentChanges();
      return;
    }

    const range = sel.getRangeAt(0);
    // Check if we're pasting inside an existing <code> element
    const codeAncestor =
      range.startContainer.nodeType === Node.ELEMENT_NODE
        ? range.startContainer.closest && range.startContainer.closest('code')
        : range.startContainer.parentElement && range.startContainer.parentElement.closest('code');

    if (codeAncestor) {
      // Insert the plaintext into the current text node inside <code> preserving newlines
      e.preventDefault();
      let node = range.startContainer;
      let offset = range.startOffset;
      if (node.nodeType !== Node.TEXT_NODE) {
        // prefer an existing text node child or create one
        if (node.childNodes[offset] && node.childNodes[offset].nodeType === Node.TEXT_NODE) {
          node = node.childNodes[offset];
          offset = 0;
        } else {
          node = document.createTextNode('');
          range.insertNode(node);
          offset = 0;
        }
      }
      const before = node.nodeValue ? node.nodeValue.substring(0, offset) : '';
      const after = node.nodeValue ? node.nodeValue.substring(offset) : '';
      node.nodeValue = before + text + after;
      // place caret after pasted text
      const newRange = document.createRange();
      newRange.setStart(node, before.length + text.length);
      newRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(newRange);
      this.trackContentChanges();
      return;
    }

    // Copied from a note (lists, tasks, headings and all): pasted as it was
    const own = e.clipboardData.getData(NOTE_CLIP);
    if (own) {
      this.pasteNoteHtml(own);
      return;
    }

    // A table copied from a spreadsheet, a document or a page (or text with tabs between its columns)
    const pasted = this.pastedTableRows(e.clipboardData, text);
    if (pasted) {
      this.insertPastedTable(pasted);
      return;
    }

    // Addresses in it become links (when automatic formatting is on)
    if (this.pasteWithLinks?.(text)) return;

    // Insert pasted text as plain text (preserve newlines). Do NOT auto-create <pre><code> blocks.
    // Only special-case pasting when inside an existing <code> (handled above).
    // Use execCommand insertText to preserve simple plaintext insertion behavior in contenteditable.
    document.execCommand('insertText', false, text);
    this.trackContentChanges();
  }

  // The selection in the editor or the viewer as HTML for the clipboard: the list it is in is kept
  // around its items, ticked tasks stay ticked, the viewer's own buttons are left out
  selectionNoteHtml() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0).cloneRange();
    // Begun in a task's text and going past it: the task's box comes along
    const startEl =
      range.startContainer.nodeType === 1
        ? range.startContainer
        : range.startContainer.parentElement;
    const firstTask = startEl?.closest('.checklist-item');
    if (firstTask?.firstChild && !firstTask.contains(range.endContainer)) {
      range.setStartBefore(firstTask.firstChild);
    }
    const start = range.commonAncestorContainer;
    const el = start.nodeType === 1 ? start : start.parentElement;
    const root = el?.closest('#noteContentEditable, #viewerText');
    if (!root) return null;
    // A task ticked in the viewer is ticked by its property only: written to the copy
    root.querySelectorAll('input[type="checkbox"]').forEach((box) => {
      if (range.intersectsNode(box)) box.toggleAttribute('checked', box.checked);
    });
    const box = document.createElement('div');
    box.appendChild(range.cloneContents());
    const list = el.closest('ul, ol, .checklist');
    if (list && root.contains(list) && box.querySelector(':scope > li, :scope > .checklist-item')) {
      const wrap = list.cloneNode(false);
      wrap.append(...box.childNodes);
      box.appendChild(wrap);
    }
    box.querySelectorAll('.code-copy-btn').forEach((n) => n.remove());
    // The viewer's box around a code block is not the note's
    box.querySelectorAll('.code-block').forEach((n) => n.replaceWith(...n.childNodes));
    return box.innerHTML;
  }

  // Paste what was copied from a note; its tasks get ids of their own (the copied ones are in use)
  pasteNoteHtml(html) {
    const holder = document.createElement('div');
    holder.innerHTML = this.sanitizeHtml(html);
    const isBlock = (n) =>
      n.nodeType === 1 && /^(P|DIV|UL|OL|H[1-6]|PRE|BLOCKQUOTE|TABLE|HR|FIGURE)$/.test(n.nodeName);
    if (![...holder.childNodes].some(isBlock)) {
      // Words from inside a line: they go in at the caret
      document.execCommand('insertHTML', false, holder.innerHTML);
    } else {
      // Lines, lists and tasks go in as whole blocks after the caret's line (in place of it when
      // it is empty), so the first one is not merged into that line; loose words become a line
      const blocks = [];
      let loose = null;
      [...holder.childNodes].forEach((n) => {
        if (isBlock(n)) {
          loose = null;
          blocks.push(n);
        } else if (n.textContent.trim() || n.nodeName === 'IMG') {
          if (!loose) blocks.push((loose = document.createElement('p')));
          loose.appendChild(n);
        }
      });
      this.richEditor.focus();
      if (!this.caretRange()) this.placeCaretAtEnd(this.richEditor);
      const range = this.caretRange();
      if (!range.collapsed) range.deleteContents();
      const line = this.topBlockOf(range.endContainer);
      const empty =
        line &&
        /^(P|DIV|H[1-6])$/.test(line.tagName) &&
        !line.matches('.checklist') &&
        !line.textContent.replace(/\u200b/g, '').trim() &&
        !line.querySelector('img, input, table, hr');
      if (!line) this.richEditor.append(...blocks);
      else if (empty) line.replaceWith(...blocks);
      else line.after(...blocks);
      const last = blocks[blocks.length - 1];
      if (last) this.placeCaretAtEnd(last);
    }
    const seen = new Set();
    this.richEditor.querySelectorAll('.checklist-item > input[type="checkbox"]').forEach((box) => {
      if (box.id && !seen.has(box.id)) {
        seen.add(box.id);
        return;
      }
      const id = `cb-${this.newId()}`;
      box.id = id;
      const label = box.parentElement.querySelector(':scope > label');
      if (label) label.htmlFor = id;
      seen.add(id);
    });
    this.upgradeImagesInEditor?.();
    this.trackContentChanges();
  }

  // The rows (arrays of cell texts) of a table on the clipboard: the table of its HTML, else lines
  // whose columns are separated by tabs (as a spreadsheet copies them). Null when it is not one.
  pastedTableRows(data, text) {
    const html = data?.getData('text/html') || '';
    if (/<table[\s>]/i.test(html)) {
      const table = new DOMParser().parseFromString(html, 'text/html').querySelector('table');
      const rows = [...(table?.querySelectorAll('tr') || [])]
        .map((tr) =>
          [...tr.children]
            .filter((c) => /^T[DH]$/.test(c.tagName))
            .map((c) => c.textContent.replace(/\s+/g, ' ').trim())
        )
        .filter((cells) => cells.length);
      if (rows.length && Math.max(...rows.map((r) => r.length)) > 1) {
        return { rows, before: [], after: [] };
      }
    }
    // Lines with tabs; blank lines between them are skipped. Lines without tabs before the first
    // and after the last tabbed line stay text around the table; one inside it is not a table.
    const lines = String(text || '')
      .split(/\r?\n/)
      .filter((l) => l.trim());
    // A tab inside the line separates columns; a tab only at its start is indentation (code)
    const tabbed = lines.map((l, i) => (/\S[^\n]*\t/.test(l) ? i : -1)).filter((i) => i >= 0);
    if (tabbed.length < 2) return null;
    const first = tabbed[0];
    const last = tabbed[tabbed.length - 1];
    if (tabbed.length !== last - first + 1) return null;
    return {
      rows: lines.slice(first, last + 1).map((l) => l.split('\t').map((c) => c.trim())),
      before: lines.slice(0, first),
      after: lines.slice(last + 1),
    };
  }

  // The first row is the header; text that came with the table goes above and below it
  insertPastedTable({ rows, before = [], after = [] }) {
    const width = Math.max(...rows.map((r) => r.length));
    const cell = (tag, text) =>
      `<${tag} style="padding:6px;text-align:left">${this.escapeHtml(text) || '<br>'}</${tag}>`;
    const row = (cells, tag) =>
      `<tr>${Array.from({ length: width }, (_, i) => cell(tag, cells[i] || '')).join('')}</tr>`;
    const html =
      '<table class="inserted-table" border="1" style="border-collapse: collapse; width: 100%;">' +
      `<thead>${row(rows[0], 'th')}</thead><tbody>${rows
        .slice(1)
        .map((r) => row(r, 'td'))
        .join('')}</tbody></table>`;
    const table = this.insertBlockAtCaret(html);
    const line = (text) => {
      const p = document.createElement('p');
      p.textContent = text;
      return p;
    };
    if (table) {
      table.before(...before.map(line));
      table.after(...after.map(line));
    }
    this.captureEditorSelection();
    this.updateWordCount();
    this.trackContentChanges();
  }

  handleInsertTable() {
    // Read values from modal
    const rows = Math.max(1, parseInt(this.tableRowsInput?.value || '2', 10));
    const cols = Math.max(1, parseInt(this.tableColsInput?.value || '2', 10));
    const hasHeader = !!(this.tableHeaderCheckbox && this.tableHeaderCheckbox.checked);

    // Build simple table HTML
    let html =
      '<table class="inserted-table" border="1" style="border-collapse: collapse; width: 100%;">';
    if (hasHeader) {
      html += '<thead><tr>';
      for (let c = 0; c < cols; c++)
        html += `<th style="padding:6px;text-align:left">${i18n.t('templates.tableHeader', { n: c + 1 })}</th>`;
      html += '</tr></thead>';
    }
    html += '<tbody>';
    for (let r = 0; r < rows; r++) {
      html += '<tr>';
      for (let c = 0; c < cols; c++) html += `<td style="padding:6px"><br></td>`;
      html += '</tr>';
    }
    html += '</tbody></table>';

    // Insert on its own line at the caret, with a line below it, and start in the first cell
    const table = this.insertBlockAtCaret(html);
    const firstCell = table?.querySelector('td');
    if (firstCell) this.placeCaret(firstCell, 0);

    // Update word/char counts and mark note dirty
    this.captureEditorSelection();
    this.updateWordCount();
    this.trackContentChanges();
    // Close modal
    this.hideModal(this.tableModal);
  }

  // Enter inside code blocks, pasting and dropping files
  setupInsertEvents() {
    if (this.insertCodeBlockBtn)
      this.insertCodeBlockBtn.addEventListener('click', () => this.insertCodeBlock());

    // Allow Enter inside <code> blocks in rich editor to create newlines instead of splitting nodes
    this.richEditor.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        const range = sel.getRangeAt(0);
        const codeAncestor =
          range.startContainer.nodeType === Node.ELEMENT_NODE
            ? range.startContainer.closest && range.startContainer.closest('code')
            : range.startContainer.parentElement &&
              range.startContainer.parentElement.closest('code');
        // also detect a containing <pre> in case selection sits directly inside <pre>
        const preAncestor =
          range.startContainer.nodeType === Node.ELEMENT_NODE
            ? range.startContainer.closest && range.startContainer.closest('pre')
            : range.startContainer.parentElement &&
              range.startContainer.parentElement.closest('pre');
        if (codeAncestor || preAncestor) {
          // inside a <code> node. Allow exiting the code block via Ctrl/Cmd+Enter or
          // by pressing Enter on an empty line at the end of the code block.
          // If exit is requested, create a paragraph after the containing <pre> and move caret there.
          const isExitShortcut = e.ctrlKey || e.metaKey;
          // determine the text node and its content length
          let node = range.startContainer;
          let offset = range.startOffset;
          // If the user pressed Ctrl/Cmd+Enter, immediately exit the nearest <pre> by
          // inserting a paragraph after it. This avoids edge cases where selection
          // nodes are in unusual spots and makes the shortcut reliable.
          if (isExitShortcut) {
            e.preventDefault();
            try {
              // find a <pre> ancestor starting from the startContainer
              let findNode = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
              while (
                findNode &&
                findNode !== this.richEditor &&
                findNode.tagName &&
                findNode.tagName.toLowerCase() !== 'pre'
              ) {
                findNode = findNode.parentElement;
              }
              const resolvedPre =
                findNode && findNode.tagName && findNode.tagName.toLowerCase() === 'pre'
                  ? findNode
                  : null;
              const para = document.createElement('p');
              para.innerHTML = '<br>';
              if (resolvedPre && resolvedPre.parentNode) {
                if (resolvedPre.nextSibling)
                  resolvedPre.parentNode.insertBefore(para, resolvedPre.nextSibling);
                else resolvedPre.parentNode.appendChild(para);
              } else {
                // fallback: append to editor
                this.richEditor.appendChild(para);
              }
              const newSel = window.getSelection();
              const newRange = document.createRange();
              newRange.setStart(para, 0);
              newRange.collapse(true);
              newSel.removeAllRanges();
              newSel.addRange(newRange);
              this.richEditor.focus();
              this.trackContentChanges();
            } catch (err) {
              // ignore; allow other logic to try
            }
            return;
          }
          if (node.nodeType !== Node.TEXT_NODE) {
            if (node.childNodes[offset] && node.childNodes[offset].nodeType === Node.TEXT_NODE) {
              node = node.childNodes[offset];
              offset = 0;
            }
          }
          // otherwise we're inside a <code> node: insert a newline at the caret.
          // Only Ctrl/Cmd+Enter above exits the code block; plain Enter should reliably add a newline.
          e.preventDefault();
          try {
            // Ensure we operate on a text node if possible
            if (node.nodeType !== Node.TEXT_NODE) {
              // prefer a text child at the offset
              if (
                node.childNodes &&
                node.childNodes[offset] &&
                node.childNodes[offset].nodeType === Node.TEXT_NODE
              ) {
                node = node.childNodes[offset];
                offset = 0;
              } else {
                // try previous sibling text node
                let prev =
                  node.childNodes && node.childNodes[offset - 1]
                    ? node.childNodes[offset - 1]
                    : null;
                while (prev && prev.nodeType !== Node.TEXT_NODE)
                  prev = prev && prev.previousSibling ? prev.previousSibling : null;
                if (prev && prev.nodeType === Node.TEXT_NODE) {
                  node = prev;
                  offset = node.nodeValue ? node.nodeValue.length : 0;
                }
              }
            }

            // If we found or coerced to a text node, insert into it
            if (node && node.nodeType === Node.TEXT_NODE) {
              const text = node.nodeValue || '';
              const before = text.substring(0, offset);
              let after = text.substring(offset);
              // if the text after caret already begins with a ZWSP, avoid adding another
              const ZW = '\u200B';
              let insertMarker = ZW;
              if (after && after.startsWith(ZW)) insertMarker = '';
              node.nodeValue = before + '\n' + insertMarker + after;
              // place caret after the inserted newline (before the marker)
              const newRange = document.createRange();
              newRange.setStart(node, before.length + 1);
              newRange.collapse(true);
              sel.removeAllRanges();
              sel.addRange(newRange);
              this.trackContentChanges();
            } else {
              // fallback: append a text node with newline to the deepest codeAncestor and place caret after it
              const textNode = document.createTextNode('\n');
              // find a sensible insertion point: prefer range.insertNode if possible
              try {
                // if inserting a new line node, include a ZWSP so caret has a visible spot
                const ZW = '\u200B';
                if (!textNode.nodeValue || !textNode.nodeValue.startsWith('\n'))
                  textNode.nodeValue = '\n' + ZW;
                range.insertNode(textNode);
                // move caret after inserted node (position will be after the newline)
                range.setStartAfter(textNode);
                range.collapse(true);
                sel.removeAllRanges();
                sel.addRange(range);
              } catch (innerErr) {
                try {
                  // fallback to appending to codeAncestor
                  (codeAncestor || this.richEditor).appendChild(textNode);
                  const newRange2 = document.createRange();
                  newRange2.setStartAfter(textNode);
                  newRange2.collapse(true);
                  sel.removeAllRanges();
                  sel.addRange(newRange2);
                } catch (finalErr) {
                  // as a last resort, insert a paragraph after the pre (exit behavior)
                  try {
                    const para = document.createElement('p');
                    para.innerHTML = '<br>';
                    const resolvedPre =
                      preAncestor ||
                      (codeAncestor &&
                        (codeAncestor.closest
                          ? codeAncestor.closest('pre')
                          : codeAncestor.parentElement));
                    if (resolvedPre && resolvedPre.parentNode) {
                      if (resolvedPre.nextSibling)
                        resolvedPre.parentNode.insertBefore(para, resolvedPre.nextSibling);
                      else resolvedPre.parentNode.appendChild(para);
                    } else {
                      this.richEditor.appendChild(para);
                    }
                    const newSel = window.getSelection();
                    const newRange3 = document.createRange();
                    newRange3.setStart(para, 0);
                    newRange3.collapse(true);
                    newSel.removeAllRanges();
                    newSel.addRange(newRange3);
                  } catch (err) {}
                }
              }
              this.trackContentChanges();
            }
          } catch (err) {
            // ignore insertion failures and allow normal behavior as a fallback
          }
        }
      }
    });

    this.richEditor.addEventListener('paste', (e) => this.handlePaste(e));

    // Copying from a note keeps its lists and tasks: they are on the clipboard as the note's HTML
    // (pasted into a note as they were; elsewhere as plain text)
    const copyNote = (e, cut) => {
      const html = this.selectionNoteHtml();
      if (html === null) return;
      e.preventDefault();
      e.clipboardData.setData('text/plain', window.getSelection().toString());
      e.clipboardData.setData('text/html', html);
      e.clipboardData.setData(NOTE_CLIP, html);
      if (cut && this.richEditor.contains(window.getSelection().anchorNode)) {
        document.execCommand('delete');
      }
    };
    document.addEventListener('copy', (e) => copyNote(e, false));
    document.addEventListener('cut', (e) => copyNote(e, true));

    // Drag & drop support: accept files/images dropped into the rich editor
    this.richEditor.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      this.richEditor.classList.add('drag-over');
    });

    this.richEditor.addEventListener('dragleave', (e) => {
      this.richEditor.classList.remove('drag-over');
    });

    this.richEditor.addEventListener('drop', async (e) => {
      e.preventDefault();
      this.richEditor.classList.remove('drag-over');
      const dt = e.dataTransfer;
      if (!dt || !dt.files || dt.files.length === 0) return;
      const isImage = (f) =>
        (f.type || '').toLowerCase().startsWith('image/') ||
        /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(f.name);
      const all = [...dt.files];
      // Other files are attached to the note (its "Ekler"), images go into the text
      const others = all.filter((f) => !isImage(f));
      if (others.length && this.canAttachFiles(this.currentNote)) {
        this.dropNoteFiles(this.currentNote, others);
      }
      const images = this.canAttachFiles(this.currentNote) ? all.filter(isImage) : all;
      for (let i = 0; i < images.length; i++) {
        const f = images[i];
        try {
          // ask main process to copy file into app uploads and return a file:// URL
          const saved = await window.electronAPI.saveDroppedFile(f);
          if (!saved) continue;
          // decide how to insert: if image mime type, insert <img>, otherwise insert link
          const lower = (f.type || '').toLowerCase();
          if (lower.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(f.name)) {
            this.insertImageAtSelection(saved, f.name);
          } else {
            const a = document.createElement('a');
            a.href = saved;
            a.textContent = f.name;
            a.target = '_blank';
            try {
              const sel = window.getSelection();
              if (
                sel &&
                sel.rangeCount &&
                this.richEditor.contains(sel.getRangeAt(0).commonAncestorContainer)
              ) {
                const range = sel.getRangeAt(0);
                range.deleteContents();
                range.insertNode(a);
                range.setStartAfter(a);
                range.collapse(true);
                sel.removeAllRanges();
                sel.addRange(range);
              } else {
                this.richEditor.appendChild(a);
              }
            } catch (err) {
              this.richEditor.appendChild(a);
            }
          }
          this.trackContentChanges();
        } catch (err) {
          console.error('Drop handling failed for', f, err);
        }
      }
    });
  }
}
