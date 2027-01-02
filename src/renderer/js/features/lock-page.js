// The page of a locked note or folder, and the windows that ask and set a password. The password is written
// on an empty line in the middle of the page: only a caret and a dot for each character show. The
// right one turns the dots into the first words of the note (of a folder: into its notes' marks in
// the list); a wrong one is struck out with a red pen, and the hint left with the password shows.

import { i18n } from '../i18n.js';

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// The field itself is unseen; what is drawn is the number of its characters
const lineHtml = (label, ghost) => `
  <div class="pw-line">
    <input type="password" class="locked-note-input" aria-label="${label}"
      autocomplete="off" spellcheck="false" />
    <span class="pw-dots" aria-hidden="true"><i class="pw-caret"></i></span>
    <span class="pw-ghost" aria-hidden="true">${ghost}</span>
  </div>`;

// A line to write a password on
class PasswordLine {
  constructor(el) {
    this.el = el;
    this.input = el.querySelector('input');
    this.box = el.querySelector('.pw-dots');
    this.caret = el.querySelector('.pw-caret');
    this.dots = [];
    this.input.addEventListener('input', () => this.draw());
    // The arrows and Shift move the caret among the dots
    this.input.addEventListener('keydown', () => setTimeout(() => this.draw()));
    this.input.addEventListener('focus', () => this.draw());
    this.input.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.focus();
    });
  }

  get value() {
    return this.input.value;
  }

  set value(value) {
    this.input.value = value;
    this.draw();
  }

  focus() {
    this.input.focus();
    this.input.setSelectionRange(this.value.length, this.value.length);
    this.draw();
  }

  draw() {
    const written = [...this.value].length;
    while (this.dots.length > written) this.dots.pop().remove();
    while (this.dots.length < written) {
      const dot = document.createElement('b');
      this.box.append(dot);
      this.dots.push(dot);
    }
    // A long password's dots come closer together
    const room = this.el.clientWidth - 24;
    this.el.style.setProperty('--pitch', `${Math.min(22, room / Math.max(1, written))}px`);
    const { selectionStart: from, selectionEnd: to } = this.input;
    this.dots.forEach((dot, i) => {
      dot.classList.toggle('is-picked', i >= from && i < to);
    });
    const next = this.dots[to] || null;
    // Put in place again, its blinking starts over: it is never hidden while one writes
    if (this.caret.nextSibling !== next || document.activeElement === this.input)
      this.box.insertBefore(this.caret, next);
    this.el.classList.toggle('is-empty', !written);
  }
}

export class LockPageFeature {
  // The name of the note or folder and right under it the line for its password, all in the middle.
  // kind: 'note' or 'folder'
  lockedPageHtml(kind, name) {
    const t = (key) => this.escapeHtml(i18n.t(key));
    return `
      <div class="lock-middle is-arriving">
        <div class="lock-head">
          <span class="lock-kind">${t(`lockPage.${kind}Kind`)}</span>
          <div class="lock-title" role="heading" aria-level="2">${this.escapeHtml(name)}</div>
        </div>
        <form class="locked-note-form" data-kind="${kind}" autocomplete="off">
          ${lineHtml(t('lockPage.password'), t('lockPage.write'))}
          <button type="submit" class="pw-go" title="${t('lockedNote.unlock')}">
            <i class="fas fa-arrow-right"></i>
          </button>
          <p class="pw-say" aria-live="polite"></p>
          <p class="pw-hint"></p>
        </form>
      </div>
    `;
  }

  // A long name takes more lines: the pen line under it is as long as the last one
  fitLockTitle(title) {
    if (!title) return;
    const fit = () => {
      const range = document.createRange();
      range.selectNodeContents(title);
      const last = [...range.getClientRects()].pop();
      if (last) title.style.setProperty('--title-line', `${Math.round(last.width)}px`);
    };
    new ResizeObserver(fit).observe(title);
  }

  // Where the name stands on a lock page, for landLockedTitle()
  lockedTitlePlace(root) {
    return root.querySelector('.lock-title').getBoundingClientRect();
  }

