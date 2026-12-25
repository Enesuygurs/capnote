// The top of the tasks page: how many tasks are open, and one line drawn by a pencil across the
// page, as far as the tasks are done. It moves on with every task ticked.

import { i18n } from '../i18n.js';
import { fillHandLine } from './dashboard.js';
import { bandCount } from './page-band.js';

const WAVES = 24;

export class TaskPencilFeature {
  renderTaskPencil(total, done) {
    const band = document.getElementById('taskPencil');
    if (!band) return;
    band.classList.toggle('hidden', !total);
    if (!total) return;
    // The line stays on the page while the words change, so the pencil is seen to move
    if (!band.firstChild) {
      const path = `M0 8${Array.from({ length: WAVES }, (_, i) => `q${500 / WAVES} ${i % 2 ? 5 : -5} ${1000 / WAVES} 0`).join('')}`;
      band.innerHTML = `<div class="pencil-words"></div><div class="drawn-line" aria-hidden="true"><svg viewBox="0 0 1000 16" preserveAspectRatio="none"><path d="${path}"/><path class="is-done" d="${path}"/></svg><svg class="line-pencil" viewBox="0 0 46 46" width="46" height="46"><path class="is-body" d="M8 30L32 6Q35 3 38 6L40 8Q43 11 40 14L16 38Z"/><path class="is-end" d="M29 9L37 17 40 14Q43 11 40 8L38 6Q35 3 32 6Z"/><path class="is-wood" d="M8 30L2 44 16 38Z"/><path class="is-tip" d="M4.500 38.200L2 44 7.800 41.500Z"/></svg></div>`;
    }
    const line = document.createElement('p');
    line.className = 'thread-line';
    const key = !done ? 'pencilNone' : done === total ? 'pencilAll' : 'pencilSome';
    fillHandLine(line, i18n.t(`todos.${key}`), {
      total,
      done: i18n.t('todos.pencilDone', { count: done }),
    });
    band
      .querySelector('.pencil-words')
      .replaceChildren(bandCount(total - done, i18n.t('todos.openCount')), line);
    band.style.setProperty('--done', done / total);
  }
}
