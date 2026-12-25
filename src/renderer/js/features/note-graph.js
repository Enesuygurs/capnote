// The note graph: notes as dots and their [[links]] as pen strokes, each folder's notes together on
// a wash of its color with its name by hand (graph-layout.js finds the places). A note with more
// links is a bigger dot. A sentence at the top tells what is under the pointer. A click on a note
// shows it at the right with its linked notes, a double click opens it, a folder's name opens the
// folder. The map can be dragged and zoomed with the wheel, and a note dragged to another place.

import { i18n } from '../i18n.js';
import {
  bendLinks,
  clamp,
  curveOf,
  dotPath,
  dotScale,
  fitScale,
  hash,
  labelBox,
  layoutGraph,
  nameScale,
  placeLabels,
  placeName,
  radiusOf,
  ringPath,
  washPath,
  wordScale,
} from '../graph-layout.js';

const MIN_SCALE = 0.3;
const MAX_SCALE = 4;
// Notes without a folder are one group, in a warm gray
const LOOSE = 'none';
const LOOSE_COLOR = '#857e77';
// Names are looked for among this many notes at most (the most linked ones in sight)
const NAMED = 300;
// Room over the map for the sentence, and under it for the line at the foot
const ABOVE = 54;
const BELOW = 30;

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const pen = document.createElement('canvas').getContext('2d');
const widthOf = (text, font) => {
  pen.font = font;
  return pen.measureText(text).width;
};
const LOCK_ICON =
  '<path class="graph-lock" d="M144 144v48h160v-48c0-44.2-35.8-80-80-80s-80 35.8-80 80zm-64 48v-48C80 64.5 144.5 0 224 0s144 64.5 144 144v48h16c35.3 0 64 28.7 64 64v192c0 35.3-28.7 64-64 64H64c-35.3 0-64-28.7-64-64V256c0-35.3 28.7-64 64-64h16z" />';

// The map itself, inside the page's canvas
class GraphMap {
  constructor(app, box) {
    this.app = app;
    this.box = box;
    this.view = { x: 0, y: 0, s: 1 };
    this.nodes = [];
    this.links = [];
    this.groups = [];
    box.innerHTML = `
      <svg class="graph-svg" role="group">
        <defs></defs>
        <g class="graph-view">
          <g class="graph-washes"></g><g class="graph-links"></g>
          <g class="graph-folders"></g><g class="graph-nodes"></g>
        </g>
      </svg>
      <p class="graph-say" role="status"></p>
      <p class="graph-foot"><span></span></p>
      <section class="graph-note" hidden></section>
      <div class="graph-empty" hidden></div>`;
    const find = (name) => box.querySelector(`.${name}`);
    this.svg = find('graph-svg');
    this.say = find('graph-say');
    this.foot = find('graph-foot');
    this.panel = find('graph-note');
    this.empty = find('graph-empty');
    this.wirePointer();
    this.wireKeys();
    this.wirePanel();
  }

  // ============ The notes, their places and what is drawn ============

  folderOf(note) {
    return note.folderId ? this.app.folderById(note.folderId) : null;
  }

  look(note) {
    const folder = this.folderOf(note);
    return {
      id: folder ? String(folder.id) : LOOSE,
      name: folder ? this.app.folderDisplayName(folder) : i18n.t('graph.noFolder'),
      tone: this.app.toneColor(folder ? folder.color : LOOSE_COLOR),
      folder,
    };
  }

  // What the map shows, to tell whether a change in the notes changes it
  signature() {
    const { nodes, links } = this.app.noteGraph({ unlinked: this.app.graphShowUnlinked === true });
    return JSON.stringify([
      i18n.getLanguage(),
      nodes.map(({ note }) => {
        const { id, name, tone } = this.look(note);
        return [note.id, this.app.displayTitle(note), id, name, tone];
      }),
      links.map((l) => [l.source, l.target]),
    ]);
  }

  // The fonts as they are set in the stylesheet, for measuring
  fonts() {
    const root = getComputedStyle(document.documentElement);
    const sans = root.getPropertyValue('--font-sans');
    return {
      word: `500 12px ${sans}`,
      main: `600 12px ${sans}`,
      name: `700 27px ${root.getPropertyValue('--font-hand')}`,
    };
  }

