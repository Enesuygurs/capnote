// The main application window: creation, navigation lock-down, close-to-tray and window controls

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { app, BrowserWindow, ipcMain, nativeTheme, screen, shell } from 'electron';
import { ICONS_DIR, RENDERER_DIR, PRELOAD_FILE, uploadsDir } from './paths.js';
import { uploadPathFromUrl } from './uploads.js';
import { setupContextMenu } from './context-menu.js';

let mainWindow = null;
let isQuitting = false;

// Close-to-tray is a Windows-only feature (the setting is only shown there)
const supportsCloseToTray = process.platform === 'win32';
let closeToTrayEnabled = supportsCloseToTray;

function getMainWindow() {
  return mainWindow;
}

// Called when the app is really quitting, so closing the window is no longer intercepted
function markQuitting() {
  isQuitting = true;
}

function setCloseToTray(enabled) {
  closeToTrayEnabled = supportsCloseToTray && !!enabled;
}

function isCloseToTrayEnabled() {
  return closeToTrayEnabled;
}

/**
 * Opens a link from note content outside the app: web and mail links in the default browser,
 * files saved in the uploads folder with their default application. Anything else is ignored.
 */
function openExternalLink(url) {
  try {
    if (/^(https?|mailto):/i.test(url)) {
      shell.openExternal(url);
      return;
    }
    if (/^capnote-file:/i.test(url)) {
      const filePath = uploadPathFromUrl(url);
      if (filePath) shell.openPath(filePath);
      return;
    }
    if (/^file:/i.test(url)) {
      const filePath = fileURLToPath(url);
      if (filePath.startsWith(uploadsDir() + path.sep)) shell.openPath(filePath);
    }
  } catch (err) {
    console.warn('Could not open link:', url, err);
  }
}

/**
 * The app window must never navigate away from the app or spawn new windows:
 * links inside notes are handed to the operating system instead.
 */
function lockDownNavigation(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalLink(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url === win.webContents.getURL()) return;
    event.preventDefault();
    openExternalLink(url);
  });
}

// Size, position and maximized state of the window, remembered between launches
function windowStateFile() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState() {
  try {
    const state = JSON.parse(fs.readFileSync(windowStateFile(), 'utf8'));
    const { x, y, width, height } = state;
    if (![x, y, width, height].every(Number.isFinite)) return null;
    // Ignore a position on a display that is no longer connected
    const area = screen.getDisplayMatching({ x, y, width, height }).workArea;
    const visible =
      x < area.x + area.width &&
      x + width > area.x &&
      y < area.y + area.height &&
      y + height > area.y;
    return visible ? { x, y, width, height, maximized: !!state.maximized } : null;
  } catch {
    return null;
  }
}

function saveWindowState(win) {
  try {
    const state = { ...win.getNormalBounds(), maximized: win.isMaximized() };
    fs.writeFileSync(windowStateFile(), JSON.stringify(state));
  } catch (err) {
    console.warn('Could not save the window state:', err);
  }
}

// The smallest window: under 1160px the page margins get narrower (01-base.css) and the editor's
// toolbar takes a second line once it must (under about 1100px); a shorter window scrolls the
// overview
const MIN_SIZE = { width: 960, height: 720 };

// Window background before the page paints: the app's light and dark --chrome colors
const BACKGROUND = { light: '#f1f2f4', dark: '#121212' };

function createMainWindow({
  darkMode = false,
  accent = '',
  devTools = false,
  hidden = false,
} = {}) {
  // Determine icon path (prefer .ico on Windows if available)
  let iconPath = path.join(ICONS_DIR, 'capnote-512.png');
  if (process.platform === 'win32') {
    const icoPath = path.join(ICONS_DIR, 'capnote.ico');
    if (fs.existsSync(icoPath)) {
      iconPath = icoPath;
    }
  }

  const state = loadWindowState();
  // The smallest window shows the whole overview; on a smaller screen, the screen's work area
  const area = screen.getPrimaryDisplay().workAreaSize;
  const minWidth = Math.min(MIN_SIZE.width, area.width);
  const minHeight = Math.min(MIN_SIZE.height, area.height);
  mainWindow = new BrowserWindow({
    width: Math.max(minWidth, Math.min(1200, area.width)),
    height: minHeight,
    ...(state && {
      x: state.x,
      y: state.y,
      width: Math.max(state.width, minWidth),
      height: Math.max(state.height, minHeight),
    }),
    minWidth,
    minHeight,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: PRELOAD_FILE,
    },
    // macOS keeps its native traffic-light buttons; other platforms use the custom titlebar
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    frame: process.platform === 'darwin',
    // Without the thick frame, Windows 10 draws no 1px border on the left, right and bottom edges
    thickFrame: false,
    show: false,
    icon: iconPath,
    backgroundColor: darkMode ? BACKGROUND.dark : BACKGROUND.light,
  });

  lockDownNavigation(mainWindow);
  setupContextMenu(mainWindow);
  // The theme and accent go in the address: the page applies them before it is first drawn
  // (js/theme-boot.js), so a dark app never flashes light while its settings load
  mainWindow.loadFile(path.join(RENDERER_DIR, 'index.html'), {
    query: {
      theme: darkMode ? 'dark' : 'light',
      ...(/^#[0-9a-f]{6}$/i.test(accent || '') && { accent }),
    },
  });

  mainWindow.once('ready-to-show', () => {
    // Hidden (started at login): it stays in the tray; maximized again when it is first shown
    if (hidden) {
      if (state && state.maximized) mainWindow.once('show', () => mainWindow.maximize());
      return;
    }
    if (state && state.maximized) mainWindow.maximize();
    mainWindow.show();
  });

  // A closed window is gone (macOS closes instead of hiding to the tray); forget it so the tray,
  // notifications and the updater do not talk to a destroyed window
  const win = mainWindow;
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  // Intercept close to support close-to-tray behavior
  mainWindow.on('close', (e) => {
    saveWindowState(mainWindow);
    if (!isQuitting && closeToTrayEnabled) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  if (devTools) mainWindow.webContents.openDevTools();
  return mainWindow;
}

// Bring the window to the front, restoring it if it was minimized
function showMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

// Custom titlebar buttons
function registerWindowIpc() {
  ipcMain.on('minimize-window', () => {
    if (mainWindow) mainWindow.minimize();
  });

  ipcMain.on('maximize-window', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });

  ipcMain.on('close-window', () => {
    if (mainWindow) mainWindow.close();
  });
}

// Whether the windows open dark: the theme chosen in the settings, or the system's when the
// settings follow it (the tray leaves the theme source to the system then)
function prefersDarkTheme(settings) {
  if (settings && settings.followSystemTheme) return nativeTheme.shouldUseDarkColors;
  return !!(settings && settings.darkMode);
}

export {
  prefersDarkTheme,
  createMainWindow,
  getMainWindow,
  showMainWindow,
  markQuitting,
  setCloseToTray,
  isCloseToTrayEnabled,
  supportsCloseToTray,
  registerWindowIpc,
  lockDownNavigation,
};
