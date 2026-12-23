// The first start's page (as long as there is no name yet). First the name, written by hand on the
// line of the very sentence the overview greets with, and a photo. Then the accent, the theme and
// the language, beside the app itself in small: the name flies into its greeting and every choice
// shows in it at once. "Get started" grows the small app until it is the window.

import { i18n } from '../i18n.js';

const LANGUAGES = { tr: 'Türkçe', en: 'English' };
const ACCENTS = {
  '#f59e0b': 'yellow',
  '#e11d48': 'cherryRed',
  '#22c55e': 'appleGreen',
  '#8b5cf6': 'purple',
  '#3b82f6': 'blue',
};
// Editing keys that work while the page is open; the app's own shortcuts wait
const EDITING = ['a', 'c', 'v', 'x', 'z', 'y'];

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const icon = (name) => `<i class="fas fa-${name}" aria-hidden="true"></i>`;

const PAGE = `
  <section class="first-name">
    <div class="first-name-column">
      <h1 data-i18n="profile.welcomeTitle"></h1>
      <label class="first-sentence">
        <span class="first-greeting"></span>
        <span class="first-line">
          <span class="first-ghost" data-i18n="profile.name" aria-hidden="true"></span>
          <span class="first-ink" aria-hidden="true"><span></span><i>.</i></span>
          <input type="text" maxlength="40" autocomplete="off" spellcheck="false"
            data-i18n-aria-label="profile.name" />
          <svg class="first-pen" viewBox="0 0 62 62" aria-hidden="true">
            <g transform="translate(4 60) rotate(42)">
              <path class="is-dark" d="M0 0L-4.5-12h9z" />
              <path class="is-pale" d="M-4.5-12h9L9-27H-9z" />
              <path class="is-dark" d="M-9-33H9v6H-9z" />
              <path d="M-9-70a3 3 0 0 1 3-3H6a3 3 0 0 1 3 3v37H-9z" />
              <path class="is-light" d="M-9-70a3 3 0 0 1 3-3h1.5v40H-9z" />
            </g>
          </svg>
        </span>
      </label>
      <p class="first-say" aria-live="polite"></p>
      <div class="first-photo">
        <button type="button" class="profile-avatar first-avatar" tabindex="-1"></button>
        <div>
          <button type="button" class="first-link first-photo-add"></button>
          <button type="button" class="first-link is-quiet first-photo-remove"
            data-i18n="profile.removePhoto"></button>
          <small></small>
        </div>
        <span class="first-key"><kbd>Enter</kbd><span data-i18n="firstStart.toContinue"></span></span>
        <button type="button" class="first-next" data-i18n-title="firstStart.next">
          ${icon('arrow-right')}
        </button>
      </div>
      <p class="first-private">${icon('desktop')}<span data-i18n="firstStart.private"></span></p>
    </div>
  </section>
  <section class="first-choices" hidden>
    <div class="first-pick">
      <div>
        <h2 data-i18n="firstStart.lookTitle"></h2>
        <p data-i18n="firstStart.lookText"></p>
      </div>
      <div>
        <h3 id="firstAccent"><span data-i18n="settings.accentColor"></span><em></em></h3>
        <div class="first-pens" data-choice="accent" role="radiogroup" aria-labelledby="firstAccent"></div>
      </div>
      <div>
        <h3 id="firstTheme" data-i18n="settings.theme"></h3>
        <div class="first-themes" data-choice="theme" role="radiogroup" aria-labelledby="firstTheme"></div>
      </div>
      <div class="first-language">
        <h3 id="firstLanguage" data-i18n="settings.language"></h3>
        <div class="first-languages" data-choice="language" role="radiogroup" aria-labelledby="firstLanguage"></div>
      </div>
      <div class="first-foot">
        <button type="button" class="btn btn-primary btn-large first-open" data-i18n="profile.start"></button>
        <button type="button" class="btn btn-large first-back">
          ${icon('arrow-left')}<span data-i18n="firstStart.back"></span>
        </button>
        <span class="first-key"><kbd>Enter</kbd><span data-i18n="firstStart.toOpen"></span></span>
      </div>
    </div>
    <div class="first-slot" aria-hidden="true"></div>
  </section>`;

