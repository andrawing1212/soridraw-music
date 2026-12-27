import test from 'node:test';
import assert from 'node:assert/strict';
import { createSunoShareLookup } from '../cloudflare/media-worker/src/sunoShareResolve.js';

const code = 'exampleCode123';
const short = 'https://suno.com/s/' + code;
const id = '00000000-1111-4222-8333-444444444444';
const redirect = (location, status = 307) => new Response('ignored body', { status, headers: location ? { Location: location } : {} });

const upstream = (make, start = 1000) => {
  const calls = [];
  let time = start;
  const lookup = createSunoShareLookup({
    fetchImpl: async (url, init) => { calls.push([url, init]); return make(); },
    now: () => time,
  });
  return { lookup, calls, advance: ms => { time += ms; } };
};

test('worker: returns only the canonical ID without following the redirect', async () => {
  const { lookup, calls, advance } = upstream(() => redirect(`/song/${id}?sh=abc`));
  assert.deepEqual(await lookup(code, 'ip'), { status: 200, body: { ok: true, songId: id } });
  assert.equal(calls[0][0], short);
  assert.equal(calls[0][1].redirect, 'manual');
  // 요청 헤더·쿠키를 넘기지 않는다.
  assert.deepEqual(Object.keys(calls[0][1]).sort(), ['method', 'redirect', 'signal']);
  advance(60 * 60 * 1000);
  await lookup(code, 'ip');
  assert.equal(calls.length, 1);
});

test('worker: rejects anything that is not a share code', async () => {
  const { lookup, calls } = upstream(() => redirect(`/song/${id}`));
  for (const bad of ['', 'a'.repeat(129), '../song/x', 'https://suno.com/s/abcdefgh', 'abc%2Fdef', 'abc.def', 'abcdef?x=1']) {
    assert.equal((await lookup(bad, 'ip')).status, 400, bad);
  }
  assert.equal(calls.length, 0);
});

test('worker: foreign, non-song and non-redirect responses never yield an ID', async () => {
  for (const [response, status] of [
    [() => redirect(`https://example.org/song/${id}`), 404],
    [() => redirect(`https://suno.com.example.org/song/${id}`), 404],
    [() => redirect(`http://suno.com/song/${id}`), 404],
    [() => redirect(`https://user@suno.com/song/${id}`), 404],
    [() => redirect(`https://www.suno.com/song/${id}`), 404],
    [() => redirect(`https://suno.com:8443/song/${id}`), 404],
    [() => redirect('https://suno.com/playlist/' + id), 404],
    [() => redirect(null), 404],
    [() => new Response(`/song/${id}`, { status: 200, headers: { Location: `/song/${id}` } }), 404],
    [() => redirect(null, 403), 503],
    [() => { throw new TypeError('network'); }, 503],
  ]) {
    const result = await upstream(response).lookup(code, 'ip');
    assert.equal(result.status, status);
    assert.equal(result.body.songId, undefined);
  }
});

test('worker: repeated misses are cached and upstream lookups are limited', async () => {
  const { lookup, calls, advance } = upstream(() => redirect(null, 404));
  await lookup(code, 'ip');
  await lookup(code, 'ip');
  assert.equal(calls.length, 1);
  for (let i = 1; i < 20; i++) await lookup('perClient' + i, 'ip');
  assert.equal((await lookup('perClientOver', 'ip')).status, 429);
  assert.equal(calls.length, 20);
  for (let i = 0; i < 100; i++) await lookup('others' + i, 'ip' + i);
  assert.equal((await lookup('totalOver', 'new-ip')).status, 429);
  assert.equal(calls.length, 120);
  advance(60_000);
  assert.equal((await lookup('totalOver', 'new-ip')).status, 404);
});

test('worker: code boundaries and the upstream timeout', async t => {
  for (const edge of ['a', 'a'.repeat(128)]) {
    assert.equal((await upstream(() => redirect(`/embed/${id}`)).lookup(edge, 'ip')).status, 200);
  }
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const lookup = createSunoShareLookup({ fetchImpl: (url, { signal }) => new Promise((ok, fail) => {
    signal.addEventListener('abort', () => fail(new Error('aborted')));
  }) });
  const pending = lookup(code, 'ip');
  t.mock.timers.tick(5000);
  assert.equal((await pending).status, 503);
});

test('worker: Location resolves against the request URL and path literals are lowercase', async () => {
  for (const location of [`song/${id}`, `embed/${id}`, `https://suno.com/SONG/${id}`]) {
    const result = await upstream(() => redirect(location)).lookup(code, 'ip');
    assert.equal(result.status, 404, location);
    assert.equal(result.body.songId, undefined, location);
  }
  for (const location of [`https://suno.com/song/${id}`, `https://suno.com/embed/${id}`]) {
    assert.deepEqual(await upstream(() => redirect(location)).lookup(code, 'ip'), { status: 200, body: { ok: true, songId: id } }, location);
  }
});
