'use strict';
// The update check: which release counts as newer, and what the one request sends. A server on this computer stands in
// for GitHub (only the tests may ask for plain http, and only to 127.0.0.1).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { check, newest, pageFor, where, redirectTarget, RELEASES } = require('../src/main/update-check');

const rel = (tag, extra = {}) => ({ tag_name: tag, draft: false, prerelease: /-/.test(tag), ...extra });

test('the newest release that is newer than this one is found; older, equal, draft and odd ones are not', () => {
  assert.deepEqual(newest([rel('v0.1.0-alpha.3'), rel('v0.1.0-alpha.4'), rel('v0.1.0-alpha.2')], '0.1.0-alpha.3'), { version: '0.1.0-alpha.4', tag: 'v0.1.0-alpha.4' });
  assert.equal(newest([rel('v0.1.0-alpha.3')], '0.1.0-alpha.3'), null);
  assert.equal(newest([rel('v0.1.0-alpha.2')], '0.1.0-alpha.3'), null);
  assert.equal(newest([rel('v0.1.0-alpha.9', { draft: true })], '0.1.0-alpha.3'), null);
  // numbers are numbers: alpha.10 is after alpha.9, 0.10.0 after 0.9.0
  assert.equal(newest([rel('v0.1.0-alpha.9'), rel('v0.1.0-alpha.10')], '0.1.0-alpha.3').version, '0.1.0-alpha.10');
  assert.equal(newest([rel('v0.9.0'), rel('v0.10.0')], '0.1.0').version, '0.10.0');
  // the release of what was an alpha counts for someone running that alpha
  assert.equal(newest([rel('v0.1.0')], '0.1.0-alpha.3').version, '0.1.0');
  for (const odd of [null, 'x', 7, {}, [null, 3, {}, { tag_name: 5 }, { tag_name: 'latest' }, { tag_name: 'v1.2' }, { tag_name: 'v9.9.9/../x' }]]) assert.equal(newest(odd, '0.1.0'), null);
});

test('a pre-release is offered only to someone who is running one', () => {
  assert.equal(newest([rel('v1.1.0-beta.1')], '1.0.0'), null);
  assert.equal(newest([rel('v1.1.0-beta.1')], '1.0.0-rc.1').version, '1.1.0-beta.1');
  assert.equal(newest([rel('v1.0.1'), rel('v1.1.0-beta.1')], '1.0.0').version, '1.0.1');
});

test('the page to open is built from the version, and only for a version', () => {
  assert.equal(pageFor('0.1.0-alpha.4'), 'https://github.com/neogentrics/rt-calculator/releases/tag/v0.1.0-alpha.4');
  assert.equal(pageFor('v1.0.0'), 'https://github.com/neogentrics/rt-calculator/releases/tag/v1.0.0');
  for (const bad of ['', 'x', '1.0', '1.0.0/../../evil', '1.0.0?x=y', 'https://evil.example/', '1.0.0\n']) assert.equal(pageFor(bad), null, bad);
});

test('only a copy that is not packaged may be pointed at another address', () => {
  const env = { RTCALC_UPDATE_URL: 'http://127.0.0.1:9/x' };
  assert.deepEqual(where({ packaged: false, env }), { url: 'http://127.0.0.1:9/x', local: true });
  assert.deepEqual(where({ packaged: true, env }), {});
  assert.deepEqual(where({ packaged: false, env: {} }), {});
});

test('the address it asks is GitHub’s list of this app’s releases, and https', () => {
  assert.match(RELEASES, /^https:\/\/api\.github\.com\/repos\/neogentrics\/rt-calculator\/releases\?per_page=\d+$/);
});