const PEN = (color) => `
  <svg viewBox="0 0 48 112" aria-hidden="true" fill="${color}">
    <path d="M24 4l5 13H19z" /><path opacity=".5" d="M19 17h10l7 19H12z" />
    <path d="M12 36h24v6H12z" /><path class="first-pen-body" d="M12 42h24v70H12z" />
  </svg>`;

class FirstStart {
  constructor(app) {
    this.app = app;
    this.shell = document.querySelector('.app');
    this.photo = app.settings.profileAvatar || null;
    this.width = 0;
    this.missed = false;
    this.animations = [];
    this.flying = [];
    // What was on screen (a file Capnote was started on): it comes back at the end
    const note = app.currentScreen === 'viewer' ? app.currentNote : null;
    this.openedFile = note?.filePath ? note : null;

    this.page = document.createElement('main');
    this.page.className = 'first-start';
    this.page.innerHTML = PAGE;
    document.body.append(this.page);
    const find = (selector) => this.page.querySelector(selector);
    this.input = find('.first-line input');
    this.line = find('.first-line');
    this.ink = find('.first-ink');
    this.avatar = find('.first-avatar');
    this.fillChoices();
    i18n.applyTranslations();

    this.input.addEventListener('input', () => {
      this.missed = false;
      this.draw();
    });
    this.avatar.addEventListener('click', () => this.choosePhoto());
    find('.first-photo-add').addEventListener('click', () => this.choosePhoto());
    find('.first-photo-remove').addEventListener('click', () => {
      this.photo = null;
      this.draw();
      this.input.focus();
    });
    find('.first-next').addEventListener('click', () => this.toChoices());
    find('.first-back').addEventListener('click', () => this.toName());
    find('.first-open').addEventListener('click', () => this.enter());
    // Anywhere on the empty page keeps the caret on the line
    find('.first-name').addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input')) return;
      e.preventDefault();
      this.input.focus();
    });
    this.onKey = (e) => this.handleKey(e);
    this.onResize = () => this.settle();
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('resize', this.onResize);
    this.show('name');
    document.fonts?.ready.then(() => this.step === 'name' && this.draw());
    setTimeout(() => this.input.focus(), 50);
  }

  find(selector) {
    return this.page.querySelector(selector);
  }

  // ============ The name on its line ============
  // The visible letters are ink under a clear field; the pen stays at their end

  draw() {
    const { app, input, ink, line } = this;
    const name = input.value;
    const has = !!name.trim();
    this.find('.first-greeting').textContent = app.dashGreeting();
    const say = this.find('.first-say');
    say.textContent = i18n.t(
      `firstStart.${has ? 'greets' : this.missed ? 'nameMissing' : 'writeName'}`
    );
    say.classList.toggle('is-missing', this.missed && !has);
    this.page.classList.toggle('is-lit', has || this.step !== 'name');
    this.find('.first-next').classList.toggle('is-ready', has);
    app.fillAvatar(this.avatar, name, this.photo);
    this.avatar.classList.toggle('is-blank', !this.photo && !has);
    const add = this.find('.first-photo-add');
    add.textContent = i18n.t(this.photo ? 'firstStart.changePhoto' : 'firstStart.addPhoto');
    this.avatar.title = add.textContent;
    this.avatar.setAttribute('aria-label', add.textContent);
    this.find('.first-photo-remove').hidden = !this.photo;
    this.find('.first-photo small').textContent = i18n.t(
      this.photo ? 'firstStart.photoShown' : 'firstStart.photoOptional'
    );
    const letters = ink.firstElementChild;
    letters.textContent = name;
    const ghost = this.find('.first-ghost');
    ghost.hidden = !!name;
    ink.hidden = !name;
    if (!line.clientWidth) return;
    // A long name is written smaller, on the same line
    const size = parseFloat(getComputedStyle(line).fontSize);
    line.style.setProperty('--k', 1);
    const k = Math.min(1, (line.clientWidth - size * 0.4) / (letters.offsetWidth || 1));
    line.style.setProperty('--k', k);
    line.style.setProperty('--dy', `${(1 - k) * 0.38 * size}px`);
    const width = letters.offsetWidth;
    const end = name ? ink.offsetWidth : ghost.offsetWidth;
    const pen = this.find('.first-pen');
    pen.style.transform = `translateX(${end + size * 0.06}px)`;
    if (!calm() && name && k === 1 && width > this.width) {
      const cut = (right) => ({ clipPath: `inset(-30px ${right}px -30px -30px)` });
      letters.animate([cut(width - this.width), cut(-30)], { duration: 190, easing: 'ease-out' });
      pen.firstElementChild.animate(
        [
          { translate: '0 0' },
          { translate: '-3px -5px' },
          { translate: '1px 2px' },
          { translate: '0 0' },
        ],
        { duration: 210 }
      );
    }
    this.width = width;
  }

  async choosePhoto() {
    const photo = await this.app.pickAvatar();
    if (photo) this.photo = photo;
    this.draw();
    this.input.focus();
  }

  // ============ The choices ============

  fillChoices() {
    this.find('.first-pens').innerHTML = Object.entries(ACCENTS)
      .map(
        ([color, name]) => `<button type="button" role="radio" data-value="${color}"
          data-i18n-title="titles.${name}" data-i18n-aria-label="titles.${name}">${PEN(color)}</button>`
      )
      .join('');
    // The theme pictures of the settings
    this.app.themeChoices.querySelectorAll('[data-theme-choice]').forEach((button) => {
      const copy = button.cloneNode(true);
      copy.dataset.value = button.dataset.themeChoice;
      copy.removeAttribute('data-theme-choice');
      this.find('.first-themes').append(copy);
    });
    this.find('.first-languages').innerHTML = Object.entries(LANGUAGES)
      .map(
        ([code, name]) =>
          `<button type="button" role="radio" data-value="${code}" lang="${code}"><span class="theme-choice-name">${name}</span></button>`
      )
      .join('');
    this.page.querySelectorAll('[data-choice]').forEach((group) =>
      group.addEventListener('click', (e) => {
        const button = e.target.closest('[role="radio"]');
        if (button) this.choose(group.dataset.choice, button.dataset.value);
      })
    );
    this.markChoices();
  }

  chosen() {
    const { settings } = this.app;
    return {
      accent: (settings.accentColor || Object.keys(ACCENTS)[0]).toLowerCase(),
      theme: settings.followSystemTheme ? 'system' : settings.darkMode ? 'dark' : 'light',
      language: i18n.getLanguage(),
    };
  }

  markChoices() {
    const chosen = this.chosen();
    this.page.querySelectorAll('[data-choice]').forEach((group) => {
      const buttons = [...group.querySelectorAll('[role="radio"]')];
      const on = buttons.find((b) => b.dataset.value === chosen[group.dataset.choice]);
      buttons.forEach((button) => {
        button.classList.toggle('active', button === on);
        button.setAttribute('aria-checked', String(button === on));
        button.tabIndex = button === (on || buttons[0]) ? 0 : -1;
      });
    });
    const name = ACCENTS[chosen.accent];
    this.find('#firstAccent em').textContent = name ? i18n.t(`titles.${name}`) : '';
  }

  choose(kind, value) {
    const { app } = this;
    if (kind === 'accent') app.setAccentColor(value);
    else if (kind === 'theme') app.setTheme(value);
    else {
      app.useLanguage(value);
      app.relabelWelcomeNote();
    }
    this.markChoices();
    this.draw();
    this.find(`[data-choice="${kind}"] .active`)?.focus();
  }

  // ============ The steps ============

  show(step) {
    this.step = step;
    this.page.dataset.step = step;
    document.body.dataset.firstStart = step;
    this.find('.first-name').hidden = step !== 'name';
    this.find('.first-choices').hidden = step === 'name';
    this.shell.inert = true;
    if (step === 'choices') this.placeShell();
    else if (step === 'name') this.shell.style.transform = '';
    this.draw();
  }

  // The app, laid out for the whole window, drawn as small as its place beside the choices
  placeShell() {
    const slot = this.find('.first-slot').getBoundingClientRect();
    const [w, h] = [this.shell.offsetWidth, this.shell.offsetHeight];
    this.scale = Math.min(slot.width / w, slot.height / h);
    const x = slot.left + (slot.width - w * this.scale) / 2;
    const y = slot.top + (slot.height - h * this.scale) / 2 - this.shell.offsetTop;
    this.shell.style.transform = `translate(${x}px, ${y}px) scale(${this.scale})`;
  }

  animate(el, frames, options) {
    const animation = el.animate(frames, {
      fill: 'both',
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
      ...options,
    });
    this.animations.push(animation);
    return animation;
  }

  // Whatever moves lands at once
  settle() {
    const entering = this.step === 'enter';
    this.animations.forEach((animation) => animation.cancel());
    this.animations = [];
    this.flying.forEach((el) => el.remove());
    this.flying = [];
    [this.title, this.railAvatar].forEach((el) => el && (el.style.visibility = ''));
    if (entering) this.close();
    else if (this.step === 'choices') this.placeShell();
    else this.draw();
  }

  toChoices() {
    const { app } = this;
    const name = this.input.value.trim().replace(/\s+/g, ' ');
    if (!name) {
      this.missed = true;
      this.draw();
      this.line.classList.remove('is-shaking');
      void this.line.offsetWidth;
      this.line.classList.add('is-shaking');
      this.input.focus();
      return;
    }
    this.settle();
    this.input.value = name;
    this.draw();
    app.settings.profileAvatar = this.photo;
    app.setSetting('profileName', name);
    app.renderProfile();
    app.showWelcome();
    const greeting = this.find('.first-greeting');
    const from = {
      text: greeting.getBoundingClientRect(),
      ink: this.ink.getBoundingClientRect(),
      photo: this.avatar.getBoundingClientRect(),
      size: parseFloat(getComputedStyle(greeting).fontSize),
      inkSize: getComputedStyle(this.ink).fontSize,
    };
    const ink = this.ink.cloneNode(true);
    const photo = this.avatar.cloneNode(true);
    this.page.classList.toggle('is-arriving', !calm());
    this.show('choices');
    this.find('.first-open').focus({ preventScroll: true });
    if (!calm() && !document.hidden) this.flyName(from, ink, photo);
  }

  // The handwriting is set in type, and the sentence takes its place in the small app's greeting
  // (the photo: its place at the top of the rail)
  flyName(from, ink, photo) {
    this.title = document.getElementById('dashHelloTitle');
    this.railAvatar = document.getElementById('sidebarAvatar');
    const title = this.title.getBoundingClientRect();
    const rail = this.railAvatar.getBoundingClientRect();
    const style = getComputedStyle(this.title);
    const zoom = (parseFloat(style.fontSize) * this.scale) / from.size;
    const add = (el, name, css) => {
      el.classList.add('first-flying', name);
      Object.assign(el.style, css);
      document.body.append(el);
      this.flying.push(el);
      return el;
    };
    const px = (v) => `${v}px`;
    const middle = from.text.top + from.text.height / 2;
    const text = add(document.createElement('div'), 'is-text', {
      left: px(from.text.left),
      top: px(middle - from.size * 0.575),
      fontSize: px(from.size),
      transformOrigin: `0 ${from.size * 0.575}px`,
    });
    text.append(...[...this.title.childNodes].map((node) => node.cloneNode(true)));
    // The first line of the greeting is what is followed: a long name takes two
    const line = parseFloat(style.lineHeight) * this.scale;
    if (title.height > line * 1.5) {
      text.style.width = px(title.width / zoom);
      text.style.whiteSpace = 'normal';
    }
    text
      .querySelectorAll('b, span')
      .forEach((el) =>
        this.animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 60 })
      );
    add(ink, 'is-ink', {
      left: px(from.ink.left),
      top: px(from.ink.top),
      height: px(from.ink.height),
      fontSize: from.inkSize,
      lineHeight: px(from.ink.height),
    });
    this.animate(ink, [{ opacity: 1 }, { opacity: 0 }], { duration: 280 });
    add(photo, 'is-photo', { left: px(from.photo.left), top: px(from.photo.top) });
    this.title.style.visibility = this.railAvatar.style.visibility = 'hidden';
    const flight = { duration: 720, delay: 330, easing: 'cubic-bezier(0.55, 0, 0.15, 1)' };
    const move = (x, y, s) => [
      { transform: 'none' },
      { transform: `translate(${x}px, ${y}px) scale(${s})` },
    ];
    this.animate(
      photo,
      move(rail.left - from.photo.left, rail.top - from.photo.top, rail.width / from.photo.width),
      flight
    );
    this.animate(this.shell, [{ opacity: 0 }, { opacity: 1 }], { duration: 480, delay: 620 });
    this.animate(
      text,
      move(title.left - from.text.left, title.top + line / 2 - middle, zoom),
      flight
    ).onfinish = () => {
      if (this.step === 'choices') this.settle();
    };
  }

  toName() {
    this.settle();
    this.page.classList.remove('is-arriving');
    this.show('name');
    this.input.focus();
    this.input.setSelectionRange(99, 99);
  }

  // The small app grows until it is the window
  enter() {
    if (this.step !== 'choices') return;
    this.settle();
    if (calm() || document.hidden) {
      this.close();
      return;
    }
    const from = this.shell.style.transform;
    this.show('enter');
    this.animate(
      this.find('.first-pick'),
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: 'translateX(-24px)' },
      ],
      { duration: 240 }
    );
    this.animate(
      this.shell,
      [
        { transform: from, borderRadius: '20px' },
        { transform: 'none', borderRadius: '0px' },
      ],
      { duration: 820, delay: 90, easing: 'cubic-bezier(0.6, 0, 0.12, 1)' }
    ).onfinish = () => this.settle();
  }

  close() {
    this.step = 'done';
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('resize', this.onResize);
    this.animations.forEach((animation) => animation.cancel());
    this.flying.forEach((el) => el.remove());
    this.page.remove();
    delete document.body.dataset.firstStart;
    this.shell.style.transform = '';
    this.shell.inert = false;
    this.app.firstStart = null;
    if (this.openedFile) this.app.selectNote(this.openedFile);
    else if (this.app.isFirstRun) this.app.pointAtWelcomeNote();
  }

  // ============ Keys ============

  handleKey(e) {
    // A dialog over the page (a message of the system) has its own keys
    if (e.isComposing || document.querySelector('.modal:not(.hidden)')) return;
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) {
      if (!e.altKey && !EDITING.includes(e.key.toLowerCase())) e.preventDefault();
      return;
    }
    if (this.step === 'name') {
      if (e.key === 'Enter' && e.target === this.input) {
        e.preventDefault();
        if (!e.repeat) this.toChoices();
      }
      return;
    }
    if (this.step !== 'choices') return;
    if (e.key === 'Escape') this.toName();
    else if (e.key === 'Enter' && !e.target.closest('.first-back')) {
      e.preventDefault();
      if (!e.repeat) this.enter();
    }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const group = e.target.closest('[data-choice]');
    if (!step || !group) return;
    e.preventDefault();
    const buttons = [...group.querySelectorAll('[role="radio"]')];
    const next = buttons.indexOf(e.target.closest('[role="radio"]')) + step;
    const button = buttons[(next + buttons.length) % buttons.length];
    this.choose(group.dataset.choice, button.dataset.value);
  }
}

