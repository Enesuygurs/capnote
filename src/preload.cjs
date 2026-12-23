/**
 * Preload script: the only bridge between the page and the main process
 */

const { contextBridge, ipcRenderer, webUtils } = require('electron');

// Everything the page may call, exposed as window.electronAPI
contextBridge.exposeInMainWorld('electronAPI', {
  // Tray menu actions. Callbacks get no arguments: the IPC event (and its sender) stays in the preload
  onNewNote: (callback) => ipcRenderer.on('new-note', () => callback()),
  onOpenNotifications: (callback) => ipcRenderer.on('open-notifications', () => callback()),
  onOpenSettings: (callback) => ipcRenderer.on('open-settings', () => callback()),
  // A note chosen under "Recent notes" in the tray menu
  onOpenNoteFromTray: (callback) => ipcRenderer.on('tray:open-note', (event, id) => callback(id)),
  // The tray menu's theme and recent notes ({ dark, recent: [{ id, title }] })
  trayState: (state) => ipcRenderer.send('tray:state', state),
  // Expose platform string for renderer UI decisions (darwin, win32, linux)
  platform: process.platform,

  // Custom titlebar buttons
  minimize: () => ipcRenderer.send('minimize-window'),
  maximize: () => ipcRenderer.send('maximize-window'),
  close: () => ipcRenderer.send('close-window'),

  // App data persisted by the main process (one JSON file per collection)
  storage: {
    load: () => ipcRenderer.invoke('storage:load'),
    save: (key, value) => ipcRenderer.invoke('storage:save', key, value),
  },
  // The app is about to quit: the open note is saved, then the main process is told
  onSaveBeforeQuit: (callback) =>
    ipcRenderer.on('app:save-before-quit', async () => {
      try {
        await callback();
      } finally {
        ipcRenderer.send('app:saved-before-quit');
      }
    }),
  // Moving the window from places a CSS drag area cannot cover (the window follows the cursor)
  windowDrag: {
    start: () => ipcRenderer.send('window:drag-start'),
    end: () => ipcRenderer.send('window:drag-end'),
  },
  // Away from the computer: seconds with no input anywhere, and the screen locking or sleep
  system: {
    idleSeconds: () => ipcRenderer.invoke('system:idle-seconds'),
    onAway: (callback) => ipcRenderer.on('system:away', () => callback()),
  },
  // The automatic daily backups
  backups: {
    list: () => ipcRenderer.invoke('backups:list'),
    restore: (id) => ipcRenderer.invoke('backups:restore', id),
  },
  // Files in the uploads folder: read/write for backups, cleanup of files no note uses
  uploads: {
    read: (names) => ipcRenderer.invoke('uploads:read', names),
    write: (files) => ipcRenderer.invoke('uploads:write', files),
    cleanup: (keepNames) => ipcRenderer.invoke('uploads:cleanup', keepNames),
  },
  // Copy a file the user dropped or picked (a DOM File) into the app uploads folder
  saveDroppedFile: (file) => ipcRenderer.invoke('save-dropped-file', webUtils.getPathForFile(file)),
  // Files attached to a note: pick or drop them (copied in while they fit in `room` bytes),
  // open one, save a copy
  // The images of locked notes: encrypt them, show them while the note is open, decrypt them back
  // A key from a password (scrypt, in the main process) for the page's AES-GCM
  crypto: {
    scryptKey: (password, salt, params) =>
      ipcRenderer.invoke('crypto:scrypt-key', password, salt, params),
  },
  lockedImages: {
    seal: (names, password) => ipcRenderer.invoke('locked-images:seal', { names, password }),
    unseal: (names, password) => ipcRenderer.invoke('locked-images:unseal', { names, password }),
    open: (names, password) => ipcRenderer.invoke('locked-images:open', { names, password }),
    close: (names) => ipcRenderer.invoke('locked-images:close', names),
    copy: (names) => ipcRenderer.invoke('locked-images:copy', names),
    forget: () => ipcRenderer.invoke('locked-images:forget'),
  },
  noteFiles: {
    pick: (options) => ipcRenderer.invoke('note-files:pick', options),
    add: (files, room) =>
      ipcRenderer.invoke('note-files:add', {
        paths: [...files].map((file) => webUtils.getPathForFile(file)).filter(Boolean),
        room,
      }),
    open: (name, title) => ipcRenderer.invoke('note-files:open', name, title),
    saveAs: (payload) => ipcRenderer.invoke('note-files:save-as', payload),
  },
  // Export a note body to PDF (main process shows the save dialog)
  exportPdf: (payload) => ipcRenderer.invoke('export-pdf', payload),
  exportHtml: (payload) => ipcRenderer.invoke('export-html', payload),
  // Save a text file (note text or JSON, the full backup) where the user picks
  saveFile: (payload) => ipcRenderer.invoke('save-file', payload),
  // A part of the window as a PNG (base64), and a PNG saved where the user picks
  captureArea: (rect) => ipcRenderer.invoke('capture-area', rect),
  // The picture at a point of the window to the clipboard; a picture as a file where the user picks
  copyPicture: (point) => ipcRenderer.invoke('copy-picture', point),
  savePicture: (payload) => ipcRenderer.invoke('save-picture', payload),
  savePng: (payload) => ipcRenderer.invoke('save-png', payload),
  // Export: choose where and as what (backup or Markdown), then write it; import: backups and
  // Markdown files the user picks
  chooseExport: (payload) => ipcRenderer.invoke('data:choose-export', payload),
  writeBackup: (content) => ipcRenderer.invoke('data:write-backup', content),
  exportMarkdown: (payload) => ipcRenderer.invoke('markdown:export', payload),
  importData: (payload) => ipcRenderer.invoke('data:import', payload),
  // Native OS notifications via main process
  showNativeNotification: (opts) => ipcRenderer.invoke('show-native-notification', opts),
  // When the next reminder or routine turn is due, so the window closed in the tray wakes for it
  setNextWake: (at) => ipcRenderer.send('app:next-wake', at),
  // Listen for native notification clicks forwarded from main
  onNativeNotificationClick: (callback) =>
    ipcRenderer.on('native-notif-click', (event, notificationId) => callback(notificationId)),
  // Autostart (start at login)
  getStartAtLogin: () => ipcRenderer.invoke('get-start-at-login'),
  setStartAtLogin: (enabled) => ipcRenderer.invoke('set-start-at-login', enabled),
  // App version and updates (GitHub Releases, installed Windows and Linux builds)
  appInfo: () => ipcRenderer.invoke('app:info'),
  relaunch: () => ipcRenderer.invoke('app:relaunch'),
  updates: {
    state: () => ipcRenderer.invoke('updates:state'),
    check: () => ipcRenderer.invoke('updates:check'),
    install: () => ipcRenderer.invoke('updates:install'),
    onStatus: (callback) => ipcRenderer.on('updates:status', (event, state) => callback(state)),
  },
  // Keep main-process UI (tray menu) in the app language
  setLanguage: (lang) => ipcRenderer.send('set-language', lang),
  // Close-to-tray preference
  getCloseToTray: () => ipcRenderer.invoke('get-close-to-tray'),
  setCloseToTray: (enabled) => ipcRenderer.invoke('set-close-to-tray', enabled),
  // Text files edited as file notes ("Edit with Capnote"): the files to open, reading and writing
  // them, showing one in its folder, and the right-click menu entry
  files: {
    takePending: () => ipcRenderer.invoke('files:take-pending'),
    onOpen: (callback) => ipcRenderer.on('file:open', (event, file) => callback(file)),
    read: (filePath) => ipcRenderer.invoke('files:read', filePath),
    write: (payload) => ipcRenderer.invoke('files:write', payload),
    reveal: (filePath) => ipcRenderer.invoke('files:reveal', filePath),
    trash: (filePath) => ipcRenderer.invoke('files:trash', filePath),
    // Files dragged in from the desktop open as file notes, as "Edit with Capnote" does
    openDropped: (files) =>
      ipcRenderer.invoke(
        'files:open-dropped',
        Array.from(files, (file) => webUtils.getPathForFile(file))
      ),
    setContextMenu: (enabled) => ipcRenderer.invoke('files:context-menu', enabled),
    // An ordinary note saved as a .md or .txt file it then is the note of
    saveAsNew: (payload) => ipcRenderer.invoke('files:save-as-new', payload),
  },
  // Ctrl+Alt+N from anywhere opens the quick note window; its note comes here to be added, or to
  // be opened in the editor
  onQuickNote: (callback) => ipcRenderer.on('quick-note:add', (event, note) => callback(note)),
  onQuickNoteOpen: (callback) => ipcRenderer.on('quick-note:open', (event, note) => callback(note)),
  setQuickNoteShortcut: (enabled) => ipcRenderer.invoke('quick-note-shortcut:set', enabled),
  getQuickNoteShortcut: () => ipcRenderer.invoke('quick-note-shortcut:get'),
  // The rail's quick note button opens the quick note window
  openQuickNote: () => ipcRenderer.invoke('quick-note:open-window'),
});
