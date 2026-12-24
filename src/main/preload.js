'use strict';
const { contextBridge, ipcRenderer } = require('electron');

// All the page can ask the app for: the lists of themes, looks and typefaces, its own two saved files, a settings file the person picks,
// putting text on the clipboard, whether a newer version is out (and asking to restart into it), and opening that
// version's release page (the app builds the address itself; the page only names the version).
// The app tells the page two things: which menu command was chosen, and what the updater says.
contextBridge.exposeInMainWorld('calc', {
  appearance: () => ipcRenderer.invoke('appearance'),
  load: () => ipcRenderer.invoke('load'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  saveHistory: (sums) => ipcRenderer.invoke('save-history', sums),
  saveSession: (session) => ipcRenderer.invoke('save-session', session),
  exportSettings: (settings) => ipcRenderer.invoke('export-settings', settings),
  importSettings: () => ipcRenderer.invoke('import-settings'),
  copy: (text) => ipcRenderer.invoke('copy', text),
  saveTable: (name, text) => ipcRenderer.invoke('save-table', String(name), String(text)),
  scenarios: () => ipcRenderer.invoke('scenarios'),
  saveScenarios: (list) => ipcRenderer.invoke('save-scenarios', list),
  savedRates: () => ipcRenderer.invoke('rates-saved'),
  updateRates: () => ipcRenderer.invoke('rates-update'),
  forgetRates: () => ipcRenderer.invoke('rates-forget'),
  copyPicture: (url) => ipcRenderer.invoke('copy-picture', String(url)),
  savePicture: (url) => ipcRenderer.invoke('save-picture', String(url)),
  checkUpdate: (asked) => ipcRenderer.invoke('update-check', asked === true),
  updateState: () => ipcRenderer.invoke('update-state'),
  installUpdate: () => ipcRenderer.invoke('update-install'),
  onUpdate: (run) => ipcRenderer.on('update', (event, status) => run(status)),
  openDownloadPage: (version) => ipcRenderer.invoke('open-download-page', String(version)),
  whatsNew: (asked) => ipcRenderer.invoke('whats-new', asked === true),
  openChangelog: () => ipcRenderer.invoke('open-changelog'),
  openSupport: () => ipcRenderer.invoke('open-support'),
  onMenu: (run) => ipcRenderer.on('menu', (event, command, value) => run(command, value)),
});

// The fonts a person adds: kept as plain files in the app's own data folder (recon-theme 0.7, fonts-folder.mjs, which checks
// every file again). Nothing here reaches the network.
contextBridge.exposeInMainWorld('reconFonts', {
  list: () => ipcRenderer.invoke('fonts:list'),
  read: (id) => ipcRenderer.invoke('fonts:read', id),
  write: (meta, bytes) => ipcRenderer.invoke('fonts:write', meta, bytes),
  remove: (id) => ipcRenderer.invoke('fonts:remove', id),
});
