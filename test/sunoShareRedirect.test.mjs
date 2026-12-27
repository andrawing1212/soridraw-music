import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSunoShare, playbackTarget } from '../src/lib/exploreSunoPlayback.ts';

const short = 'https://suno.com/s/example';
const id = '00000000-1111-4222-8333-444444444444';
const song = 'https://suno.com/song/' + id;
const frame = 'https://suno.com/embed/' + id;
const ok = { ok: true, redirected: true, url: song + '?token=x#y' };

test('same short URL in both card fields resolves via official redirect only', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => ok);
  const signal = new AbortController().signal;
  const known = playbackTarget(short, short);
  assert.equal(known.frame, null);
  assert.equal(await resolveSunoShare(known.original + '?token=x#y', signal), frame);
  assert.deepEqual(fetch.mock.calls[0].arguments, [short, {
    method: 'GET', mode: 'cors', redirect: 'follow', credentials: 'omit',
    referrerPolicy: 'no-referrer', cache: 'no-store', signal,
  }]);
});
test('known song, invalid origin and cancelled requests skip fetch', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => ok);
  assert.equal(playbackTarget(short, song).frame, frame);
  for (const url of [song, short.replace('suno.com','suno.com.example'), 'https://suno.com/s/../x']) {
    assert.equal(await resolveSunoShare(url, new AbortController().signal), null);
  }
  assert.equal(await resolveSunoShare(short, AbortSignal.abort()), null);
  assert.equal(fetch.mock.callCount(), 0);
});
test('blocked, missing, unredirected and unrelated destinations never embed', async t => {
  let response;
  t.mock.method(globalThis, 'fetch', async () => {
    if (!response) throw new TypeError('CORS');
    return response;
  });
  for (response of [null, { ...ok, ok:false }, { ...ok, redirected:false },
    { ...ok, url:short }, { ...ok, url:song.replace('suno.com','example.org') }]) {
    assert.equal(await resolveSunoShare(short, new AbortController().signal), null);
  }
});
test('discard late redirect on close or song replacement', async t => {
  const c = new AbortController();
  t.mock.method(globalThis, 'fetch', async () => { c.abort(); return ok; });
  assert.equal(await resolveSunoShare(short, c.signal), null);
});