export class FirstStartFeature {
  // On a start with no name set yet
  maybeShowFirstStart() {
    if (!this.profileName() && !this.firstStart) this.firstStart = new FirstStart(this);
  }

  // After the first start, a handwritten line under the welcome note's row in the list; it goes
  // with the first click or key
  pointAtWelcomeNote() {
    const row = document.querySelector(
      `.sidebar-nav .note-item[data-note-id="${CSS.escape(String(this.welcomeNoteId))}"]`
    );
    const rect = row?.getBoundingClientRect();
    if (!rect?.width) return;
    const hint = document.createElement('p');
    hint.className = 'first-hint';
    hint.innerHTML =
      '<svg viewBox="0 0 30 36" aria-hidden="true"><path d="M27 30C13 31 6 20 8 5M3 11C5 9 7 7 8 4c1.5 3 3 5 6 6" /></svg><span></span>';
    hint.lastElementChild.textContent = i18n.t('firstStart.firstNote');
    hint.style.left = `${rect.left + 20}px`;
    hint.style.top = `${rect.bottom + 6}px`;
    document.body.append(hint);
    const away = () => {
      hint.remove();
      ['pointerdown', 'keydown', 'resize', 'wheel'].forEach((type) =>
        window.removeEventListener(type, away, true)
      );
    };
    ['pointerdown', 'keydown', 'resize', 'wheel'].forEach((type) =>
      window.addEventListener(type, away, true)
    );
  }
}
