// The text of the quick note window: the app's own note editor in a small box. The editor's
// features (formatting while typing, lists, tasks, quotes, tables, code, handwriting, the "/" menu,
// links, undo) are the ones of the main window; what belongs to a stored note (saving, images,
// files, links between notes) is left out here. Words that are selected get a small bar of tools.

import { i18n } from './i18n.js';
import { applyFeatures } from './mixin.js';
import { HtmlFeature } from './features/html.js';
import { EditorFeature } from './features/editor.js';
import { EditorFormattingFeature } from './features/editor-formatting.js';
import { EditorInsertFeature } from './features/editor-insert.js';
import { EditorBlocksFeature } from './features/editor-blocks.js';
import { EditorToolsFeature } from './features/editor-tools.js';
import { EditorHistoryFeature } from './features/editor-history.js';
import { ListConvertFeature } from './features/list-convert.js';
import { AutoLinksFeature } from './features/auto-links.js';
import { SlashMenuFeature } from './features/slash-menu.js';
import { ToolbarMenusFeature } from './features/toolbar-menus.js';
import { ViewerFeature } from './features/viewer.js';
import { NoteInkFeature } from './features/note-ink.js';

// The "/" commands that need the main window
const APP_ONLY = ['link', 'image'];
const EDGE = 12;

class QuickEditor {}

applyFeatures(QuickEditor, [
  HtmlFeature,
  EditorFeature,
  EditorFormattingFeature,
  EditorInsertFeature,
  EditorBlocksFeature,
  EditorToolsFeature,
  EditorHistoryFeature,
  ListConvertFeature,
  AutoLinksFeature,
  SlashMenuFeature,
  ToolbarMenusFeature,
  ViewerFeature,
  NoteInkFeature,
]);

