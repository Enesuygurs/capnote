// The quick note: Ctrl+Alt+N (Cmd+Alt+N on macOS) anywhere in the system opens a small window in
// the corner of the screen, always on top, to write a note without bringing the whole app forward.
// The note is handed to the main window, which keeps the notes and saves it. The shortcut can be
// turned off in the settings.

import path from 'path';
import { BrowserWindow, globalShortcut, ipcMain, nativeTheme, screen } from 'electron';
import { withMainWindow, lockDownNavigation, prefersDarkTheme } from './window.js';
import { RENDERER_DIR, QUICK_NOTE_PRELOAD_FILE } from './paths.js';

const ACCELERATOR = 'CommandOrControl+Alt+N';
const SIZE = { width: 392, height: 500 };
// Distance from the corner of the screen's work area (above the taskbar)
const MARGIN = 16;
// The longest title and text (as HTML) a quick note takes
const MAX_TITLE = 500;
const MAX_HTML = 1000000;

let quickWindow = null;
// The app settings (language, theme, accent) the window opens with
let readSettings = () => ({});
// The folders as the app keeps them, for the ones a quick note can go into
let readFolders = () => [];

// The bottom right corner of the screen the mouse is on
function cornerBounds() {
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  // A low screen gets a lower window
  const height = Math.min(SIZE.height, area.height - 2 * MARGIN);
  return {
    x: area.x + area.width - SIZE.width - MARGIN,
    y: area.y + area.height - height - MARGIN,
    width: SIZE.width,
    height,
  };
}

// What the window takes from the app settings: language, theme, accent and "format while typing"
function windowSettings() {
  const settings = readSettings() || {};
  return {
    lang: settings.language === 'en' ? 'en' : 'tr',
    theme: prefersDarkTheme(settings) ? 'dark' : 'light',
    accent: /^#[0-9a-f]{6}$/i.test(settings.accentColor || '') ? settings.accentColor : '',
    autoFormat: settings.autoFormat === false ? '0' : '1',
  };
}

// The folders to choose from, each followed by the ones inside it: { id, name, color }. The archived
// and the locked ones are left out, with all that is in them.
function foldersToChoose() {
  const stored = readFolders();
  const all = (Array.isArray(stored) ? stored : []).filter((f) => f && f.id != null);
  const ids = new Set(all.map((f) => String(f.id)));
  const seen = new Set();
  const list = [];
  const add = (parentId) =>
    all.forEach((f) => {
      const id = String(f.id);
      const parent = f.parentId && ids.has(String(f.parentId)) ? String(f.parentId) : null;
      if (parent !== parentId || seen.has(id) || f.isArchived || f.isLocked) return;
      seen.add(id);
      const color = /^#[0-9a-f]{3,8}$/i.test(f.color || '') ? f.color : '';
      list.push({ id, name: String(f.name || ''), color });
      add(id);
    });
  add(null);
  return list;
}

// The sheet's own colors, so nothing flashes before the page paints
const backgroundFor = (theme) => (theme === 'dark' ? '#222227' : '#ffffff');

// The settings changed (or the system's theme, when it is followed): an open window follows them
function refreshQuickNote() {
  const win = quickWindow;
  if (!win || win.isDestroyed()) return;
  const current = windowSettings();
  win.setBackgroundColor(backgroundFor(current.theme));
  win.webContents.send('quick-note:settings', current);
}

function openQuickNote() {
  if (quickWindow) {
    // Shown again: with the settings as they are now
    refreshQuickNote();
    quickWindow.show();
    quickWindow.focus();
    return;
  }
  const query = windowSettings();
  quickWindow = new BrowserWindow({
    ...cornerBounds(),
    frame: false,
    // No shadow and no resize frame: on Windows they draw a gray border on the sides and the bottom
    hasShadow: false,
    thickFrame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    title: 'Capnote',
    backgroundColor: backgroundFor(query.theme),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: QUICK_NOTE_PRELOAD_FILE,
      // No red lines under words
      spellcheck: false,
    },
  });
  // Above other always-on-top windows too, as a sticky note
  quickWindow.setAlwaysOnTop(true, 'floating');
  lockDownNavigation(quickWindow);
  quickWindow.loadFile(path.join(RENDERER_DIR, 'quick-note.html'), { query });
  const win = quickWindow;
  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });
  win.on('closed', () => {
    if (quickWindow === win) quickWindow = null;
  });
}

