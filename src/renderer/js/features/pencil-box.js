// The window that makes a folder or a note: its name, a pencil for its color (the pencil draws the
// line under the name) and an icon, those that fit the name first. A name and Enter are enough: a
// folder comes with a color no other folder has, a note with its folder's color. Behind the window
// the notes list shows, unshaded, the row being made. Also edits a folder's name, color and icon.

import { i18n } from '../i18n.js';
import { FOLDER_PALETTE, hueOf, nextFolderColor } from '../folder-palette.js';
import { NOTE_ICONS } from './note-look.js';

// The pencils: nine tones of the folders' palette and a gray one
export const PENCILS = [
  ['blue', FOLDER_PALETTE[8]],
  ['sky', FOLDER_PALETTE[7]],
  ['teal', FOLDER_PALETTE[5]],
  ['green', FOLDER_PALETTE[3]],
  ['yellow', FOLDER_PALETTE[0]],
  ['orange', FOLDER_PALETTE[15]],
  ['red', FOLDER_PALETTE[14]],
  ['pink', FOLDER_PALETTE[12]],
  ['violet', FOLDER_PALETTE[10]],
  ['gray', '#8A8580'],
];

// Words (Turkish and English) that call an icon to the front when the name has them
const ICON_WORDS = {
  'fa-book': 'kitap okuma okunacak roman book books reading',
  'fa-bookmark': 'kaynak alıntı bookmark reference',
  'fa-lightbulb': 'fikir öneri idea ideas',
  'fa-star': 'önemli yıldız important star',
  'fa-heart': 'sevgi aşk ilişki love',
  'fa-briefcase': 'iş ofis şirket mülakat work office job business',
  'fa-graduation-cap': 'okul ders sınav üniversite eğitim kurs school course exam study',
  'fa-code': 'yazılım kod uygulama sürüm code software app release',
  'fa-flask': 'deney kimya araştırma lab research experiment',
  'fa-music': 'müzik şarkı podcast music song',
  'fa-film': 'film dizi sinema movie movies series',
  'fa-camera': 'fotoğraf çekim photo photos',
  'fa-palette': 'tasarım resim sanat logo design art',
  'fa-pen-nib': 'yazı blog makale taslak writing draft article',
  'fa-feather': 'şiir öykü hikâye günlük poem story diary journal',
  'fa-plane': 'seyahat tatil gezi uçuş yolculuk travel trip holiday vacation flight',
  'fa-house': 'ev taşıma kira home house moving rent',
  'fa-cart-shopping': 'market alışveriş shopping groceries',
  'fa-utensils': 'yemek tarif mutfak restoran food recipe recipes kitchen',
  'fa-dumbbell': 'spor antrenman egzersiz gym workout sport',
  'fa-heart-pulse': 'sağlık doktor hastane ilaç health doctor',
  'fa-leaf': 'bitki bahçe çiçek doğa plant garden nature',
  'fa-sun': 'sabah yaz morning summer',
  'fa-moon': 'gece rüya uyku night dream sleep',
  'fa-calendar-days': 'plan takvim haftalık etkinlik calendar weekly event',
  'fa-clock': 'zaman saat time',
  'fa-list-check': 'görev yapılacak liste task tasks todo list',
  'fa-bullseye': 'hedef goal goals target',
  'fa-flag': 'proje project',
  'fa-rocket': 'girişim başlangıç startup launch',
  'fa-wallet': 'bütçe para fatura gider harcama yatırım budget money finance bill',
  'fa-gift': 'hediye doğum gift birthday',
  'fa-users': 'toplantı ekip müşteri aile arkadaş meeting team family friends',
  'fa-key': 'şifre parola anahtar password key',
  'fa-gamepad': 'oyun game games',
};

