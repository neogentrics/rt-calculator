'use strict';
// RT Calculator: the window, and the files it keeps. The rules this file keeps from the first day:
//  - the page is a local file and cannot reach the network (every web request is refused below);
//  - no page script can use Node, and the window cannot open another window or go to another page.
// The only requests the app itself makes are the updater's (updates.js, the shared updater): off until the person says
// yes (or asks by name), and they go to GitHub's own hosts and nowhere else. Both locks below let exactly those through
// (updates.allowRequest and updates.RESOLVER_RULES) and still refuse everything a page asks for.
// When currency rates arrive (a later version, off until the person turns them on), the one address they come from is
// allowed here, by name, and nowhere else. docs/design-note.md has the reasons.
const { app, BrowserWindow, clipboard, ClipboardItem, dialog, ipcMain, Menu, screen, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { menuTemplate } = require('./menu');
const settingsFile = require('./settings-file');
const whatsNew = require('./whats-new');
const { copyOnce, oldFolder } = require('./legacy-data');
const { store } = require('./store');
const { keeper } = require('./session-keeper');
const installed = require('./installed');
const updates = require('./updates');
const { rates, ADDRESS: RATES_ADDRESS } = require('./rates');
const { refusePortable } = require('./core/system-check/system-check');
const { place, MIN } = require('./window-state');

const SHARED = path.join(__dirname, '..', 'renderer', 'shared', 'theme');
const SMOKE = process.argv.includes('--smoke') || Boolean(process.env.RTCALC_SMOKE);

// A second lock under the refusal below: no name resolves, so nothing Chromium does on its own can find a server. The
// exceptions are GitHub's hosts for the updater (updates.HOSTS), which no page can use: the page's own requests are
// refused below whatever they name.
app.commandLine.appendSwitch('host-resolver-rules', updates.RESOLVER_RULES);

let updater = null;                    // the shared updater, made when the app opens
let heard = { state: 'idle' };         // the last thing it said, for a page that asks and for the Help menu

/** The list of themes the shared theme ships. The picker is drawn from it; no theme id is written in this app. */
function themeList() {
  return JSON.parse(fs.readFileSync(path.join(SHARED, 'themes.json'), 'utf8'));
}

/** The three lists the shared picker is drawn from: the themes, the looks and the typefaces (recon-theme 0.7). */
function appearance() {
  const read = (name) => JSON.parse(fs.readFileSync(path.join(SHARED, name), 'utf8'));
  return { themes: themeList(), looks: read('looks.json'), fonts: read('fonts.json') };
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
      detail: 'A private calculator. Nothing you type is sent anywhere. It goes online only if you turn something on: update checks ask GitHub for new versions, and currency rates ask the European Central Bank for its daily list.\nBy the Recon Towers Dev Department.',
    }),
    themes: themeList(),
    looks: appearance().looks,
    settings,
    version,
    restart: heard.state === 'ready' ? heard.version : null,
    onRestart: () => updater?.installNow(),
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

/** Save a money schedule as CSV where the person says. */
async function saveTable(event, name, text) {
  const from = BrowserWindow.fromWebContents(event.sender);
  const known = ['savings', 'brackets'].includes(name) ? name : 'loan-schedule';
  const { canceled, filePath } = await dialog.showSaveDialog(from, { title: 'Save the table', defaultPath: `${known}.csv`, filters: [{ name: 'CSV (spreadsheet)', extensions: ['csv'] }] });
  if (canceled || !filePath) return null;
  try {
    fs.writeFileSync(filePath, String(text));
    return { message: 'The table is saved.' };
  } catch (err) {
    return { message: `The table could not be saved there: ${err.message}` };
  }
}

/** The graph's picture as the page drew it; anything that is not a PNG is refused. */
function pictureBytes(url) {
  const found = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(url));
  if (!found || found[1].length > 20e6) throw new Error('That is not a picture.');
  return Buffer.from(found[1], 'base64');
}

/** Save a graph as a PNG where the person says. */
async function savePicture(event, url) {
  const bytes = pictureBytes(url);
  const from = BrowserWindow.fromWebContents(event.sender);
  const { canceled, filePath } = await dialog.showSaveDialog(from, { title: 'Save the graph', defaultPath: 'graph.png', filters: [{ name: 'PNG picture', extensions: ['png'] }] });
  if (canceled || !filePath) return null;
  try {
    fs.writeFileSync(filePath, bytes);
    return { message: 'The picture is saved.' };
  } catch (err) {
    return { message: `The picture could not be saved there: ${err.message}` };
  }
}

