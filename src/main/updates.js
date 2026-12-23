'use strict';
// Updates: the app's side of the shared updater (src/main/core/updater/, copied unchanged from recon-core). It sets what
// is this app's own: where its releases are, the switch that turns updates off, and the one rule that keeps this app's
// promise. test/private.test.cjs lets this file and the shared updater, and no other, name the network.
//
// The promise: nothing is asked of GitHub until the person has said yes (the first-time question, or the switch in
// Preferences), or asks for it by name (Check for Updates). The scheduled checks are held back here until then
// (GatedUpdater); a check the person asks for goes ahead.
//
// What goes out, and where: the updater asks api.github.com and github.com for the list of this app's releases and, on an
// installed Windows app or a Linux AppImage, downloads the update from GitHub's own file hosts. Every request is made by the
// app itself, never by a page. main.js refuses every web request except these (allowRequest), and its second lock, the
// name lookup, lets only these hosts resolve. Nothing the person typed, no sum, no setting and no version of this app
// is sent beyond the User-Agent line (RTCalculator/<version>) that every request to GitHub carries.
//
// What is never done: no autoUpdater `channel` (docs/update-notice.md in recon-core), and `allowPrerelease` only when the
// running version is itself a test build (the shared updater reads the list for that case).
const { Updater } = require('./core/updater/updater');

const OWNER = 'neogentrics';
const REPO = 'rt-calculator';
const PAGE = `https://github.com/${OWNER}/${REPO}/releases/tag/`;
const TAG = /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]{1,40})?$/;

/** The only names a request from the app itself may reach: GitHub's list of releases, its page, and its file hosts. */
const HOSTS = ['api.github.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com', 'github-releases.githubusercontent.com'];
const ALLOWED = new Set(HOSTS);

/** The second lock under the refusal in main.js: no name resolves, except these. */
const RESOLVER_RULES = ['MAP * ~NOTFOUND', ...HOSTS.map((host) => `EXCLUDE ${host}`)].join(', ');

/**
 * Is this web request one the app may make? Its own files, always. A request that no page made (no web contents is
 * behind it: electron-updater's, and the updater's own) only to GitHub, over https. A page gets nothing else.
 */
function allowRequest(details) {
  const url = String(details.url);
  if (/^(file|devtools|chrome-extension):/i.test(url)) return true;
  if (details.webContents || details.webContentsId) return false;
  try {
    const target = new URL(url);
    return target.protocol === 'https:' && target.port === '' && ALLOWED.has(target.hostname);
  } catch { return false; }
}

/** The page for a version's release, or null when the version isn't one this app could have been told about. */
function pageFor(version) {
  const tag = `v${String(version).replace(/^v/, '')}`;
  return TAG.test(tag) ? `${PAGE}${tag}` : null;
}

/**
 * The shared updater, held back until the person has said yes. `allowed()` says whether they have. A check made with
 * `silent: false` is a person asking (Check for Updates or Check now) and goes ahead whatever the switch says.
 */
class GatedUpdater extends Updater {
  constructor(onStatus, options, allowed) {
    super(onStatus, options);
    this.allowed = allowed;
  }

  async check(options = {}) {
    const asked = options.silent === false;
    if (!asked && !this.allowed()) {
      // Switched off (or never answered): nothing is asked, and nothing downloaded earlier installs behind the person's back.
      if (this.autoUpdater) this.autoUpdater.autoInstallOnAppQuit = false;
      return { state: 'off' };
    }
    if (this.autoUpdater) this.autoUpdater.autoInstallOnAppQuit = true;
    return super.check(options);
  }
}

/**
 * What the tests use instead of GitHub, in a copy that is not packaged and has RTCALC_UPDATE_FAKE set: a status, as JSON
 * ({"state":"available","version":"9.9.9"}). It records what the app asked in `globalThis.updateLog`. Nothing here reaches the network.
 */
class FakeUpdater {
  constructor(onStatus, answer, allowed) {
    this.onStatus = onStatus;
    this.answer = answer;
    this.allowed = allowed;
    this.status = { state: 'idle' };
    this.releasesUrl = `https://github.com/${OWNER}/${REPO}/releases/latest`;
    globalThis.updateLog = [];
  }

  start() {
    setTimeout(() => this.check({ silent: true }), 50);
  }

  async check({ silent = false } = {}) {
    if (silent && !this.allowed()) return { state: 'off' };
    globalThis.updateLog.push({ call: 'check', silent });
    const got = { ...(globalThis.updateAnswer || this.answer) };      // a test may change the answer while the app runs
    if (got.state === 'available' || got.state === 'ready' || got.state === 'downloading') { this.status = got; this.onStatus(got); }
    return got;
  }

  installNow() {
    globalThis.updateLog.push({ call: 'installNow' });
    return this.status.state === 'ready';
  }

  cancelRestart() {}
}

/**
 * The updater for this app. `onStatus` hears every change ({ state, version, url, message }); `allowed()` says whether the
 * person has said yes; `app` is Electron's.
 */
function createUpdater({ onStatus, allowed, app, env = process.env }) {
  if (!app.isPackaged && env.RTCALC_UPDATE_FAKE) {
    let answer;
    try { answer = JSON.parse(env.RTCALC_UPDATE_FAKE); } catch { answer = { state: 'error' }; }
    return new FakeUpdater(onStatus, answer, allowed);
  }
  return new GatedUpdater(onStatus, {
    owner: OWNER,
    repo: REPO,
    userAgent: 'RTCalculator',
    appName: 'RT Calculator',
    disableEnv: 'RTCALC_DISABLE_UPDATES',
  }, allowed);
}

module.exports = { createUpdater, GatedUpdater, allowRequest, pageFor, RESOLVER_RULES, HOSTS };