const PENCIL =
  '<svg class="pencil" viewBox="0 0 32 100" aria-hidden="true"><path class="pencil-wood" d="M12 11H20L27 27H5Z"/><path class="pencil-tip" d="M14.500 1.500Q16 -.5 17.500 1.500L20 11H12Z"/><path class="pencil-body" d="M5 32H27V95Q27 100 22 100H10Q5 100 5 95Z"/><path class="pencil-tip" d="M5 27H27V33H5Z"/><path class="pencil-line" d="M14.500 1.500Q16 -.5 17.500 1.500L20 11L27 27V95Q27 100 22 100H10Q5 100 5 95V27L12 11Z"/></svg>';
export const RING =
  '<svg class="look-ring" viewBox="0 0 42 36" aria-hidden="true"><path d="M27 3.500C15 .5 3 7 3 18.500C3 29 13 33.500 22 33C33 32.500 39.500 26 39 17C38.500 8 30 3 18 4.500"/></svg>';
const PREVIEW_ID = 'pencil-box-preview';

// The pencil a color belongs to: the one of the nearest hue (gray for a color without one)
function pencilOf(color) {
  const hue = hueOf(color);
  if (hue === null) return color ? 'gray' : null;
  const gap = (value) => {
    const d = Math.abs(hueOf(value) - hue);
    return d > 180 ? 360 - d : d;
  };
  return PENCILS.slice(0, -1).reduce((best, p) => (gap(p[1]) < gap(best[1]) ? p : best))[0];
}

export class PencilBoxFeature {
  // A folder's icon as a class list: the one chosen for it, or a folder
  folderIconClass(folder) {
    return `fas ${NOTE_ICONS.includes(folder?.icon) ? folder.icon : 'fa-folder'}`;
  }

