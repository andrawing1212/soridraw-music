import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const load = () => {
  const code = readFileSync(new URL('../src/services/musicNoteFenceCandidate.ts', import.meta.url), 'utf8');
  const exports = {};
  runInNewContext(ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { exports, Error, URL, JSON, Object, Number, Math, Promise, String, setTimeout, clearTimeout, AbortController });
  return exports;
};
const fence = load();
const user = { uid: 'owner', getIdToken: async () => 'id-token' };
const attempt = { operationId: 'op-1', expectedEpoch: 7 };
const ack = (over = {}) => ({ ok: true, uid: 'owner', sourceId: 'song', operationId: 'op-1', epoch: 8, outcome: 'committed', committedUpdates: { lyrics: { korean: 'x' }, updatedAtMs: 123 }, ...over });
const response = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => { if (body === undefined) throw Error('bad json'); return body; } });
const transportFor = (fetchImpl, over = {}) => fence.createMusicNoteFenceHttpTransport({ endpoint: 'https://fence.example.invalid/api', fetchImpl, currentUid: () => 'owner', ...over });

test('the fence is OFF by default and the default transport sends nothing', async () => {
  assert.equal(fence.MUSIC_NOTE_FENCE_ENABLED, false);
  const error = await fence.savePrivateMusicNoteFence(user, 'song', 'fp', { lyrics: {} }, attempt).catch((e) => e);
  assert.equal(error.message, 'music-note-fence-unavailable');
  assert.equal(fence.isMusicNoteFenceDefiniteRejection(error), true, 'nothing was sent, so the attempt is provably unsent');
  await assert.rejects(fence.readPrivateMusicNoteFenceEpoch(user, 'song'), /fence-unavailable/);
});

test('HTTPS transport sends the exact contract with the ID token and no uid in the body', async () => {
  const sent = [];
  const transport = transportFor(async (url, init) => { sent.push({ url, init, body: JSON.parse(init.body) }); return response(200, ack()); });
  const committed = await fence.savePrivateMusicNoteFence(user, 'song', 'fp', { lyrics: { korean: 'x' } }, attempt, transport);
  assert.equal(committed.updatedAtMs, 123);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, 'https://fence.example.invalid/api');
  assert.equal(sent[0].init.headers.authorization, 'Bearer id-token');
  assert.equal(sent[0].init.redirect, 'error');
  assert.equal(sent[0].init.credentials, 'omit');
  assert.deepEqual(sent[0].body, { action: 'save', sourceId: 'song', operationId: 'op-1', expectedEpoch: 7, expectedFingerprint: 'fp', patch: { lyrics: { korean: 'x' } } });
  assert.equal(Object.hasOwn(sent[0].body, 'uid'), false);
});

test('eligibility returns the epoch only for the exact owner and song', async () => {
  const good = transportFor(async () => response(200, { uid: 'owner', sourceId: 'song', epoch: 7 }));
  assert.equal(await fence.readPrivateMusicNoteFenceEpoch(user, 'song', good), 7);
  for (const body of [{ uid: 'other', sourceId: 'song', epoch: 7 }, { uid: 'owner', sourceId: 'other', epoch: 7 }, { uid: 'owner', sourceId: 'song', epoch: -1 }, { uid: 'owner', sourceId: 'song', epoch: 1.5 }]) {
    await assert.rejects(fence.readPrivateMusicNoteFenceEpoch(user, 'song', transportFor(async () => response(200, body))), /ack-unknown/);
  }
});

test('only an exact ACK commits; every mismatch is an unknown outcome that must not be replayed', async () => {
  for (const over of [{ ok: false }, { uid: 'other' }, { sourceId: 'other' }, { operationId: 'other' }, { epoch: 7 }, { epoch: 9 }, { outcome: 'noop' }, { committedUpdates: null }, { committedUpdates: { updatedAtMs: 0 } }]) {
    const error = await fence.savePrivateMusicNoteFence(user, 'song', 'fp', { lyrics: {} }, attempt, transportFor(async () => response(200, ack(over)))).catch((e) => e);
    assert.match(error.message, /ack-unknown/, JSON.stringify(over));
    assert.equal(fence.isMusicNoteFenceDefiniteRejection(error), false, JSON.stringify(over));
  }
});

test('definite pre-write rejections (401/409 + FENCE code) map to the existing Korean-UX error messages', async () => {
  const cases = { FENCE_LYRIC_CONFLICT: 'music-note-lyric-concurrent-change', FENCE_SONG_UNAVAILABLE: 'music-note-lyric-target-unavailable',
    FENCE_NOT_PRIVATE: 'music-note-private-state-unverified', FENCE_UNAVAILABLE: 'music-note-fence-unavailable', FENCE_PATCH_INVALID: 'music-note-fence-patch-invalid' };
  for (const [code, message] of Object.entries(cases)) {
    const error = await fence.savePrivateMusicNoteFence(user, 'song', 'fp', { lyrics: {} }, attempt, transportFor(async () => response(409, { ok: false, code }))).catch((e) => e);
    assert.equal(error.message, message, code);
    assert.equal(fence.isMusicNoteFenceDefiniteRejection(error), true, code);
    assert.equal(error.musicNoteCanonicalWriteRejected, true, code);
  }
  const auth = await fence.savePrivateMusicNoteFence(user, 'song', 'fp', { lyrics: {} }, attempt, transportFor(async () => response(401, { ok: false, code: 'FENCE_AUTH_REQUIRED' }))).catch((e) => e);
  assert.equal(fence.isMusicNoteFenceDefiniteRejection(auth), true);
});

