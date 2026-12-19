'use strict';
// RT Calculator: the window, and the files it keeps. The rules this file keeps from the first day:
//  - the page is a local file and cannot reach the network (every web request is refused below);
//  - no page script can use Node, and the window cannot open another window or go to another page.
// The one request the app itself can make is the update check (update-check.js): off until the person says yes, and it
// asks GitHub for the list of versions and sends nothing else. It does not go through the session, so this lock stays whole.
// When currency rates arrive (a later version, off until the person turns them on), the one address they come from is
// allowed here, by name, and nowhere else. docs/design-note.md has the reasons.
const { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, screen, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { menuTemplate } = require('./menu');
const settingsFile = require('./settings-file');
const { copyOnce, oldFolder } = require('./legacy-data');
const { store } = require('./store');
const updates = require('./update-check');
const { place, MIN } = require('./window-state');

const SHARED = path.join(__dirname, '..', 'renderer', 'shared', 'theme');
const SMOKE = process.argv.includes('--smoke') || Boolean(process.env.RTCALC_SMOKE);

// A second lock under the refusal below: no name resolves, so nothing Chromium does on its own can find a server.
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');

/** The list of themes the shared theme ships. The picker is drawn from it; no theme id is written in this app. */
function themeList() {
  return JSON.parse(fs.readFileSync(path.join(SHARED, 'themes.json'), 'utf8'));
}

/** Built again whenever the settings are saved, so the ticks match what is on screen. */
function menu(settings) {
  const window = () => BrowserWindow.getAllWindows()[0];
  const version = app.getVersion();
  Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate({
    send: (command, value) => window()?.webContents.send('menu', command, value),
    about: () => dialog.showMessageBox(window(), {
      type: 'info',
      title: 'About RT Calculator',
      message: `RT Calculator ${version}`,
      detail: 'A private calculator. It sends nothing anywhere, except a request for the list of versions if you turn on update checks.\nBy the Recon Towers Dev Department.',
    }),
    themes: themeList(),
    settings,
    version,
    mac: process.platform === 'darwin',
  })));
}

/** Write down where the window is, a moment after it moves and again as it closes. */
function remember(win, files) {
  let timer;
  const save = () => {
    clearTimeout(timer);
    if (win.isDestroyed() || win.isMinimized()) return;
    const bounds = win.getNormalBounds();                     // the size to go back to, also when maximised
    const { id, bounds: monitor } = screen.getDisplayMatching(bounds);
    try {
      files.saveWindow({ bounds, display: { id, bounds: monitor }, maximized: win.isMaximized() });
    } catch (err) {
      console.error(`rtcalc: the window's place could not be saved: ${err.message}`);
    }
  };
  const soon = () => { clearTimeout(timer); timer = setTimeout(save, 500); };
  for (const change of ['resize', 'move', 'maximize', 'unmaximize']) win.on(change, soon);
  win.on('close', save);
}

const SETTINGS_FILTER = [{ name: 'Settings file', extensions: ['json'] }];

/** Save the choices where the person says. Returns what to tell them, or null when they changed their mind. */
async function exportSettings(event, settings) {
  const from = BrowserWindow.fromWebContents(event.sender);
  const { canceled, filePath } = await dialog.showSaveDialog(from, { title: 'Export Settings', defaultPath: 'RT Calculator settings.json', filters: SETTINGS_FILTER });
  if (canceled || !filePath) return null;
  try {
    fs.writeFileSync(filePath, settingsFile.pack(settings));
    return { message: 'Settings exported.' };
  } catch (err) {
    return { message: `The settings could not be saved there: ${err.message}` };
  }
}