  wireLockedNotePage(note) {
    const unlock = async (password) => {
      const from = this.lockedTitlePlace(this.viewerText);
      const opened = await this.unlockWithPassword(note, password);
      if (opened && this.currentNote === note && this.isViewerOpen())
        this.landLockedTitle(from, this.viewerTitle);
      return opened;
    };
    this.wireLockPage(this.viewerText, unlock, {
      hint: note.lockHint,
      marks: (count) => this.firstWords(this.viewerText, count),
      page: this.viewerText,
    });
  }

  // The form of a lock page. unlock(password) answers whether it opened; then the dots go to the
  // places marks(count) gives, and the page's blocks come after them.
  wireLockPage(root, unlock, { hint = '', marks, page } = {}) {
    const form = root.querySelector('.locked-note-form, .ask-form');
    if (!form) return;
    this.fitLockTitle(root.querySelector('.lock-title'));
    // Its coming in is over: the line's own movements (a wrong password's shake) are free again
    setTimeout(() => form.closest('.lock-middle')?.classList.remove('is-arriving'), 900);
    const line = new PasswordLine(form.querySelector('.pw-line'));
    const go = form.querySelector('.pw-go');
    const say = form.querySelector('.pw-say');
    const hintLine = form.querySelector('.pw-hint');
    let capsLock = false;
    let hintShown = false;
    const isWrong = () => form.classList.contains('is-wrong');
    const showHint = () => {
      hintShown = true;
      hintLine.textContent = hint || '';
      tell();
    };
    const tell = () => {
      const text = document.createElement(isWrong() ? 'strong' : 'span');
      text.textContent = i18n.t(isWrong() ? 'lockPage.wrong' : `lockPage.${form.dataset.kind}`);
      say.replaceChildren(text);
      // Under the sentence, where the hint itself then comes
      if (hint && !hintShown) {
        const ask = document.createElement('button');
        ask.type = 'button';
        ask.textContent = i18n.t('lockPage.showHint');
        ask.addEventListener('click', () => {
          showHint();
          line.focus();
        });
        hintLine.replaceChildren(ask);
      }
      if (capsLock) {
        const caps = document.createElement('span');
        caps.className = 'pw-caps';
        caps.textContent = i18n.t('lockPage.capsLock');
        say.append(caps);
      }
    };
    const draw = () => go.classList.toggle('is-ready', !!line.value && !isWrong());
    const clear = () => {
      form.classList.remove('is-wrong');
      form.querySelector('.pw-strike')?.remove();
      line.value = '';
      tell();
      draw();
    };
    // After a wrong password the next key starts afresh
    line.input.addEventListener('beforeinput', () => isWrong() && clear());
    line.input.addEventListener('input', draw);
    const watchCaps = (e) => {
      const on = !!e.getModifierState?.('CapsLock');
      if (on === capsLock) return;
      capsLock = on;
      tell();
    };
    form.addEventListener('keydown', watchCaps);
    form.addEventListener('keyup', watchCaps);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (form.classList.contains('is-busy')) return;
      if (!line.value || isWrong()) {
        line.focus();
        return;
      }
      const from = line.dots.map((dot) => dot.getBoundingClientRect());
      const tone = getComputedStyle(form).getPropertyValue('--lock-tone');
      form.classList.add('is-busy');
      const opened = await unlock(line.value);
      form.classList.remove('is-busy');
      if (opened) {
        if (marks) this.landDots(from, tone, marks(from.length), page);
        return;
      }
      if (!form.isConnected) return;
      form.classList.add('is-wrong');
      line.box.insertAdjacentHTML(
        'beforeend',
        '<svg class="pw-strike" viewBox="0 0 100 20" preserveAspectRatio="none"><path d="M1 13C30 7 62 12 99 6"/></svg>'
      );
      showHint();
      draw();
      line.focus();
    });
    tell();
    // The line takes the keyboard when the page shows (not while a dialog is open)
    requestAnimationFrame(() => {
      if (form.isConnected && !document.querySelector('.modal:not(.hidden)')) line.focus();
      else line.draw();
    });
  }

  // Where the first words of a text on the page are, those in sight
  firstWords(root, count) {
    const found = [];
    const area = root.parentElement.getBoundingClientRect();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (found.length < count && walker.nextNode()) {
      const node = walker.currentNode;
      for (const word of node.data.matchAll(/\S+/g)) {
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const rect = range.getBoundingClientRect();
        if (rect.bottom > area.bottom) return found;
        if (rect.width) found.push(rect);
        if (found.length === count) break;
      }
    }
    return found;
  }

  // The notes in a folder and in the folders inside it, the last edited first
  notesInFolder(folderId) {
    const ids = new Set([folderId, ...this.folderDescendantIds(folderId)]);
    const time = (note) => new Date(note.updatedAt || note.createdAt).getTime();
    return this.notes
      .filter(
        (note) => ids.has(note.folderId) && !note.isArchived && !this.isNoteHiddenByFolderLock(note)
      )
      .sort((a, b) => time(b) - time(a));
  }

  // Where the marks of the folder's notes are in the list, those in sight
  folderNoteMarks(folder, count) {
    const nav = document.querySelector('.sidebar-nav')?.getBoundingClientRect();
    if (!nav?.width) return [];
    return this.notesInFolder(folder.id)
      .map((note) =>
        document
          .querySelector(`.sidebar-nav .note-item[data-note-id="${CSS.escape(String(note.id))}"] i`)
          ?.getBoundingClientRect()
      )
      .filter((rect) => rect?.width && rect.top >= nav.top && rect.bottom <= nav.bottom)
      .slice(0, count);
  }

  // The dots leave the line for the marks, each taking its mark's width; the page appears under
  // them, block after block
  landDots(from, tone, marks, page) {
    if (calm() || document.hidden) return;
    const step = Math.min(45, 240 / from.length);
    const blocks = page?.children.length ? [...page.children] : page ? [page] : [];
    blocks.forEach((block, i) =>
      block.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 260,
        delay: 330 + Math.min(i, 12) * 45,
        easing: 'ease-out',
        fill: 'backwards',
      })
    );
    from.forEach((rect, i) => {
      const dot = document.createElement('span');
      dot.className = 'pw-flying';
      dot.style.cssText = `left:${rect.left + rect.width / 2 - 6}px;top:${rect.top + rect.height / 2 - 6}px;background:${tone}`;
      document.body.append(dot);
      const mark = marks[i % (marks.length || 1)];
      const frames = [{ transform: 'none', opacity: 1 }];
      if (mark) {
        const x = mark.left + mark.width / 2 - rect.left - rect.width / 2;
        const y = mark.top + mark.height / 2 - rect.top - rect.height / 2;
        const wide = Math.max(0.5, mark.width / 12);
        frames.push(
          { transform: `translate(${x}px, ${y}px)`, opacity: 1, offset: 0.6 },
          { transform: `translate(${x}px, ${y}px) scaleX(${wide})`, opacity: 0.4, offset: 0.8 },
          { transform: `translate(${x}px, ${y}px) scaleX(${wide})`, opacity: 0 }
        );
      } else frames.push({ transform: 'scale(0.2)', opacity: 0 });
      dot
        .animate(frames, {
          duration: mark ? 620 : 260,
          delay: i * step,
          easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
          fill: 'both',
        })
        .finished.finally(() => dot.remove());
    });
  }

  // An opened note's name leaves the middle of its lock page for its place on the page
  landLockedTitle(from, title) {
    if (calm() || document.hidden || !title?.getClientRects().length) return;
    const to = title.getBoundingClientRect();
    const { fontSize, color, whiteSpace, paddingTop, paddingBottom } = getComputedStyle(title);
    const scale = parseFloat(fontSize) / 30;
    const name = document.createElement('h2');
    name.className = 'lock-title-flying';
    name.textContent = title.textContent;
    // In as many lines as it has there
    name.style.whiteSpace = whiteSpace;
    name.style.width = `${Math.ceil(to.width / scale) + 1}px`;
    document.body.append(name);
    const range = document.createRange();
    range.selectNodeContents(name);
    name.style.left = `${from.left + (from.width - range.getBoundingClientRect().width) / 2}px`;
    name.style.top = `${from.top}px`;
    const start = name.getBoundingClientRect();
    const x = to.left - start.left;
    const top = to.top + parseFloat(paddingTop);
    const bottom = to.bottom - parseFloat(paddingBottom);
    const y = (top + bottom) / 2 - (start.top + start.bottom) / 2;
    title.style.visibility = 'hidden';
    name
      .animate(
        [{ transform: 'none' }, { transform: `translate(${x}px, ${y}px) scale(${scale})`, color }],
        { duration: 560, easing: 'cubic-bezier(0.5, 0, 0.15, 1)', fill: 'forwards' }
      )
      .finished.finally(() => {
        title.style.visibility = '';
        name.remove();
      });
  }

  // ============ The window that asks a password ============
  setupPasswordWindow() {
    document
      .getElementById('closePasswordModal')
      .addEventListener('click', () => this.hidePasswordModal());
    this.passwordModal.cancel = () => this.hidePasswordModal();
    // Closed in any way without a password: the answer is none
    new MutationObserver(() => {
      if (this.passwordModal.classList.contains('hidden')) this.answerPassword(null);
    }).observe(this.passwordModal, { attributes: true, attributeFilter: ['class'] });
  }

  // Ask the password of a note or a folder: it, or null when closed. With check(password) a wrong
  // one is struck out as on the page, with the hint, and the window stays.
  showPasswordModal(title, { kind = 'note', name = '', tone = '', hint = '', check } = {}) {
    this.answerPassword(null);
    const t = (key) => this.escapeHtml(i18n.t(key));
    const form = this.passwordModal.querySelector('form').cloneNode();
    form.className = 'ask-form';
    form.dataset.kind = kind;
    form.innerHTML = `
      <p class="lock-name"><span></span></p>
      <h3 id="passwordModalTitle"></h3>
      ${lineHtml(t('lockPage.password'), t('lockPage.write'))}
      <div class="lock-foot">
        <div>
          <p class="pw-say" aria-live="polite"></p>
          <p class="pw-hint"></p>
        </div>
        <button type="submit" class="pw-go" title="${t('buttons.confirm')}">
          <i class="fas fa-arrow-right"></i>
        </button>
      </div>`;
    form.querySelector('.lock-name').hidden = !name;
    form.querySelector('.lock-name span').textContent = name;
    form.querySelector('h3').textContent = title;
    this.passwordModal.querySelector('form').replaceWith(form);
    this.passwordModal.style.setProperty('--lock-tone', tone || 'var(--accent-color)');
    this.passwordInput = form.querySelector('.locked-note-input');
    this.showModal(this.passwordModal);
    const answer = new Promise((resolve) => (this.passwordModalResolve = resolve));
    this.wireLockPage(
      this.passwordModal,
      async (password) => {
        if (check && !(await check(password))) return false;
        // Closed while it was checked
        if (!form.isConnected || this.passwordModal.classList.contains('hidden')) return true;
        this.answerPassword(password);
        this.hideModal(this.passwordModal);
        return true;
      },
      { hint }
    );
    this.passwordInput.focus();
    return answer;
  }

  answerPassword(answer) {
    const resolve = this.passwordModalResolve;
    this.passwordModalResolve = null;
    resolve?.(answer);
    // Not kept in the field
    if (this.passwordInput) this.passwordInput.value = '';
  }

  hidePasswordModal() {
    this.answerPassword(null);
    this.hideModal(this.passwordModal);
  }

  handlePasswordConfirm() {
    this.passwordModal.querySelector('form').requestSubmit();
  }

  // ============ The window that sets a password ============
  setupLockWindow() {
    this.setupPasswordWindow();
    this.lockModal = document.getElementById('lockModal');
    if (!this.lockModal) return;
    this.lockPassword = document.getElementById('lockPassword');
    this.lockPasswordAgain = document.getElementById('lockPasswordAgain');
    this.lockHint = document.getElementById('lockHint');
    [this.lockPassword, this.lockPasswordAgain, this.lockHint].forEach((field) =>
      field.addEventListener('input', () => this.checkNewPassword())
    );
    const show = document.getElementById('showLockPassword');
    // The caret stays in the field it is in
    show.addEventListener('mousedown', (e) => e.preventDefault());
    show.addEventListener('click', () => this.showNewPassword(this.lockPassword.type !== 'text'));
    document
      .getElementById('cancelLockBtn')
      .addEventListener('click', () => this.lockModal.cancel());
    this.lockModal.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      // Enter goes on to the next line until the last one
      const at = document.activeElement;
      if (at === this.lockPassword && this.lockPassword.value) this.lockPasswordAgain.focus();
      else if (at === this.lockPasswordAgain && !this.lockHint.value && this.canLock())
        this.lockHint.focus();
      else this.confirmNewPassword();
    });
    // Closed in any way without a password: the answer is none
    this.lockModal.cancel = () => this.hideModal(this.lockModal);
    new MutationObserver(() => {
      if (this.lockModal.classList.contains('hidden')) this.answerNewPassword(null);
    }).observe(this.lockModal, { attributes: true, attributeFilter: ['class'] });
  }

  // Ask for a new password for a note or a folder: { password, hint }, or null when closed
  askNewPassword({ kind = 'note', name = '', tone = '' } = {}) {
    this.answerNewPassword(null);
    const text = (id, value) => (document.getElementById(id).textContent = value);
    text('lockModalName', name);
    text('lockModalTitle', i18n.t(kind === 'folder' ? 'lockPage.lockFolder' : 'lockPage.lockNote'));
    this.lockModal.style.setProperty('--lock-tone', tone || 'var(--accent-color)');
    const same = document.getElementById('lockPasswordSame');
    same.title = i18n.t('lockPage.same');
    same.setAttribute('aria-label', same.title);
    this.showNewPassword(false);
    this.lockHint.value = '';
    this.showModal(this.lockModal);
    this.checkNewPassword();
    this.lockPassword.focus();
    return new Promise((resolve) => (this.lockModalResolve = resolve));
  }

  // The password written in both fields, in letters or in dots
  showNewPassword(shown) {
    this.lockPassword.type = this.lockPasswordAgain.type = shown ? 'text' : 'password';
    const button = document.getElementById('showLockPassword');
    button.title = i18n.t(shown ? 'lockPage.hidePassword' : 'lockPage.showPassword');
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(shown));
    button.firstElementChild.className = `fas fa-eye${shown ? '-slash' : ''}`;
  }

  answerNewPassword(answer) {
    const resolve = this.lockModalResolve;
    this.lockModalResolve = null;
    resolve?.(answer);
    // Not kept in the fields
    this.lockPassword.value = '';
    this.lockPasswordAgain.value = '';
  }

  // The hint is kept in the clear: it must not have the password in it
  hintGivesPassword() {
    const fold = (value) => value.toLocaleLowerCase(this.getLocale());
    return (
      !!this.lockPassword.value && fold(this.lockHint.value).includes(fold(this.lockPassword.value))
    );
  }

  canLock() {
    return (
      !!this.lockPassword.value &&
      this.lockPassword.value === this.lockPasswordAgain.value &&
      !this.hintGivesPassword()
    );
  }

  // What is said over the fields, and whether the button can lock
  checkNewPassword() {
    const password = this.lockPassword.value;
    const again = this.lockPasswordAgain.value;
    const say = (id, key) => {
      const field = document.getElementById(id).closest('.lock-field');
      field.classList.toggle('is-off', !!key);
      field.querySelector('em').textContent = key ? i18n.t(`lockPage.${key}`) : '';
    };
    // Said once it can no longer become the same
    say('lockPasswordAgain', again && !password.startsWith(again) ? 'different' : '');
    say('lockHint', this.hintGivesPassword() ? 'hintHasPassword' : '');
    document.getElementById('lockPasswordSame').hidden = !password || password !== again;
    document.getElementById('confirmLockBtn').classList.toggle('is-waiting', !this.canLock());
  }

  confirmNewPassword() {
    if (!this.canLock()) {
      if (!this.lockPassword.value) this.lockPassword.focus();
      else if (this.lockPassword.value !== this.lockPasswordAgain.value)
        this.lockPasswordAgain.focus();
      else this.lockHint.focus();
      return;
    }
    this.answerNewPassword({
      password: this.lockPassword.value,
      hint: this.lockHint.value.trim(),
    });
    this.hideModal(this.lockModal);
  }
}