  build({ intro = false } = {}) {
    const { width, height } = this.box.getBoundingClientRect();
    this.width = Math.max(200, Math.round(width));
    this.height = Math.max(200, Math.round(height));
    this.size = `${Math.round(width)}x${Math.round(height)}`;
    this.stop();
    const app = this.app;
    const unlinked = app.graphShowUnlinked === true;
    const all = app.noteGraph({ unlinked: true });
    const graph = app.noteGraph({ unlinked });
    this.shown = this.signature();
    this.total = all.nodes;
    app.graphSubtitle.textContent = i18n.t('graph.count', {
      notes: graph.nodes.length,
      links: graph.links.length,
    });
    const none = !graph.nodes.length;
    this.svg.toggleAttribute('hidden', none);
    this.say.hidden = this.foot.hidden = none;
    this.empty.hidden = !none;
    if (none) this.fillEmpty(!unlinked && all.nodes.length > 0);
    this.svg.setAttribute('aria-label', i18n.t('graph.title'));

    const fonts = this.fonts();
    const cut = (text, font, most) => {
      if (widthOf(text, font) <= most) return text;
      let end = text.length;
      while (end > 4 && widthOf(text.slice(0, end).trimEnd() + '…', font) > most) end--;
      return text.slice(0, end).trimEnd() + '…';
    };
    this.folders = new Map();
    this.nodes = graph.nodes.map(({ note, degree }) => {
      const look = this.look(note);
      this.folders.set(look.id, look);
      const title = app.displayTitle(note);
      const text = cut(title, fonts.word, 148);
      const full = cut(title, fonts.main, 300);
      return {
        id: String(note.id),
        note,
        title,
        folder: look.id,
        look,
        deg: degree,
        r: radiusOf(degree),
        text,
        full,
        w: widthOf(text, fonts.word),
        fw: widthOf(full, fonts.main),
      };
    });
    this.byId = new Map(this.nodes.map((n) => [n.id, n]));
    this.links = graph.links.map(({ source, target }) => ({
      a: String(source),
      b: String(target),
      A: this.byId.get(String(source)),
      B: this.byId.get(String(target)),
      key: `${source}${target}`,
    }));
    this.near = new Map(this.nodes.map((n) => [n.id, new Set()]));
    this.links.forEach(({ a, b }) => {
      this.near.get(a).add(b);
      this.near.get(b).add(a);
    });
    const w = Math.min(this.width - 28, 1280);
    const h = Math.min(this.height - ABOVE - BELOW, 800);
    // With many notes the map is larger than the page, and starts zoomed out
    const fit = (this.fit = fitScale(this.nodes, w * h));
    const top = ABOVE + (this.height - ABOVE - BELOW - h) / 2;
    this.groups = layoutGraph(
      this.nodes,
      this.links,
      { x: (this.width - w) / 2 / fit, y: top / fit, w: w / fit, h: h / fit },
      (id) => widthOf(this.folders.get(id).name, fonts.name) + 4
    );
    this.ranked = [...this.nodes].sort(
      (a, b) => b.deg - a.deg || a.w - b.w || (a.id < b.id ? -1 : 1)
    );
    this.hover = this.hoverFolder = this.keyed = this.told = this.dragged = null;
    this.base = null;
    if (this.chosen && !this.byId.has(this.chosen)) this.chosen = null;
    this.panel.hidden = !this.chosen;
    this.makeElements();
    this.settle();
    this.view = this.home();
    this.draw();
    this.light();
    if (this.chosen) this.fillPanel();
    this.svg.classList.remove('is-arriving');
    clearTimeout(this.arrival);
    if (intro && !calm()) {
      void this.svg.getBoundingClientRect();
      this.svg.classList.add('is-arriving');
      this.arrival = setTimeout(() => this.svg.classList.remove('is-arriving'), 1300);
    }
  }

  fillEmpty(canShowAll) {
    const t = (key) => this.app.escapeHtml(i18n.t(`graph.${key}`));
    this.empty.innerHTML = `
      <svg viewBox="0 0 320 130" aria-hidden="true">
        <path class="graph-empty-a" d="M22 72C20 38 58 26 88 34S128 62 120 88 74 116 48 108 24 92 22 72Z" />
        <path class="graph-empty-b" d="M202 60C206 30 246 22 274 34S306 74 292 94 238 110 218 98 200 80 202 60Z" />
        <circle class="graph-empty-a" cx="72" cy="70" r="12" />
        <circle class="graph-empty-b" cx="250" cy="66" r="12" />
        <path class="graph-empty-line" d="M92 64C130 40 188 38 230 58" />
        <text x="161" y="34" text-anchor="middle">[[ ]]</text>
      </svg>
      <h3>${t('emptyTitle')}</h3>
      <p>${t('emptyHint')}</p>
      ${canShowAll ? `<button type="button" class="btn btn-tinted">${t('showAll')}</button>` : ''}`;
    this.empty.querySelector('button')?.addEventListener('click', () => {
      this.app.graphRangeTabs.querySelector('[data-show="all"]').click();
    });
  }

