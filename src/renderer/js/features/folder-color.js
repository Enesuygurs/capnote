// The window for a folder's color and icon, from its right-click menu: a sibling of the
// confirmation (confirm.js, 26-confirm.css). Ten colors, each with the name of a folder that uses
// it, any other color from a field, and the icons. What is chosen shows at once in the notes list,
// where the folder's rows stay lit, and on the page behind; it is kept only with "Save".

import { i18n } from '../i18n.js';
import { hsvHex, hsvOf, inkOf, readHex, sameColor } from '../folder-palette.js';
import { keepTabInside } from '../keep-focus.js';
import { NOTE_ICONS } from './note-look.js';
import { PENCILS, RING } from './pencil-box.js';

const TABS = ['app', 'own', 'icon'];
const DABS_IN_ROW = 5;
const ICONS_IN_ROW = 9;
const LIT_NOTES = 3;
const ICONS = ['', ...NOTE_ICONS.filter((name) => name !== 'fa-circle')];
const t = (key, params) => i18n.t(`folderColor.${key}`, params);
const clamp = (v) => Math.min(1, Math.max(0, v));
const isListed = (color) => PENCILS.some(([, value]) => value === color);

// The chosen one of a group gets the hand-drawn ring and the keyboard's stop (the first one, when
// none is chosen)
function markChoice(box, isChosen) {
  const all = [...box.children];
  const chosen = all.find(isChosen);
  all.forEach((button) => {
    const on = button === chosen;
    button.setAttribute('aria-checked', String(on));
    button.tabIndex = button === (chosen || all[0]) ? 0 : -1;
    const ring = button.querySelector('.look-ring');
    if (on && !ring) button.insertAdjacentHTML('beforeend', RING);
    else if (!on) ring?.remove();
  });
}

