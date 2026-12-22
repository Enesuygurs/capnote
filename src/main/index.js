/**
 * Capnote main process: app lifecycle and registration of the main-process features
 */

import fs from 'fs';
import path from 'path';
import { app, BrowserWindow, globalShortcut, ipcMain } from 'electron';
import { JsonStore } from './storage.js';
import { registerUploadScheme, handleUploadProtocol, registerUploadIpc } from './uploads.js';
import {
  prefersDarkTheme,
  createMainWindow,
  getMainWindow,
  showMainWindow,
  markQuitting,
  setCloseToTray,
  isCloseToTrayEnabled,
  supportsCloseToTray,
  registerWindowIpc,
  isWindowReleased,
  setWindowOptionsProvider,
} from './window.js';
import { createTray, registerTrayIpc } from './tray.js';
import { registerNotificationIpc } from './notifications.js';
import { registerAutostartIpc, startedAtLogin, refreshLoginItem } from './autostart.js';
import { registerExportIpc } from './export-pdf.js';
import { startUpdater, registerUpdateIpc, isInstallingUpdate } from './updater.js';
import { setQuickNoteShortcut, registerQuickNoteIpc, refreshQuickNote } from './quick-note.js';
import { registerDataTransferIpc } from './data-transfer.js';
import { registerNoteFilesIpc } from './note-files.js';
import { registerLockedImagesIpc } from './locked-images.js';
import { registerKdfIpc } from './kdf.js';
import { registerIdleIpc } from './idle.js';
import { registerWindowDragIpc } from './window-drag.js';
import { filesFromArgv, openFiles, registerFileIpc, setContextMenu } from './files.js';

// Development mode is 'npm run dev' from a source checkout: hot reload and DevTools
const isDev = !app.isPackaged && process.argv.includes('--dev');

// On Windows, notifications belong to the AppUserModelID. The installer registers the build appId
// on its shortcuts, so the installed app must use the same id; a source checkout has no shortcut.
const APP_ID = 'com.valkyr.capnote'; // keep in sync with build.appId in package.json
app.setAppUserModelId(app.isPackaged ? APP_ID : 'Capnote');
app.name = 'Capnote';

// Only one Capnote runs at a time; starting it again brings the existing window forward
const isPrimaryInstance = app.requestSingleInstanceLock();
if (!isPrimaryInstance) {
  // Started from a terminal (npm run dev), say why the window does not open
  console.log(
    'Capnote is already running (maybe in the tray) and uses the same data; this copy closes ' +
      'and brings that one forward. Quit it from the tray icon to start this one.'
  );
  app.quit();
}
// Starting it again with a file ("Edit with Capnote") opens the file in the running one
app.on('second-instance', (event, argv, workingDirectory) => {
  showMainWindow();
  openFiles(filesFromArgv(argv, workingDirectory));
});

registerUploadScheme();

// Notes, folders, reminders, notifications, todos and settings live in JSON files under userData
let dataStore = null;
function getDataStore() {
  if (!dataStore) dataStore = new JsonStore(app.getPath('userData'));
  return dataStore;
}

// The close-to-tray preference lives in the renderer's settings; versions before the file storage
// kept it in electron-store's config.json, which is read once as a fallback.
function readCloseToTrayPreference() {
  const settings = getDataStore().read('settings');
  if (settings && typeof settings.closeToTray === 'boolean') return settings.closeToTray;
  try {
    const legacy = JSON.parse(
      fs.readFileSync(path.join(app.getPath('userData'), 'config.json'), 'utf8')
    );
    if (legacy && legacy.settings && typeof legacy.settings.closeToTray === 'boolean') {
      return legacy.settings.closeToTray;
    }
  } catch {}
  return true;
}

// The quick note shortcut is on unless it was turned off in the settings
function readQuickNotePreference() {
  const settings = getDataStore().read('settings');
  return !(settings && settings.quickNoteShortcut === false);
}

function readDarkModePreference() {
  return prefersDarkTheme(getDataStore().read('settings'));
}

// The chosen accent color, for the window's first paint
function readAccentPreference() {
  const settings = getDataStore().read('settings');
  return (settings && settings.accentColor) || '';
}

// Drawing with the graphics card is on unless turned off in the settings; off, Capnote uses a little
// less memory (about 20-30 MB). It can only change before the app is ready, so a change in the
// settings applies after a restart.
function readHardwareAccelerationPreference() {
  const settings = getDataStore().read('settings');
  return !(settings && settings.hardwareAcceleration === false);
}
if (!readHardwareAccelerationPreference()) app.disableHardwareAcceleration();