function open() {
  // From 1.1.0 the app is called RT Calculator: bring its history and settings over from the Recon Calculator folder, once.
  // The old folder is only read. A file that could not be copied is read from there for this session.
  const old = oldFolder({ appData: app.getPath('appData'), userData: app.getPath('userData'), name: app.getName(), packaged: app.isPackaged, env: process.env });
  const legacy = copyOnce({ from: old, to: app.getPath('userData') });
  const files = store(app.getPath('userData'), { from: old, names: legacy.failed });
  // Asked before anything is written: is this the first time the calculator has run for this person?
  const notes = whatsNew.create({ folder: app.getPath('userData'), root: path.join(__dirname, '..', '..'), version: app.getVersion() });
  // Only the app's own files load for a page. Anything else (http, https, ws, a remote font) is cancelled; the one thing
  // let through is the updater's own request to GitHub, which no page made (updates.allowRequest).
  session.defaultSession.webRequest.onBeforeRequest((details, done) => {
    done({ cancel: !updates.allowRequest(details) });
  });
  // The spell checker would download dictionaries. Nothing asks for the camera, the place or anything else.
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setPermissionRequestHandler((contents, permission, done) => done(false));
  menu(files.settings());
  ipcMain.handle('appearance', () => appearance());
  // The fonts a person adds live in one folder inside this app's own data folder. The folder side checks every file again.
  let fontFolder = null;
  const fonts = () => (fontFolder ||= import(pathToFileURL(path.join(SHARED, 'fonts-folder.mjs')).href)
    .then(({ createFolderStorage }) => createFolderStorage(path.join(app.getPath('userData'), 'fonts'))));
  ipcMain.handle('fonts:list', async () => (await fonts()).list());
  ipcMain.handle('fonts:read', async (event, id) => (await fonts()).read(id));
  ipcMain.handle('fonts:write', async (event, meta, bytes) => (await fonts()).write(meta, new Uint8Array(bytes)));
  ipcMain.handle('fonts:remove', async (event, id) => (await fonts()).remove(id));
  const typed = keeper(files, (message) => dialog.showMessageBoxSync(BrowserWindow.getAllWindows()[0], {
    type: 'warning', title: 'RT Calculator', message: 'Your sum and memory can’t be saved, so the calculator is staying open.',
    detail: `${message}\n\nTo close without them, clear both first (C and MC).`, buttons: ['Back to the calculator'],
  }));
  ipcMain.handle('load', () => ({ settings: files.settings(), history: files.history(), session: files.session(), version: app.getVersion() }));
  ipcMain.handle('save-session', (event, value) => typed.save(value));
  ipcMain.handle('save-settings', (event, settings) => { menu(settings); return files.saveSettings(settings); });
  ipcMain.handle('save-history', (event, sums) => files.saveHistory(sums));
  ipcMain.handle('export-settings', exportSettings);
  ipcMain.handle('import-settings', importSettings);
  ipcMain.handle('copy', (event, text) => clipboard.writeText(String(text)));
  ipcMain.handle('save-table', saveTable);
  ipcMain.handle('scenarios', () => files.scenarios());
  ipcMain.handle('save-scenarios', (event, list) => files.saveScenarios(list));
  // Currency rates: only while the person has them on. A test may stand in for the bank, in a copy that is not packaged.
  const money = rates({ folder: app.getPath('userData'), allowed: () => files.settings().currencyRates === true, address: (!app.isPackaged && process.env.RTCALC_RATES_URL) || RATES_ADDRESS });
  ipcMain.handle('rates-saved', () => money.saved());
  ipcMain.handle('rates-update', () => money.update());
  ipcMain.handle('rates-forget', () => money.forget());
  ipcMain.handle('save-picture', savePicture);
  ipcMain.handle('copy-picture', (event, url) => clipboard.write([new ClipboardItem({ 'image/png': new Blob([pictureBytes(url)], { type: 'image/png' }) })]));
  ipcMain.handle('whats-new', (event, asked) => notes.since(asked === true));
  ipcMain.handle('open-changelog', () => shell.openExternal(whatsNew.PAGE).then(() => true, () => false));
  // The updater. It checks only when the setting is on (the shared updater's own scheduled checks are held back in
  // updates.js until then), or when the person asked for it right now.
  updater = updates.createUpdater({
    app,
    allowed: () => files.settings().updateCheck === true,
    onStatus: (status) => {
      heard = status;
      menu(files.settings());                                  // Help gets "Restart to Update" once one is ready
      for (const win of BrowserWindow.getAllWindows()) win.webContents.send('update', status);
    },
  });
  updater.start();
  ipcMain.handle('update-check', (event, asked) => updater.check({ silent: asked !== true }));
  ipcMain.handle('update-state', () => heard);
  // Restart to update quits the ordinary way first, then installs (the shared updater does that, in will-quit).
  ipcMain.handle('update-install', () => updater.installNow());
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
  win.on('close', (event) => { if (!typed.mayClose()) event.preventDefault(); });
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

// A portable file on an unsupported Windows says why and closes; an installed copy is never stopped at start.
if (refusePortable({ app, dialog, name: 'RT Calculator' })) {
  // closing
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.whenReady().then(open);
  app.whenReady().then(() => installed.write(app));
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on('window-all-closed', () => app.quit());
}
