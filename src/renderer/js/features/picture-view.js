// A picture shown large, from an open note or the gallery. The page grows pale, the note's color
// falls from the top as a light, and the picture grows out of its own place; under it stands the
// note's title with its pen line. The arrows go to the other pictures, the wheel and a double click
// zoom, a drag moves a zoomed picture; Escape, the close button and a click beside it put it back.

import { i18n } from '../i18n.js';
import { keepTabInside } from '../keep-focus.js';

const EASE = 'cubic-bezier(.2,.75,.2,1)';
// The room round a picture at rest: the arrows beside it, the note's title under it
const PAD = { t: 34, b: 112, l: 88, r: 88 };
// A small picture is not enlarged more than this by itself
const MAX_FIT = 3;
// The controls leave a zoomed picture alone after the mouse has rested this long
const REST_MS = 2200;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const t = (key, params) => i18n.t(`pictureView.${key}`, params);
const button = (act, icon, cls = '') =>
  `<button type="button" class="pv-btn ${cls}" data-act="${act}" title="${t(act)}" aria-label="${t(act)}"><i class="fas ${icon}"></i></button>`;

export class PictureViewFeature {
  // The pictures of the note on screen
  openNotePicture(img) {
    const note = this.currentNote;
    if (!note) return;
    const items = [...this.viewerText.querySelectorAll('img')]
      .filter((el) => el === img || (el.src && !el.closest('a') && el.naturalWidth))
      .map((el) => ({ note, src: el.src, el }));
    this.openPictureView(
      items,
      items.findIndex((item) => item.el === img)
    );
  }

  // items: [{ note, src, el: the picture in its place }]
  openPictureView(items, at, { gallery = false } = {}) {
    this.dropPictureView();
    const el = document.createElement('div');
    el.className = 'picture-view';
    el.tabIndex = -1;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', t('label'));
    const arrows =
      items.length > 1
        ? button('prev', 'fa-chevron-left', 'pv-arrow pv-fades') +
          button('next', 'fa-chevron-right', 'pv-arrow pv-fades')
        : '';
    el.innerHTML = `
      <div class="pv-ground"></div>
      <div class="pv-glow"></div>
      <div class="pv-stage"></div>
      ${button('close', 'fa-times', 'pv-close pv-fades')}${arrows}
      <div class="pv-foot pv-fades">
        <div class="pv-set">
          ${button('zoomOut', 'fa-minus')}
          <button type="button" class="pv-share" data-act="fit" title="${t('fit')}" aria-label="${t('fit')}"></button>
          ${button('zoomIn', 'fa-plus')}
        </div>
        <div class="pv-name">
          <button type="button" data-act="note"><span></span>${gallery ? '<i class="fas fa-arrow-right"></i>' : ''}</button>
          <p></p>
        </div>
        <div class="pv-set pv-end">${button('copy', 'fa-copy')}${button('save', 'fa-download')}</div>
      </div>
      <div class="pv-tell" role="status"></div>`;
    const view = {
      el,
      items,
      at,
      gallery,
      stage: el.querySelector('.pv-stage'),
      z: 1,
      x: 0,
      y: 0,
      since: performance.now(),
      from: document.activeElement,
      keys: (e) => this.onPictureKey(e),
      size: () => {
        if (view.closing) return;
        this.placePicture();
        this.holdPicture();
        this.paintPicture();
      },
    };
    this.pictureView = view;
    // Over everything, the dialogs and the title bar too; every key is the view's
    document.body.append(el);
    document.addEventListener('keydown', view.keys, true);
    window.addEventListener('resize', view.size);
    this.setupPictureMouse(view);

    this.hangPicture();
    this.labelPicture();
    this.paintPicture();
    this.flyPicture(true);
    el.focus({ preventScroll: true });
    this.wakePictureControls();
  }

  // ============ The picture on the stage ============
  // The free room of the stage
  pictureRoom() {
    const { stage } = this.pictureView;
    const w = Math.max(80, stage.clientWidth - PAD.l - PAD.r);
    const h = Math.max(80, stage.clientHeight - PAD.t - PAD.b);
    return { w, h, cx: PAD.l + w / 2, cy: PAD.t + h / 2 };
  }

