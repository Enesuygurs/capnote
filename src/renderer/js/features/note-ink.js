// What the reading view draws by hand over a note: the line through a done task, how many tasks a
// heading has left, and a table's numbers (a bar for each, the largest circled, their total beside
// them). Only on the page: nothing of it is saved in the note.

import { i18n } from '../i18n.js';

const NUMBER =
  /^([₺$€£%])?\s*([+-]?(?:\d{1,3}(?:[.,\s]\d{3})+|\d+)(?:[.,]\d+)?)\s*([\p{L}₺$€£%]{1,8}\.?)?$/u;
// Columns of numbers that are not amounts
const NOT_AMOUNTS =
  /^(no|nu|sıra|#|id|kod|code|tel|telefon|phone|yıl|year|ay|month|gün|day|tarih|date|saat|hour|time|numara|number|oda|room)\.?$/iu;
const TOTAL_ROW = /^(genel )?(toplam|total|ortalama|average)/iu;

// "1.250,50" and "1,250.50" as a number; a single separator with three digits after it is of
// thousands
function toNumber(text) {
  let value = text.replace(/\s/g, '');
  const last = Math.max(value.lastIndexOf(','), value.lastIndexOf('.'));
  if (last < 0) return Number(value);
  const both = value.includes(',') && value.includes('.');
  const many = value.split(/[.,]/).length > 2;
  if (!both && (many || value.length - last === 4)) return Number(value.replace(/[.,]/g, ''));
  value = `${value.slice(0, last).replace(/[.,]/g, '')}.${value.slice(last + 1)}`;
  return Number(value);
}

export class NoteInkFeature {
  // The pen's drawings (js/pen-worklet.js); without them the styles fall back to plain lines
  setupPen() {
    CSS.paintWorklet
      ?.addModule('js/pen-worklet.js')
      .then(() => document.documentElement.classList.add('has-pen'))
      .catch((err) => console.warn('Pen drawings are not available:', err));
  }

  // The text of an element in a span of its own, so a line through it follows each of its rows
  inkText(el) {
    if (!el || el.querySelector(':scope > .task-ink')) return;
    const ink = document.createElement('span');
    ink.className = 'task-ink';
    ink.append(...el.childNodes);
    el.append(ink);
  }

  inkNote(root) {
    root.querySelectorAll('.checklist-item > label').forEach((label) => this.inkText(label));
    this.inkTaskCounts(root);
    root.querySelectorAll('table').forEach((table) => this.inkTable(table));
  }

  // "2 tasks left" after a heading with a task list right under it
  inkTaskCounts(root) {
    root.querySelectorAll(':scope > :is(h1, h2, h3, h4, h5, h6)').forEach((heading) => {
      let next = heading.nextElementSibling;
      const boxes = [];
      while (next?.matches('.checklist')) {
        boxes.push(...next.querySelectorAll('.checklist-item > input[type="checkbox"]'));
        next = next.nextElementSibling;
      }
      if (!boxes.length) return;
      const left = boxes.filter((box) => !box.checked).length;
      heading.dataset.tasksLeft = left
        ? i18n.t(left === 1 ? 'viewer.taskLeft' : 'viewer.tasksLeft', { count: left })
        : i18n.t('viewer.tasksAllDone');
    });
  }

  // ============ Tables ============
  inkTable(table) {
    if (table.querySelector('[colspan], [rowspan], table') || table.closest('.table-ink')) return;
    const box = document.createElement('div');
    box.className = 'table-ink';
    table.replaceWith(box);
    box.append(table);

    const all = [...table.rows];
    const header = all[0]?.querySelector('th') ? all[0] : null;
    const body = all.filter((row) => row !== header);
    const rows = body.filter((row) => !TOTAL_ROW.test(row.cells[0]?.textContent.trim() || ''));
    if (rows.length < 2) return;
    // The last column of amounts; the first column names the rows
    for (let c = (header || rows[0]).cells.length - 1; c > 0; c--) {
      const amounts = this.tableAmounts(rows, c, header?.cells[c]?.textContent.trim() || '');
      if (!amounts) continue;
      this.drawAmounts(rows, c, amounts);
      if (header) this.makeSortable(header.cells[c], rows, c, amounts);
      // A table that has its own total is not told it again
      if (rows.length === body.length) this.writeTotal(header, rows, amounts);
      return;
    }
  }

  // A column's numbers with their unit, or null when they are not amounts to add up
  tableAmounts(rows, c, title) {
    if (NOT_AMOUNTS.test(title)) return null;
    const values = new Map();
    let unit = null;
    let before = '';
    for (const row of rows) {
      const text = row.cells[c]?.textContent.trim() || '';
      if (!text || text === '-' || text === '—') continue;
      const match = NUMBER.exec(text);
      // Codes and phone numbers: a leading zero, or a long row of digits
      if (!match || /^0\d/.test(match[2]) || /\d{8}/.test(match[2])) return null;
      const own = match[3] || match[1] || '';
      if (unit !== null && unit !== own) return null;
      unit = own;
      before = match[3] ? '' : match[1] || '';
      values.set(row, toNumber(match[2]));
    }
    const numbers = [...values.values()];
    if (numbers.length < 2 || numbers.some((n) => !Number.isFinite(n))) return null;
    if (!unit && numbers.every((n) => Number.isInteger(n) && n >= 1900 && n <= 2100)) return null;
    if (unit && this.isMonthName(unit)) return null;
    // "Duration (days)" names the unit
    if (!unit) unit = /\(([^()\d]{1,10})\)\s*$/.exec(title)?.[1]?.trim() || '';
    return { values, unit, before };
  }

  isMonthName(word) {
    const name = word.replace('.', '').toLocaleLowerCase(this.getLocale());
    return ['long', 'short'].some((month) =>
      Array.from({ length: 12 }, (_, m) =>
        new Date(2026, m, 1).toLocaleDateString(this.getLocale(), { month }).replace('.', '')
      ).some((m) => m.toLocaleLowerCase(this.getLocale()) === name)
    );
  }

  drawAmounts(rows, c, { values }) {
    const numbers = [...values.values()];
    const max = Math.max(...numbers);
    const bars = max > 0 && numbers.every((n) => n >= 0);
    const single = numbers.filter((n) => n === max).length === 1;
    rows.forEach((row) => {
      if (!values.has(row)) return;
      const cell = row.cells[c];
      const line = document.createElement('div');
      line.className = 'table-amount';
      const number = document.createElement('b');
      number.append(...cell.childNodes);
      line.append(number);
      if (bars) {
        const track = document.createElement('span');
        track.className = 'table-bar';
        track.innerHTML = '<i></i>';
        track.firstChild.style.width = `${(values.get(row) / max) * 100}%`;
        line.append(track);
      }
      cell.append(line);
      row.classList.toggle('is-largest', single && values.get(row) === max);
    });
  }

  // A click on the column's title: the largest first, the smallest first, then as written
  makeSortable(title, rows, c, { values }) {
    let order = 0;
    const icon = document.createElement('i');
    icon.className = 'fas fa-sort table-sort';
    title.append(icon);
    title.classList.add('is-sortable');
    title.title = i18n.t('viewer.tableSort');
    title.addEventListener('dblclick', (e) => e.stopPropagation());
    title.addEventListener('click', () => {
      order = (order + 1) % 3;
      icon.className = `fas fa-${['sort', 'sort-down', 'sort-up'][order]} table-sort`;
      const at = (row) => values.get(row) ?? -Infinity;
      const sorted = order
        ? [...rows].sort((a, b) => (order === 1 ? at(b) - at(a) : at(a) - at(b)))
        : rows;
      const parent = rows[0].parentElement;
      const total = parent.querySelector('.table-total');
      const end = [...parent.rows].filter((row) => !rows.includes(row) && !row.querySelector('th'));
      parent.append(...sorted, ...end);
      if (total) sorted[0].append(total);
    });
  }

  // The total and the average, by hand after a brace at the table's right (seen only with the
  // setting "Table totals", off at first: css/22-pen.css)
  writeTotal(header, rows, { values, unit, before }) {
    const numbers = [...values.values()];
    const sum = numbers.reduce((a, b) => a + b, 0);
    const mean = sum / numbers.length;
    const write = (n, digits) => {
      const text = n.toLocaleString(this.getLocale(), {
        maximumFractionDigits: digits,
        // Money with its cents in full
        minimumFractionDigits: before && digits === 2 && !Number.isInteger(n) ? 2 : 0,
      });
      return before ? `${before}${text}` : unit === '%' ? `${text}%` : text;
    };
    const average = write(mean, Math.abs(mean) >= 100 ? 0 : 1);
    const cell = document.createElement('td');
    cell.className = 'table-total';
    cell.rowSpan = rows.length;
    const text = document.createElement('span');
    if (unit === '%') text.textContent = i18n.t('viewer.tableAverageOnly', { value: average });
    else {
      const total = `${write(sum, 2)}${unit && !before ? ` ${unit}` : ''}`;
      text.append(
        i18n.t('viewer.tableTotal', { value: total }),
        document.createElement('br'),
        i18n.t('viewer.tableAverage', { value: average })
      );
    }
    cell.append(text);
    rows[0].append(cell);
    if (header) {
      const room = document.createElement('td');
      room.className = 'table-total-room';
      header.append(room);
    }
  }
}
