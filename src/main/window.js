// The main application window: creation, navigation lock-down, close-to-tray and window controls

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { app, BrowserWindow, ipcMain, nativeTheme, powerMonitor, screen, shell } from 'electron';
import { ICONS_DIR, RENDERER_DIR, PRELOAD_FILE, uploadsDir } from './paths.js';
import { uploadPathFromUrl } from './uploads.js';
import { setupContextMenu } from './context-menu.js';

let mainWindow = null;
let isQuitting = false;

// While it waits in the tray, the window is closed to free its memory (the page and most of the
// graphics process, about three quarters of the app's memory). It opens again when it is shown,
// and hidden for a moment when a reminder or a routine's turn is due: the page fires those.
const RELEASE_AFTER_MS = Number(process.env.CAPNOTE_RELEASE_MS) || 60 * 1000;
// Woken at least this often (the trash and the day's backup are kept by the page too)
const WAKE_AT_LEAST_MS = 6 * 60 * 60 * 1000;
let lastOptions = {};
let released = false;
let releaseTimer = null;
let wakeTimer = null;
let nextWake = null;
let pageReady = false;
let readyQueue = [];
const createdListeners = [];
let optionsProvider = null;
// The graphics process keeps most of its memory with no window; started again it holds half.
// Chromium counts that as a crash and turns graphics acceleration off after three in an hour,
// so it is done at most once an hour.
const GPU_TRIM_EVERY_MS = 61 * 60 * 1000;
let lastGpuTrim = 0;

function trimGraphicsProcess() {
  if (!isWindowReleased() || Date.now() - lastGpuTrim < GPU_TRIM_EVERY_MS) return;
  const gpu = app.getAppMetrics().find((m) => m.type === 'GPU');
  if (!gpu) return;
  lastGpuTrim = Date.now();
  try {
    process.kill(gpu.pid);
  } catch {
    // Already gone
  }
}

// The theme and accent a window opened again starts with (the settings may have changed)
function setWindowOptionsProvider(fn) {
  optionsProvider = fn;
}

function recreateMainWindow(hidden) {
  createMainWindow({ ...lastOptions, ...(optionsProvider?.() || {}), devTools: false, hidden });
}

// Close-to-tray is a Windows-only feature (the setting is only shown there)
const supportsCloseToTray = process.platform === 'win32';
let closeToTrayEnabled = supportsCloseToTray;

function getMainWindow() {
  return mainWindow;
}

// Whether the window was closed in the tray to free memory (the app keeps running)
function isWindowReleased() {
  return released && !mainWindow;
}

// The tray follows the window's events: told of every new window
function onMainWindowCreated(listener) {
  createdListeners.push(listener);
}

// The page finished starting (it asked for the files to open)
function markPageReady(sender) {
  if (!mainWindow || sender !== mainWindow.webContents) return;
  pageReady = true;
  readyQueue.splice(0).forEach((fn) => fn(mainWindow));
  if (!mainWindow.isVisible()) scheduleRelease();
}

function isPageReady() {
  return pageReady && !!mainWindow;
}

// Runs fn with the window once its page is ready, opening the window first when it was released
function withMainWindow(fn, { show = false } = {}) {
  if (!mainWindow) recreateMainWindow(!show);
  if (show) showMainWindow();
  if (pageReady) fn(mainWindow);
  else readyQueue.push(fn);
}

function cancelRelease() {
  clearTimeout(releaseTimer);
  releaseTimer = null;
}

function scheduleRelease() {
  cancelRelease();
  if (isQuitting || !closeToTrayEnabled || !mainWindow) return;
  releaseTimer = setTimeout(releaseWindow, RELEASE_AFTER_MS);
}

// The page saves the note open in the editor first (as before quitting), then the window closes
function releaseWindow() {
  releaseTimer = null;
  const win = mainWindow;
  if (!win || win.isDestroyed() || win.isVisible() || isQuitting || !pageReady) return;
  let done = false;
  const close = () => {
    if (done) return;
    done = true;
    ipcMain.removeListener('app:saved-before-quit', onSaved);
    if (win.isDestroyed() || win.isVisible() || isQuitting || mainWindow !== win) return;
    saveWindowState(win);
    released = true;
    win.destroy();
    armWake();
    setTimeout(trimGraphicsProcess, 3000);
  };
  const onSaved = (event) => {
    if (event.sender === win.webContents) close();
  };
  ipcMain.on('app:saved-before-quit', onSaved);
  setTimeout(close, 1500);
  win.webContents.send('app:save-before-quit');
}

// The page's next reminder or routine turn (ms), so the released window wakes for it
function armWake() {
  clearTimeout(wakeTimer);
  wakeTimer = null;
  if (!isWindowReleased()) return;
  const now = Date.now();
  const at = Number.isFinite(nextWake)
    ? Math.min(nextWake, now + WAKE_AT_LEAST_MS)
    : now + WAKE_AT_LEAST_MS;
  wakeTimer = setTimeout(wake, Math.max(at - now, 0) + 1000);
}

function wake() {
  wakeTimer = null;
  if (!isWindowReleased() || isQuitting) return;
  recreateMainWindow(true);
}

ipcMain.on('app:next-wake', (event, at) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) return;
  nextWake = Number.isFinite(at) ? at : null;
});
// After sleep the timers may be late: what came due meanwhile is fired now
app.whenReady().then(() => powerMonitor.on('resume', () => isWindowReleased() && wake()));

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
  lastOptions = { darkMode, accent, devTools, hidden };
  released = false;
  pageReady = false;
  clearTimeout(wakeTimer);
  wakeTimer = null;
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
      // No red lines under words
      spellcheck: false,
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
    if (mainWindow !== win) return;
    mainWindow = null;
    pageReady = false;
    cancelRelease();
  });
  win.on('hide', scheduleRelease);
  win.on('show', cancelRelease);
  createdListeners.forEach((listener) => listener(win));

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
  if (!mainWindow) {
    if (!released) return;
    recreateMainWindow(false);
    return;
  }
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
  withMainWindow,
  markPageReady,
  isPageReady,
  isWindowReleased,
  onMainWindowCreated,
  setWindowOptionsProvider,
  markQuitting,
  setCloseToTray,
  isCloseToTrayEnabled,
  supportsCloseToTray,
  registerWindowIpc,
  lockDownNavigation,
};
