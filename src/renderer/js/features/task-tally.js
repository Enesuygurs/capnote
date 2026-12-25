// The tally at the top of the tasks page: a pen stroke for each task, note by note, every fifth
// across the four before it. A stroke is pale while its task is open and inked in its note's color
// once it is done. The stroke under the pointer lights its row (and a row its stroke); a click on
// one ticks its task.

import { i18n } from '../i18n.js';
import { fillHandLine } from './dashboard.js';
import { bandHead, bandLabel, bandScroll } from './page-band.js';

const STEP = 12;
const BUNDLE_GAP = 15;
const TOP = 25;
const BOTTOM = 61;
const GROUP_MIN = 92;
const GROUP_GAP = 14;
// How far each stroke leans, as drawn by hand
const LEANS = [1.5, -1, 2, -2, 0.5, -1.5, 2.5, 0];

export class TaskTallyFeature {
  // groups: [{ title, tone, tasks: [{ key, text, done, toggle }] }]
  renderTaskTally(groups) {
    const band = document.getElementById('taskTally');
    if (!band) return;
    band.classList.toggle('hidden', !groups.length);
    band._toggles = new Map(groups.flatMap((g) => g.tasks.map((t) => [t.key, t.toggle])));
    // The same strokes: only their state changes, so a task just done is seen to be inked
    const drawn = JSON.stringify(
      groups.map((g) => [g.title, g.tone, g.tasks.map((t) => [t.key, t.text])])
    );
    if (band.dataset.drawn !== drawn) {
      const scrolled = band.querySelector('.thread-scroll')?.scrollLeft || 0;
      band.dataset.drawn = drawn;
      band.replaceChildren();
      if (!groups.length) return;
      const lane = document.createElement('div');
      lane.className = 'thread-lane tally-lane';
      lane.append(...groups.map((group) => this.tallyGroup(group)));
      const scroll = bandScroll(lane);
      band.append(bandHead('', '').head, scroll);
      scroll.scrollLeft = scrolled;
    }
    groups.forEach((group, i) => {
      group.tasks.forEach((task) => this.setTallyDone(task.key, task.done, band));
      const done = group.tasks.filter((t) => t.done).length;
      band.querySelectorAll('.tally-group .thread-label span')[i].textContent =
        `${done}/${group.tasks.length}`;
    });
    this.renderTaskTallyText(band, groups);
  }

  tallyGroup(group) {
    let marks = '';
    let x = 8;
    group.tasks.forEach((task, i) => {
      const lean = LEANS[i % LEANS.length];
      let path;
      if (i % 5 === 4) {
        // Across the four before it, then room before the next bundle
        path = `M${x - STEP * 4 - 5} ${BOTTOM - 7}Q${x - STEP * 2.5} ${(TOP + BOTTOM) / 2 + 3} ${x - 7} ${TOP + 7}`;
        x += BUNDLE_GAP - STEP + 5;
      } else {
        path = `M${x + lean} ${TOP + Math.abs(lean)}Q${x - lean} ${(TOP + BOTTOM) / 2} ${x} ${BOTTOM - Math.abs(lean) / 2}`;
        x += STEP;
      }
      marks += `<g class="tally-mark" data-task="${this.escapeHtml(task.key)}"><title>${this.escapeHtml(task.text)}</title><path class="tally-hit" d="${path}"/><path d="${path}"/><path class="tally-ink" pathLength="1" d="${path}"/></g>`;
    });
    const last = group.tasks.length % 5 === 0 ? BUNDLE_GAP + 5 : STEP;
    const width = x - last + 8;
    const el = document.createElement('div');
    el.className = 'tally-group';
    el.style.setProperty('--tone', group.tone);
    el.style.width = `${Math.max(GROUP_MIN, width) + GROUP_GAP}px`;
    el.innerHTML = `<svg width="${width}" height="72" aria-hidden="true">${marks}</svg>`;
    el.appendChild(bandLabel(group.title, ''));
    return el;
  }

  renderTaskTallyText(band, groups) {
    if (!groups.length) return;
    const tasks = groups.flatMap((g) => g.tasks);
    const done = tasks.filter((t) => t.done).length;
    const { head, line } = bandHead(tasks.length - done, i18n.t('todos.openCount'));
    const key = !done ? 'tallyNone' : done === tasks.length ? 'tallyAll' : 'tallySome';
    fillHandLine(line, i18n.t(`todos.${key}`), {
      total: tasks.length,
      done: i18n.t('todos.tallyDone', { count: done }),
    });
    band.querySelector('.thread-head').replaceWith(head);
  }

  setTallyDone(key, done, band = document.getElementById('taskTally')) {
    band
      ?.querySelector(`.tally-mark[data-task="${CSS.escape(key)}"]`)
      ?.classList.toggle('is-inked', done);
  }

  setupTaskTally() {
    const band = document.getElementById('taskTally');
    const list = this.todosSectionsContainer;
    if (!band || !list) return;
    band.addEventListener('click', (e) => {
      const mark = e.target.closest('.tally-mark');
      if (mark) band._toggles?.get(mark.dataset.task)?.();
    });
    // The pointer on a stroke lights its row, on a row its stroke
    const light = (e) => {
      const key = e.target.closest?.('[data-task]')?.dataset.task;
      if (key === band._lit) return;
      band._lit = key;
      [band, list].forEach((box) => {
        box.querySelectorAll('.is-lit').forEach((el) => el.classList.remove('is-lit'));
        if (key) box.querySelector(`[data-task="${CSS.escape(key)}"]`)?.classList.add('is-lit');
      });
    };
    [band, list].forEach((box) => {
      box.addEventListener('mouseover', light);
      box.addEventListener('mouseleave', light);
    });
  }
}