// What the features ask of the app, as far as it goes in this window
const HOST = {
  trackContentChanges() {
    this.dressEditorQuotes();
    this.recordEditorHistory('step');
    this.onChange();
  },
  updateWordCount() {},
  prepareNoteLinks() {},
  showNotification() {},
  showLinkModal() {},
  hideModal() {},
  pasteImages() {},
  newId: () => crypto.randomUUID(),
  getLocale: () => (i18n.getLanguage() === 'en' ? 'en-US' : 'tr-TR'),
  normalizeForSearch: (text) =>
    String(text || '')
      .toLocaleLowerCase('tr')
      .trim(),
  slashCommands() {
    return SlashMenuFeature.prototype.slashCommands
      .call(this)
      .filter((command) => !APP_ONLY.includes(command.name))
      .map((command) =>
        // No dialog for its size: a header and two rows, two columns
        command.name === 'table' ? { ...command, run: () => this.handleInsertTable() } : command
      );
  },
  // Under the caret's line, or over it where there is more room; never on the line itself
  positionMenu(menu, x, y) {
    menu.classList.remove('hidden');
    const line = 30;
    const below = innerHeight - y - EDGE;
    const above = y - line - EDGE;
    const over = below < 200 && above > below;
    menu.style.maxHeight = `${Math.min(236, over ? above : below)}px`;
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(EDGE, Math.min(x, innerWidth - width - EDGE))}px`;
    menu.style.top = `${over ? y - line - height : y}px`;
  },
};

// box: the element that scrolls, with the editor in it; tools: the bar for selected words
export function createQuickEditor({ box, tools, slashMenu, onChange }) {
  const ed = new QuickEditor();
  Object.assign(ed, HOST, {
    richEditor: box.querySelector('.rich-editor'),
    slashMenu,
    onChange,
    settings: { autoFormat: true },
    textColor: document.getElementById('textColor'),
    bgColor: document.getElementById('bgColor'),
    tableRowsInput: { value: '3' },
    tableColsInput: { value: '2' },
    tableHeaderCheckbox: { checked: true },
  });
  const text = ed.richEditor;

  ed.setupPen();
  ed.setupEditorHistory();
  ed.setupBlockEvents();
  ed.setupInsertEvents();
  ed.setupEditorTools();
  ed.setupAutoLinks();
  ed.setupSlashMenu();
  ed.setupColorMenus();
  ed.setupToolbarMenus();

  // Files are attached in the app, not here
  ['dragover', 'drop'].forEach((type) =>
    box.addEventListener(
      type,
      (e) => {
        if (!e.dataTransfer?.types.includes('Files')) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'none';
      },
      true
    )
  );

  const markBlank = () => text.classList.toggle('is-blank', ed.isEditorBlank());
  new MutationObserver(markBlank).observe(text, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  markBlank();
  text.addEventListener('input', () => onChange());
  // A task ticked is a step to undo as well
  text.addEventListener('change', () => ed.trackContentChanges());

  // ============ The bar over selected words ============
  const placeTools = () => {
    const selection = getSelection();
    const range = selection.rangeCount ? selection.getRangeAt(0) : null;
    const rects =
      range && !range.collapsed && text.contains(range.commonAncestorContainer)
        ? [...range.getClientRects()].filter((r) => r.width > 1)
        : [];
    const area = box.getBoundingClientRect();
    const first = rects.find((r) => r.bottom > area.top + 4 && r.top < area.bottom - 4);
    if (!first || !range.toString().trim()) {
      ed.closeToolbarMenus();
      tools.classList.add('hidden');
      return;
    }
    tools.classList.remove('hidden');
    const { width, height } = tools.getBoundingClientRect();
    const middle = first.left + first.width / 2 - width / 2;
    tools.style.left = `${Math.max(EDGE, Math.min(middle, innerWidth - width - EDGE))}px`;
    const top = Math.max(EDGE, first.top - height - 8);
    tools.style.top = `${top}px`;
    // The colors open where there is more room
    tools.classList.toggle('opens-up', top > innerHeight - top - height);
  };
  // The bar comes once the pointer is let go, not while the words are being selected
  let pressed = false;
  document.addEventListener('pointerdown', (e) => {
    pressed = !tools.contains(e.target);
  });
  document.addEventListener('pointerup', () => {
    if (!pressed) return;
    pressed = false;
    setTimeout(placeTools);
  });
  box.addEventListener('scroll', placeTools);
  text.addEventListener('blur', () =>
    setTimeout(() => {
      if (document.activeElement === text || tools.contains(document.activeElement)) return;
      ed.closeToolbarMenus();
      tools.classList.add('hidden');
    })
  );
  document.addEventListener('selectionchange', () => {
    if (document.activeElement !== text || ed.snapCaretIntoLine()) return;
    ed.captureEditorSelection();
    ed.updateFormatPanelFromSelection();
    if (!pressed) placeTools();
  });

  tools.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) e.preventDefault();
  });
  tools.addEventListener('click', (e) => {
    const { format, hand } = e.target.closest('button')?.dataset || {};
    if (format) ed.toggleFormat(format);
    if (hand) ed.toggleHandSpan(hand);
  });
  [
    [ed.textColor, 'color'],
    [ed.bgColor, 'backgroundColor'],
  ].forEach(([picker, command]) =>
    picker.addEventListener('change', () => ed.applyFormat(command, picker.value))
  );

  ed.resetEditorHistory();

  return {
    focus: () => {
      text.focus();
      if (!ed.caretRange()) ed.placeCaretAtEnd(text);
    },
    setAutoFormat: (on) => (ed.settings.autoFormat = on),
    // The words of the tools and menus, in the language chosen
    showLanguage: () => {
      text.dataset.placeholder = i18n.t('quickNote.textPlaceholder');
      tools.querySelectorAll('[data-i18n-title]').forEach((el) => {
        el.title = i18n.t(el.dataset.i18nTitle);
        el.setAttribute('aria-label', el.title);
      });
      tools.querySelectorAll('[data-i18n]').forEach((el) => {
        el.textContent = i18n.t(el.dataset.i18n);
      });
    },
    isEmpty: () =>
      !text.textContent.replace(/\u200b/g, '').trim() && !text.querySelector('hr, table'),
    html() {
      if (this.isEmpty()) return '';
      ed.syncCheckboxStates();
      return ed.editorHtml();
    },
    inCode: () => !!ed.caretRange()?.startContainer.parentElement?.closest('pre'),
    // Something of the editor is open over the window: closed, the window stays
    closeMenus() {
      const open = tools.querySelector('.toolbar-menu.open');
      ed.closeToolbarMenus();
      return !!open;
    },
  };
}