  setupPencilBox() {
    const box = this.folderModal;
    if (!box) return;
    box.querySelector('.look-held').innerHTML = PENCIL;
    // Chosen with the mouse, the name has the keyboard again (Enter then creates); with the
    // keyboard, the choice keeps it
    const refocus = (e, chosen) =>
      (e.detail ? this.folderNameInput : box.querySelector(chosen))?.focus({ preventScroll: true });
    this.folderNameInput.addEventListener('input', () => this.renderPencilBox());
    box.querySelector('.look-pencils').addEventListener('click', (e) => {
      const color = e.target.closest('[data-color]')?.dataset.color;
      if (!color) return;
      this.lookDraft.color = color;
      this.renderPencilBox();
      this.drawPencilLine();
      refocus(e, '.look-pencil.active');
    });
    box.querySelector('.look-color-note').addEventListener('click', (e) => {
      if (!e.target.closest('button')) return;
      this.lookDraft.color = null;
      this.renderPencilBox();
      this.drawPencilLine();
    });
    box.querySelector('.look-icons').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-icon]');
      if (!btn) return;
      this.lookDraft.icon = btn.dataset.icon || null;
      this.lookDraft.iconChosen = true;
      this.renderPencilBox();
      refocus(e, '.look-icon.active');
    });
    // Closed in any way: the row shown in the list goes, and a folder being edited looks as it is
    new MutationObserver(() => {
      if (this.lookDraft && box.classList.contains('hidden')) this.leavePencilBox();
    }).observe(box, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', () => this.lookDraft && this.showPencilRow());
  }

  // mode: 'folder' (parentId: the folder it goes into), 'editFolder' (folder) or 'note'
  // (folderId; onCreate runs once the note is open)
  openPencilBox(mode, { parentId = null, folder = null, onCreate = null } = {}) {
    const isNote = mode === 'note';
    this.lookDraft = {
      mode,
      parentId,
      folder,
      onCreate,
      color: folder?.color || (isNote ? null : this.newPencilColor()),
      icon: folder?.icon || null,
      iconChosen: !!folder,
    };
    const titles = {
      folder: parentId ? 'folders.newSubfolder' : 'messages.newFolder',
      editFolder: 'pencilBox.editFolder',
      note: 'pencilBox.newNote',
    };
    this.folderModal.querySelector('.modal-title h3').textContent = i18n.t(titles[mode]);
    this.createFolderBtn.textContent = i18n.t(folder ? 'buttons.save' : 'buttons.create');
    this.folderNameInput.placeholder = i18n.t(isNote ? 'pencilBox.noteName' : 'modals.folderName');
    this.folderNameInput.setAttribute('aria-label', this.folderNameInput.placeholder);
    this.folderNameInput.maxLength = isNote ? 500 : 50;
    this.folderNameInput.value = folder?.name || '';
    this.showModal(this.folderModal);
    this.renderPencilBox();
    this.drawPencilLine();
    this.folderNameInput.focus();
    this.folderNameInput.select();
  }

  // A color for a new folder: the pencil farthest from the folders' colors (all folders in the
  // accent, when set so)
  newPencilColor() {
    if (this.settings.syncFolderAccent) return this.getNewFolderColor();
    return nextFolderColor(
      this.folders.map((f) => PENCILS.find(([name]) => name === pencilOf(f.color))?.[1]),
      PENCILS.slice(0, -1).map((p) => p[1])
    );
  }

  // The icons whose words begin like a word of the name
  iconsForName(name) {
    const words = this.foldCase(name)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 1);
    return NOTE_ICONS.filter((icon) =>
      (ICON_WORDS[icon] || '')
        .split(' ')
        .some((key) =>
          words.some(
            (w) =>
              w === key ||
              (key.length > 2 && w.startsWith(key)) ||
              (w.length > 2 && key.startsWith(w))
          )
        )
    );
  }

  // The draft's color in the window: its own, else its folder's, else none
  pencilTone() {
    const { color, parentId, mode } = this.lookDraft;
    if (color) return this.toneColor(color);
    const parent = mode === 'note' && parentId ? this.folderById(parentId) : null;
    return parent?.color ? this.toneColor(parent.color) : null;
  }

  renderPencilBox() {
    const draft = this.lookDraft;
    if (!draft) return;
    const box = this.folderModal;
    const name = this.folderNameInput.value;
    const isNote = draft.mode === 'note';
    const fitting = this.iconsForName(name);
    if (!draft.iconChosen) draft.icon = isNote ? null : fitting[0] || null;
    const tone = this.pencilTone();
    const content = box.querySelector('.look-box');
    content.style.setProperty('--look', tone || 'var(--text-secondary)');
    content.classList.toggle('is-toneless', !tone);

    const base = isNote ? 'fa-circle' : 'fa-folder';
    const iconClass = (icon) =>
      icon || !isNote ? `fas ${icon || base}` : 'fas fa-circle note-dot';
    box.querySelector('.look-badge i').className = iconClass(draft.icon);

    // The folders write their names on the pencil they use
    const names = new Map();
    this.folders.forEach((f) => {
      const pencil = pencilOf(f.color);
      if (f === draft.folder || !pencil || names.has(pencil)) return;
      if (this.isFolderNameHidden(f)) return;
      names.set(pencil, f.name);
    });
    const chosen = pencilOf(tone);
    box.querySelector('.look-pencils').replaceChildren(
      ...PENCILS.map(([key, color]) => {
        const btn = document.createElement('button');
        const label = i18n.t(`pencilBox.colors.${key}`);
        btn.type = 'button';
        btn.className = 'look-pencil';
        btn.dataset.color = color;
        btn.classList.toggle('active', key === chosen);
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', String(key === chosen));
        btn.setAttribute('aria-label', label);
        btn.style.setProperty('--look', color);
        btn.innerHTML = `<span class="look-pencil-body">${PENCIL}</span><small></small>`;
        btn.querySelector('small').textContent = label;
        if (names.has(key)) {
          const owner = document.createElement('em');
          owner.innerHTML = '<span></span>';
          owner.firstChild.textContent = names.get(key);
          btn.firstChild.append(owner);
          btn.title = names.get(key);
        }
        return btn;
      })
    );
    this.renderPencilNote(names.get(chosen));

    box.querySelector('.look-icon-note').textContent = fitting.length
      ? i18n.t('pencilBox.fitting')
      : '';
    const others = NOTE_ICONS.filter((icon) => icon !== 'fa-circle' && !fitting.includes(icon));
    box.querySelector('.look-icons').replaceChildren(
      ...['', ...fitting, ...others].map((icon) => {
        const btn = document.createElement('button');
        const active = icon === (draft.icon || '');
        btn.type = 'button';
        btn.className = 'look-icon';
        btn.dataset.icon = icon;
        btn.classList.toggle('active', active);
        btn.classList.toggle('is-fitting', fitting.includes(icon));
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', String(active));
        btn.innerHTML = `<i class="${iconClass(icon)}"></i>${active ? RING : ''}`;
        return btn;
      })
    );
    this.createFolderBtn.disabled = !isNote && !name.trim();
    this.placePencil();
    this.showPencilRow();
  }

  // Beside "Color": who else uses it, or the way back to the folder's color (none without one)
  renderPencilNote(owner) {
    const { mode, color, parentId } = this.lookDraft;
    const note = this.folderModal.querySelector('.look-color-note');
    note.replaceChildren();
    if (mode !== 'note') {
      note.textContent = owner
        ? i18n.t('pencilBox.usedBy', { name: owner })
        : i18n.t('pencilBox.unused');
    } else if (color) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = i18n.t(parentId ? 'pencilBox.backToFolder' : 'pencilBox.noColor');
      note.append(btn);
    } else note.textContent = parentId ? i18n.t('pencilBox.folderColor') : '';
  }

  // The line as long as the name, the pencil at its end; a long name in smaller letters
  placePencil() {
    const input = this.folderNameInput;
    const measure = this.folderModal.querySelector('.look-measure');
    measure.textContent = input.value || input.placeholder;
    for (const size of [26, 22, 18, 16]) {
      measure.style.fontSize = `${size}px`;
      input.style.fontSize = `${size}px`;
      if (measure.offsetWidth <= input.clientWidth) break;
    }
    const width = Math.min(measure.offsetWidth, input.clientWidth);
    this.folderModal.querySelector('.look-name').style.setProperty('--line', `${width}px`);
  }

  // The pencil draws the line under the name
  drawPencilLine() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const options = { duration: 420, easing: 'cubic-bezier(0.4, 0, 0.3, 1)' };
    this.folderModal
      .querySelector('.look-line')
      .animate(
        [{ clipPath: 'inset(-6px 100% -6px -4px)' }, { clipPath: 'inset(-6px -4px -6px -4px)' }],
        options
      );
    this.folderModal
      .querySelector('.look-held')
      .animate(
        [{ transform: 'translateX(calc(-1 * var(--line)))' }, { transform: 'none' }],
        options
      );
  }

  // ============ The row in the notes list ============
  // The row being made (or the edited folder's own row) in the list, with the draft's look; the
  // window's shade leaves it lit, unless the window itself stands over it
  showPencilRow() {
    const draft = this.lookDraft;
    if (!draft) return;
    document.querySelectorAll('.is-pencil-row').forEach((el) => el.remove());
    const name = this.folderNameInput.value.trim();
    let row;
    if (draft.mode === 'editFolder') {
      row = document.querySelector(
        `.sidebar-nav .folder-item[data-folder-id="${CSS.escape(draft.folder.id)}"]`
      );
      const icon = row?.querySelector('.nav-icon:not(.fa-lock)');
      if (icon) {
        row.closest('.folder-container').style.setProperty('--folder-tone', this.pencilTone());
        icon.className = `${this.folderIconClass(draft)} nav-icon`;
        icon.style.color = this.pencilTone();
        row.querySelector('.nav-text').textContent = name || draft.folder.name;
      }
    } else {
      const inside =
        draft.parentId &&
        document.querySelector(
          `.sidebar-nav .folder-notes-container[data-folder-id="${CSS.escape(draft.parentId)}"]`
        );
      if (draft.mode === 'note') {
        row = this.createNoteItem(
          {
            id: PREVIEW_ID,
            title: name || i18n.t('pencilBox.newNote'),
            content: '',
            icon: draft.icon,
            color: draft.color,
            updatedAt: new Date().toISOString(),
          },
          !!inside
        );
        row.classList.remove('fade-in');
        row.classList.add('is-pencil-row');
        (inside || this.notesList).prepend(row);
      } else {
        const made = this.createFolderElement({
          id: PREVIEW_ID,
          name: name || i18n.t('messages.newFolder'),
          color: draft.color,
          icon: draft.icon,
        });
        made.classList.add('is-pencil-row');
        if (inside) inside.prepend(made);
        else (this.currentSort === 'manual' ? this.notesList : this.foldersList).append(made);
        row = made.querySelector('.folder-item');
      }
    }
    row?.scrollIntoView({ block: 'nearest' });
    this.lightPencilRow(row);
  }

  // Cuts the row out of the window's shade
  lightPencilRow(row) {
    this.lightRows(this.folderModal, row ? [row] : []);
  }

  // Cuts rows of the notes list (one under another) out of a window's shade, unless the window
  // itself stands over them
  lightRows(modal, rows) {
    const area = modal.getBoundingClientRect();
    const list = document.querySelector('.sidebar-content')?.getBoundingClientRect();
    // The rows as they are on the screen: inside the list, not in a closed folder
    document.body.classList.remove('pencil-box-open');
    const seen = rows
      .map((row) => ({ row, at: row.getBoundingClientRect() }))
      .filter(
        ({ row, at }) =>
          at.width &&
          at.top >= list.top - 1 &&
          at.bottom <= list.bottom + 1 &&
          document
            .elementsFromPoint((at.left + at.right) / 2, (at.top + at.bottom) / 2)
            .some((el) => row.contains(el))
      )
      .map(({ at }) => at);
    // The lit rows are only to be seen: nothing behind the window takes a click through them
    document.body.classList.add('pencil-box-open');
    const box = modal.querySelector('.modal-content');
    const right = Math.max(...seen.map((at) => at.right));
    // Where the window comes to stand (it still grows as it opens)
    const middle = box.getBoundingClientRect();
    if (!seen.length || right + 8 > (middle.left + middle.right - box.offsetWidth) / 2) {
      modal.style.clipPath = '';
      return;
    }
    const l = Math.min(...seen.map((at) => at.left)) - 3;
    const t = Math.min(...seen.map((at) => at.top)) - 3;
    const r = right + 3;
    const b = Math.max(...seen.map((at) => at.bottom)) + 3;
    const k = 10;
    modal.style.clipPath = `path(evenodd, "M0 0H${area.width}V${area.height}H0Z M${l + k} ${t}H${r - k}Q${r} ${t} ${r} ${t + k}V${b - k}Q${r} ${b} ${r - k} ${b}H${l + k}Q${l} ${b} ${l} ${b - k}V${t + k}Q${l} ${t} ${l + k} ${t}Z")`;
  }

  leavePencilBox() {
    const { mode } = this.lookDraft;
    this.lookDraft = null;
    this.folderModal.style.clipPath = '';
    document.body.classList.remove('pencil-box-open');
    document.querySelectorAll('.is-pencil-row').forEach((el) => el.remove());
    this.listedNoteIds?.delete(PREVIEW_ID);
    if (mode === 'editFolder') this.updateFoldersList();
  }

  // ============ A new note ============
  // Asks for the new note's name, color and icon, then opens it to be written; onCreate runs then
  askNewNote({ folderId = null, onCreate = null } = {}) {
    this.openPencilBox('note', { parentId: folderId, onCreate });
  }

  createAskedNote() {
    const { parentId, color, icon, onCreate } = this.lookDraft;
    const title = this.folderNameInput.value.trim();
    this.hideFolderModal();
    this.createNewNote({ folderId: parentId, title, color, icon });
    onCreate?.();
  }

  // The window's button: whichever it is open for
  acceptPencilBox() {
    if (this.lookDraft?.mode === 'note') this.createAskedNote();
    else this.createFolder();
  }
}
