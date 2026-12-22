// The sea at the top of the reminders page: a lighthouse, and a boat for each of the next
// reminders, the nearest one beside the light and the largest. A sail has the color of its note's
// folder. Beside it how many are to come (by folder) and, by hand, the time until the first. A
// click on a boat opens its reminder in the list.

import { i18n } from '../i18n.js';
import { fillHandLine } from './dashboard.js';

const HEIGHT = 208;
const FIRST_BOAT = 462;
const BOAT_GAP_MIN = 112;
const BOAT_GAP_MAX = 170;
const MAX_BOATS = 6;
const SCALES = [1.85, 1.55, 1.35, 1.15];
const LEGEND = 3;

// The surface of the water from the left edge to the right, waves `size` high around `level`
function water(width, level, size, shift) {
  let path = `M0 ${HEIGHT}`;
  for (let x = 0; x <= width + 12; x += 12) {
    path += `L${x} ${(level + size * Math.sin((x + shift) / 38)).toFixed(1)}`;
  }
  return `${path}V${HEIGHT}Z`;
}

export class RemindersSeaFeature {
  // reminders: those to come, the nearest first
  renderRemindersSea(reminders) {
    const sea = document.getElementById('remindersSea');
    if (!sea) return;
    const came = (this.notifications || []).length > 0;
    sea.classList.toggle('hidden', !reminders.length && !came);
    this._seaReminders = reminders;
    const width = sea.clientWidth;
    if (!width) return;
    const room = width - FIRST_BOAT - 66;
    const fit = room < 0 ? 0 : Math.min(MAX_BOATS, Math.floor(room / BOAT_GAP_MIN) + 1);
    const boats = reminders.slice(0, fit).map((reminder) => {
      const [count, unit] = this.reminderTimeLeft(new Date(reminder.datetime));
      return {
        id: reminder.id,
        title: this.titleForNote(reminder.noteId, reminder.noteTitle),
        tone: this.reminderPlace(reminder).tone,
        left: i18n.t('noteSide.timeLeft', { time: i18n.t(`noteSide.${unit}`, { count }) }),
      };
    });
    // Drawn again only when something in it changed, so the boats keep bobbing
    const drawn = JSON.stringify([width, boats]);
    if (sea.dataset.drawn !== drawn) {
      sea.dataset.drawn = drawn;
      this.drawRemindersSea(sea, boats, width, room);
    }
    this.renderRemindersSeaText(sea, reminders);
  }

