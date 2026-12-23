// The window that asks before something is deleted, restored or written over (24-lock-page.css has
// its siblings). Everything stands on one axis: the icon and the name of what is asked about under a
// light of its color, what will happen in one sentence, the choices as words side by side, one wide
// button that names the act, and the way out. What cannot be undone is red and starts on the way out.

import { i18n } from '../i18n.js';

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const HOLD = 1000;
const MAX_SIGNS = 6;
const t = (key, params) => i18n.t(`confirm.${key}`, params);

export class ConfirmFeature {
  setupConfirm() {
    const box = this.confirmModal.querySelector('.confirm-box');
    // A held question is answered by holding the button; a click that no press began (a screen
    // reader's) answers it too
    let pressed = false;
    let holding = 0;
    const hold = (on) => {
      clearTimeout(holding);
      this.confirmBtn.classList.toggle('is-held', on);
      if (on) holding = setTimeout(() => this.answerConfirm(), HOLD);
    };
    const held = () => !!this.confirmAsked?.hold;
    this.confirmBtn.addEventListener('pointerdown', (e) => {
      if (!held() || e.button !== 0) return;
      pressed = true;
      hold(true);
    });
    ['pointerup', 'pointercancel', 'pointerleave', 'blur'].forEach((type) =>
      this.confirmBtn.addEventListener(type, () => hold(false))
    );
    this.confirmBtn.addEventListener('click', () => {
      if (!held() || !pressed) this.answerConfirm();
      pressed = false;
    });
    this.cancelBtn.addEventListener('click', () => this.hideModal(this.confirmModal));
    // Escape puts away only the question, not the window it was asked from
    this.confirmModal.cancel = () => this.hideModal(this.confirmModal);

    box.addEventListener('click', (e) => {
      const word = e.target.closest('.confirm-pick button');
      if (word) this.pickConfirm(+word.dataset.group, word.dataset.on === '1');
    });
    box.addEventListener('keydown', (e) => {
      const at = document.activeElement;
      if (e.key === 'Enter' || e.key === ' ') {
        // A key still held down from before must not answer
        if (e.repeat) e.preventDefault();
        else if (held() && at === this.confirmBtn) {
          e.preventDefault();
          hold(true);
        }
        return;
      }
      if (e.key === 'Tab') {
        const stops = [...box.querySelectorAll('button')].filter((b) => b.tabIndex === 0);
        const next = stops.indexOf(at) + (e.shiftKey ? -1 : 1);
        e.preventDefault();
        stops[(next + stops.length) % stops.length].focus();
        return;
      }
      const picks = this.confirmPicks || [];
      if (!picks.length) return;
      const group = +(at?.dataset.group || 0);
      const word = (g) => box.querySelector(`[data-group="${g}"][aria-checked="true"]`);
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        this.pickConfirm(group, e.key === 'ArrowRight');
        if (at?.dataset.group) word(group).focus();
      } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && at?.dataset.group) {
        e.preventDefault();
        word(group + (e.key === 'ArrowDown' ? 1 : -1))?.focus();
      }
    });
    box.addEventListener('keyup', (e) => {
      if (e.key === 'Enter' || e.key === ' ') hold(false);
    });
  }

  // asked: {
  //   name, signs: [{ icon (a class list), tone }], what is asked about
  //   say(...picks): what will happen (may hold <b>; no text of the user's in it),
  //   go(...picks): the button's words, hard(...picks): it cannot be undone,
  //   picks: [{ words: [as it is by itself, the other], bad (the other cannot be undone) }],
  //   stay: the way out's words, hold: the button is held down,
  //   rows(): the rows that go, struck out in the list
  // }
  // The callback is told each choice: false as it is by itself, true for the other word
  showConfirm(asked, callback) {
    // Only a sentence: the app itself asks it
    if (typeof asked === 'string') {
      const text = this.escapeHtml(asked);
      asked = { name: 'Capnote', signs: [{ icon: 'fas fa-circle-question' }], say: () => text };
    }
    const modal = this.confirmModal;
    const box = modal.querySelector('.confirm-box');
    this.confirmAsked = asked;
    this.confirmCallback = callback;
    this.confirmPicks = (asked.picks || []).map(() => false);
    this.confirmFrom = document.activeElement;

    const accent = 'var(--accent-color)';
    const signs = (asked.signs || []).slice(0, MAX_SIGNS);
    box.style.setProperty('--tone', signs[0]?.tone || accent);
    box.querySelector('.confirm-signs').replaceChildren(
      ...signs.map(({ icon, tone }) => {
        const sign = document.createElement('i');
        sign.className = icon;
        sign.style.setProperty('--own', tone || accent);
        return sign;
      })
    );
    // Several colors: the light holds all of them side by side
    const tones = [...new Set(signs.map((s) => s.tone || accent))];
    const tint = (tone, share) =>
      `color-mix(in srgb, ${tone} calc(${share}% + var(--tint-lift)), transparent)`;
    box.querySelector('.confirm-light').style.background = tones
      .map((tone, i) => {
        const wide = tones.length > 1 ? 52 : 78;
        const x = ((i + 0.5) / tones.length) * 100;
        return `radial-gradient(${wide}% 100% at ${x}% 0, ${tint(tone, 40)}, ${tint(tone, 14)} 53%, transparent)`;
      })
      .join(',');

    const name = box.querySelector('h3');
    name.classList.toggle('is-long', asked.name.length > 34);
    name.title = asked.name;
    name.firstElementChild.textContent = asked.name;

    // Every answer's sentence has its room from the start: nothing moves when a choice changes
    const say = box.querySelector('.confirm-say');
    say.querySelectorAll('.is-room').forEach((p) => p.remove());
    const count = this.confirmPicks.length;
    for (let mix = 0; mix < 2 ** count; mix++) {
      const room = document.createElement('p');
      room.className = 'is-room';
      room.setAttribute('aria-hidden', 'true');
      room.innerHTML = asked.say(...this.confirmPicks.map((_, i) => !!((mix >> i) & 1)));
      say.append(room);
    }

    const picks = box.querySelector('.confirm-picks');
    picks.classList.toggle('hidden', !count);
    picks.replaceChildren(
      ...(asked.picks || []).map(({ words, bad }, group) => {
        const row = document.createElement('div');
        row.className = 'confirm-pick';
        row.setAttribute('role', 'radiogroup');
        words.forEach((word, i) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.setAttribute('role', 'radio');
          button.dataset.group = group;
          button.dataset.on = i;
          button.classList.toggle('is-bad', !!(i && bad));
          button.textContent = word;
          row.append(button);
        });
        return row;
      })
    );
    this.cancelBtn.textContent = asked.stay || t('leave');
    this.confirmBtn.classList.remove('is-held');
    this.drawConfirm();
    this.showModal(modal);
    this.fitConfirmName(name);
    (box.classList.contains('is-hard') ? this.cancelBtn : this.confirmBtn).focus({
      preventScroll: true,
    });
  }

  pickConfirm(group, on) {
    if (this.confirmPicks[group] === on) return;
    this.confirmPicks[group] = on;
    this.drawConfirm();
  }

  drawConfirm() {
    const asked = this.confirmAsked;
    const box = this.confirmModal.querySelector('.confirm-box');
    const picks = this.confirmPicks;
    box.classList.toggle('is-hard', !!asked.hard?.(...picks));
    this.confirmMessage.innerHTML = asked.say(...picks);
    box.querySelectorAll('.confirm-pick button').forEach((word) => {
      const on = picks[word.dataset.group] === (word.dataset.on === '1');
      word.setAttribute('aria-checked', String(on));
      word.tabIndex = on ? 0 : -1;
    });
    const label = this.confirmBtn.querySelector('span');
    label.textContent = asked.go?.(...picks) || i18n.t('buttons.confirm');
    if (asked.hold) {
      const how = document.createElement('small');
      how.textContent = t('hold');
      label.append(how);
    }
  }

  // The pen line is as long as the name's longest row
  fitConfirmName(name) {
    const range = document.createRange();
    range.selectNodeContents(name.firstElementChild);
    const width = Math.max(0, ...[...range.getClientRects()].map((r) => r.width));
    name.style.setProperty('--title-line', `${Math.min(Math.ceil(width) + 8, 360)}px`);
  }

  answerConfirm() {
    const { confirmAsked: asked, confirmCallback: callback, confirmPicks: picks } = this;
    if (this.confirmModal.classList.contains('hidden')) return;
    this.hideModal(this.confirmModal);
    const going = this.goingRows(asked);
    callback?.(...picks);
    this.strikeRows(going);
  }

  // Put away, answered or not: the keyboard goes back to where it was
  leaveConfirm() {
    this.confirmBtn.classList.remove('is-held');
    this.confirmCallback = null;
    const from = this.confirmFrom;
    this.confirmFrom = null;
    if (from?.isConnected && from !== document.body) from.focus({ preventScroll: true });
  }

  // The rows about to go that are in sight, as they look now
  goingRows(asked) {
    if (!asked.rows || calm() || document.hidden) return [];
    return asked
      .rows()
      .filter(Boolean)
      .map((row) => ({
        row,
        home: row.closest('.sidebar-nav, #routinesList'),
        rect: row.getBoundingClientRect(),
      }))
      .filter(({ home, rect }) => {
        const area = home?.getBoundingClientRect();
        return area && rect.height && rect.top >= area.top && rect.bottom <= area.bottom;
      })
      .slice(0, 12)
      .map(({ row, home, rect }) => ({ copy: row.cloneNode(true), home, rect, row }));
  }

  // What is gone is struck out with a red pen in its old place, then fades
  strikeRows(rows) {
    rows.forEach(({ copy, home, rect, row }) => {
      if (row.isConnected || !home.isConnected) return;
      copy.removeAttribute('data-note-id');
      copy.removeAttribute('data-folder-id');
      copy.removeAttribute('data-routine-id');
      copy.setAttribute('aria-hidden', 'true');
      copy.inert = true;
      copy.classList.add('row-going');
      copy.style.cssText += `;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px`;
      home.append(copy);
      setTimeout(() => copy.remove(), 620);
    });
  }

  // ============ The questions about notes and folders ============
  // A note's icon and color; its dot is a sheet here, a locked one shows its lock
  confirmSign(note) {
    const icon = this.isFileNote(note)
      ? this.fileNoteIcon(note)
      : note.isLocked
        ? 'fas fa-lock'
        : this.noteIconClass(note);
    return {
      icon: icon.includes('note-dot') ? 'fas fa-file-lines' : icon,
      tone: this.noteTone(note),
    };
  }

  folderSign(folder) {
    return { icon: this.folderIconClass(folder), tone: this.toneColor(folder.color) };
  }

  noteRow(note) {
    return document.querySelector(
      `.sidebar-nav .note-item[data-note-id="${CSS.escape(String(note.id))}"]`
    );
  }

  folderRow(folder) {
    return document.querySelector(
      `.sidebar-nav .folder-item[data-folder-id="${CSS.escape(String(folder.id))}"]`
    );
  }

  // To the deleted notes for 14 days, or for good
  fatePick() {
    return { words: [t('toTrash'), t('forGood')], bad: true };
  }

  filePick(count) {
    return {
      words: count > 1 ? [t('keepFiles'), t('deleteFiles')] : [t('keepFile'), t('deleteFile')],
    };
  }

  noteQuestion(note) {
    const about = {
      name: this.displayTitle(note),
      signs: [this.confirmSign(note)],
      rows: () => [this.noteRow(note)],
    };
    if (this.isFileNote(note))
      return {
        ...about,
        picks: [this.filePick(1)],
        say: (file) => t(file ? 'fileNoteToo' : 'fileNote'),
        go: (file) => t(file ? 'goNoteAndFile' : 'goNote'),
      };
    return {
      ...about,
      picks: [this.fatePick()],
      say: (forGood) => (forGood ? `${t('noteForGood')} ${t('noUndo')}` : t('note')),
      hard: (forGood) => forGood,
      go: (forGood) => t(forGood ? 'goNoteForGood' : 'goNote'),
    };
  }

  // A folder with what is in it. inside: the folders in it; plain, files, locked: how many notes of
  // each kind (locked ones stay)
  folderQuestion(folder, { inside, plain, files, locked }) {
    const more = [
      inside ? t('subfolders', { count: inside }) : '',
      files ? t('filesLeave', { count: files }) : '',
      locked ? t('lockedMove', { count: locked }) : '',
    ];
    const say = (forGood) =>
      [
        plain ? t(forGood ? 'folderForGood' : 'folder', { count: plain }) : t('folderEmpty'),
        ...more,
        forGood || !plain ? t('noUndo') : '',
      ]
        .filter(Boolean)
        .join(' ');
    return {
      name: this.folderDisplayName(folder),
      signs: [this.folderSign(folder)],
      rows: () => [this.folderRow(folder)],
      picks: plain ? [this.fatePick()] : [],
      say: (forGood) => say(!!forGood),
      hard: (forGood) => !!forGood || !plain,
      go: (forGood) => t(forGood ? 'goFolderForGood' : 'goFolder'),
    };
  }

  // Several notes and folders. The first choice is for the notes, the second for the files of file
  // notes; either is there only when it has something to choose
  selectionQuestion(notes, folders, { plain, files, locked, folderCount }) {
    const picks = [];
    if (plain) picks.push(this.fatePick());
    if (files) picks.push(this.filePick(files));
    const forGood = (v) => !!plain && !!v[0];
    const filesToo = (v) => !!files && !!v[plain ? 1 : 0];
    const only = notes.length + folders.length === 1;
    const names = [
      notes.length ? t('notes', { count: notes.length }) : '',
      folders.length ? t('folders', { count: folders.length }) : '',
    ].filter(Boolean);
    const one =
      only && (notes[0] ? this.displayTitle(notes[0]) : this.folderDisplayName(folders[0]));
    return {
      name: one || (names.length > 1 ? t('and', { a: names[0], b: names[1] }) : names[0]),
      signs: [
        ...notes.map((note) => this.confirmSign(note)),
        ...folders.map((folder) => this.folderSign(folder)),
      ],
      rows: () => [
        ...notes.map((note) => this.noteRow(note)),
        ...folders.map((folder) => this.folderRow(folder)),
      ],
      picks,
      say: (...v) =>
        [
          folderCount ? t('foldersGo', { count: folderCount }) : '',
          plain ? t(forGood(v) ? 'notesForGood' : 'notesGo', { count: plain }) : '',
          files ? t(filesToo(v) ? 'filesToo' : 'filesLeave', { count: files }) : '',
          locked ? t('lockedStay', { count: locked }) : '',
          forGood(v) || (!plain && folderCount) ? t('noUndo') : '',
        ]
          .filter(Boolean)
          .join(' '),
      hard: (...v) => forGood(v) || !!(!plain && folderCount),
      go: (...v) => t(forGood(v) ? 'goChosenForGood' : 'goChosen'),
    };
  }
}