  // The picture now shown, a new element (the one before leaves by itself)
  hangPicture() {
    const view = this.pictureView;
    const { src, el } = view.items[view.at];
    const img = document.createElement('img');
    img.className = 'pv-picture';
    img.alt = el?.alt || '';
    img.draggable = false;
    img.src = src;
    view.img = img;
    view.stage.append(img);
    this.placePicture();
    if (!img.naturalWidth)
      img.addEventListener(
        'load',
        () => {
          if (this.pictureView !== view || view.img !== img || view.closing) return;
          view.size();
        },
        { once: true }
      );
  }

  // Its own size: known once it has loaded; the one in its place may have loaded already. A drawing
  // without a size of its own has the shape it is shown in
  pictureSize() {
    const view = this.pictureView;
    const { el } = view.items[view.at];
    const from = [view.img, el].find((img) => img?.naturalWidth);
    if (from) return { w: from.naturalWidth, h: from.naturalHeight };
    return { w: el?.clientWidth || 300, h: el?.clientHeight || 200 };
  }

  placePicture() {
    const view = this.pictureView;
    const room = this.pictureRoom();
    const { w, h } = this.pictureSize();
    const scale = Math.min(room.w / w, room.h / h, MAX_FIT);
    view.fit = { scale, w: Math.round(w * scale), h: Math.round(h * scale) };
    Object.assign(view.img.style, {
      width: `${view.fit.w}px`,
      height: `${view.fit.h}px`,
      left: `${room.cx - view.fit.w / 2}px`,
      top: `${room.cy - view.fit.h / 2}px`,
    });
  }

  picturePose() {
    const { x, y, z } = this.pictureView;
    return `translate(${x}px, ${y}px) scale(${z})`;
  }

  paintPicture(smooth) {
    const view = this.pictureView;
    view.img.style.transition = smooth && !calm() ? `transform .24s ${EASE}` : 'none';
    view.img.style.transform = this.picturePose();
    view.el.classList.toggle('is-zoomed', view.z > 1.001);
    view.el.querySelector('.pv-share').textContent =
      `%${Math.round(view.fit.scale * view.z * 100)}`;
    const off = {
      prev: view.at === 0,
      next: view.at === view.items.length - 1,
      zoomOut: view.z <= 1.001,
      zoomIn: view.z >= this.pictureMaxZoom() - 0.001,
    };
    Object.entries(off).forEach(([act, value]) =>
      view.el.querySelector(`[data-act="${act}"]`)?.setAttribute('aria-disabled', String(value))
    );
  }

  labelPicture() {
    const { el, items, at, gallery } = this.pictureView;
    const { note } = items[at];
    el.style.setProperty('--tone', this.noteTone(note) || 'var(--accent-color)');
    const name = el.querySelector('.pv-name button');
    const title = this.displayTitle(note);
    // Another note: its line is drawn again
    if (name.dataset.note !== String(note.id)) {
      name.dataset.note = note.id;
      name.firstElementChild.textContent = title;
      name.title = `${title}\n${t(gallery ? 'openNote' : 'toNote')}`;
      name.classList.remove('is-new');
      void name.offsetWidth;
      name.classList.add('is-new');
    }
    const count = items.length;
    const nth = at < 10 ? t(`nth.${at + 1}`) : t('nth.more', { n: at + 1 });
    el.querySelector('.pv-name p').textContent =
      count === 1
        ? t(gallery ? 'onlyGallery' : 'only')
        : t(gallery ? 'inGallery' : 'inNote', { count, nth });
  }

