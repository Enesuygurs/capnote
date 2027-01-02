// Formatting toolbar: colors, styles and alignment

import { i18n } from '../i18n.js';

// The colors to choose from: for the text, and (thinner) behind it
const TEXT_INKS = [
  ['red', '#dc2626'],
  ['orange', '#ea580c'],
  ['green', '#16a34a'],
  ['sky', '#0284c7'],
  ['blue', '#2563eb'],
  ['violet', '#7c3aed'],
  ['pink', '#db2777'],
];
const MARK_INKS = [
  ['yellow', '#eab308'],
  ['orange', '#ea580c'],
  ['green', '#16a34a'],
  ['sky', '#0284c7'],
  ['blue', '#2563eb'],
  ['violet', '#7c3aed'],
  ['pink', '#db2777'],
];
const inksOf = (command) => (command === 'color' ? TEXT_INKS : MARK_INKS);
// The colors picked by hand last, kept for each of the two
const RECENT_COLORS = 8;
const recentKey = (command) => `capnote.recentColors.${command}`;
const HIGHLIGHT_ALPHA = '42';
// A color nobody picks: given to text to take its color away again
const NO_COLOR = 'rgb(1, 2, 3)';

export class EditorFormattingFeature {
  // The color menu: a row of colors for the text and one for behind it, each starting with the way
  // back to none and followed by those picked by hand last; under them a picker for any other
  setupColorMenus() {
    const popover = document.querySelector('#textColorMenu .toolbar-popover');
    if (!popover) return;
    const pickers = [...popover.querySelectorAll('.color-picker')];
    const part = (command, heading) => `
      <span class="color-heading" data-i18n="toolbar.${heading}"></span>
      <div class="color-part" data-command="${command}">
        <div class="color-grid"></div>
        <div class="color-grid color-recent hidden"></div>
      </div>`;
    const other = (label) => `
      <label class="color-other">
        <i class="tool-icon tool-drop"></i>
        <span data-i18n="toolbar.${label}"></span>
      </label>`;
    popover.innerHTML = `
      ${part('color', 'textColors')}
      ${part('backgroundColor', 'markColors')}
      <div class="color-actions">${other('otherTextColor')}${other('otherMarkColor')}</div>`;
    popover.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = i18n.t(el.dataset.i18n);
    });
    popover.querySelectorAll('.color-other').forEach((row, i) => row.appendChild(pickers[i]));
    ['color', 'backgroundColor'].forEach((command, i) => {
      popover
        .querySelector(`[data-command="${command}"] .color-grid`)
        .append(
          this.plainSwatch(command),
          ...inksOf(command).map(([name, value]) =>
            this.colorSwatch(
              command,
              value,
              command === 'color' ? value : value + HIGHLIGHT_ALPHA,
              name
            )
          )
        );
      pickers[i].addEventListener('change', () => this.keepRecentColor(command, pickers[i].value));
      this.renderRecentColors(command);
    });
    // A color taken away with nothing selected: what is typed next goes without it
    this.richEditor?.addEventListener('input', () => {
      if (!this._colorCleared) return;
      this._colorCleared = false;
      this.dropMarkedColor();
    });
  }

  // The first of a row: no color of its own, or nothing behind the text
  plainSwatch(command) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'format-btn color-swatch color-plain';
    btn.dataset.i18nTitle = `toolbar.${command === 'color' ? 'plainColor' : 'noHighlight'}`;
    btn.title = i18n.t(btn.dataset.i18nTitle);
    btn.innerHTML = '<b>A</b>';
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => {
      this.clearColor(command);
      this.updateFormatPanelFromSelection();
    });
    return btn;
  }

  // A color to choose: a letter in it, or a letter gone over with it
  colorSwatch(command, value, applied, name) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'format-btn color-swatch';
    btn.dataset.color = value;
    if (name) btn.dataset.i18nTitle = `toolbar.${name}`;
    btn.title = name ? i18n.t(btn.dataset.i18nTitle) : value;
    btn.style.setProperty('--swatch', value);
    btn.innerHTML = '<b>A</b>';
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => {
      this.applyFormat(command, applied);
      this.updateFormatPanelFromSelection();
    });
    return btn;
  }

  recentColors(command) {
    try {
      const kept = JSON.parse(localStorage.getItem(recentKey(command)) || '[]');
      return kept.filter((color) => /^#[0-9a-f]{6}$/i.test(color)).slice(0, RECENT_COLORS);
    } catch {
      return [];
    }
  }

  keepRecentColor(command, value) {
    if (inksOf(command).some(([, ink]) => ink === value)) return;
    const kept = [value, ...this.recentColors(command).filter((color) => color !== value)];
    localStorage.setItem(recentKey(command), JSON.stringify(kept.slice(0, RECENT_COLORS)));
    this.renderRecentColors(command);
  }

  renderRecentColors(command) {
    const box = document.querySelector(`[data-command="${command}"] .color-recent`);
    if (!box) return;
    const kept = this.recentColors(command);
    box.classList.toggle('hidden', !kept.length);
    box.replaceChildren(...kept.map((value) => this.colorSwatch(command, value, value)));
  }

  // Takes the color of the selected text (or what is behind it) away, so it follows the theme
  clearColor(command) {
    this.restoreEditorSelection();
    this.richEditor.focus();
    this.ensureEditorLine();
    document.execCommand('styleWithCSS', false, true);
    document.execCommand(command === 'color' ? 'foreColor' : 'hiliteColor', false, NO_COLOR);
    document.execCommand('styleWithCSS', false, false);
    // Nothing selected: the caret keeps the mark until something is typed
    this._colorCleared = !!window.getSelection()?.isCollapsed;
    if (this._colorCleared) return;
    this.dropMarkedColor();
    this.trackContentChanges();
    this.captureEditorSelection();
  }

  // The marked color leaves the text; an element left with nothing of its own goes too
  dropMarkedColor() {
    const selection = window.getSelection();
    const range = selection.rangeCount ? selection.getRangeAt(0) : null;
    const ends = range && [
      range.startContainer,
      range.startOffset,
      range.endContainer,
      range.endOffset,
    ];
    this.richEditor.querySelectorAll('font[color="#010203"]').forEach((el) => {
      el.removeAttribute('color');
      if (!el.attributes.length) el.replaceWith(...el.childNodes);
    });
    this.richEditor.querySelectorAll('[style]').forEach((el) => {
      ['color', 'backgroundColor'].forEach((property) => {
        if (el.style[property] === NO_COLOR) el.style[property] = '';
      });
      if (el.getAttribute('style')) return;
      el.removeAttribute('style');
      if (el.tagName === 'SPAN' && !el.attributes.length) el.replaceWith(...el.childNodes);
    });
    if (ends?.[0].isConnected && ends[2].isConnected) {
      selection.setBaseAndExtent(
        ends[0],
        Math.min(ends[1], ends[0].length ?? ends[0].childNodes.length),
        ends[2],
        Math.min(ends[3], ends[2].length ?? ends[2].childNodes.length)
      );
    }
  }

  // The color button (the bar under its letter, and what is behind the letter) and the alignment
  // button's icon: how the text at the caret is
  showFormatState({ color = '', background = '' } = {}) {
    const ink = document.querySelector('#textColorMenu .format-ink');
    ink?.querySelector('u').style.setProperty('background', color || '');
    ink?.querySelector('b').style.setProperty('background', background || '');
    // The color at the caret is marked in its menu
    const mark = (command, current) => {
      const hex = current ? this.rgbToHex(current)?.slice(0, 7).toLowerCase() : null;
      document.querySelectorAll(`[data-command="${command}"] .color-swatch`).forEach((btn) => {
        btn.classList.toggle('is-current', (btn.dataset.color || null) === (hex || null));
      });
    };
    mark('color', color);
    mark('backgroundColor', background);
    this.showAlignment();
  }

  showAlignment() {
    const icon = document.querySelector('#alignMenu .align-icon');
    const align = document.querySelector('.format-btn[data-align].active')?.dataset.align;
    if (icon) icon.className = `tool-icon tool-${align || 'left'} align-icon`;
  }

  setupFormattingToolbar() {
    this.setupColorMenus();
    // Text color with debounce for performance
    let colorDebounceTimer;
    this.textColor.addEventListener('input', (e) => {
      clearTimeout(colorDebounceTimer);
      colorDebounceTimer = setTimeout(() => {
        this.applyFormat('color', e.target.value);
      }, 50);
    });

    // Also apply on change (when picker is closed/committed)
    this.textColor.addEventListener('change', (e) => {
      clearTimeout(colorDebounceTimer);
      this.applyFormat('color', e.target.value);
    });

    // Background color with debounce for performance
    let bgColorDebounceTimer;
    this.bgColor.addEventListener('input', (e) => {
      clearTimeout(bgColorDebounceTimer);
      bgColorDebounceTimer = setTimeout(() => {
        this.applyFormat('backgroundColor', e.target.value);
      }, 50);
    });

    // Also apply on change (when picker is closed/committed)
    this.bgColor.addEventListener('change', (e) => {
      clearTimeout(bgColorDebounceTimer);
      this.applyFormat('backgroundColor', e.target.value);
    });

    // Format buttons
    document.querySelectorAll('.format-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const format = e.target.closest('button').dataset.format;
        const align = e.target.closest('button').dataset.align;
        const heading = e.target.closest('button').dataset.heading;

        if (heading) {
          this.toggleHeading(heading);
        } else if (format) {
          this.toggleFormat(format);
        } else if (align) {
          this.applyAlignment(align);
        }
      });
    });

    // Insert buttons
    document
      .getElementById('insertDate')
      .addEventListener('click', () => this.insertDateTime('date'));
    document
      .getElementById('insertTime')
      .addEventListener('click', () => this.insertDateTime('time'));

    // Browse image button opens hidden file input
    if (this.browseImageBtn && this.browseImageInput) {
      this.browseImageBtn.addEventListener('click', () => this.browseImageInput.click());
      this.browseImageInput.addEventListener('change', async (e) => {
        const files = e.target.files || [];
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          try {
            const saved = await window.electronAPI.saveDroppedFile(f);
            if (!saved) continue;
            this.insertImageAtSelection(saved, f.name);
            this.trackContentChanges();
          } catch (err) {
            console.error('Failed to save browsed image', err);
          }
        }
        // reset input so same file can be selected again
        e.target.value = '';
      });
    }

    // Reminder event listeners
    if (this.setReminderBtn) {
      this.setReminderBtn.addEventListener('click', () => this.addReminder());
    }

    // Todos event listeners
    if (this.todosNav) {
      this.todosNav.addEventListener('click', () => this.showTodosScreen());
    }

    // The bell: the reminders page (came due and to come)
    this.remindersNav?.addEventListener('click', () => this.showRemindersScreen());

    // Mark all as read button
    if (this.markAllReadBtn) {
      this.markAllReadBtn.addEventListener('click', () => this.markAllNotificationsRead());
    }

    // Sidebar toggle
    this.toggleSidebarBtn?.addEventListener('click', () => this.toggleEditorSidebar());

    // List buttons
    document.getElementById('insertList').addEventListener('click', () => this.insertList('ul'));
    document
      .getElementById('insertChecklist')
      .addEventListener('click', () => this.insertChecklist());
    document
      .getElementById('insertNumberedList')
      .addEventListener('click', () => this.insertList('ol'));
  }

  // An empty note has no line yet: it gets its empty line before a format is turned on, with the
  // caret in it. (Made by the first keystroke instead, the line would drop the format waiting
  // for the text: bold, underline... turned on in a new note did nothing.)
  ensureEditorLine() {
    const ed = this.richEditor;
    if (ed.firstElementChild || ed.textContent.trim()) return;
    ed.innerHTML = '<p><br></p>';
    this.placeCaret(ed.firstChild, 0);
  }

  // Format methods
  applyFormat(command, value) {
    this.restoreEditorSelection();
    this.richEditor.focus();
    this.ensureEditorLine();

    try {
      if (command === 'color') {
        document.execCommand('foreColor', false, value);
      } else if (command === 'backgroundColor') {
        // Use modern approach for background color for better reliability
        this.applyBackgroundColor(value);
      } else {
        document.execCommand(command, false, value);
      }
    } catch (e) {
      console.warn('Format command failed:', command, e);
    }

    this.updateFormatButtons();
    this.captureEditorSelection();
  }

  // Give the selected text a style, a piece of text at a time inside its own line, so lines, list
  // items and tasks keep their shape (wrapping the whole selection in one element breaks them)
  styleSelectedText(property, value, className = '') {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return false;
    const range = selection.getRangeAt(0);
    if (range.collapsed || !this.richEditor.contains(range.commonAncestorContainer)) return false;
    const root =
      range.commonAncestorContainer.nodeType === Node.TEXT_NODE
        ? range.commonAncestorContainer.parentNode
        : range.commonAncestorContainer;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!range.intersectsNode(n) || !n.data.length) continue;
      // Spaces between blocks (in a list, between tasks) are not text of a line
      if (!n.data.trim() && n.parentElement?.matches('ul, ol, .checklist, .checklist-item'))
        continue;
      nodes.push(n);
    }
    if (!nodes.length) return false;
    // A mark hugs its words: the spaces at the ends of the selection (a double-click takes the one
    // after the word) stay outside it
    const isSpace = (node, at) => !!className && /\s/.test(node.data[at] || '');
    const spans = [];
    nodes.forEach((node) => {
      let piece = node;
      let start = node === range.startContainer ? range.startOffset : 0;
      let end = node === range.endContainer ? range.endOffset : node.length;
      if (node === nodes[0]) while (start < end && isSpace(node, start)) start++;
      if (node === nodes[nodes.length - 1]) while (end > start && isSpace(node, end - 1)) end--;
      if (end <= start) return;
      if (end < piece.length) piece.splitText(end);
      if (start > 0) piece = piece.splitText(start);
      // Text that is all of a span with this style already: the span takes the new value
      const parent = piece.parentElement;
      if (
        !className &&
        parent?.tagName === 'SPAN' &&
        parent.style[property] &&
        parent.childNodes.length === 1 &&
        this.richEditor.contains(parent)
      ) {
        parent.style[property] = value;
        spans.push(parent);
        return;
      }
      const span = document.createElement('span');
      if (className) span.className = className;
      else span.style[property] = value;
      piece.replaceWith(span);
      span.appendChild(piece);
      spans.push(span);
    });
    if (!spans.length) return false;
    const after = document.createRange();
    after.setStartBefore(spans[0]);
    after.setEndAfter(spans[spans.length - 1]);
    selection.removeAllRanges();
    selection.addRange(after);
    this.trackContentChanges();
    return true;
  }

  applyBackgroundColor(colorValue) {
    // Ensure editor has focus and selection is restored
    if (!this.richEditor) return;

    this.richEditor.focus();

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);

    // Nothing selected: what is typed next gets the color, as it does with the text color
    if (range.collapsed) {
      document.execCommand('styleWithCSS', false, true);
      document.execCommand('hiliteColor', false, colorValue);
      document.execCommand('styleWithCSS', false, false);
      return;
    }

    try {
      this.styleSelectedText('backgroundColor', colorValue);
    } catch (e) {
      console.warn('Background color application failed:', e);
      // Don't use fallback for checkboxes - it will also break them
    }
  }

  toggleFormat(command) {
    this.restoreEditorSelection();
    this.richEditor.focus();
    this.ensureEditorLine();
    document.execCommand(command);
    this.updateFormatButtons();
    this.captureEditorSelection();
  }

  // Every line the selection touches is aligned as a whole: a paragraph (with its line breaks),
  // a heading, a quote, a list item, a task or a table cell. Done by hand: the browser's command
  // put a paragraph inside a paragraph split by line breaks.
  applyAlignment(align) {
    this.restoreEditorSelection();
    this.richEditor.focus();
    this.ensureEditorLine();
    const range = this.caretRange();
    if (!range) return;
    const ed = this.richEditor;
    const UNIT = 'li, .checklist-item, td, th';
    const unitOf = (node) => {
      const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
      const inner = el?.closest(UNIT);
      if (inner && ed.contains(inner)) return inner;
      const top = this.topBlockOf(node);
      return top && !top.matches('ul, ol, .checklist, table, hr') ? top : null;
    };
    const units = new Set();
    if (range.collapsed) {
      const unit = unitOf(range.startContainer);
      if (unit) units.add(unit);
    } else {
      const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!range.intersectsNode(n)) continue;
        if (n.nodeType === Node.TEXT_NODE && !n.data.trim()) continue;
        if (n.nodeType === Node.ELEMENT_NODE && !n.matches('img, br')) continue;
        const unit = unitOf(n);
        if (unit) units.add(unit);
      }
    }
    units.forEach((unit) => {
      if (align === 'left') unit.style.removeProperty('text-align');
      else unit.style.textAlign = align;
      if (!unit.getAttribute('style')) unit.removeAttribute('style');
    });
    this.trackContentChanges();
    this.captureEditorSelection();
    // Refresh format panel to ensure buttons reflect new state
    this.updateFormatPanelFromSelection();
  }

  // A note opening in the editor starts with a clean toolbar: nothing bold or underlined, the
  // text aligned left, plain text, the default colors and every list and menu closed. The buttons
  // otherwise only follow the caret, so the previous note's state would stay on them.
  resetToolbarState() {
    document
      .querySelectorAll('.format-btn[data-format]')
      .forEach((btn) => btn.classList.remove('active'));
    document.querySelectorAll('.format-btn[data-align]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.align === 'left');
    });
    this.showLineTools?.({});
    if (this.textColor) this.textColor.value = '#363636';
    if (this.bgColor) this.bgColor.value = '#ffffff';
    this._colorCleared = false;
    this.showFormatState();
    this.closeAllDropdowns();
    this.closeToolbarMenus?.();
  }

  updateFormatButtons() {
    document.querySelectorAll('.format-btn').forEach((btn) => {
      const format = btn.dataset.format;
      if (format) {
        let isActive = document.queryCommandState(format);
        // A heading is bold by itself: only what was made bold in it counts
        if (format === 'bold' && isActive && this.caretHeading?.()) {
          const at = this.caretRange()?.startContainer;
          const el = at?.nodeType === Node.ELEMENT_NODE ? at : at?.parentElement;
          isActive = !!el?.closest('b, strong');
        }
        btn.classList.toggle('active', isActive);
      }
    });
  }

  updateFormatPanelFromSelection() {
    this.updateLineTools?.();
    // Leave the inputs alone while the editor is empty
    if (!this.richEditor || !this.richEditor.innerText.trim()) return;
    const selection = window.getSelection();
    if (selection.rangeCount === 0) return;

    try {
      // Update format buttons
      this.updateFormatButtons();

      // Get the selected node or parent node
      const range = selection.getRangeAt(0);
      const node =
        range.commonAncestorContainer.nodeType === Node.TEXT_NODE
          ? range.commonAncestorContainer.parentNode
          : range.commonAncestorContainer;

      // Update text color and background color pickers based on selection
      try {
        // The colors are those of the first text selected: the selection can lie around its span
        let inked = node;
        if (!range.collapsed) {
          const texts = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
          let text = texts.nextNode();
          while (
            text &&
            (!range.intersectsNode(text) ||
              (text === range.startContainer && range.startOffset === text.length))
          )
            text = texts.nextNode();
          inked = text?.parentElement || node;
        }
        const computedColor = window.getComputedStyle(inked).color;
        // Update alignment buttons based on computed text alignment
        try {
          const textAlign = window.getComputedStyle(node).textAlign || 'left';
          document.querySelectorAll('.format-btn[data-align]').forEach((btn) => {
            const align = btn.dataset.align;
            btn.classList.toggle('active', align === textAlign);
          });
        } catch (e) {
          // ignore alignment update errors
        }

        // Walk up ancestors to find a visible (non-transparent) background
        let bgNode = inked;
        let bgColor = null;
        let background = '';
        while (bgNode && bgNode !== this.richEditor && bgNode !== document.documentElement) {
          const candidate = window.getComputedStyle(bgNode).backgroundColor;
          const hex = this.rgbToHex(candidate);
          if (hex) {
            bgColor = hex;
            background = candidate;
            break;
          }
          bgNode = bgNode.parentElement;
        }

        // If not found on ancestors, check editor background
        if (!bgColor) {
          const editorBg = window.getComputedStyle(this.richEditor).backgroundColor;
          bgColor = this.rgbToHex(editorBg) || '#ffffff';
        }

        const textHex = this.rgbToHex(computedColor) || '#363636';

        if (this.textColor && textHex) this.textColor.value = textHex;
        if (this.bgColor && bgColor) this.bgColor.value = bgColor;
        // The text's own color only: the theme's (of a heading, a quote) is not one
        let colored = inked;
        while (
          colored &&
          colored !== this.richEditor &&
          !colored.style?.color &&
          !colored.getAttribute?.('color')
        )
          colored = colored.parentElement;
        const own = colored && colored !== this.richEditor && this.richEditor.contains(colored);
        this.showFormatState({
          color: own ? computedColor : '',
          background,
        });
      } catch (e) {
        // ignore if any issue reading computed styles
      }
    } catch (e) {
      console.warn('Error updating format panel:', e);
    }
  }

  updateCustomDropdown(dropdownId, value) {
    const dropdown = document.getElementById(dropdownId);
    if (!dropdown) return;

    const selectSelected = dropdown.querySelector('.select-selected');
    const selectItems = dropdown.querySelectorAll('.select-item');

    // Find the matching option and update
    selectItems.forEach((item) => {
      item.classList.remove('active');
      if (item.dataset.value === value) {
        item.classList.add('active');
        selectSelected.textContent = item.textContent;
      }
    });
  }

  setupCustomDropdown() {
    // Setup all custom dropdowns
    const customSelects = document.querySelectorAll('.custom-select');

    customSelects.forEach((customSelect) => {
      const selectSelected = customSelect.querySelector('.select-selected');
      const selectItems = customSelect.querySelector('.select-items');
      const selectOptions = customSelect.querySelectorAll('.select-item');

      // Toggle dropdown
      selectSelected.addEventListener('mousedown', () => {
        this.captureEditorSelection();
      });

      selectSelected.addEventListener('click', (e) => {
        e.stopPropagation();

        // Check current state before closing all dropdowns
        const isCurrentlyHidden = selectItems.classList.contains('select-hide');

        // Close all dropdowns first
        this.closeAllDropdowns();

        // If this dropdown was closed, open it
        if (isCurrentlyHidden) {
          selectItems.classList.remove('select-hide');
          selectSelected.classList.add('select-arrow-active');
        }
        // If it was open, closeAllDropdowns() already closed it
      });

      // Handle option selection
      selectOptions.forEach((option) => {
        option.addEventListener('click', (e) => {
          e.stopPropagation();
          const text = option.textContent;

          // Update selected text
          selectSelected.textContent = text;

          // Update active class
          selectOptions.forEach((opt) => opt.classList.remove('active'));
          option.classList.add('active');

          // Close dropdown
          selectItems.classList.add('select-hide');
          selectSelected.classList.remove('select-arrow-active');
        });
      });
    });

    // Close dropdown when clicking outside
    document.addEventListener('click', () => {
      this.closeAllDropdowns();
    });
  }

  closeAllDropdowns() {
    const selectItems = document.querySelectorAll('.select-items');
    const selectSelected = document.querySelectorAll('.select-selected');

    selectItems.forEach((item) => item.classList.add('select-hide'));
    selectSelected.forEach((selected) => selected.classList.remove('select-arrow-active'));
  }
}