  // The elements, made once for a layout
  makeElements() {
    const esc = (text) => this.app.escapeHtml(text).replace(/"/g, '&quot;');
    const tone = (look) => `style="--c: ${look.tone}"`;
    const layer = (name) => this.svg.querySelector(`.graph-${name}`);
    this.svg.querySelector('defs').innerHTML = this.links
      .map((l, i) =>
        l.A.g === l.B.g
          ? ''
          : `<linearGradient id="graphLink${i}" gradientUnits="userSpaceOnUse">
              <stop style="stop-color: ${l.A.look.tone}" />
              <stop offset="1" style="stop-color: ${l.B.look.tone}" />
            </linearGradient>`
      )
      .join('');
    layer('washes').innerHTML = this.groups
      .map((g) => `<g class="graph-wash" ${tone(this.folders.get(g.id))}><path /><path /></g>`)
      .join('');
    layer('links').innerHTML = this.links
      .map((l, i) => {
        const stroke = l.A.g === l.B.g ? l.A.look.tone : `url(#graphLink${i})`;
        return `<path class="graph-link" pathLength="1" style="--n: ${Math.min(i, 40)}; stroke: ${stroke}" />`;
      })
      .join('');
    layer('folders').innerHTML = this.groups
      .map((g) => {
        const look = this.folders.get(g.id);
        const opens = look.folder
          ? `tabindex="0" role="button" aria-label="${esc(look.name)}, ${esc(i18n.t('graph.openFolder'))}"`
          : '';
        return `<g class="graph-folder${look.folder ? '' : ' is-loose'}" data-folder-id="${esc(g.id)}"
          ${tone(look)} ${opens}><rect /><path /><text>${esc(look.name)}</text></g>`;
      })
      .join('');
    layer('nodes').innerHTML = this.nodes
      .map((n) => {
        const label = `${n.title}, ${n.look.name}, ${i18n.t('graph.links', { count: n.deg })}`;
        const locked = this.app.isNoteLockedForView(n.note);
        return `<g class="graph-node${n.deg ? '' : ' is-alone'}" data-note-id="${esc(n.id)}"
          ${tone(n.look)} tabindex="0" role="button" aria-label="${esc(label)}"><circle /><path
          class="graph-ring" pathLength="1" /><path class="graph-dot" />${locked ? LOCK_ICON : ''}<text></text></g>`;
      })
      .join('');
    const [washes, folders, links, nodes] = ['washes', 'folders', 'links', 'nodes'].map(
      (name) => layer(name).children
    );
    this.groups.forEach((g, i) => {
      g.wash = washes[i];
      g.el = folders[i];
    });
    this.links.forEach((l, i) => {
      l.el = links[i];
      l.fade = this.svg.querySelector(`#graphLink${i}`);
    });
    this.nodes.forEach((n, i) => {
      n.el = nodes[i];
      n.label = n.el.querySelector('text');
      n.label.textContent = n.text;
    });
  }

  // After a layout or a moved note, the names, the bows and the labels find their places again
  settle() {
    this.groups.forEach(placeName);
    bendLinks(this.links, this.nodes, this.groups);
    const sides = this.labelSides({ s: 1, ranked: this.ranked.slice(0, NAMED) });
    this.nodes.forEach((n) => (n.side = sides.get(n.id)));
    this.groups.forEach((g) => this.drawWash(g));
  }

  labelSides(options) {
    const { groups, links } = this;
    return placeLabels({ ranked: this.inSight(), links, groups, s: this.view.s, ...options });
  }

  // The notes that may have their names written
  inSight() {
    if (this.nodes.length <= NAMED) return this.ranked;
    const { x, y, s } = this.view;
    return this.ranked
      .filter((n) => {
        const nx = n.x * s + x;
        const ny = n.y * s + y;
        return nx > -80 && nx < this.width + 80 && ny > -40 && ny < this.height + 40;
      })
      .slice(0, NAMED);
  }

  drawWash(g) {
    const [wide, narrow] = g.wash.children;
    wide.setAttribute('d', washPath(g, 14, hash(g.id)));
    narrow.setAttribute('d', washPath(g, 9, hash(g.id + '2')));
  }

  // A link goes from the edge of one dot to the edge of the other
  drawLink(l) {
    const k = dotScale(this.view.s);
    const [a, c1, c2, b] = curveOf(l, this.view.s);
    const edge = ([x, y], [tx, ty], r) => {
      const d = Math.hypot(tx - x, ty - y) || 1;
      return [x + ((tx - x) / d) * r, y + ((ty - y) / d) * r];
    };
    const from = edge(a, c1, l.A.r * k + 3.5);
    const to = edge(b, c2, l.B.r * k + 3.5);
    l.el.setAttribute('d', `M${from.join(' ')}C${[...c1, ...c2, ...to].join(' ')}`);
    if (!l.fade) return;
    [a, b].forEach(([x, y], i) => {
      l.fade.setAttribute(`x${i + 1}`, x);
      l.fade.setAttribute(`y${i + 1}`, y);
    });
  }

  placeNode(n) {
    const { s } = this.view;
    n.el.setAttribute('transform', `translate(${n.x * s} ${n.y * s})`);
  }

  shift() {
    const { x, y } = this.view;
    this.svg.querySelector('.graph-view').setAttribute('transform', `translate(${x} ${y})`);
  }

  // Everything that depends on the zoom
  draw() {
    const { s } = this.view;
    const set = (el, attrs) => Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    const big = nameScale(s);
    this.groups.forEach((g) => {
      const [area, line, name] = g.el.children;
      const w = g.nw * big;
      set(g.wash, { transform: `scale(${s})` });
      set(g.el, { transform: `translate(${g.nx * s} ${g.ny * s})` });
      set(name, { 'font-size': 27 * big });
      set(area, { x: -w / 2 - 6, y: -23 * big, width: w + 12, height: 32 * big });
      const d = `M${-w / 2} ${6 * big}C${-w / 5} ${4 * big} ${w / 6} ${7.5 * big} ${w / 2} ${5 * big}`;
      set(line, { d });
    });
    this.nodes.forEach((n) => {
      const r = n.r * dotScale(s);
      const [area, ring, dot, lock] = n.el.children;
      set(area, { r: r + 7 });
      set(ring, { d: ringPath(r) });
      set(dot, { d: dotPath(r, n.id) });
      if (lock !== n.label) {
        set(lock, { transform: `scale(${(r * 1.05) / 512}) translate(-224 -270)` });
      }
      set(n.label, { 'font-size': 12 * wordScale(s) });
      this.placeNode(n);
    });
    this.links.forEach((l) => this.drawLink(l));
    this.base = this.labelSides({ base: this.base });
    const unnamed = this.nodes.filter((n) => !this.base.get(n.id)).length;
    this.foot.firstElementChild.textContent = i18n.t(unnamed ? 'graph.more' : 'graph.hint', {
      count: unnamed,
    });
    this.shift();
  }

  writeLabels(sides, main) {
    const { s } = this.view;
    this.nodes.forEach((n) => {
      const side = sides.get(n.id);
      const label = n.label;
      label.style.display = side ? '' : 'none';
      if (!side) return;
      const text = n.id === main ? n.full : n.text;
      if (label.textContent !== text) label.textContent = text;
      const [x, y, w] = labelBox(n, side, s, n.id === main);
      label.setAttribute('text-anchor', { r: 'start', l: 'end' }[side] || 'middle');
      label.setAttribute('x', { r: x + 2, l: x + w - 2 }[side] ?? 0);
      label.setAttribute('y', y + 11.5 * wordScale(s));
    });
  }

  // ============ What is brought out, and the sentence about it ============

  light() {
    const id = this.dragged || this.hover || (this.hoverFolder ? null : this.keyed || this.chosen);
    let notes = null;
    let links = null;
    if (id && this.byId.has(id)) {
      notes = new Set([id, ...this.near.get(id)]);
      links = new Set(this.links.filter((l) => l.a === id || l.b === id));
    } else if (this.hoverFolder) {
      const inside = (n) => n.folder === this.hoverFolder;
      notes = new Set(this.nodes.filter(inside).map((n) => n.id));
      links = new Set(this.links.filter((l) => inside(l.A) || inside(l.B)));
    }
    this.svg.classList.toggle('is-focusing', !!notes);
    this.nodes.forEach((n) => {
      n.el.classList.toggle('is-near', !!notes?.has(n.id));
      n.el.classList.toggle('is-main', n.id === id || n.id === this.chosen);
      n.el.classList.toggle('is-told', n.id === this.told);
    });
    this.links.forEach((l) => {
      const on = !!links?.has(l);
      l.el.classList.toggle('is-near', on);
      l.el.classList.toggle('is-told', on && !!this.told && [l.a, l.b].includes(this.told));
    });
    this.groups.forEach((g) => {
      const on = !!notes && g.list.some((n) => notes.has(n.id));
      g.wash.classList.toggle('is-near', on);
      g.el.classList.toggle('is-near', on);
    });
    const sides = notes ? this.labelSides({ base: this.base, first: notes, main: id }) : this.base;
    this.writeLabels(sides, id);
    this.tell(id);
  }

  linkedTo(id) {
    return [...this.near.get(id)]
      .map((other) => this.byId.get(other))
      .sort((a, b) => b.deg - a.deg);
  }

  tell(id) {
    const word = (n) =>
      `<u style="--c: ${n.look.tone}">${this.app.escapeHtml(this.app.displayTitle(n.note))}</u>`;
    const t = (key, params) => i18n.t(`graph.${key}`, params);
    let html = '';
    if (id && this.byId.has(id)) {
      const linked = this.linkedTo(id);
      const count = linked.length;
      const named = linked.slice(0, this.width < 760 ? 1 : 2).map(word);
      const notes =
        count > named.length
          ? t('andMore', { notes: named.join(', '), count: count - named.length })
          : named.join(i18n.t('dashboard.helloAnd'));
      if (!count) html = t('noteNone');
      else html = this.chosen ? t('noteCount', { count }) : t('noteLinks', { count, notes });
    } else if (this.hoverFolder) {
      const all = this.total.filter(({ note }) => this.look(note).id === this.hoverFolder);
      const linked = all.filter((n) => n.degree).length;
      html = t(this.hoverFolder === LOOSE ? 'looseHas' : 'folderHas', {
        total: all.length,
        rest: t(!linked ? 'noneLinked' : linked === all.length ? 'allLinked' : 'someLinked', {
          count: linked,
        }),
      });
    } else if (this.app.graphShowUnlinked === true) {
      const alone = this.nodes.filter((n) => !n.deg).length;
      if (alone === this.nodes.length) html = t('emptyTitle');
      else html = alone ? t('alone', { total: this.nodes.length, count: alone }) : t('noneAlone');
    } else if (this.ranked.length) {
      html = t('most', { note: word(this.ranked[0]), count: this.ranked[0].deg });
    }
    if (this.saying === html) return;
    this.saying = html;
    this.say.innerHTML = html;
  }

  // ============ Moving the view ============

  panelWidth() {
    return this.width < 760 ? 272 : 300;
  }

  // The view the map starts in; with a note chosen, all of it beside the panel
  home() {
    if (!this.chosen) return { x: 0, y: 0, s: this.fit };
    const s = (this.width - this.panelWidth() - 24) / this.width;
    return { x: 4, y: Math.max(0, (this.height - this.height * s) / 2), s: s * this.fit };
  }

  stop() {
    cancelAnimationFrame(this.frame);
  }

  glide(to) {
    this.stop();
    if (calm()) {
      this.view = { ...to };
      this.draw();
      this.light();
      return;
    }
    const from = { ...this.view };
    const start = performance.now();
    const step = (now) => {
      const p = clamp((now - start) / 280, 0, 1);
      const e = 1 - (1 - p) ** 3;
      const s = from.s + (to.s - from.s) * e;
      const sameZoom = Math.abs(s - this.view.s) < 1e-4;
      this.view = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, s };
      if (sameZoom && p < 1) this.shift();
      else {
        this.draw();
        this.light();
      }
      if (p < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  // Back to the middle; notes moved by hand go back to their places too
  center() {
    if (!this.nodes.length) return;
    const from = { ...this.view };
    this.build();
    this.view = from;
    this.moved = false;
    this.before = this.chosen ? { x: 0, y: 0, s: this.fit } : null;
    this.draw();
    this.light();
    this.glide(this.home());
  }

  // The chosen note and its linked notes come out from under the panel
  bringOut(id) {
    const { s, x, y } = this.view;
    const set = [this.byId.get(id), ...this.linkedTo(id)];
    const xs = set.map((n) => n.x);
    const ys = set.map((n) => n.y);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    const room = { x: 20, y: 62, w: this.width - this.panelWidth() - 56, h: this.height - 102 };
    const [px, py] = [78, 26];
    if (
      x0 * s + x - px >= room.x &&
      x1 * s + x + px <= room.x + room.w &&
      y0 * s + y - py >= room.y &&
      y1 * s + y + py <= room.y + room.h
    )
      return;
    const zoom = clamp(
      Math.min(
        s,
        (room.w - 2 * px) / Math.max(1, x1 - x0),
        (room.h - 2 * py) / Math.max(1, y1 - y0)
      ),
      Math.min(0.45, this.fit),
      MAX_SCALE
    );
    // Too far apart to show together: the note itself in the middle
    const cx = (x1 - x0) * zoom > room.w - 2 * px + 1 ? set[0].x : (x0 + x1) / 2;
    const cy = (y1 - y0) * zoom > room.h - 2 * py + 1 ? set[0].y : (y0 + y1) / 2;
    this.glide({
      s: zoom,
      x: room.x + room.w / 2 - cx * zoom,
      y: room.y + room.h / 2 - cy * zoom,
    });
  }

  // ============ The chosen note ============

  choose(id, withKeys = false) {
    if (!this.byId.has(id)) return;
    if (!this.chosen) {
      this.before = { ...this.view };
      this.moved = false;
    }
    this.chosen = id;
    this.hover = this.hoverFolder = this.told = null;
    this.fillPanel();
    this.panel.hidden = false;
    this.light();
    this.bringOut(id);
    if (withKeys) this.panel.querySelector('.graph-note-open').focus();
  }

  // True when a note was chosen
  unchoose() {
    if (!this.chosen) return false;
    const id = this.chosen;
    const inside = this.panel.contains(document.activeElement);
    this.chosen = this.told = null;
    this.panel.hidden = true;
    if (inside) this.byId.get(id)?.el.focus({ preventScroll: true });
    if (this.before && !this.moved) this.glide(this.before);
    this.before = null;
    this.light();
    return true;
  }

  fillPanel() {
    const app = this.app;
    const { note, look } = this.byId.get(this.chosen);
    const esc = (text) => app.escapeHtml(text);
    const t = (key, params) => esc(i18n.t(`graph.${key}`, params));
    this.panel.style.setProperty('--c', look.tone);
    this.panel.style.setProperty('--panel-width', `${this.panelWidth()}px`);
    this.box.style.setProperty('--say-right', `${this.panelWidth() + 16}px`);
    this.panel.setAttribute('aria-label', app.displayTitle(note));
    const date = new Date(note.updatedAt || note.createdAt).toLocaleDateString(app.getLocale(), {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const words = app.isNoteLockedForView(note) ? null : app.tagNotePreview(note, 320);
    const text =
      words === null
        ? `<p class="graph-note-text is-locked"><i class="fas fa-lock"></i><span>${t('locked')}</span></p>`
        : `<p class="graph-note-text">${words ? esc(words) : t('emptyNote')}</p>`;
    const rows = this.linkedTo(this.chosen)
      .map(
        (n) => `<button type="button" class="graph-row" data-note-id="${esc(n.id)}"
          style="--c: ${n.look.tone}"><span>${esc(app.displayTitle(n.note))}</span><em>${esc(n.look.name)}</em></button>`
      )
      .join('');
    this.panel.innerHTML = `
      <div class="graph-note-top">
        ${
          look.folder
            ? `<button type="button" class="graph-note-folder" title="${t('openFolder')}"><i class="fas fa-folder"></i><span>${esc(look.name)}</span></button>`
            : `<span class="graph-note-folder"><span>${esc(look.name)}</span></span>`
        }
        <button type="button" class="btn-icon btn-icon-sm graph-note-close" title="${t('close')}" aria-label="${t('close')}">
          <i class="fas fa-times"></i>
        </button>
      </div>
      <div class="graph-note-body">
        <h3><span>${esc(app.displayTitle(note))}</span></h3>
        <p class="graph-note-date">${t('edited', { date })}</p>
        ${text}
        <h4>${t('linkedNotes')}</h4>
        ${rows || `<p class="graph-note-none">${t('noLinks')}</p>`}
      </div>
      <div class="graph-note-foot">
        <button type="button" class="btn btn-primary graph-note-open">${t('open')}</button>
      </div>`;
  }

  openNote(id) {
    const note = this.byId.get(id)?.note;
    if (note && this.app.notes.includes(note)) this.app.selectNote(note);
  }

  openFolder(id) {
    const folder = this.folders.get(id)?.folder;
    if (folder) this.app.revealFolderInList(folder);
  }

  wirePanel() {
    this.panel.addEventListener('click', (e) => {
      const button = e.target.closest('button');
      if (!button) return;
      if (button.matches('.graph-note-close')) this.unchoose();
      else if (button.matches('.graph-note-open')) this.openNote(this.chosen);
      else if (button.matches('.graph-note-folder'))
        this.openFolder(this.byId.get(this.chosen).folder);
      else this.choose(button.dataset.noteId, button.matches(':focus-visible'));
    });
    // The link to a note of the list is drawn thicker while the pointer is on its row
    const point = (e) => {
      const id = e.target.closest?.('.graph-row')?.dataset.noteId || null;
      if (id === this.told) return;
      this.told = id;
      this.light();
    };
    this.panel.addEventListener('pointerover', point);
    this.panel.addEventListener('focusin', point);
    this.panel.addEventListener('pointerleave', () => {
      if (!this.told) return;
      this.told = null;
      this.light();
    });
  }

  // ============ Pointer, wheel and keys ============

  noteAt(e) {
    return e.target.closest?.('.graph-node')?.dataset.noteId || null;
  }

  folderAt(e) {
    return e.target.closest?.('.graph-folder')?.dataset.folderId || null;
  }

  wirePointer() {
    const { svg, box } = this;
    let wait = 0;
    svg.addEventListener('pointerover', (e) => {
      if (this.dragged || svg.classList.contains('is-dragging')) return;
      const id = this.noteAt(e);
      const folder = id ? null : this.folderAt(e);
      clearTimeout(wait);
      if (id === this.hover && folder === this.hoverFolder) return;
      const leave = () => {
        this.hover = id;
        this.hoverFolder = folder;
        this.light();
      };
      // From one note to the next the map does not light up in between
      if (id || folder) leave();
      else wait = setTimeout(leave, 70);
    });
    svg.addEventListener('pointerleave', () => {
      clearTimeout(wait);
      if (this.dragged || !(this.hover || this.hoverFolder)) return;
      this.hover = this.hoverFolder = null;
      this.light();
    });

    // The second press of a double click opens the note, even when the map has moved since
    let tap = null;
    box.addEventListener(
      'pointerdown',
      (e) => {
        const last = tap;
        tap = null;
        if (e.button !== 0 || !last || performance.now() - last.at > 420) return;
        if (Math.hypot(e.clientX - last.x, e.clientY - last.y) > 6) return;
        e.preventDefault();
        e.stopPropagation();
        this.openNote(last.id);
      },
      true
    );

    // Dragging: a note moves that note, the background moves the map
    svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.stop();
      const id = this.noteAt(e);
      const folder = id ? null : this.folderAt(e);
      const n = id && this.byId.get(id);
      const from = { x: e.clientX, y: e.clientY, view: { ...this.view }, nx: n?.x, ny: n?.y };
      let moved = false;
      // Keep getting the moves outside the map (a pointer the page did not see cannot be captured)
      try {
        svg.setPointerCapture(e.pointerId);
      } catch {}
      if (n) {
        this.dragged = id;
        clearTimeout(wait);
        this.hoverFolder = null;
        this.light();
      }
      const onMove = (ev) => {
        const dx = ev.clientX - from.x;
        const dy = ev.clientY - from.y;
        if (!moved && Math.hypot(dx, dy) < 4) return;
        moved = true;
        svg.classList.add('is-dragging');
        if (n) {
          n.x = from.nx + dx / this.view.s;
          n.y = from.ny + dy / this.view.s;
          this.placeNode(n);
          this.links.filter((l) => l.A === n || l.B === n).forEach((l) => this.drawLink(l));
          this.drawWash(n.g);
        } else {
          this.moved = true;
          this.view = { ...this.view, x: from.view.x + dx, y: from.view.y + dy };
          this.shift();
        }
      };
      const onUp = (ev) => {
        svg.removeEventListener('pointermove', onMove);
        svg.removeEventListener('pointerup', onUp);
        svg.removeEventListener('pointercancel', onUp);
        svg.classList.remove('is-dragging');
        this.dragged = null;
        if (n && moved) {
          n.moved = n.g.loose = true;
          this.hover = id;
          this.settle();
        }
        if (moved) {
          if (n || this.nodes.length > NAMED) this.draw();
          this.light();
        } else if (ev.type === 'pointercancel') this.light();
        else if (n) {
          tap = { id, at: performance.now(), x: ev.clientX, y: ev.clientY };
          this.choose(id);
        } else if (folder && folder !== LOOSE) this.openFolder(folder);
        else if (!this.unchoose()) this.light();
      };
      svg.addEventListener('pointermove', onMove);
      svg.addEventListener('pointerup', onUp);
      svg.addEventListener('pointercancel', onUp);
    });

    // The wheel zooms around the pointer
    svg.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.stop();
        this.moved = true;
        const rect = svg.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const { x, y, s: old } = this.view;
        const s = clamp(
          old * Math.exp(-e.deltaY * 0.0015),
          Math.min(MIN_SCALE, this.fit),
          MAX_SCALE
        );
        this.view = { x: px - ((px - x) * s) / old, y: py - ((py - y) * s) / old, s };
        // Several turns of the wheel in one frame are drawn once
        this.frame = requestAnimationFrame(() => {
          this.draw();
          this.light();
        });
      },
      { passive: false }
    );
  }

  wireKeys() {
    this.svg.addEventListener('focusin', (e) => {
      const id = this.noteAt(e);
      if (!id || !e.target.matches(':focus-visible')) return;
      this.keyed = id;
      this.light();
      // A note reached with Tab comes into sight
      const n = this.byId.get(id);
      const { x, y, s } = this.view;
      const right = this.width - (this.chosen ? this.panelWidth() + 16 : 0) - 50;
      const [nx, ny] = [n.x * s + x, n.y * s + y];
      const dx = clamp(nx, 50, right) - nx;
      const dy = clamp(ny, 80, this.height - 60) - ny;
      if (!dx && !dy) return;
      this.moved = true;
      this.glide({ x: x + dx, y: y + dy, s });
    });
    this.svg.addEventListener('focusout', () => {
      if (!this.keyed) return;
      this.keyed = null;
      this.light();
    });
    this.svg.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const id = this.noteAt(e);
      const folder = this.folderAt(e);
      if (!id && !folder) return;
      e.preventDefault();
      if (id) this.choose(id, true);
      else this.openFolder(folder);
    });
  }
}

