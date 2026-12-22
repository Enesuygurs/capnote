// The garden at the top of the tasks page: a flower for each task, in the color of its note, a bud
// while the task is open and in bloom once it is done. Beside it the open tasks (by folder) and a
// line by hand. A flower under the pointer lights its row (and a row its flower); a click on one
// ticks its task. Tasks that do not fit are left out, those of finished notes first.

import { i18n } from '../i18n.js';
import { fillHandLine } from './dashboard.js';

const HEIGHT = 204;
// Where the flowers begin, after the figures and the line
const FLOWERS_FROM = 322;
const SPACING = 40;
const SPACING_MIN = 20;
const GROUP_GAP = 30;
const GROUP_MIN = 76;
const STEMS = [62, 80, 70, 88, 64, 78, 72, 92, 66, 84, 68];
// The folders named beside the count
const LEGEND = 3;

const ground = (x) => 158 - 9 * Math.sin((x - 250) / 205);

export class TaskGardenFeature {
  // groups: [{ id, title, place, tone, tasks: [{ key, text, done, toggle }] }]
  renderTaskGarden(groups) {
    const garden = document.getElementById('taskGarden');
    if (!garden) return;
    garden.classList.toggle('hidden', !groups.length);
    // Kept for when the page is shown or changes its width
    this._gardenGroups = groups;
    const width = garden.clientWidth;
    if (!groups.length || !width) return;
    const beds = this.layTaskGarden(groups, width);
    // The same flowers: only their state changes, so a task just done is seen to bloom
    const drawn = JSON.stringify([
      width,
      beds.map((b) => [b.group.title, b.group.tone, b.tasks.map((t) => [t.key, t.text])]),
    ]);
    if (garden.dataset.drawn !== drawn) {
      garden.dataset.drawn = drawn;
      this.drawTaskGarden(garden, beds, width);
    }
    garden._toggles = new Map(beds.flatMap((b) => b.tasks.map((t) => [t.key, t.toggle])));
    beds.forEach((bed) =>
      bed.tasks.forEach((task) => this.setFlowerDone(task.key, task.done, garden))
    );
    this.renderTaskGardenText(garden, groups);
  }

  // The beds that fit side by side: [{ group, tasks, x, step, width }]
  layTaskGarden(groups, width) {
    const room = width - FLOWERS_FROM - 16;
    const isDone = (g) => g.tasks.every((t) => t.done);
    let beds = groups.map((group) => ({ group, tasks: [...group.tasks] }));
    const size = (bed, step) => Math.max(GROUP_MIN, bed.tasks.length * step);
    const total = (step) =>
      beds.reduce((sum, bed) => sum + size(bed, step), GROUP_GAP * (beds.length - 1));
    while (beds.length > 1 && beds.length * (GROUP_MIN + GROUP_GAP) - GROUP_GAP > room) {
      const finished = beds.findLastIndex((bed) => isDone(bed.group));
      beds.splice(finished < 0 ? beds.length - 1 : finished, 1);
    }
    // Too many still: the fullest bed gives one up at a time, a finished task when it has one
    while (total(SPACING_MIN) > room) {
      const bed = beds.reduce((a, b) => (b.tasks.length > a.tasks.length ? b : a));
      if (bed.tasks.length <= 1) break;
      const finished = bed.tasks.findIndex((t) => t.done);
      const open = bed.tasks.length - bed.tasks.filter((t) => t.done).length;
      bed.tasks.splice(finished >= 0 && (open || finished) ? finished : bed.tasks.length - 1, 1);
    }
    let step = SPACING;
    while (step > SPACING_MIN && total(step) > room) step -= 1;
    // At the right of the garden when there is room to spare, not all the way
    let x = FLOWERS_FROM + Math.max(0, (room - total(step)) * 0.6);
    return beds.map((bed) => {
      const w = size(bed, step);
      const placed = { ...bed, x, step, width: w };
      x += w + GROUP_GAP;
      return placed;
    });
  }