  goToPicture(at) {
    const view = this.pictureView;
    if (view.closing || at === view.at || !view.items[at]) return;
    const way = Math.sign(at - view.at);
    const before = view.img;
    const pose = this.picturePose();
    this.hidePicturePlace(false);
    Object.assign(view, { at, z: 1, x: 0, y: 0 });
    this.hangPicture();
    this.labelPicture();
    this.paintPicture();
    this.hidePicturePlace(true);
    this.wakePictureControls();
    this.tellPicture(view.el.querySelector('.pv-name p').textContent);
    if (calm()) {
      before.remove();
      return;
    }
    // The one before leaves to one side, the new one comes from the other
    before.style.pointerEvents = 'none';
    const away = { transform: `translate(${-70 * way}px, 0) scale(1)`, opacity: 0 };
    before.animate([{ transform: pose, opacity: 1 }, away], {
      duration: 170,
      easing: 'ease-in',
      fill: 'forwards',
    }).onfinish = () => before.remove();
    view.img.animate(
      [
        { transform: `translate(${90 * way}px, 0) scale(1)`, opacity: 0 },
        { transform: this.picturePose(), opacity: 1 },
      ],
      { duration: 300, easing: EASE }
    );
  }

  // ============ Zoom ============
  pictureMaxZoom() {
    return Math.max(4, 4 / this.pictureView.fit.scale);
  }

  // k times larger; the point (px, py), counted from the resting picture's middle, stays in place
  zoomPicture(k, [px, py] = [0, 0], smooth = true) {
    const view = this.pictureView;
    const z = Math.min(this.pictureMaxZoom(), Math.max(1, view.z * k));
    const by = z / view.z;
    view.x = px - (px - view.x) * by;
    view.y = py - (py - view.y) * by;
    view.z = z;
    this.holdPicture();
    this.paintPicture(smooth);
    this.wakePictureControls();
  }

  // A zoomed picture always covers the middle of the stage
  holdPicture() {
    const view = this.pictureView;
    const room = this.pictureRoom();
    const mx = Math.max(0, (view.fit.w * view.z - room.w) / 2);
    const my = Math.max(0, (view.fit.h * view.z - room.h) / 2);
    view.x = Math.min(mx, Math.max(-mx, view.x));
    view.y = Math.min(my, Math.max(-my, view.y));
  }

  // The first double click fills the window or shows the picture's own size, the second fits it
  togglePictureZoom(point) {
    const { z, fit } = this.pictureView;
    if (z > 1.001) return this.zoomPicture(1 / z);
    const room = this.pictureRoom();
    const cover = Math.max(room.w / fit.w, room.h / fit.h);
    this.zoomPicture(Math.max(2, Math.min(cover, 1 / fit.scale)), point);
  }

  // ============ Its own place ============
  // The picture's place on the page: in the note, or its tile in the gallery
  picturePlace() {
    const { items, at } = this.pictureView;
    const { el } = items[at];
    return el?.isConnected && el.checkVisibility() ? el : null;
  }

  hidePicturePlace(on) {
    this.picturePlace()?.classList.toggle('is-pictured', on);
  }

  // The large picture lying exactly on its place, cut as it is cut there
  pictureLyingOn(place) {
    const { stage, fit } = this.pictureView;
    const at = (place.closest('.gallery-tile') || place).getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    const room = this.pictureRoom();
    const k = Math.max(at.width / fit.w, at.height / fit.h) || 0.01;
    const ix = Math.max(0, (fit.w - at.width / k) / 2);
    const iy = Math.max(0, (fit.h - at.height / k) / 2);
    const x = at.left + at.width / 2 - s.left - room.cx;
    const y = at.top + at.height / 2 - s.top - room.cy;
    const round = parseFloat(
      getComputedStyle(place.closest('.gallery-tile') || place).borderRadius
    );
    return {
      transform: `translate(${x}px, ${y}px) scale(${k})`,
      clipPath: `inset(${iy}px ${ix}px round ${(round || 0) / k}px)`,
    };
  }

  // Out of its place, or back into it
  flyPicture(out, done) {
    const { img } = this.pictureView;
    const place = this.picturePlace();
    this.hidePicturePlace(true);
    if (!place || calm()) return done?.();
    const here = { transform: this.picturePose(), clipPath: 'inset(-90px round 0px)' };
    const there = this.pictureLyingOn(place);
    img.style.transition = 'none';
    const flight = img.animate(out ? [there, here] : [here, there], {
      duration: out ? 360 : 280,
      easing: out ? EASE : 'cubic-bezier(.4,0,.2,1)',
      fill: out ? 'none' : 'forwards',
    });
    if (done) flight.onfinish = done;
  }

