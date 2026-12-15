// Updates from GitHub Releases for the installed app. macOS only installs signed updates and a
// source checkout has nothing to update, so updates run on the packaged Windows and Linux builds.

import { app, ipcMain, net } from 'electron';

// electron-updater checks through Node's own TLS, which leaves about 35 MB in the main process for
// good. The check is a small request through Chromium's network service instead, and the updater
// is loaded only when there is a newer version to download.
let autoUpdater = null;
const RELEASE = 'https://github.com/Enesuygurs/capnote/releases/latest/download/';
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

const updatesSupported = () => app.isPackaged && process.platform !== 'darwin';

// status: unsupported | idle | checking | none | downloading | ready | error
let state = { status: 'idle' };
let installing = false;
let notifyRenderer = () => {};

function setState(next) {
  state = next;
  notifyRenderer(state);
}

// 1.10.0 > 1.9.2; a pre-release part (1.2.0-beta) is ignored
function isNewer(latest, current) {
  const parts = (v) =>
    String(v)
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const a = parts(latest);
  const b = parts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
}

// The newest release's version from its update file, or null when there is none yet
async function latestVersion() {
  const file = process.platform === 'linux' ? 'latest-linux.yml' : 'latest.yml';
  const res = await net.fetch(RELEASE + file, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const match = /^version:\s*['"]?([^'"\s]+)/m.exec(await res.text());
  return match ? match[1] : null;
}

async function checkForUpdates() {
  if (state.status === 'downloading' || state.status === 'ready') return;
  // The updater is loaded: it checks and downloads itself
  if (autoUpdater) {
    autoUpdater.checkForUpdates().catch(() => {});
    return;
  }
  setState({ status: 'checking' });
  try {
    const latest = await latestVersion();
    if (!latest || !isNewer(latest, app.getVersion())) {
      setState({ status: 'none' });
      return;
    }
    await loadUpdater();
    // Failures from here on arrive through the 'error' event
    autoUpdater.checkForUpdates().catch(() => {});
  } catch (err) {
    console.warn('Update check failed:', String((err && err.message) || err));
    setState({ status: 'error' });
  }
}

// sendToRenderer(state) is called on every status change
function startUpdater(sendToRenderer) {
  notifyRenderer = sendToRenderer;
  if (!updatesSupported()) {
    state = { status: 'unsupported' };
    return;
  }
  checkForUpdates();
  setInterval(checkForUpdates, CHECK_INTERVAL_MS);
}

async function loadUpdater() {
  ({ autoUpdater } = (await import('electron-updater')).default);
  // Real failures are logged below; the default logger also prints expected ones as errors
  autoUpdater.logger = null;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => setState({ status: 'checking' }));
  autoUpdater.on('update-not-available', () => setState({ status: 'none' }));
  autoUpdater.on('update-available', (info) =>
    setState({ status: 'downloading', version: info.version })
  );
  autoUpdater.on('update-downloaded', (info) =>
    setState({ status: 'ready', version: info.version })
  );
  autoUpdater.on('error', (err) => {
    const message = String((err && err.message) || err);
    // No release published yet means there is nothing newer, not a failure
    if (/\b404\b|No published versions|Unable to find latest version/i.test(message)) {
      setState({ status: 'none' });
      return;
    }
    console.warn('Update check failed:', message);
    setState({ status: 'error' });
  });
}

function registerUpdateIpc() {
  ipcMain.handle('app:info', () => ({ version: app.getVersion() }));
  ipcMain.handle('updates:state', () => state);
  ipcMain.handle('updates:check', () => {
    if (updatesSupported()) checkForUpdates();
    return state;
  });
  // Quitting runs the installer; the app starts again afterwards
  ipcMain.handle('updates:install', () => {
    if (state.status === 'ready' && autoUpdater) {
      installing = true;
      autoUpdater.quitAndInstall();
    }
  });
}

// The app is closing to install an update (the page saved its note before asking for it)
const isInstallingUpdate = () => installing;

export { startUpdater, registerUpdateIpc, isInstallingUpdate };