function registerStorageIpc() {
  // Start Capnote again, for settings that apply only at startup
  ipcMain.handle('app:relaunch', () => {
    markQuitting();
    app.relaunch();
    app.quit();
  });

  ipcMain.handle('storage:load', () => {
    const storage = getDataStore();
    const initialized = storage.isInitialized();
    // A new install opens on a welcome note in the system's language (not in the app tests)
    const welcome = !initialized && !process.env.CAPNOTE_NO_WELCOME;
    return { initialized, welcome, data: storage.readAll() };
  });

  ipcMain.handle('storage:save', (event, key, value) => {
    if (value === undefined) throw new Error('Refusing to store undefined');
    getDataStore().write(key, value);
    // An open quick note window follows the settings (language, theme…)
    if (key === 'settings') refreshQuickNote();
    return true;
  });

  // The automatic daily backups: list them, and put one back
  ipcMain.handle('backups:list', () => getDataStore().listBackups());
  ipcMain.handle('backups:restore', (event, id) => {
    getDataStore().restoreBackup(String(id));
    return true;
  });
}

function registerCloseToTrayIpc() {
  ipcMain.handle('get-close-to-tray', () => {
    setCloseToTray(readCloseToTrayPreference());
    setWindowOptionsProvider(() => ({
      darkMode: readDarkModePreference(),
      accent: readAccentPreference(),
    }));
    return { enabled: isCloseToTrayEnabled() };
  });

  ipcMain.handle('set-close-to-tray', (event, enabled) => {
    if (!supportsCloseToTray)
      return { ok: false, error: 'Close to tray is only supported on Windows' };
    // Persisted by the renderer together with the other settings
    setCloseToTray(enabled);
    return { ok: true };
  });
}

registerWindowIpc();
registerTrayIpc();
registerStorageIpc();
registerCloseToTrayIpc();
registerUploadIpc({ keepAlso: () => getDataStore().backupAttachments() });
registerNotificationIpc();
registerAutostartIpc();
registerExportIpc();
registerUpdateIpc();
registerQuickNoteIpc({
  settings: () => getDataStore().read('settings'),
  folders: () => getDataStore().read('folders'),
});
registerDataTransferIpc();
registerNoteFilesIpc();
registerLockedImagesIpc();
registerKdfIpc();
registerIdleIpc();
registerWindowDragIpc();
registerFileIpc({
  settings: () => getDataStore().read('settings'),
  notes: () => getDataStore().read('notes'),
});

// Capnote keeps nothing in the browser's database: what is there was left by an earlier version
// (the voice typing model, about 240 MB), so it goes before any window opens
function removeUnusedBrowserDatabase() {
  try {
    fs.rmSync(path.join(app.getPath('userData'), 'IndexedDB'), { recursive: true, force: true });
  } catch {
    // Kept for the next start when a file is in use
  }
}

app.whenReady().then(() => {
  if (!isPrimaryInstance) return;
  removeUnusedBrowserDatabase();
  handleUploadProtocol();
  setCloseToTray(readCloseToTrayPreference());
  setWindowOptionsProvider(() => ({
    darkMode: readDarkModePreference(),
    accent: readAccentPreference(),
  }));
  // Started with Windows: only the tray icon, the window opens from there
  createMainWindow({
    darkMode: readDarkModePreference(),
    accent: readAccentPreference(),
    devTools: isDev,
    hidden: startedAtLogin(),
  });
  createTray({ settings: () => getDataStore().read('settings') });
  refreshLoginItem();
  setQuickNoteShortcut(readQuickNotePreference());
  // A file Capnote was started on, and the right-click menu entry (installed app, Windows)
  openFiles(filesFromArgv(process.argv));
  const settings = getDataStore().read('settings') || {};
  if (settings.fileContextMenu !== false) setContextMenu(true, settings.language);
  startUpdater((state) => getMainWindow()?.webContents.send('updates:status', state));

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow({ darkMode: readDarkModePreference(), accent: readAccentPreference() });
    } else if (getMainWindow()) {
      getMainWindow().show();
    }
  });
});

// Quit when all windows are closed, except on macOS
app.on('window-all-closed', () => {
  // The window closed in the tray to free memory: the app keeps running there
  if (isWindowReleased()) return;
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Before the app quits, the page saves the note open in the editor (it saves itself 2 seconds after
// the last keystroke; this keeps those last seconds too). It has 1.5 seconds to answer.
let savedBeforeQuit = false;
app.on('before-quit', (event) => {
  markQuitting();
  const win = getMainWindow();
  if (savedBeforeQuit || isInstallingUpdate() || !win || win.isDestroyed()) return;
  event.preventDefault();
  savedBeforeQuit = true;
  let quitting = false;
  const quit = () => {
    if (quitting) return;
    quitting = true;
    app.quit();
  };
  ipcMain.once('app:saved-before-quit', quit);
  setTimeout(quit, 1500);
  win.webContents.send('app:save-before-quit');
});

app.on('will-quit', () => globalShortcut.unregisterAll());

// Hot reload comes last: awaiting the import lets the app become ready, and the setup above
// (such as registering the upload scheme) has to happen before that
if (isDev) {
  try {
    const reloader = await import('electron-reloader');
    reloader.default(import.meta, { watchRenderer: true });
  } catch (err) {
    console.warn('Hot reload is unavailable:', err.message);
  }
}
