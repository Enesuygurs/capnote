/**
 * Preload script of the quick note window: saving the note (the main window keeps it), opening it
 * in the app, and closing the window
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('quickNote', {
  save: (note) => ipcRenderer.invoke('quick-note:save', note),
  expand: (note) => ipcRenderer.invoke('quick-note:expand', note),
  // The folders the note can go into: [{ id, name, color }]
  folders: () => ipcRenderer.invoke('quick-note:folders'),
  close: () => ipcRenderer.send('quick-note:close'),
  // The app's settings changed while the window is open (language, theme, accent, formatting)
  onSettings: (callback) =>
    ipcRenderer.on('quick-note:settings', (event, settings) => callback(settings)),
  platform: process.platform,
});
