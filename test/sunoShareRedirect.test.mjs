import test from 'node:test';
import assert from 'node:assert/strict';

import { createSunoShareResolver } from '../src/lib/sunoShareResolver.ts';
import { sunoTarget } from '../src/lib/exploreSunoPlayback.ts';

const code = 'exampleCode123';
const short = 'https://suno.com/s/' + code;
const id = '00000000-1111-4222-8333-444444444444';
const frame = 'https://suno.com/embed/' + id;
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

test('client: one call for concurrent clicks, then reused only within the session', async () => {
  const { resolve, calls, options } = client();
  assert.deepEqual(await Promise.all([resolve(short, live()), resolve(short + '?sh=1', live())]), [frame, frame]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://worker.example/v1/suno-share/' + code);
  assert.equal(calls[0][1].headers['X-Firebase-AppCheck'], 'app-check');
  assert.equal(await resolve(short, live()), frame);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].redirect, 'error');
  assert.equal(calls[0][1].referrerPolicy, 'no-referrer');
  assert.equal(await createSunoShareResolver(options)(short, live()), frame);
  assert.equal(calls.length, 2);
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

test('client: no persistent cache access and one cancelled consumer cannot stop a second', async () => {
  const { options, calls, data } = client();
  let release;
  const token = new Promise(resolve => { release = resolve; });
  const resolve = createSunoShareResolver({ ...options, getToken: () => token });
  const first = new AbortController();
  const early = resolve(short, first.signal);
  const second = resolve(short, live());
  first.abort();
  assert.equal(await early, null);
  release('app-check');
  assert.equal(await second, frame);
  assert.equal(calls.length, 1);
  assert.equal(data.size, 0);
});

test('client: a token error is asked again only on the next selection, never automatically', async () => {
  const { options, calls } = client();
  let attempts = 0;
  const resolve = createSunoShareResolver({ ...options,
    getToken: async () => { attempts++; throw Error('unavailable'); } });
  assert.equal(await resolve(short, live()), null);
  await new Promise(done => setTimeout(done, 20));
  assert.equal(attempts, 1);
  assert.equal(await resolve(short, live()), null);
  assert.equal(attempts, 2);
  assert.equal(calls.length, 0);
});

test('client: late App Check after timeout does not start a Worker request', async t => {
  const { options, calls } = client();
  let release, expire;
  const token = new Promise(resolve => { release = resolve; });
  t.mock.method(globalThis, 'setTimeout', fn => { expire = fn; return undefined; });
  const resolve = createSunoShareResolver({ ...options, getToken: () => token });
  const pending = resolve(short, live());
  expire();
  assert.equal(await pending, null);
  release('late');
  await Promise.resolve();
  assert.equal(calls.length, 0);
});

// 앱 실행 직후 재생 (#1604): 인증 준비 지연·실패는 링크 실패가 아니다. 모의 타이머·모의 토큰.
const flush = () => new Promise(resolve => setImmediate(resolve));

test('client: App Check ready after more than 8s still plays, with one Worker request', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { options, calls } = client();
  let release;
  const token = new Promise(resolve => { release = resolve; });
  const resolve = createSunoShareResolver({ ...options, getToken: () => token });
  const pending = resolve(short, live());
  await flush();
  t.mock.timers.tick(12000);
  await flush();
  release('app-check');
  assert.equal(await pending, frame);
  assert.equal(calls.length, 1);
});

test('client: waiting for App Check is bounded and shared by a reselection', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { options, calls } = client();
  let attempts = 0;
  const resolve = createSunoShareResolver({ ...options, getToken: () => { attempts++; return new Promise(() => {}); } });
  const first = resolve(short, live());
  const again = resolve(short, live());
  await flush();
  t.mock.timers.tick(20000);
  assert.deepEqual(await Promise.all([first, again]), [null, null]);
  assert.equal(attempts, 1);
  assert.equal(calls.length, 0);
});

test('client: a token failure is not remembered as a bad link', async () => {
  const { options, calls } = client();
  let token = '';
  const resolve = createSunoShareResolver({ ...options, getToken: async () => token });
  assert.equal(await resolve(short, live()), null);
  assert.equal(calls.length, 0);
  token = 'app-check';
  assert.equal(await resolve(short, live()), frame);
  assert.equal(calls.length, 1);
});

test('client: Worker request still times out after 8s and cools down; 404 stays for 5 minutes', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { options } = client();
  let calls = 0, time = 1, reply = () => new Promise(() => {});
  const resolve = createSunoShareResolver({ ...options, now: () => time, fetchImpl: async () => { calls++; return reply(); } });
  const pending = resolve(short, live());
  await flush();
  t.mock.timers.tick(8000);
  assert.equal(await pending, null);
  assert.equal(await resolve(short, live()), null);
  assert.equal(calls, 1);
  time += 31000;
  reply = () => Response.json({ ok: false }, { status: 404 });
  assert.equal(await resolve(short, live()), null);
  time += 31000;
  assert.equal(await resolve(short, live()), null);
  assert.equal(calls, 2);
  time += 5 * 60000;
  assert.equal(await resolve(short, live()), null);
  assert.equal(calls, 3);
});
