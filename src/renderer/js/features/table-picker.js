// A new table's size, picked on a grid of squares under the "Insert" button (or under the line where
// "/" was typed): the pointer or the arrow keys mark the rows and columns, a click or Enter puts the
// table in the note. Tab in the last cell adds more rows; eight columns are the most.

import { i18n } from '../i18n.js';

const ROWS = 6;
const COLS = 8;

export class TablePickerFeature {
  // from: 'bar' (under the Insert button) or 'caret' (under the caret's line)
  openTablePicker(from = 'bar') {
    const picker = this.tablePicker;
    if (!picker) return;
    this.captureEditorSelection();
    this.markTableSize(3, 3);
    picker.classList.remove('hidden');
    if (from === 'caret') {
      const range = this.savedSelection;
      const node = range?.startContainer;
      const line = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
      const rect = range?.getClientRects()[0] || line?.getBoundingClientRect();
      const below = (rect?.bottom || 0) + 4;
      // Over the line where there is no room under it
      const over = below + picker.offsetHeight > window.innerHeight - 8;
      this.positionMenu(picker, rect?.left || 0, over ? rect.top - picker.offsetHeight - 4 : below);
    } else {
      const rect = document
        .querySelector('#insertMenu .toolbar-menu-trigger')
        .getBoundingClientRect();
      this.positionMenu(picker, rect.right - picker.offsetWidth, rect.bottom + 6);
    }
    this.tablePickerGrid.focus({ preventScroll: true });
  }

  // back: the caret returns to where it was in the note
  closeTablePicker({ back = false } = {}) {
    if (!this.tablePicker || this.tablePicker.classList.contains('hidden')) return;
    this.tablePicker.classList.add('hidden');
    if (!back) return;
    this.richEditor.focus({ preventScroll: true });
    this.restoreEditorSelection();
  }

  markTableSize(rows, cols) {
    this.tableSize = {
      rows: Math.min(ROWS, Math.max(1, rows)),
      cols: Math.min(COLS, Math.max(1, cols)),
    };
    const size = this.tableSize;
    // A table of one row has no heading row
    const header = this.tablePickerHeader.checked && size.rows > 1;
    [...this.tablePickerGrid.children].forEach((cell, i) => {
      const row = Math.floor(i / COLS);
      const on = row < size.rows && i % COLS < size.cols;
      cell.classList.toggle('is-on', on);
      cell.classList.toggle('is-head', on && header && row === 0);
    });
    const label = i18n.t('tablePicker.size', size);
    this.tablePicker.querySelector('.table-picker-size').textContent = label;
    this.tablePickerGrid.setAttribute('aria-label', label);
  }

  takeTableSize() {
    const { rows, cols } = this.tableSize;
    this.closeTablePicker({ back: true });
    this.insertTable({ rows, cols, header: this.tablePickerHeader.checked });
  }

  setupTablePicker() {
    const picker = document.getElementById('tablePicker');
    if (!picker) return;
    this.tablePicker = picker;
    this.tablePickerGrid = picker.querySelector('.table-picker-grid');
    this.tablePickerHeader = picker.querySelector('input');
    const grid = this.tablePickerGrid;
    grid.innerHTML = '<i></i>'.repeat(ROWS * COLS);
    const mark = (e) => {
      const i = [...grid.children].indexOf(e.target);
      if (i < 0) return false;
      this.markTableSize(Math.floor(i / COLS) + 1, (i % COLS) + 1);
      return true;
    };
    grid.addEventListener('mouseover', mark);
    grid.addEventListener('click', (e) => {
      if (mark(e)) this.takeTableSize();
    });
    const STEPS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    grid.addEventListener('keydown', (e) => {
      const step = STEPS[e.key];
      if (step) this.markTableSize(this.tableSize.rows + step[0], this.tableSize.cols + step[1]);
      else if (e.key === 'Enter' && !e.repeat) this.takeTableSize();
      else return;
      e.preventDefault();
    });
    picker.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      this.closeTablePicker({ back: true });
    });
    this.tablePickerHeader.addEventListener('change', () =>
      this.markTableSize(this.tableSize.rows, this.tableSize.cols)
    );
    this.insertTableBtn?.addEventListener('click', () => this.openTablePicker());
    document.addEventListener('mousedown', (e) => {
      if (!picker.contains(e.target)) this.closeTablePicker();
    });
    window.addEventListener('resize', () => this.closeTablePicker());
  }
}
