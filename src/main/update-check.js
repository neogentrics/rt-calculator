'use strict';
// The update check: the one request this app can make, and only when the person has said yes (or asks for it by name,
// with Check for Updates). test/private.test.cjs lets this file, and no other, use the network modules, and checks what
// it says below.
//
// What goes out: one GET to api.github.com for the list of this app's releases, with two headers (User-Agent and Accept).
// No cookies, no login, no version of this app, no system details, no sum, no setting. GitHub sees the computer's
// address, as any server does. What comes back is read for each release's tag, and whether it is a draft or a
// pre-release, and nothing else; nothing is downloaded, installed or run. The page it opens is built here from the tag.
//
// Node's own https is used (not Chromium's network stack) so that the lock in main.js (no name resolves, every web request
// is cancelled) stays whole, and so this file is the one place to read. The cost: a computer that reaches the internet only
// through a proxy is told "could not check". A redirect is followed only the way GitHub answers for a repository that was
// renamed (a 301 from /repos/<owner>/<old name> to https://api.github.com/repositories/<number>/releases): same host, https,
// that path shape, at most 3 hops. Any other redirect is a failure.
//
// The app does not update itself, so there is no autoUpdater and no `channel` to set (recon-core's docs/update-notice.md).
const https = require('node:https');
const http = require('node:http');
const { compareVersions } = require('../renderer/core/update-notice/update-notice');

const RELEASES = 'https://api.github.com/repos/neogentrics/rt-calculator/releases?per_page=10';
const PAGE = 'https://github.com/neogentrics/rt-calculator/releases/tag/';
const HEADERS = { 'User-Agent': 'RT-Calculator', Accept: 'application/vnd.github+json' };
const TIMEOUT_MS = 10000;
const MAX_BYTES = 1024 * 1024;
const MAX_HOPS = 3;
const TAG = /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]{1,40})?$/;

/** Where a redirect may go: GitHub's own answer for a renamed repository, and nowhere else. `local` is the tests' server. */
function redirectTarget(from, location, { local = false } = {}) {
  let to;
  try { to = new URL(location, from); } catch { return null; }
  if (local) return to.protocol === 'http:' && to.hostname === '127.0.0.1' ? to : null;
  return to.protocol === 'https:' && to.hostname === 'api.github.com' && to.port === '' && /^\/repositories\/\d+\/releases$/.test(to.pathname) ? to : null;
}

/** The text of `url`, or an error. `local` allows plain http to this computer, which only the tests ask for. */
function get(url, { local = false, hops = 0 } = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const ok = target.protocol === 'https:' || (local && target.protocol === 'http:' && target.hostname === '127.0.0.1');
    if (!ok) { reject(new Error('not an address the app may ask')); return; }
    const request = (target.protocol === 'https:' ? https : http).get(target, { headers: HEADERS, timeout: TIMEOUT_MS, agent: false }, (response) => {
      if ([301, 302, 307, 308].includes(response.statusCode) && response.headers.location) {
        response.resume();
        const next = hops < MAX_HOPS ? redirectTarget(target, response.headers.location, { local }) : null;
        if (!next) { reject(new Error('the server sent us somewhere the app will not go')); return; }
        get(next.href, { local, hops: hops + 1 }).then(resolve, reject);
        return;
      }
      if (response.statusCode !== 200) { response.resume(); reject(new Error(`the server said ${response.statusCode}`)); return; }
      const parts = [];
      let size = 0;
      response.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BYTES) { request.destroy(new Error('the answer was too long')); return; }
        parts.push(chunk);
      });
      response.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
      response.on('error', reject);
    });
    request.on('timeout', () => request.destroy(new Error('the server did not answer in time')));
    request.on('error', reject);
  });
}

/** The newest release that is newer than `current`, as { version, tag }, or null. A pre-release counts only for someone running one. */
function newest(releases, current) {
  if (!Array.isArray(releases)) return null;
  const testing = /-/.test(String(current));
  let best = null;
  for (const release of releases) {
    const tag = release && typeof release === 'object' ? release.tag_name : null;
    if (typeof tag !== 'string' || !TAG.test(tag) || release.draft === true) continue;
    if (release.prerelease === true && !testing) continue;
    const version = tag.slice(1);
    if (compareVersions(version, current) <= 0) continue;
    if (!best || compareVersions(version, best.version) > 0) best = { version, tag };
  }
  return best;
}

/** `{ state: 'available', version }`, `{ state: 'current' }` or `{ state: 'failed' }`. Never throws. */
async function check({ current, url = RELEASES, local = false }) {
  try {
    const found = newest(JSON.parse(await get(url, { local })), current);
    return found ? { state: 'available', version: found.version } : { state: 'current' };
  } catch {
    return { state: 'failed' };
  }
}

/** The page for a version's release, or null when the version isn't one this app could have been told about. */
function pageFor(version) {
  const tag = `v${String(version).replace(/^v/, '')}`;
  return TAG.test(tag) ? `${PAGE}${tag}` : null;
}

/** Where to ask: GitHub, always, except in a copy that is not packaged and has RTCALC_UPDATE_URL set (the tests' own server). */
function where({ packaged, env }) {
  return !packaged && env.RTCALC_UPDATE_URL ? { url: env.RTCALC_UPDATE_URL, local: true } : {};
}

module.exports = { check, newest, pageFor, where, redirectTarget, RELEASES };