/** Read the choices from a file the person picks. The page checks each one and applies it. */
async function importSettings(event) {
  const from = BrowserWindow.fromWebContents(event.sender);
  const { canceled, filePaths } = await dialog.showOpenDialog(from, { title: 'Import Settings', properties: ['openFile'], filters: SETTINGS_FILTER });
  if (canceled || !filePaths?.[0]) return null;
  try {
    const tooBig = fs.statSync(filePaths[0]).size > settingsFile.MAX_BYTES;
    const settings = tooBig ? null : settingsFile.unpack(fs.readFileSync(filePaths[0], 'utf8'));
    return settings ? { settings, message: 'Settings imported.' } : { message: 'That file isn’t RT Calculator settings.' };
  } catch (err) {
    return { message: `That file could not be read: ${err.message}` };
  }
}

function open() {
  // From 1.1.0 the app is called RT Calculator: bring its history and settings over from the Recon Calculator folder, once.
  // The old folder is only read. A file that could not be copied is read from there for this session.
  const old = oldFolder({ appData: app.getPath('appData'), userData: app.getPath('userData'), name: app.getName(), packaged: app.isPackaged, env: process.env });
  const legacy = copyOnce({ from: old, to: app.getPath('userData') });
  const files = store(app.getPath('userData'), { from: old, names: legacy.failed });
  // Only the app's own files load. Anything else (http, https, ws, a remote font) is cancelled.
  session.defaultSession.webRequest.onBeforeRequest((details, done) => {
    done({ cancel: !/^(file|devtools|chrome-extension):/i.test(details.url) });
  });
  // The spell checker would download dictionaries. Nothing asks for the camera, the place or anything else.
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setPermissionRequestHandler((contents, permission, done) => done(false));
  menu(files.settings());
  ipcMain.handle('themes', () => themeList());
  ipcMain.handle('load', () => ({ settings: files.settings(), history: files.history(), version: app.getVersion() }));
  ipcMain.handle('save-settings', (event, settings) => { menu(settings); return files.saveSettings(settings); });
  ipcMain.handle('save-history', (event, sums) => files.saveHistory(sums));
  ipcMain.handle('export-settings', exportSettings);
  ipcMain.handle('import-settings', importSettings);
  ipcMain.handle('copy', (event, text) => clipboard.writeText(String(text)));
  // The update check: only when the setting is on, or when the person asked for it right now. One at a time.
  let checking = null;
  ipcMain.handle('update-check', (event, asked) => {
    if (asked !== true && files.settings().updateCheck !== true) return { state: 'off' };
    // Where it asks is fixed. A test may point it at a server on this computer, in a copy that is not packaged.
    checking ||= updates.check({ current: app.getVersion(), ...updates.where({ packaged: app.isPackaged, env: process.env }) }).finally(() => { checking = null; });
    return checking;
  });
  ipcMain.handle('open-download-page', (event, version) => {
    const page = updates.pageFor(version);
    return page ? shell.openExternal(page).then(() => true, () => false) : false;
  });

  const { maximized, ...bounds } = place(files.window(), screen.getAllDisplays(), screen.getPrimaryDisplay());
  const win = new BrowserWindow({
    ...bounds,
    minWidth: MIN.width,
    minHeight: MIN.height,
    title: 'RT Calculator',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  // Asked a second time: on Windows, a window made on a monitor with another scale can come out the wrong size.
  if (bounds.x !== undefined) win.setBounds(bounds);
  if (maximized) win.maximize();
  if (!SMOKE) remember(win, files);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  if (SMOKE) {
    win.webContents.once('did-finish-load', async () => {
      // The page says it started, and can do a sum, before the app reports that it started.
      const ok = await win.webContents.executeJavaScript(`new Promise((done) => {
        const check = () => document.documentElement.dataset.ready === '1'
          ? done(Calc.format(Calc.evaluate('0.1 + 0.2').value).text === '0.3') : setTimeout(check, 50);
        check();
        setTimeout(() => done(false), 20000);
      })`);
      console.log(ok ? 'rtcalc: window loaded' : 'rtcalc: window loaded but the page did not start');
      app.exit(ok ? 0 : 1);
    });
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.whenReady().then(open);
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on('window-all-closed', () => app.quit());
}