export class NoteGraphFeature {
  // The notes in the graph and their links (each pair once, either direction)
  noteGraph({ unlinked = false } = {}) {
    const notes = this.notes.filter((n) => !n.isArchived && !this.isNoteHiddenByFolderLock(n));
    const ids = new Set(notes.map((n) => n.id));
    const byTitle = this.linkTitleIndex();
    const pairs = new Map();
    notes.forEach((note) => {
      if (this.isNoteLockedForView(note)) return;
      const content = note.content || '';
      const targets = [...content.matchAll(/data-note-id="([^"]+)"/g)].map((m) => m[1]);
      // Markdown notes link with [[Title]]
      if (note.isMarkdown) {
        [...content.matchAll(/\[\[([^\]\n]+)\]\]/g)].forEach((m) => {
          const target = this.noteByLinkTitle(m[1], note, byTitle);
          if (target) targets.push(target.id);
        });
      }
      targets.forEach((target) => {
        if (target === note.id || !ids.has(target)) return;
        const key = [note.id, target].sort().join('|');
        if (!pairs.has(key)) pairs.set(key, { source: note.id, target });
      });
    });
    const links = [...pairs.values()];
    const degree = new Map();
    links.forEach(({ source, target }) => {
      degree.set(source, (degree.get(source) || 0) + 1);
      degree.set(target, (degree.get(target) || 0) + 1);
    });
    const nodes = notes
      .filter((n) => unlinked || degree.has(n.id))
      .map((note) => ({ id: note.id, note, degree: degree.get(note.id) || 0 }));
    return { nodes, links };
  }

  showNoteGraph() {
    this.showScreen('graph');
    if (this.graphMap) this.graphMap.chosen = null;
    this.renderNoteGraph({ intro: true });
  }

  renderNoteGraph(options) {
    if (!this.graphCanvas) return;
    this.graphMap ??= new GraphMap(this, this.graphCanvas);
    const unlinked = this.graphShowUnlinked === true;
    this.graphRangeTabs?.querySelectorAll('.segment').forEach((tab) => {
      tab.classList.toggle('active', (tab.dataset.show === 'all') === unlinked);
    });
    this.graphMap.build(options);
  }

  // The list changed (a note, a title, a folder, a lock): the map on screen follows
  refreshNoteGraph() {
    if (this.currentScreen !== 'graph' || !this.graphMap) return;
    if (this.graphMap.signature() !== this.graphMap.shown) this.renderNoteGraph();
  }

  // Escape puts the chosen note away; true when there was one
  closeGraphNote() {
    return this.currentScreen === 'graph' && !!this.graphMap?.unchoose();
  }

  setupNoteGraph() {
    this.graphNavBtn?.addEventListener('click', () =>
      this.toggleScreenFromButton('graph', () => this.showNoteGraph())
    );
    this.graphRangeTabs?.addEventListener('click', (e) => {
      const tab = e.target.closest('.segment');
      if (!tab) return;
      this.graphShowUnlinked = tab.dataset.show === 'all';
      this.graphMap.chosen = null;
      this.renderNoteGraph({ intro: true });
    });
    this.graphFitBtn?.addEventListener('click', () => this.graphMap?.center());
    // A new size lays the map out again (the same layout, fitted to the new size)
    if (this.graphCanvas && typeof ResizeObserver === 'function') {
      new ResizeObserver(() => {
        const { width, height } = this.graphCanvas.getBoundingClientRect();
        const size = `${Math.round(width)}x${Math.round(height)}`;
        if (this.currentScreen === 'graph' && width && size !== this.graphMap?.size) {
          this.renderNoteGraph();
        }
      }).observe(this.graphCanvas);
    }
  }
}
