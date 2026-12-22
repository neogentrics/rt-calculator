'use strict';
const { contextBridge, ipcRenderer } = require('electron');

// All the page can ask the app for: the list of themes, its own two saved files, a settings file the person picks,
// putting text on the clipboard, whether a newer version is out (and asking to restart into it), and opening that
// version's release page (the app builds the address itself; the page only names the version).
// The app tells the page two things: which menu command was chosen, and what the updater says.
contextBridge.exposeInMainWorld('calc', {
  themes: () => ipcRenderer.invoke('themes'),
  load: () => ipcRenderer.invoke('load'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  saveHistory: (sums) => ipcRenderer.invoke('save-history', sums),
  exportSettings: (settings) => ipcRenderer.invoke('export-settings', settings),
  importSettings: () => ipcRenderer.invoke('import-settings'),
  copy: (text) => ipcRenderer.invoke('copy', text),
  checkUpdate: (asked) => ipcRenderer.invoke('update-check', asked === true),
  updateState: () => ipcRenderer.invoke('update-state'),
  installUpdate: () => ipcRenderer.invoke('update-install'),
  onUpdate: (run) => ipcRenderer.on('update', (event, status) => run(status)),
  openDownloadPage: (version) => ipcRenderer.invoke('open-download-page', String(version)),
  onMenu: (run) => ipcRenderer.on('menu', (event, command, value) => run(command, value)),
});
