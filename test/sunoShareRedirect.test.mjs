import test from 'node:test';
import assert from 'node:assert/strict';
import { createSunoShareLookup } from '../cloudflare/media-worker/src/sunoShareResolve.js';
import { createSunoShareResolver } from '../src/lib/sunoShareResolver.ts';
import { sunoTarget } from '../src/lib/exploreSunoPlayback.ts';

const code = 'exampleCode123';
const short = 'https://suno.com/s/' + code;
const id = '00000000-1111-4222-8333-444444444444';
const frame = 'https://suno.com/embed/' + id;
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
  advance(60 * 60 * 1000);
  await lookup(code, 'ip');
  assert.equal(calls.length, 1);
});

test('worker: rejects anything that is not a share code', async () => {
  const { lookup, calls } = upstream(() => redirect(`/song/${id}`));
  for (const bad of ['', 'short', 'a'.repeat(65), '../song/x', 'https://suno.com/s/abcdefgh', 'abc%2Fdef', 'abcdef?x=1']) {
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

const client = ({ reply = () => Response.json({ ok: true, songId: id }), token = 'app-check' } = {}) => {
  const calls = [];
  const data = new Map();
  const options = {
    parse: sunoTarget,
    endpoint: () => 'https://worker.example',
    getToken: async () => token,
    fetchImpl: async (url, init) => { calls.push([url, init]); return reply(); },
    storage: () => ({ getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }),
  };
  return { calls, data, options, resolve: createSunoShareResolver(options) };
};
const live = () => new AbortController().signal;

test('client: canonical, foreign and cancelled inputs never call the Worker', async () => {
  const { resolve, calls } = client();
  assert.equal(await resolve('https://suno.com/song/' + id, live()), frame);
  assert.equal(await resolve(short.replace('suno.com', 'suno.com.example'), live()), null);
  assert.equal(await resolve(short, AbortSignal.abort()), null);
  assert.equal(calls.length, 0);
});

test('client: one call for concurrent clicks, then served from this device', async () => {
  const { resolve, calls, options } = client();
  assert.deepEqual(await Promise.all([resolve(short, live()), resolve(short + '?sh=1', live())]), [frame, frame]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://worker.example/v1/suno-share/' + code);
  assert.equal(calls[0][1].headers['X-Firebase-AppCheck'], 'app-check');
  assert.equal(await createSunoShareResolver(options)(short, live()), frame);
  assert.equal(calls.length, 1);
});

test('client: a closed player discards the late result without a second call', async () => {
  const { resolve, calls } = client();
  const closing = new AbortController();
  const late = resolve(short, closing.signal);
  closing.abort();
  assert.equal(await late, null);
  assert.equal(await resolve(short, live()), frame);
  assert.equal(calls.length, 1);
});

test('client: missing route, bad payload and missing token fail closed without retry storms', async () => {
  for (const reply of [
    () => Response.json({ ok: false, code: 'NOT_FOUND' }, { status: 404 }),
    () => Response.json({ ok: true, songId: '../x' }),
    () => { throw new TypeError('CORS'); },
  ]) {
    const { resolve, calls, data } = client({ reply });
    assert.equal(await resolve(short, live()), null);
    assert.equal(await resolve(short, live()), null);
    assert.equal(calls.length, 1);
    assert.equal(data.size, 0);
  }
  const { resolve, calls } = client({ token: '' });
  assert.equal(await resolve(short, live()), null);
  assert.equal(calls.length, 0);
});