/** A server that answers with `reply(request, response)`; returns { url, seen, close }. */
async function server(reply) {
  const seen = [];
  const s = http.createServer((request, response) => { seen.push({ url: request.url, headers: request.headers, method: request.method }); reply(request, response); });
  await new Promise((done) => s.listen(0, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${s.address().port}/releases`, seen, close: () => new Promise((done) => { s.closeAllConnections(); s.close(done); }) };
}
const json = (body, status = 200) => (request, response) => { response.statusCode = status; response.setHeader('content-type', 'application/json'); response.end(JSON.stringify(body)); };

test('it sends one GET with a User-Agent and an Accept header and nothing else of its own', async () => {
  const s = await server(json([rel('v0.1.0-alpha.4')]));
  const got = await check({ current: '0.1.0-alpha.3', url: s.url, local: true });
  await s.close();
  assert.deepEqual(got, { state: 'available', version: '0.1.0-alpha.4' });
  assert.equal(s.seen.length, 1);
  assert.equal(s.seen[0].method, 'GET');
  assert.deepEqual(Object.keys(s.seen[0].headers).sort(), ['accept', 'connection', 'host', 'user-agent']);
  assert.equal(s.seen[0].headers['user-agent'], 'RT-Calculator');
  assert.ok(!/cookie|authorization|0\.1\.0/i.test(JSON.stringify(s.seen[0].headers) + s.seen[0].url), 'no cookie, login or version of this app');
});

test('up to date, and every way it can go wrong, are told apart and never throw', async () => {
  const cases = {
    current: [json([rel('v0.1.0-alpha.3')]), 'current'],
    empty: [json([]), 'current'],
    notJson: [(q, r) => r.end('<html>'), 'failed'],
    notAList: [json({ message: 'rate limit' }), 'current'],
    serverError: [json({}, 500), 'failed'],
    rateLimited: [json({ message: 'rate limit' }, 403), 'failed'],
    redirectElsewhere: [(q, r) => { r.statusCode = 302; r.setHeader('location', 'http://127.0.0.1:1/'); r.end(); }, 'failed'],
    redirectAway: [(q, r) => { r.statusCode = 301; r.setHeader('location', 'http://example.com/'); r.end(); }, 'failed'],
    redirectLoop: [(q, r) => { r.statusCode = 301; r.setHeader('location', q.url); r.end(); }, 'failed'],
    tooLong: [(q, r) => { r.setHeader('content-type', 'application/json'); r.end(`[${'0,'.repeat(700000)}0]`); }, 'failed'],
  };
  for (const [name, [reply, state]] of Object.entries(cases)) {
    const s = await server(reply);
    const got = await check({ current: '0.1.0-alpha.3', url: s.url, local: true });
    await s.close();
    assert.equal(got.state, state, name);
  }
  assert.equal((await check({ current: '0.1.0', url: 'http://127.0.0.1:1/', local: true })).state, 'failed', 'nothing listening');
});

test('a redirect is followed the way GitHub answers for a renamed repository, and no other way', async () => {
  // what the old address sends today: a 301 to /repositories/<number>/releases on the same host
  const old = new URL('https://api.github.com/repos/neogentrics/ReconCalculator/releases?per_page=10');
  const location = 'https://api.github.com/repositories/1479750492/releases?per_page=10';
  assert.equal(redirectTarget(old, location).href, location);
  assert.equal(redirectTarget(old, '/repositories/1479750492/releases?per_page=10').href, location, 'a path alone is read against the same host');
  for (const bad of ['http://api.github.com/repositories/1/releases', 'https://evil.example/repositories/1/releases', 'https://api.github.com.evil.example/repositories/1/releases',
    'https://api.github.com:444/repositories/1/releases', 'https://api.github.com/repos/other/thing/releases', 'https://api.github.com/repositories/1/releases/../../user', 'https://api.github.com/repositories/x/releases',
    'file:///etc/passwd', 'https://user@api.github.com/repositories/1/releases/']) assert.equal(redirectTarget(old, bad), null, bad);
  // and end to end, against a server that forwards like GitHub does
  const target = await server(json([rel('v0.1.0-alpha.4')]));
  const forward = await server((q, r) => { r.statusCode = 301; r.setHeader('location', `${target.url}?per_page=10`); r.end(); });
  assert.deepEqual(await check({ current: '0.1.0-alpha.3', url: forward.url, local: true }), { state: 'available', version: '0.1.0-alpha.4' });
  assert.equal(target.seen.length, 1);
  assert.deepEqual(Object.keys(target.seen[0].headers).sort(), ['accept', 'connection', 'host', 'user-agent'], 'the second request carries nothing more');
  await forward.close();
  await target.close();
});

test('plain http, and any host but this computer, are refused unless the tests ask for local', async () => {
  const s = await server(json([rel('v9.9.9')]));
  assert.equal((await check({ current: '0.1.0', url: s.url })).state, 'failed');                               // http, not asked for local
  assert.equal((await check({ current: '0.1.0', url: 'http://example.com/', local: true })).state, 'failed');   // local means 127.0.0.1 only
  assert.equal((await check({ current: '0.1.0', url: 'file:///etc/passwd', local: true })).state, 'failed');
  await s.close();
  assert.equal(s.seen.length, 0, 'the server was never asked');
});
