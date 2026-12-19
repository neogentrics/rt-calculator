'use strict';
// One time, on the first start after the rename (1.1.0): RT Calculator was called Recon Calculator, and Electron keeps a
// program's files in a folder named after it, so the new name has a new, empty folder. This copies the three files the
// old one kept (settings, history and where the window was) into the new folder, once, from the old folder beside it.
//
// Small and safe on purpose: it works on this computer only (no network), copies only those three names, only ordinary
// files up to a size limit, never over a file that is already there, and never changes, moves or removes anything in the
// old folder, so a Recon Calculator that is still installed keeps working. A file that can't be copied is reported, and
// store.js then reads the old one for that session (read only); the copy is tried again at the next start.
const fs = require('node:fs');
const path = require('node:path');

const OLD_NAME = 'Recon Calculator';
const FILES = ['settings.json', 'history.json', 'window.json'];
const MARKER = 'copied-from-recon-calculator.txt';     // says it was done (or was not needed), so it is never tried again
const MAX_BYTES = 2 * 1024 * 1024;

/** Where the old folder is, or null. Next to the new folder, but only when the new one is at its usual place (a test or
 *  someone running with --user-data-dir has chosen where its files go, and the old ones are not theirs to take). */
function oldFolder({ appData, userData, name, packaged, env }) {
  if (!packaged && env.RTCALC_OLD_DATA) return env.RTCALC_OLD_DATA;       // the tests' own folder
  return path.resolve(userData) === path.resolve(appData, name) ? path.join(appData, OLD_NAME) : null;
}

/** An ordinary file of a size that can be ours. */
function usable(file, fsx) {
  try {
    const info = fsx.lstatSync(file);
    return info.isFile() && info.size <= MAX_BYTES;
  } catch {
    return false;
  }
}

/**
 * Copy what can be copied. Returns { copied, failed }: the names copied, and the names that exist in the old folder but could
 * not be copied (read these from the old folder for this session). Nothing is done once the marker is there. A file already
 * in the new folder is never replaced, so a second try after a failure only fills in what is missing.
 * `fsx` is for the tests, to make a copy fail.
 */
function copyOnce({ from, to, fsx = fs }) {
  const out = { copied: [], failed: [] };
  try {
    if (!from || path.resolve(from) === path.resolve(to)) return out;
    if (fsx.existsSync(path.join(to, MARKER))) return out;
    const wanted = fsx.existsSync(from) ? FILES.filter((name) => usable(path.join(from, name), fsx)) : [];
    let ready = true;
    try { fsx.mkdirSync(to, { recursive: true }); } catch { ready = false; }
    for (const name of wanted) {
      if (!ready) { out.failed.push(name); continue; }
      try {
        fsx.copyFileSync(path.join(from, name), path.join(to, name), fs.constants.COPYFILE_EXCL);
        out.copied.push(name);
      } catch (err) {
        if (err.code !== 'EEXIST') out.failed.push(name);          // EEXIST: it is already there, and stays as it is
      }
    }
    if (!out.failed.length) {
      try { fsx.writeFileSync(path.join(to, MARKER), out.copied.length ? `Copied ${out.copied.join(', ')} from the Recon Calculator folder.\n` : 'Nothing to copy from the Recon Calculator folder.\n'); } catch { /* tried again next time */ }
    }
  } catch { /* the app starts without it */ }
  return out;
}

module.exports = { copyOnce, oldFolder, FILES, MARKER, OLD_NAME };
