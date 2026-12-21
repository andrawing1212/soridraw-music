// #1603 서버 098: 아바타/배경 사진 단독 저장 PUT 의 비공개 보존·R2 쓰기 전 자격 확인 격리 검증.
// 실제 Worker 소스에서 함수를 추출해 node:sqlite(인메모리) + mock 으로 실행한다. 운영 D1/R2/Firestore 호출 0.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const worker = readFileSync('cloudflare/explore-worker/canonical/preview-worker.js', 'utf8');
const schema = readFileSync('cloudflare/explore-worker/scripts/fixtures/canonical-schema.sql', 'utf8');

function fnText(source, name, prefix = 'async function') {
  const start = source.indexOf(`${prefix} ${name}(`);
  assert.ok(start >= 0, `${name} missing`);
  const end = source.indexOf(`\n__name(${name}`, start);
  return source.slice(start, end > 0 ? end : source.indexOf('\n}\n', start) + 2);
}
const ddl = schema.match(/CREATE TABLE public_profiles \([\s\S]*?\);/)[0];

function makeEnv({ r2Fail = false } = {}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(ddl);
  const log = { r2: [], sql: [] };
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => { log.sql.push(sql); return sqlite.prepare(sql).get(...args) || null; },
    run: async () => { log.sql.push(sql); const r = sqlite.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
  });
  return {
    sqlite, log,
    env: {
      DB: { prepare: (sql) => stmt(sql) },
      PROFILE_MEDIA: { put: async (key, bytes) => { if (r2Fail) throw new Error('r2 down'); log.r2.push(key); } },
    },
  };
}

const seed = (sqlite, over = {}) => sqlite.prepare(
  `INSERT INTO public_profiles (uid,nickname,avatar_url,bio,is_public,created_at,updated_at,handle,profile_customized)
   VALUES (@uid,@nickname,@avatar_url,@bio,@is_public,1,2,@handle,@pc)`
).run({ uid: 'u1', nickname: '닉', avatar_url: 'OLD', bio: '소개', is_public: 1, handle: 'h', pc: 1, ...over });

function build(h) {
  const names = ['ensureOwnProfileRowForMedia098', 'handleProfileMediaUpload', 'handleProfileMediaBatchUpload248'];
  const body = names.map((n) => fnText(worker, n)).join('\n');
  const contract = worker.match(/const PROFILE_MEDIA_CONTRACT_098 = "[^"]+";/)[0];
  return new Function('h', `const { throwApi, json, requireExploreAuth, enforceUserRateLimit, RATE_LIMITS, getProfileMediaKey, fetchFirestoreDocument,
    firstNonEmptyString, patchPublicProfileBundle245, refreshOrPrebuildPublicProfileFirstView, invalidatePublicProfileFirstViewEdgeCache } = h;
    const __name = (f) => f; ${contract} ${body}
    return { upload: handleProfileMediaUpload, batch: handleProfileMediaBatchUpload248 };`)(h);
}

function helpers(over = {}) {
  const calls = { bundle: 0, cold: 0, invalidate: 0, firestore: 0 };
  return {
    calls,
    throwApi: (code, message, status) => { const e = new Error(message); e.code = code; e.status = status; throw e; },
    json: (data, status) => ({ status, data }),
    requireExploreAuth: async () => ({ uid: 'u1', email: 'a@b.c', displayName: 'FB' }),
    enforceUserRateLimit: async () => {},
    RATE_LIMITS: { profileMedia: {} },
    getProfileMediaKey: (uid, kind) => `profile/${uid}/${kind}`,
    fetchFirestoreDocument: async () => { calls.firestore += 1; return { nickname: '새회원', photoURL: 'GOOGLE' }; },
    firstNonEmptyString: (...v) => v.find((x) => typeof x === 'string' && x.trim()) || '',
    patchPublicProfileBundle245: async () => { calls.bundle += 1; return { body: { data: { profile: { handle: 'h' } } } }; },
    refreshOrPrebuildPublicProfileFirstView: async () => { calls.cold += 1; return ['u1']; },
    invalidatePublicProfileFirstViewEdgeCache: async () => { calls.invalidate += 1; },
    ...over,
  };
}

const webpReq = (bytes = 10) => ({
  url: 'https://x/v1/me/profile-media/avatar',
  headers: { get: (k) => ({ 'Content-Type': 'image/webp', 'Content-Length': String(bytes) }[k] || null) },
  arrayBuffer: async () => new ArrayBuffer(bytes),
});
const row = (sqlite) => sqlite.prepare('SELECT * FROM public_profiles WHERE uid=?').get('u1');