  // Scrolls the page so that the picture's place is in sight
  showPicturePlace() {
    const place = this.picturePlace();
    if (!place) return;
    let box = place.parentElement;
    while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    if (!box) return;
    const a = place.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (a.top < b.top || a.bottom > b.bottom)
      box.scrollBy({
        top: a.top + a.height / 2 - (b.top + b.height / 2),
        behavior: 'instant',
      });
  }

  closePictureView() {
    const view = this.pictureView;
    if (!view || view.closing) return;
    view.closing = true;
    this.showPicturePlace();
    view.el.classList.add('is-leaving');
    this.flyPicture(false, () => {
      if (this.pictureView !== view) return;
      this.dropPictureView();
      if (view.from?.isConnected && view.from !== document.body)
        view.from.focus({ preventScroll: true });
    });
  }

  // Gone at once: another page opened, or the note was locked
  dropPictureView() {
    const view = this.pictureView;
    if (!view) return;
    clearTimeout(view.timer);
    document.removeEventListener('keydown', view.keys, true);
    window.removeEventListener('resize', view.size);
    view.el.remove();
    this.pictureView = null;
    document.querySelectorAll('.is-pictured').forEach((el) => el.classList.remove('is-pictured'));
  }

  // To the note: from the gallery it opens, and the picture lands in its place there
  async pictureToNote() {
    const view = this.pictureView;
    if (!view.gallery) return this.closePictureView();
    const { note, src } = view.items[view.at];
    const nth = view.items.filter(
      (item, i) => i < view.at && item.note === note && item.src === src
    );
    view.moving = true;
    this.openNote(note);
    view.moving = false;
    // The note's pictures take their room once they have loaded
    const find = () =>
      [...this.viewerText.querySelectorAll('img')].filter((img) => img.getAttribute('src') === src)[
        nth.length
      ];
    for (let i = 0; i < 40 && !(find()?.complete && find().naturalWidth); i++)
      await new Promise((resolve) => setTimeout(resolve, 15));
    if (this.pictureView !== view || view.closing) return;
    view.items[view.at].el = find();
    view.from = null;
    this.closePictureView();
  }