test('unknown outcomes (5xx, FENCE_ACK_UNKNOWN, replay mismatch, network, bad JSON, wrong status) are never definite', async () => {
  const outcomes = [
    async () => response(503, { ok: false, code: 'FENCE_ACK_UNKNOWN' }),
    async () => response(409, { ok: false, code: 'FENCE_REPLAY_MISMATCH' }),
    async () => response(409, { ok: false, code: 'FENCE_ACK_UNKNOWN' }),
    async () => response(500, { ok: false, code: 'FENCE_LYRIC_CONFLICT' }),
    async () => response(409, { code: 'FENCE_LYRIC_CONFLICT' }),
    async () => response(409, undefined),
    async () => response(200, undefined),
    async () => { throw Error('network down'); },
  ];
  for (const fetchImpl of outcomes) {
    const error = await fence.savePrivateMusicNoteFence(user, 'song', 'fp', { lyrics: {} }, attempt, transportFor(fetchImpl)).catch((e) => e);
    assert.match(error.message, /ack-unknown/);
    assert.equal(fence.isMusicNoteFenceDefiniteRejection(error), false);
    assert.equal(error.musicNoteCanonicalWriteRejected, undefined);
  }
});

test('account switch: before send is a definite no-send, after send is unknown and the ACK is discarded', async () => {
  let uid = 'owner';
  let calls = 0;
  const before = transportFor(async () => { calls++; return response(200, ack()); }, { currentUid: () => 'someone-else' });
  const noSend = await fence.savePrivateMusicNoteFence(user, 'song', 'fp', { lyrics: {} }, attempt, before).catch((e) => e);
  assert.equal(calls, 0);
  assert.equal(fence.isMusicNoteFenceDefiniteRejection(noSend), true);
  const during = transportFor(async () => { calls++; uid = 'someone-else'; return response(200, ack()); }, { currentUid: () => uid });
  const afterSend = await fence.savePrivateMusicNoteFence(user, 'song', 'fp', { lyrics: {} }, attempt, during).catch((e) => e);
  assert.equal(calls, 1);
  assert.match(afterSend.message, /ack-unknown/);
  assert.equal(fence.isMusicNoteFenceDefiniteRejection(afterSend), false);
  const failedToken = transportFor(async () => { calls++; return response(200, ack()); });
  const noToken = await fence.savePrivateMusicNoteFence({ uid: 'owner', getIdToken: async () => { throw Error('token'); } }, 'song', 'fp', { lyrics: {} }, attempt, failedToken).catch((e) => e);
  assert.equal(calls, 1, 'no request without a token');
  assert.equal(fence.isMusicNoteFenceDefiniteRejection(noToken), true);
});

test('the client refuses unsendable requests before any network call', async () => {
  let calls = 0;
  const transport = transportFor(async () => { calls++; return response(200, ack()); });
  const bad = [
    [{ lyrics: {} }, { operationId: '', expectedEpoch: 1 }, 'fp'],
    [{ lyrics: {} }, { operationId: 'op', expectedEpoch: -1 }, 'fp'],
    [{ lyrics: {} }, { operationId: 'op', expectedEpoch: 1.5 }, 'fp'],
    [{ lyrics: {} }, { operationId: 'op', expectedEpoch: 1 }, ''],
    [{ noteMemo: 'not a lyric field' }, attempt, 'fp'],
    [{ lyrics: {}, updatedAtMs: 1 }, attempt, 'fp'],
    [{}, attempt, 'fp'],
  ];
  for (const [patch, tried, fp] of bad) {
    const error = await fence.savePrivateMusicNoteFence(user, 'song', fp, patch, tried, transport).catch((e) => e);
    assert.equal(fence.isMusicNoteFenceDefiniteRejection(error), true, JSON.stringify([patch, tried, fp]));
  }
  assert.equal(calls, 0);
  assert.equal(await fence.savePrivateMusicNoteFence(user, 'song', 'fp', { lyrics: {}, lyricGenerationHistoryV1: {} }, attempt, transport).then(() => 'ok'), 'ok');
});

test('endpoint must be a plain https URL', () => {
  for (const endpoint of ['http://x.example.invalid/', 'https://u:p@x.example.invalid/', 'https://x.example.invalid/?a=1', 'https://x.example.invalid/#h', 'not a url'])
    assert.throws(() => transportFor(async () => response(200, {}), { endpoint }), /./, endpoint);
});

test('a response whose body stalls after the headers times out as an unknown outcome', async () => {
  const stalled = transportFor(async () => ({ status: 200, ok: true, json: () => new Promise(() => {}) }), { timeoutMs: 1000 });
  const started = Date.now();
  const error = await fence.savePrivateMusicNoteFence(user, 'song', 'fp', { lyrics: {} }, attempt, stalled).catch((e) => e);
  assert.match(error.message, /ack-unknown/);
  assert.equal(fence.isMusicNoteFenceDefiniteRejection(error), false);
  assert.ok(Date.now() - started < 5000);
});


test('application transport pins the Firebase function and sends nothing while disabled', async () => {
  let calls = 0;
  const options = { currentUid: () => 'owner', fetchImpl: async (url, init) => {
    calls++;
    assert.equal(url, 'https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/saveMusicNotePrivateLyricP0');
    assert.equal(init.headers.authorization, 'Bearer id-token');
    assert.equal(JSON.parse(init.body).action, 'eligibility');
    return response(200, { uid: 'owner', sourceId: 'song', epoch: 7 });
  }};
  await assert.rejects(fence.readPrivateMusicNoteFenceEpoch(user, 'song', fence.createMusicNoteFenceApplicationTransport({...options, enabled:false})), /fence-unavailable/);
  assert.equal(calls, 0);
  assert.equal(await fence.readPrivateMusicNoteFenceEpoch(user, 'song', fence.createMusicNoteFenceApplicationTransport({...options, enabled:true})), 7);
  assert.equal(calls, 1);
});