  drawTaskGarden(garden, beds, width) {
    let soil = `M0 ${HEIGHT}`;
    for (let x = 0; x <= width + 8; x += 8) soil += `L${x} ${ground(x).toFixed(1)}`;
    soil += `L${width + 8} ${HEIGHT}Z`;
    const hill = [0.15, 0.39, 0.67, 0.81, 0.95].map((share) => Math.round(share * width));
    let flowers = '';
    let n = 0;
    beds.forEach((bed, b) => {
      const start = bed.x + (bed.width - (bed.tasks.length - 1) * bed.step) / 2;
      bed.tasks.forEach((task, i) => {
        const x = start + i * bed.step;
        const stem = STEMS[n % STEMS.length];
        const side = n % 2 ? 1 : -1;
        const foot = ground(x) + 5;
        const y = foot - stem;
        n += 1;
        flowers += `<g class="flower" data-task="${this.escapeHtml(task.key)}" data-bed="${b}"><title>${this.escapeHtml(task.text)}</title><rect x="${x - bed.step / 2}" y="${y - 18}" width="${bed.step}" height="${stem + 18}" fill="transparent"/><circle class="flower-halo" cx="${x}" cy="${y}" r="19"/><path class="flower-stem" d="M${x} ${foot}Q${x + side * 5} ${foot - stem / 2} ${x} ${y}"/><path class="flower-leaf" d="M${x + side * 2.3} ${foot - stem * 0.38}q${side * 3} -11 ${side * 14} -11q${side * -2} 11 ${side * -14} 11Z"/><g class="flower-bud"><path d="M${x} ${y + 4}c-8 -3 -8 -12 0 -19c8 7 8 16 0 19Z"/><path class="flower-leaf" d="M${x - 6} ${y - 3}q0 8 6 8t6 -8q-3 4 -6 4t-6 -4Z"/></g><g class="flower-bloom">${[
          0, 60, 120, 180, 240, 300,
        ]
          .map(
            (turn) =>
              `<ellipse cx="${x}" cy="${y - 9}" rx="5.6" ry="7.6" transform="rotate(${turn} ${x} ${y})"/>`
          )
          .join('')}<circle cx="${x}" cy="${y}" r="5"/></g></g>`;
      });
    });
    garden.innerHTML = `<svg width="${width}" height="${HEIGHT}" aria-hidden="true"><path class="garden-hill" d="M0 ${HEIGHT}V168C${hill[0]} 150 ${hill[0] + 100} 160 ${hill[1]} 142S${hill[2]} 96 ${hill[3]} 112S${hill[4]} 126 ${width} 116V${HEIGHT}Z"/>${flowers}<path class="garden-soil" d="${soil}"/></svg><div class="garden-count"><b></b><span></span></div><div class="garden-folders"></div><p class="hand-line garden-line"></p>`;
    beds.forEach((bed, b) => {
      garden
        .querySelectorAll(`[data-bed="${b}"]`)
        .forEach((flower) => flower.style.setProperty('--group-tone', bed.group.tone));
      const name = document.createElement('span');
      name.className = 'garden-name';
      name.textContent = bed.group.title;
      name.title = bed.group.title;
      name.style.left = `${bed.x - GROUP_GAP / 2 + 3}px`;
      name.style.width = `${bed.width + GROUP_GAP - 6}px`;
      garden.appendChild(name);
    });
  }

  renderTaskGardenText(garden, groups) {
    const tasks = groups.flatMap((g) => g.tasks);
    const done = tasks.filter((t) => t.done).length;
    garden.querySelector('.garden-count b').textContent = tasks.length - done;
    garden.querySelector('.garden-count span').textContent = i18n.t('todos.openCount');
    const places = new Map();
    groups.forEach((g) => {
      const open = g.tasks.filter((t) => !t.done).length;
      if (!open) return;
      const entry = places.get(g.place) || { tone: g.placeTone, open: 0 };
      entry.open += open;
      places.set(g.place, entry);
    });
    const legend = garden.querySelector('.garden-folders');
    legend.replaceChildren();
    [...places.entries()]
      .sort((a, b) => b[1].open - a[1].open)
      .slice(0, LEGEND)
      .forEach(([place, { tone, open }]) => {
        const item = document.createElement('span');
        item.style.setProperty('--group-tone', tone);
        item.innerHTML = '<i></i><span></span><b></b>';
        item.querySelector('span').textContent = place;
        item.querySelector('b').textContent = open;
        legend.appendChild(item);
      });
    const line = garden.querySelector('.garden-line');
    line.replaceChildren();
    const key = !done ? 'gardenNone' : done === tasks.length ? 'gardenAll' : 'gardenSome';
    fillHandLine(line, i18n.t(`todos.${key}`), {
      total: tasks.length,
      done: i18n.t('todos.gardenDone', { count: done }),
      flowers:
        key === 'gardenAll'
          ? i18n.t('todos.gardenEvery')
          : i18n.t('todos.gardenFlowers', { count: done }),
    });
  }

  setFlowerDone(key, done, garden = document.getElementById('taskGarden')) {
    garden
      ?.querySelector(`.flower[data-task="${CSS.escape(key)}"]`)
      ?.classList.toggle('is-done', done);
  }

  setupTaskGarden() {
    const garden = document.getElementById('taskGarden');
    const list = this.todosSectionsContainer;
    if (!garden || !list) return;
    garden.addEventListener('click', (e) => {
      const flower = e.target.closest('.flower');
      if (flower) garden._toggles?.get(flower.dataset.task)?.();
    });
    // The pointer on a flower lights its row, on a row its flower
    const light = (e) => {
      const key = e.target.closest?.('[data-task]')?.dataset.task;
      if (key === garden._lit) return;
      garden._lit = key;
      [garden, list].forEach((box) => {
        box.querySelectorAll('.is-lit').forEach((el) => el.classList.remove('is-lit'));
        if (key) box.querySelector(`[data-task="${CSS.escape(key)}"]`)?.classList.add('is-lit');
      });
    };
    [garden, list].forEach((box) => {
      box.addEventListener('mouseover', light);
      box.addEventListener('mouseleave', light);
    });
    // Another width: the flowers are laid again, the cards in one column or two
    new ResizeObserver(() =>
      requestAnimationFrame(() => {
        if (!garden.clientWidth) return;
        if (this.taskColumnCount() !== this._taskColumns) this.renderTodosSections();
        else if (this._gardenGroups) this.renderTaskGarden(this._gardenGroups);
      })
    ).observe(garden);
  }
}