test('is_public=1: 공개 유지, 사진만 변경, 번들 갱신·무효화, 계약 필드 응답', async () => {
  const { env, sqlite, log } = makeEnv(); seed(sqlite);
  const h = helpers(); const res = await build(h).upload(webpReq(), env, {}, 'avatar');
  assert.equal(res.status, 200);
  assert.equal(res.data.data.isPublic, true);
  assert.equal(res.data.data.profileMediaContract, 'private-safe-098');
  assert.match(res.data.data.url, /\/v1\/profile-media\/u1\/avatar\?v=\d+$/);
  const r = row(sqlite);
  assert.equal(r.is_public, 1); assert.equal(r.nickname, '닉'); assert.equal(r.bio, '소개');
  assert.match(r.avatar_url, /profile-media\/u1\/avatar/);
  assert.deepEqual(log.r2, ['profile/u1/avatar']);
  assert.equal(h.calls.bundle, 1); assert.equal(h.calls.invalidate, 1); assert.equal(h.calls.firestore, 0);
  assert.ok(!log.sql.some((s) => /is_public\s*=/.test(s)), 'UPDATE 가 is_public 을 SET 하면 안 됨');
});

test('is_public=0: 비공개 유지(공개 전환 금지), 사진 등록 허용, 공개 번들/캐시 미생성', async () => {
  const { env, sqlite, log } = makeEnv(); seed(sqlite, { is_public: 0 });
  const h = helpers(); const res = await build(h).upload(webpReq(), env, {}, 'background');
  assert.equal(res.status, 200);
  assert.equal(res.data.data.isPublic, false);
  const r = row(sqlite);
  assert.equal(r.is_public, 0);
  assert.match(r.background_url, /profile-media\/u1\/background/);
  assert.equal(log.r2.length, 1);
  assert.equal(h.calls.bundle + h.calls.cold + h.calls.invalidate, 0);
});

test('행 없음: Firestore 계정 정보로 is_public=0 지연 생성 후 사진 저장(자동 공개 없음)', async () => {
  const { env, sqlite, log } = makeEnv();
  const h = helpers(); const res = await build(h).upload(webpReq(), env, {}, 'avatar');
  assert.equal(res.status, 200);
  assert.equal(res.data.data.isPublic, false);
  const r = row(sqlite);
  assert.equal(r.is_public, 0); assert.equal(r.nickname, '새회원'); assert.equal(r.bio, '');
  assert.match(r.avatar_url, /profile-media\/u1\/avatar/);
  assert.equal(h.calls.firestore, 1); assert.equal(log.r2.length, 1);
  assert.equal(sqlite.prepare('SELECT COUNT(*) c FROM public_profiles').get().c, 1);
});

test('행 없음 + 계정 정보 없음/인증 거부: R2 쓰기 0·행 생성 0', async () => {
  let { env, sqlite, log } = makeEnv();
  await assert.rejects(() => build(helpers({ fetchFirestoreDocument: async () => null })).upload(webpReq(), env, {}, 'avatar'),
    (e) => e.code === 'USER_PROFILE_NOT_FOUND' && e.status === 409);
  assert.equal(log.r2.length, 0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) c FROM public_profiles').get().c, 0);
  ({ env, sqlite, log } = makeEnv());
  await assert.rejects(() => build(helpers({ requireExploreAuth: async () => { const e = new Error('no'); e.status = 401; throw e; } })).upload(webpReq(), env, {}, 'avatar'),
    (e) => e.status === 401);
  assert.equal(log.r2.length, 0);
});

test('입력 거부(타입/용량/종류): R2 쓰기 0, 기존 행 불변', async () => {
  const { env, sqlite, log } = makeEnv(); seed(sqlite, { is_public: 0 });
  const fn = build(helpers());
  const bad = webpReq(); bad.headers = { get: (k) => (k === 'Content-Type' ? 'image/png' : null) };
  await assert.rejects(() => fn.upload(bad, env, {}, 'avatar'), (e) => e.code === 'INVALID_MEDIA_TYPE');
  await assert.rejects(() => fn.upload(webpReq(800 * 1024), env, {}, 'avatar'), (e) => e.code === 'PAYLOAD_TOO_LARGE');
  await assert.rejects(() => fn.upload(webpReq(), env, {}, 'cover'), (e) => e.code === 'INVALID_MEDIA_KIND');
  assert.equal(log.r2.length, 0);
  assert.equal(row(sqlite).avatar_url, 'OLD');
});