  drawRemindersSea(sea, boats, width, room) {
    const gap =
      boats.length > 1 ? Math.min(BOAT_GAP_MAX, Math.floor(room / (boats.length - 1))) : 0;
    const at = (i) => FIRST_BOAT + i * gap;
    const hill = (share) => Math.round(400 + (width - 400) * share);
    const cloud = (x, y, scale) =>
      x < width - 60
        ? `<path class="sea-cloud" transform="translate(${x} ${y}) scale(${scale})" d="M0 12a9 9 0 0 1 9-9 14 14 0 0 1 26-3 11 11 0 0 1 18 12z"/>`
        : '';
    sea.innerHTML = `<svg width="${width}" height="${HEIGHT}" aria-hidden="true"><defs><linearGradient id="seaBeam"><stop class="sea-beam-near" offset="0"/><stop class="sea-beam-far" offset="1"/></linearGradient></defs>
      ${cloud(640, 35, 1)}${cloud(Math.max(797, width - 160), 58, 0.8)}
      <path class="sea-hill" d="M400 150Q${hill(0.2)} 134 ${hill(0.39)} 124T${hill(0.73)} 108T${width} 116V160H400Z"/>
      <path class="sea-far" d="${water(width, 148, 2, 0)}"/>
      <path fill="url(#seaBeam)" d="M362 58L640 22V112Z"/>
      <path class="sea-land" d="M290 170Q318 142 356 140T424 170Z"/>
      <path class="sea-tower" d="M347 70H365L370 142H342Z"/>
      <path class="sea-stripe" d="M345.6 90H366.4L367.8 106H344.4ZM343.2 124H368.8L370 142H342Z"/>
      <rect class="sea-wood" x="342" y="66" width="28" height="4" rx="2"/><rect class="sea-lamp" x="348" y="51" width="16" height="15" rx="2"/><path class="sea-stripe" d="M345 51Q348 41 356 39Q364 41 367 51Z"/>
      ${boats
        .map(
          (boat, i) =>
            `<g class="sea-boat" data-boat="${this.escapeHtml(boat.id)}" transform="translate(${at(i)} 151) scale(${SCALES[Math.min(i, SCALES.length - 1)]})"><g class="sea-bob" style="animation-delay:-${i * 1.3}s"><rect x="-20" y="-38" width="42" height="50" fill="transparent"/><rect class="sea-wood" x="-0.8" y="-36" width="1.6" height="37" rx="0.8"/><path class="sea-sail" d="M2-5V-34Q19-20 19-5Z"/><path class="sea-sail is-jib" d="M-2-5V-29Q-14-17-14-5Z"/><path class="sea-wood" d="M-18-1H19Q17 8 11 10H-11Q-16 7-18-1Z"/></g></g>`
        )
        .join('')}
      <path class="sea-near" d="${water(width, 162, 2.4, 70)}"/></svg>
      <div class="garden-count"><b></b><span></span></div><div class="garden-folders"></div><p class="hand-line garden-line"></p>`;
    const labelWidth = Math.min(gap || BOAT_GAP_MAX, 2 * (width - at(boats.length - 1) - 6)) - 8;
    boats.forEach((boat, i) => {
      sea.querySelectorAll('.sea-boat')[i].style.setProperty('--group-tone', boat.tone);
      const label = document.createElement('button');
      label.type = 'button';
      label.className = 'sea-label';
      label.dataset.boat = boat.id;
      label.title = boat.title;
      label.style.width = `${labelWidth}px`;
      label.style.left = `${at(i) - labelWidth / 2}px`;
      label.innerHTML = '<b></b><small></small>';
      label.querySelector('b').textContent = boat.title;
      label.querySelector('small').textContent = boat.left;
      sea.appendChild(label);
    });
  }

  renderRemindersSeaText(sea, reminders) {
    sea.querySelector('.garden-count b').textContent = reminders.length;
    sea.querySelector('.garden-count span').textContent = i18n.t('notifications.seaCount');
    const places = new Map();
    reminders.forEach((reminder) => {
      const { name, tone } = this.reminderPlace(reminder);
      const entry = places.get(name) || { tone, count: 0 };
      entry.count += 1;
      places.set(name, entry);
    });
    const legend = sea.querySelector('.garden-folders');
    legend.replaceChildren();
    [...places.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, LEGEND)
      .forEach(([name, { tone, count }]) => {
        const item = document.createElement('span');
        item.style.setProperty('--group-tone', tone);
        item.innerHTML = '<i></i><span></span><b></b>';
        item.querySelector('span').textContent = name;
        item.querySelector('b').textContent = count;
        legend.appendChild(item);
      });
    const line = sea.querySelector('.garden-line');
    line.replaceChildren();
    if (!reminders.length) {
      line.textContent = i18n.t('notifications.seaNone');
      return;
    }
    const [count, unit] = this.reminderTimeLeft(new Date(reminders[0].datetime));
    fillHandLine(line, i18n.t('notifications.seaNext'), {
      time: i18n.t(`notifications.sea_${unit}`, { count }),
    });
  }

  setupRemindersSea() {
    const sea = document.getElementById('remindersSea');
    if (!sea) return;
    sea.addEventListener('click', (e) => {
      const id = e.target.closest('[data-boat]')?.dataset.boat;
      if (id) this.openReminderRow(id, true);
    });
    new ResizeObserver(() =>
      requestAnimationFrame(() => {
        if (sea.clientWidth && this._seaReminders) this.renderRemindersSea(this._seaReminders);
      })
    ).observe(sea);
    // The time left goes on while the page stays open
    setInterval(() => {
      if (this.remindersScreen?.classList.contains('hidden')) return;
      this.paintReminderRings();
      this.renderRemindersSea(this.remindersToCome());
    }, 30000);
  }
}
