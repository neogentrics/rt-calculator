'use strict';
// RT Calculator and an installed Recon Calculator (1.0.1 and the alphas) live side by side (owner's rule, 19 December 2026):
// nothing here may be shared with the old install or touch it. These checks fail the day something starts to be.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), 'utf8');
const pkg = JSON.parse(read('package.json'));
const build = pkg.build;

test('the app id, name, folder, shortcuts and Linux names are not the old install’s', () => {
  assert.equal(build.appId, 'com.neogentrics.calculator');
  assert.notEqual(build.appId, 'com.recontowers.calculator', 'the old app id: the same one would make this an update of it');
  assert.equal(build.productName, 'RT Calculator');      // the install folder, the window title, the user-data folder and the shortcut all follow it
  assert.equal(build.nsis.shortcutName, 'RT Calculator');
  assert.equal(pkg.name, 'rt-calculator');
  assert.equal(pkg.desktopName, 'rt-calculator.desktop');
  assert.equal(build.nsis.deleteAppDataOnUninstall, false);
  for (const name of [build.nsis.artifactName, build.portable.artifactName, build.dmg.artifactName, build.linux.artifactName, build.deb.artifactName]) {
    assert.match(name, /^RT-Calculator-/);
  }
});

test('no file types or web-address handlers are claimed, so there is nothing for the two to fight over', () => {
  const text = JSON.stringify(build);
  for (const key of ['fileAssociations', 'protocols', 'extendInfo', 'mimeTypes']) assert.ok(!text.includes(`"${key}"`), `${key} is set`);
  const code = ['main.js', 'menu.js', 'preload.js'].map((f) => read('src', 'main', f)).join('\n');
  for (const word of ['setAsDefaultProtocolClient', 'open-file', 'open-url', 'new Tray', 'setAppUserModelId']) assert.ok(!code.includes(word), `${word} is used`);
});

test('the single-instance lock is the app’s own: it follows the user-data folder, which is named after the app', () => {
  const main = read('src', 'main', 'main.js');
  assert.match(main, /requestSingleInstanceLock\(\)/);
  assert.ok(!/requestSingleInstanceLock\(\s*[^)\s]/.test(main), 'no shared lock key');
  assert.ok(!/setPath\(\s*['"]userData/.test(main), 'the user-data folder is not moved onto the old one');
});

test('the installer script does not look at, run, change or remove another install', () => {
  const nsh = read('build', 'installer.nsh');
  // The one file it deletes is the app's own line in the suite's installed list (src/main/installed.js).
  const own = 'Delete "$APPDATA\\Recon Towers\\app-link\\installed\\recon-calculator.json"';
  assert.ok(nsh.includes(own));
  const code = nsh.replace(/^\s*;.*$/gm, '').replace(own, '');
  // what is left, outside the comments, is the welcome page's words and its macro; nothing that reads or changes files, the registry or programs
  for (const word of ['ReadReg', 'WriteReg', 'DeleteReg', 'RMDir', 'Delete ', 'ExecWait', 'Exec ', 'nsExec', 'Rename', 'CopyFiles', 'recontowers']) assert.ok(!code.includes(word), `installer.nsh uses ${word}`);
  assert.ok(!/uninstall (it |recon calculator )?first/i.test(nsh), 'the welcome page does not tell anyone to uninstall the old app first');
  assert.match(nsh, /separate app/);
});

test('the old folder is only ever read: nothing in the one-time copy can change or remove a file', () => {
  const code = read('src', 'main', 'legacy-data.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const word of ['rmSync', 'rmdirSync', 'unlinkSync', 'renameSync', 'truncateSync', 'appendFileSync', 'chmodSync', 'symlinkSync', 'linkSync']) assert.ok(!code.includes(word), `legacy-data.js uses ${word}`);
  assert.equal((code.match(/writeFileSync/g) || []).length, 1, 'one write: the marker, in the new folder');
  assert.match(code, /writeFileSync\(path\.join\(to, MARKER\)/);
  assert.match(code, /copyFileSync\(path\.join\(from, name\), path\.join\(to, name\), fs\.constants\.COPYFILE_EXCL\)/);
});

test('the words tell people the two live side by side, and do not tell them to remove the old one', () => {
  for (const [file, text] of [['README.md', read('README.md')], ['docs/releases/v1.1.0.md', read('docs', 'releases', 'v1.1.0.md')], ['build/installer.nsh', read('build', 'installer.nsh')]]) {
    assert.ok(!/uninstall (it |recon calculator )?first/i.test(text), `${file} says to uninstall first`);
    assert.match(text, /separate app/i, `${file} says it is a separate app`);
  }
});