test('동시 변경 보존: 공개↔비공개 전환·다른 필드 수정이 사진 저장에 덮이지 않음', async () => {
  // R2 put 도중 다른 요청이 비공개 전환 + 소개 수정
  let { env, sqlite } = makeEnv(); seed(sqlite, { is_public: 1 });
  env.PROFILE_MEDIA.put = async () => { sqlite.prepare("UPDATE public_profiles SET is_public=0, bio='동시소개' WHERE uid='u1'").run(); };
  let res = await build(helpers()).upload(webpReq(), env, {}, 'avatar');
  assert.equal(row(sqlite).is_public, 0); assert.equal(row(sqlite).bio, '동시소개');
  assert.equal(res.data.data.isPublic, false);
  // 반대: 비공개 → 동시 공개 전환
  ({ env, sqlite } = makeEnv()); seed(sqlite, { is_public: 0 });
  env.PROFILE_MEDIA.put = async () => { sqlite.prepare("UPDATE public_profiles SET is_public=1 WHERE uid='u1'").run(); };
  res = await build(helpers()).upload(webpReq(), env, {}, 'avatar');
  assert.equal(row(sqlite).is_public, 1); assert.equal(res.data.data.isPublic, true);
  // 행 생성 경합: 다른 요청이 먼저 공개 행을 만들면 DO NOTHING 으로 보존
  ({ env, sqlite } = makeEnv());
  const h = helpers({ fetchFirestoreDocument: async () => { seed(sqlite, { is_public: 1, nickname: '선점' }); return { nickname: '새회원' }; } });
  res = await build(h).upload(webpReq(), env, {}, 'avatar');
  assert.equal(row(sqlite).is_public, 1); assert.equal(row(sqlite).nickname, '선점');
});

test('사진 단독 저장 재시도: 같은 요청 반복해도 비공개 유지·행 1개', async () => {
  const { env, sqlite, log } = makeEnv();
  const fn = build(helpers());
  await fn.upload(webpReq(), env, {}, 'avatar');
  await fn.upload(webpReq(), env, {}, 'avatar');
  await fn.upload(webpReq(), env, {}, 'background');
  const r = row(sqlite);
  assert.equal(r.is_public, 0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) c FROM public_profiles').get().c, 1);
  assert.match(r.avatar_url, /avatar/); assert.match(r.background_url, /background/);
  assert.equal(log.r2.length, 3);
});

test('R2 실패 시 D1 사진 URL 미반영', async () => {
  const { env, sqlite } = makeEnv({ r2Fail: true }); seed(sqlite, { is_public: 0 });
  await assert.rejects(() => build(helpers()).upload(webpReq(), env, {}, 'avatar'), /r2 down/);
  assert.equal(row(sqlite).avatar_url, 'OLD'); assert.equal(row(sqlite).is_public, 0);
});

test('배치 PUT /v1/me/profile-media: 비공개/행 없음 보존·R2 전 자격 확인', async () => {
  const form = (ok = true) => ({ formData: async () => ({ get: (k) => (ok ? { arrayBuffer: async () => new ArrayBuffer(8), type: 'image/webp' } : null) }), url: 'https://x/v1/me/profile-media' });
  let { env, sqlite, log } = makeEnv(); seed(sqlite, { is_public: 0 });
  let res = await build(helpers()).batch(form(), env, {});
  assert.equal(row(sqlite).is_public, 0); assert.equal(res.data.data.isPublic, false); assert.equal(log.r2.length, 2);
  ({ env, sqlite, log } = makeEnv());
  res = await build(helpers()).batch(form(), env, {});
  assert.equal(row(sqlite).is_public, 0); assert.equal(log.r2.length, 2);
  ({ env, sqlite, log } = makeEnv());
  await assert.rejects(() => build(helpers({ fetchFirestoreDocument: async () => null })).batch(form(), env, {}), (e) => e.code === 'USER_PROFILE_NOT_FOUND');
  assert.equal(log.r2.length, 0);
  ({ env, sqlite, log } = makeEnv()); seed(sqlite, { is_public: 1 });
  const h = helpers(); res = await build(h).batch(form(), env, {});
  assert.equal(row(sqlite).is_public, 1); assert.equal(h.calls.bundle, 1);
});

test('소스 구조: R2 put 이전 자격 확인, UPDATE 에 is_public SET 없음, 패치 등록', () => {
  const up = fnText(worker, 'handleProfileMediaUpload');
  assert.ok(up.indexOf('ensureOwnProfileRowForMedia098') < up.indexOf('PROFILE_MEDIA.put'));
  assert.doesNotMatch(up, /is_public\s*=\s*1/);
  const bt = fnText(worker, 'handleProfileMediaBatchUpload248');
  assert.ok(bt.indexOf('ensureOwnProfileRowForMedia098') < bt.indexOf('PROFILE_MEDIA.put'));
  assert.doesNotMatch(bt, /is_public\s*=\s*1/);
  assert.ok(JSON.parse(readFileSync('cloudflare/explore-worker/release-patches.json', 'utf8')).patches?.includes('098-profile-media-private-safe.mjs')
    || readFileSync('cloudflare/explore-worker/release-patches.json', 'utf8').includes('098-profile-media-private-safe.mjs'));
});
