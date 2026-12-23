'use strict';
// Saying this app is installed, for the other Recon apps (the suite's installed list, described in
// rt-markdown-reader docs/app-link.md). No server and no link: one small file, written at each start of a packaged copy.
const fs = require('node:fs');
const path = require('node:path');

const ID = 'recon-calculator';         // the id the other apps already look for; it did not change with the name

const folder = (appData) => path.join(appData, 'Recon Towers', 'app-link', 'installed');

/** What starts the app with no arguments. */
function launchPath({ platform = process.platform, env = process.env, execPath = process.execPath } = {}) {
  if (platform === 'win32') return env.PORTABLE_EXECUTABLE_FILE || execPath;
  if (platform === 'darwin') return path.posix.resolve(execPath, '../../..');       // the .app around the program
  return env.APPIMAGE || execPath;
}

/** Never stops the app: a list that can't be written only means the others don't find it. */
function write(app, system) {
  if (!app.isPackaged) return false;
  try {
    const dir = folder(app.getPath('appData'));
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${ID}.json`);
    const entry = { id: ID, name: 'RT Calculator', version: app.getVersion(), launch: launchPath(system), protocol: 1 };
    fs.writeFileSync(`${file}.new`, `${JSON.stringify(entry, null, 2)}\n`);
    fs.renameSync(`${file}.new`, file);
    return true;
  } catch (err) {
    console.error(`rtcalc: could not write the installed list: ${err.message}`);
    return false;
  }
}

module.exports = { write, launchPath, folder };