  // ============ Copy and save ============
  async takePicture(act) {
    const view = this.pictureView;
    const { note, src } = view.items[view.at];
    let result = null;
    try {
      if (act === 'copy') {
        // The middle of the window is always the picture
        const s = view.stage.getBoundingClientRect();
        const room = this.pictureRoom();
        result = await window.electronAPI.copyPicture({ x: s.left + room.cx, y: s.top + room.cy });
      } else {
        const n = view.items.filter((item, i) => i <= view.at && item.note === note).length;
        const name = this.displayTitle(note)
          .replace(/[\\/:*?"<>|\n]/g, '')
          .trim()
          .slice(0, 60);
        result = await window.electronAPI.savePicture({ src, name: `${name} ${n}`.trim() });
      }
    } catch (err) {
      console.error('The picture could not be taken:', err);
    }
    if (result?.canceled) return;
    if (!result?.ok) {
      this.showNotification(t(`${act}Failed`), 'error');
      return;
    }
    if (this.pictureView !== view) return;
    this.tellPicture(t(act === 'copy' ? 'copied' : 'saved'));
    // The button turns into a check mark for a moment
    const sign = view.el.querySelector(`[data-act="${act}"] i`);
    const own = act === 'copy' ? 'fa-copy' : 'fa-download';
    sign.className = 'fas fa-check';
    clearTimeout(sign.back);
    sign.back = setTimeout(() => (sign.className = `fas ${own}`), 1600);
    this.wakePictureControls();
  }

  tellPicture(text) {
    this.pictureView.el.querySelector('.pv-tell').textContent = text;
  }

  // ============ Mouse and keyboard ============
  actOnPicture(act) {
    const view = this.pictureView;
    if (!view || view.closing || view.moving) return;
    const acts = {
      close: () => this.closePictureView(),
      note: () => this.pictureToNote(),
      prev: () => this.goToPicture(view.at - 1),
      next: () => this.goToPicture(view.at + 1),
      first: () => this.goToPicture(0),
      last: () => this.goToPicture(view.items.length - 1),
      zoomIn: () => this.zoomPicture(1.5),
      zoomOut: () => this.zoomPicture(1 / 1.5),
      fit: () => this.zoomPicture(1 / view.z),
      copy: () => this.takePicture('copy'),
      save: () => this.takePicture('save'),
    };
    acts[act]?.();
  }

  onPictureKey(e) {
    const view = this.pictureView;
    // The page behind hears no key
    e.stopImmediatePropagation();
    if (view.closing) return e.preventDefault();
    if (e.key === 'Tab') {
      keepTabInside(e, view.el);
      this.wakePictureControls();
      return;
    }
    const key = e.key.toLowerCase();
    const plain = {
      escape: 'close',
      arrowleft: 'prev',
      arrowright: 'next',
      home: 'first',
      end: 'last',
      '+': 'zoomIn',
      '=': 'zoomIn',
      '-': 'zoomOut',
      0: 'fit',
      n: 'note',
    };
    const act = e.ctrlKey || e.metaKey ? { c: 'copy', s: 'save' }[key] : !e.altKey && plain[key];
    // Enter and Space press the focused button; the window's own keys (Alt+F4) stay
    if (act || e.ctrlKey || e.metaKey) e.preventDefault();
    if (act && !(e.repeat && ['close', 'note', 'copy', 'save'].includes(act)))
      this.actOnPicture(act);
  }

  setupPictureMouse(view) {
    const { el, stage } = view;
    const point = (e) => {
      const s = stage.getBoundingClientRect();
      const room = this.pictureRoom();
      return [e.clientX - s.left - room.cx, e.clientY - s.top - room.cy];
    };
    let press = null;
    let moved = false;
    el.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act) this.actOnPicture(act);
      else if (!moved && !e.target.closest('.pv-picture, .pv-foot')) this.closePictureView();
    });
    el.addEventListener('dblclick', (e) => {
      // Not the second click of a double click on the picture in the note
      if (e.target !== view.img || view.closing || performance.now() - view.since < 500) return;
      this.togglePictureZoom(point(e));
    });
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (view.closing || view.moving) return;
        const by = e.deltaY * (e.deltaMode === 1 ? 33 : 1);
        this.zoomPicture(Math.exp(-by * (e.ctrlKey ? 0.008 : 0.0018)), point(e), false);
      },
      { passive: false }
    );
    el.addEventListener('pointerdown', (e) => {
      moved = false;
      if (e.button || view.closing || !stage.contains(e.target)) return;
      press = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    });
    el.addEventListener('pointermove', (e) => {
      this.wakePictureControls();
      if (!press || view.closing) return;
      const dx = e.clientX - press.x;
      const dy = e.clientY - press.y;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      if (view.z <= 1.001) return;
      // Held also outside the window
      if (!el.classList.contains('is-held')) stage.setPointerCapture(e.pointerId);
      el.classList.add('is-held');
      view.x = press.vx + dx;
      view.y = press.vy + dy;
      this.holdPicture();
      this.paintPicture();
    });
    ['pointerup', 'pointercancel'].forEach((type) =>
      el.addEventListener(type, () => {
        press = null;
        el.classList.remove('is-held');
      })
    );
  }

  wakePictureControls() {
    const view = this.pictureView;
    if (!view) return;
    view.el.classList.remove('is-idle');
    clearTimeout(view.timer);
    view.timer = setTimeout(() => {
      const busy = view.el.querySelector(
        '.pv-fades:hover, .pv-fades:focus-visible, .pv-fades :focus-visible'
      );
      if (!busy) view.el.classList.add('is-idle');
    }, REST_MS);
  }
}