export class FolderColorFeature {
  setupFolderColor() {
    const modal = this.folderColorModal;
    const box = modal.querySelector('.folder-color');
    const [field, hue] = box.querySelectorAll('.color-field, .color-hue');
    const code = box.querySelector('.color-code');
    const input = code.querySelector('input');
    const leave = () => this.hideModal(modal);
    modal.cancel = leave;
    box.querySelector('[data-act="save"]').addEventListener('click', () => this.saveFolderColor());
    box.querySelector('[data-act="leave"]').addEventListener('click', leave);
    // Closed in any way: what was not saved goes
    new MutationObserver(() => {
      if (this.colorDraft && modal.classList.contains('hidden')) this.leaveFolderColor();
    }).observe(modal, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', () => this.colorDraft && this.lightColorRows());

    box.addEventListener('click', (e) => {
      const button = e.target.closest('button');
      if (button?.dataset.tab) this.showColorTab(button.dataset.tab);
      else if (button?.getAttribute('role') === 'radio') this.pickFolderLook(button);
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') return keepTabInside(e, box);
      const at = e.target;
      const role = at.getAttribute('role');
      // Chosen with the arrows, one Enter keeps it (not the one still held from the menu)
      if (e.key === 'Enter' && (role === 'radio' || role === 'slider')) {
        e.preventDefault();
        if (!e.repeat) this.saveFolderColor();
      } else if (role === 'tab') {
        const step = { ArrowRight: 1, ArrowLeft: TABS.length - 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        this.showColorTab(TABS[(TABS.indexOf(at.dataset.tab) + step) % TABS.length], true);
      } else if (role === 'radio') {
        const row = 'icon' in at.dataset ? ICONS_IN_ROW : DABS_IN_ROW;
        const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: row, ArrowUp: -row }[e.key];
        if (!step) return;
        e.preventDefault();
        const all = [...at.parentElement.children];
        let to = all.indexOf(at) + step;
        if (Math.abs(step) === 1) to = (to + all.length) % all.length;
        if (!all[to]) return;
        all[to].focus();
        this.pickFolderLook(all[to]);
      } else if (at === field) {
        const n = e.shiftKey ? 0.1 : 0.02;
        const by = { ArrowRight: [n, 0], ArrowLeft: [-n, 0], ArrowUp: [0, n], ArrowDown: [0, -n] };
        if (!by[e.key]) return;
        e.preventDefault();
        const { s, v } = this.colorDraft.hsv;
        this.mixFolderColor({ s: clamp(s + by[e.key][0]), v: clamp(v + by[e.key][1]) });
      } else if (at === hue) {
        const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
        if (!way) return;
        e.preventDefault();
        const by = way * (e.shiftKey ? 15 : 3);
        this.mixFolderColor({ h: (this.colorDraft.hsv.h + by + 360) % 360 });
      }
    });

    // Pressed or dragged over: fn(x, y), from 0 to 1
    const slide = (el, fn) => {
      const tell = (e) => {
        const r = el.getBoundingClientRect();
        fn(clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height));
      };
      el.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        e.preventDefault();
        el.focus();
        el.setPointerCapture(e.pointerId);
        tell(e);
      });
      el.addEventListener('pointermove', (e) => el.hasPointerCapture(e.pointerId) && tell(e));
    };
    slide(field, (s, y) => this.mixFolderColor({ s, v: 1 - y }));
    slide(hue, (x) => this.mixFolderColor({ h: x * 359.9 }));

    // The code: read as it is typed (three digits may still become six), put back when it cannot
    // be read
    const isBad = (bad) => code.classList.toggle('is-bad', bad);
    input.addEventListener('input', () => {
      const text = input.value.trim();
      if (text.replace('#', '').length === 6 && readHex(text)) this.setFolderColor(readHex(text));
      isBad(!/^#?[0-9a-f]{0,6}$/i.test(text));
    });
    input.addEventListener('blur', () => {
      if (!this.colorDraft) return;
      const typed = readHex(input.value);
      if (typed && typed !== this.colorDraft.color) this.setFolderColor(typed);
      isBad(false);
      input.value = this.colorDraft.color;
    });
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const typed = readHex(input.value);
      if (!typed) return isBad(true);
      this.setFolderColor(typed);
      this.saveFolderColor();
    });
  }

  openFolderColor(folder) {
    const modal = this.folderColorModal;
    const box = modal.querySelector('.folder-color');
    const name = this.folderDisplayName(folder);
    const color = readHex(this.safeColor(folder.color));
    this.colorDraft = {
      folder,
      color,
      icon: NOTE_ICONS.includes(folder.icon) ? folder.icon : '',
      hsv: hsvOf(color),
      from: document.activeElement,
    };
    this.colorDraft.was = { color, icon: this.colorDraft.icon };

    const title = box.querySelector('h3');
    title.classList.toggle('is-long', name.length > 20);
    title.title = name;
    title.firstElementChild.textContent = name;
    const tabs = box.querySelector('.folder-color-tabs');
    tabs.setAttribute('aria-label', t('look'));
    tabs.replaceChildren(
      ...TABS.map((tab) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.tab = tab;
        button.setAttribute('role', 'tab');
        button.setAttribute('aria-controls', `folderColorPane-${tab}`);
        button.textContent = t(`tabs.${tab}`);
        return button;
      })
    );

    // A color other folders use carries the name of one of them, a free one its own
    const dabs = box.querySelector('.folder-color-dabs');
    dabs.setAttribute('aria-label', t('tabs.app'));
    dabs.replaceChildren(
      ...PENCILS.map(([key, value]) => {
        const users = this.foldersInColor(value);
        const own = i18n.t(`pencilBox.colors.${key}`);
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.color = value;
        button.setAttribute('role', 'radio');
        button.style.setProperty('--look', value);
        button.title = users.length ? `${own}: ${users.join(', ')}` : own;
        button.setAttribute('aria-label', button.title);
        button.innerHTML = '<i></i><small></small>';
        button.lastChild.classList.toggle('is-used', users.length > 0);
        button.lastChild.textContent = users[0] || own;
        return button;
      })
    );
    const icons = box.querySelector('.folder-color-icons');
    icons.setAttribute('aria-label', t('tabs.icon'));
    icons.replaceChildren(
      ...ICONS.map((icon) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.icon = icon;
        button.setAttribute('role', 'radio');
        button.title = t(`icons.${icon ? icon.slice(3) : 'folder'}`);
        button.setAttribute('aria-label', button.title);
        button.innerHTML = `<i class="${this.folderIconClass({ icon })}"></i>`;
        return button;
      })
    );
    box.querySelector('.color-field').setAttribute('aria-label', t('field'));
    box.querySelector('.color-hue').setAttribute('aria-label', t('hue'));
    box.querySelector('.color-code span').textContent = t('code');
    box.querySelector('.color-code em').textContent = t('badCode');
    box.querySelector('.color-code').classList.remove('is-bad');
    box.querySelector('[data-act="save"] span').textContent = i18n.t('buttons.save');
    box.querySelector('[data-act="leave"]').textContent = i18n.t('confirm.leave');

    this.showModal(modal);
    this.showColorTab(isListed(color) ? 'app' : 'own');
    this.drawFolderColor();
    this.fitConfirmName(title);
    const start = isListed(color) ? '[data-color][aria-checked="true"]' : '.color-field';
    box.querySelector(start).focus({ preventScroll: true });
    this.lightColorRows(true);
  }

  // The names of the other folders in a color
  foldersInColor(color) {
    return this.folders
      .filter(
        (f) => f !== this.colorDraft.folder && sameColor(readHex(this.safeColor(f.color)), color)
      )
      .map((f) => this.folderDisplayName(f));
  }

  showColorTab(tab, focus) {
    this.folderColorModal.querySelectorAll('[data-tab]').forEach((button) => {
      const on = button.dataset.tab === tab;
      button.setAttribute('aria-selected', String(on));
      button.tabIndex = on ? 0 : -1;
      document.getElementById(button.getAttribute('aria-controls')).hidden = !on;
      if (on && focus) button.focus();
    });
  }

  pickFolderLook(button) {
    if ('icon' in button.dataset) {
      this.colorDraft.icon = button.dataset.icon;
      this.drawFolderColor();
      return;
    }
    // The pen draws the line under the name again, in the new color
    const title = this.folderColorModal.querySelector('h3');

    title.classList.add('is-redrawn');
    void title.offsetWidth;
    title.classList.remove('is-redrawn');
    this.setFolderColor(button.dataset.color);
  }

  // A color from the field or the hues; a gray keeps the hue that was chosen
  mixFolderColor(change) {
    this.colorDraft.hsv = { ...this.colorDraft.hsv, ...change };
    this.setFolderColor(hsvHex(this.colorDraft.hsv));
  }

  setFolderColor(color) {
    const draft = this.colorDraft;
    draft.color = color;
    if (hsvHex(draft.hsv) !== color) {
      const next = hsvOf(color);
      draft.hsv = next.s ? next : { ...next, h: draft.hsv.h };
    }
    this.drawFolderColor();
  }

  drawFolderColor() {
    const { folder, color, icon, hsv } = this.colorDraft;
    const box = this.folderColorModal.querySelector('.folder-color');
    const tone = this.toneColor(color);
    box.style.setProperty('--tone', tone);
    box.style.setProperty('--ink', inkOf(color));
    const sign = box.querySelector('.confirm-signs i');
    sign.className = this.folderIconClass({ icon });
    sign.style.setProperty('--own', tone);

    const users = this.foldersInColor(color);
    const say = box.querySelector('.folder-color-say');
    say.textContent = t(['onlyHere', 'oneMore', 'twoMore'][users.length] || 'manyMore', {
      a: users[0],
      b: users[1],
      count: users.length - 1,
    });
    say.title = say.textContent;

    markChoice(box.querySelector('.folder-color-dabs'), (b) => b.dataset.color === color);
    markChoice(box.querySelector('.folder-color-icons'), (b) => b.dataset.icon === icon);

    const own = box.querySelector('.folder-color-own');
    own.style.setProperty('--hue', hsv.h.toFixed(1));
    own.style.setProperty('--now', color);
    const field = own.querySelector('.color-field');
    const [s, v] = [hsv.s, hsv.v].map((n) => Math.round(n * 100));
    field.firstElementChild.style.left = `${hsv.s * 100}%`;
    field.firstElementChild.style.top = `${(1 - hsv.v) * 100}%`;
    field.setAttribute('aria-valuenow', s);
    field.setAttribute('aria-valuetext', t('fieldValue', { s, v, color }));
    const hue = own.querySelector('.color-hue');
    hue.firstElementChild.style.left = `calc(7px + (100% - 14px) * ${hsv.h / 360})`;
    hue.setAttribute('aria-valuenow', Math.round(hsv.h));
    const input = own.querySelector('input');
    if (document.activeElement !== input) input.value = color;

    this.paintFolderLook(folder, { color, icon });
  }

  // The folder in this look wherever it is on screen: its rows, its page, the open note in it
  paintFolderLook(folder, { color, icon }) {
    const tone = this.toneColor(color);
    const id = CSS.escape(folder.id);
    document.querySelectorAll(`.folder-item[data-folder-id="${id}"]`).forEach((row) => {
      // Its line, its name's underline and the dots of its notes follow it
      row.closest('.folder-container')?.style.setProperty('--folder-tone', tone);
      // A locked folder shows its lock in the lock's color
      row.querySelectorAll('.nav-icon:not(.fa-lock)').forEach((sign) => {
        sign.className = `${this.folderIconClass({ icon })} nav-icon`;
        sign.style.color = tone;
      });
    });
    if (this.isFolderPageOf(folder.id)) this.folderScreen.style.setProperty('--folder', tone);
    const note = this.currentNote;
    if (!note?.folderId || !this.isViewerOpen()) return;
    if (!this.folderChain(note.folderId).includes(folder)) return;
    const own = folder.color;
    folder.color = color;
    try {
      this.renderViewerPlace(note, new Date(note.updatedAt || note.createdAt));
    } finally {
      folder.color = own;
    }
  }

  // The folder's own rows stay lit in the list behind the window
  lightColorRows(reveal) {
    const id = CSS.escape(this.colorDraft.folder.id);
    const row = document.querySelector(`.sidebar-nav .folder-item[data-folder-id="${id}"]`);
    const notes = row?.classList.contains('expanded')
      ? [...row.closest('.folder-container').querySelectorAll('.note-item')].slice(0, LIT_NOTES)
      : [];
    if (reveal) [notes.at(-1), row].forEach((el) => el?.scrollIntoView({ block: 'nearest' }));
    this.lightRows(this.folderColorModal, row ? [row, ...notes] : []);
  }

  async saveFolderColor() {
    const draft = this.colorDraft;
    if (!draft) return;
    const { folder, color, icon, was } = draft;
    const changed = color !== was.color || icon !== was.icon;
    if (changed && this.folders.includes(folder)) {
      folder.color = color;
      if (icon) folder.icon = icon;
      else delete folder.icon;
      draft.saved = true;
    }
    this.hideModal(this.folderColorModal);
    if (!draft.saved) return;
    await this.saveFolders();
    this.updateFoldersList();
    this.applyNoteAccent();
    this.refreshFolderPage();
    this.refreshNoteGraph();
    this.redrawColoredScreen();
    const name = this.folderDisplayName(folder);
    this.showNotification(i18n.t('pencilBox.folderSaved', { name }), 'success');
  }

  leaveFolderColor() {
    const { folder, was, saved, from } = this.colorDraft;
    this.colorDraft = null;
    this.folderColorModal.style.clipPath = '';
    document.body.classList.remove('pencil-box-open');
    if (!saved) this.paintFolderLook(folder, was);
    if (from?.isConnected && from !== document.body) from.focus({ preventScroll: true });
  }
}