function closeQuickNote() {
  quickWindow?.close();
}

// What the window sends: a title and the text's HTML of a sane length (the main window sanitizes it),
// the folder's id and the reminder's time
function cleanNote(note) {
  const title = typeof note?.title === 'string' ? note.title.slice(0, MAX_TITLE) : '';
  const html = typeof note?.html === 'string' ? note.html.slice(0, MAX_HTML) : '';
  const folderId = typeof note?.folderId === 'string' ? note.folderId.slice(0, 100) : null;
  const at = new Date(typeof note?.remindAt === 'string' ? note.remindAt : NaN);
  return { title, html, folderId, remindAt: isNaN(at) ? null : at.toISOString() };
}

// Whether the shortcut works now (the tray menu shows it beside "Quick note" only then), and who
// wants to hear when that changes
const isQuickNoteShortcutOn = () => globalShortcut.isRegistered(ACCELERATOR);
const shortcutListeners = [];
const onQuickNoteShortcutChange = (callback) => shortcutListeners.push(callback);

// Turn the shortcut on or off. Registering fails when another app already uses the keys.
function setQuickNoteShortcut(enabled) {
  if (globalShortcut.isRegistered(ACCELERATOR)) globalShortcut.unregister(ACCELERATOR);
  const ok = enabled ? globalShortcut.register(ACCELERATOR, openQuickNote) : true;
  shortcutListeners.forEach((callback) => callback());
  if (!enabled) return { ok: true, enabled: false };
  return ok ? { ok: true, enabled: true } : { ok: false, error: 'in-use' };
}

function registerQuickNoteIpc({ settings, folders } = {}) {
  if (settings) readSettings = settings;
  if (folders) readFolders = folders;
  // The system's theme changed: a window that follows it changes with it
  nativeTheme.on('updated', refreshQuickNote);
  ipcMain.handle('quick-note-shortcut:set', (event, enabled) => setQuickNoteShortcut(!!enabled));
  ipcMain.handle('quick-note-shortcut:get', () => ({
    enabled: globalShortcut.isRegistered(ACCELERATOR),
  }));

  // Only the quick note window may send these
  const fromQuickWindow = (event) => quickWindow && event.sender === quickWindow.webContents;

  ipcMain.handle('quick-note:folders', (event) =>
    fromQuickWindow(event) ? foldersToChoose() : []
  );

  // Save: the main window adds the note; the quick window closes
  ipcMain.handle('quick-note:open-window', () => openQuickNote());
  ipcMain.handle('quick-note:save', (event, note) => {
    if (!fromQuickWindow(event)) return { ok: false };
    // The main window adds it, opened hidden first when it was released in the tray
    const clean = cleanNote(note);
    withMainWindow((main) => main.webContents.send('quick-note:add', clean));
    closeQuickNote();
    return { ok: true };
  });

  // Continue in the app: the main window opens it as a new note in the editor
  ipcMain.handle('quick-note:expand', (event, note) => {
    if (!fromQuickWindow(event)) return { ok: false };
    const clean = cleanNote(note);
    withMainWindow((main) => main.webContents.send('quick-note:open', clean), { show: true });
    closeQuickNote();
    return { ok: true };
  });

  ipcMain.on('quick-note:close', (event) => {
    if (fromQuickWindow(event)) closeQuickNote();
  });
}

export {
  setQuickNoteShortcut,
  registerQuickNoteIpc,
  openQuickNote,
  refreshQuickNote,
  isQuickNoteShortcutOn,
  onQuickNoteShortcutChange,
};
