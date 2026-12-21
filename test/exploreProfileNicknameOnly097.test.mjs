// #1603 서버 097: PATCH /v1/me/profile {mode:'nickname_only'} 격리 검증.
// 실제 Worker 소스에서 함수를 추출해 node:sqlite(인메모리) + mock 으로 실행한다. 운영 D1/R2/Firestore 호출 0.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const worker = readFileSync('cloudflare/explore-worker/canonical/preview-worker.js', 'utf8');
const schema = readFileSync('cloudflare/explore-worker/scripts/fixtures/canonical-schema.sql', 'utf8');

function functionText(source, name) {
  const start = source.indexOf(`async function ${name}(`);
  assert.ok(start >= 0, `${name} missing`);
  const end = source.indexOf(`\n__name(${name}`, start);
  const next = end > 0 ? end : source.indexOf('\n}\n', start) + 2;
  return source.slice(start, next);
}

const tableDdl = (name) => {
  const m = schema.match(new RegExp(`CREATE TABLE ${name} \\([\\s\\S]*?\\);`));
  assert.ok(m, `${name} ddl`);
  return m[0];
};

function makeEnv() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(tableDdl('public_profiles'));
  sqlite.exec(tableDdl('profile_stats'));
  sqlite.exec('CREATE VIRTUAL TABLE profile_search_fts USING fts5(uid UNINDEXED, nickname, bio)');
  const log = { writes: 0, reads: 0, sql: [] };
  const bindStmt = (sql, args = []) => ({
    bind: (...a) => bindStmt(sql, a),
    sql,
    args,
    first: async () => {
      const row = sqlite.prepare(sql).get(...args) || null;
      if (/^s*UPDATE/i.test(sql)) { log.sql.push(sql); if (row) log.writes += 1; } else log.reads += 1;
      return row;
    },
    run: async () => {
      log.writes += 1; log.sql.push(sql);
      const r = sqlite.prepare(sql).run(...args);
      return { meta: { changes: Number(r.changes) } };
    },
  });
  const env = {
    DB: {
      prepare: (sql) => bindStmt(sql),
      batch: async (stmts) => { for (const s of stmts) { log.writes += 1; log.sql.push(s.sql); sqlite.prepare(s.sql).run(...s.args); } return []; },
    },
  };
  return { env, sqlite, log };
}

function seedRow(sqlite, over = {}) {
  const r = {
    uid: 'u1', nickname: '기존닉', avatar_url: 'A', bio: '소개글', is_public: 1, created_at: 1, updated_at: 2,
    handle: 'h_one', background_url: 'B', genre_override: '["pop"]', spotify_url: 'S', instagram_url: 'I', tiktok_url: 'T',
    profile_customized: 1, ...over,
  };
  sqlite.prepare(`INSERT INTO public_profiles (uid,nickname,avatar_url,bio,is_public,created_at,updated_at,handle,background_url,genre_override,spotify_url,instagram_url,tiktok_url,profile_customized)
    VALUES (@uid,@nickname,@avatar_url,@bio,@is_public,@created_at,@updated_at,@handle,@background_url,@genre_override,@spotify_url,@instagram_url,@tiktok_url,@profile_customized)`).run(r);
  sqlite.prepare('INSERT INTO profile_search_fts (uid,nickname,bio) VALUES (?,?,?)').run(r.uid, r.nickname, r.bio);
  return r;
}

function build(h) {
  const body = functionText(worker, 'handleMyProfileNicknameOnly097');
  const factory = new Function(
    'h',
    `const { throwApi, json, readExploreSharedProfileByUid247, upsertPublicProfileFromFirebase, patchPublicProfileBundle245,
      parseProfileGenres, isExploreR2CatalogEnabled066, syncExploreCatalogArtist066, invalidatePublicProfileFirstViewEdgeCache } = h;
    const __name = (f) => f;
    ${body}
    return handleMyProfileNicknameOnly097;`,
  );
  return factory(h);
}

function helpers(over = {}) {
  const calls = { invalidate: [], patch: [], patchBaseline: [], upsert: 0, artist: 0 };
  return {
    calls,
    throwApi: (code, message, status) => { const e = new Error(message); e.code = code; e.status = status; throw e; },
    json: (data, status) => ({ status, data }),
    readExploreSharedProfileByUid247: async () => null,
    upsertPublicProfileFromFirebase: async () => { calls.upsert += 1; },
    patchPublicProfileBundle245: async (env, uid, patch, prevHandle, baseline) => { calls.patch.push(patch); calls.patchBaseline.push(baseline); return null; },
    parseProfileGenres: (v) => JSON.parse(v || '[]'),
    isExploreR2CatalogEnabled066: () => true,
    syncExploreCatalogArtist066: async () => { calls.artist += 1; },
    invalidatePublicProfileFirstViewEdgeCache: async (req, refs) => { calls.invalidate.push(refs); },
    ...over,
  };
}

const auth = { uid: 'u1' };
const call = (fn, env, nickname) => fn({ url: 'https://x/v1/me/profile' }, env, {}, auth, { mode: 'nickname_only', nickname });

test('닉네임만 변경: 다른 컬럼은 동시 수정 값 그대로, FTS는 현재 bio 유지', async () => {
  const { env, sqlite, log } = makeEnv();
  seedRow(sqlite);
  const h = helpers();
  const fn = build(h);
  // 다른 요청이 소개/SNS/장르/핸들을 먼저 바꾼 상황
  sqlite.prepare("UPDATE public_profiles SET bio='새 소개', spotify_url='S2', genre_override='[\"rock\"]', handle='h_two' WHERE uid='u1'").run();
  const res = await call(fn, env, '  새   닉네임 ');
  assert.equal(res.status, 200);
  assert.equal(res.data.ok, true);
  assert.equal(res.data.data.profile.nickname, '새 닉네임');
  const row = sqlite.prepare('SELECT * FROM public_profiles WHERE uid=?').get('u1');
  assert.equal(row.nickname, '새 닉네임');
  assert.equal(row.bio, '새 소개');
  assert.equal(row.spotify_url, 'S2');
  assert.equal(row.genre_override, '["rock"]');
  assert.equal(row.handle, 'h_two');
  assert.equal(row.avatar_url, 'A');
  assert.equal(row.background_url, 'B');
  assert.equal(row.is_public, 1);
  const fts = sqlite.prepare('SELECT nickname,bio FROM profile_search_fts WHERE uid=?').all('u1');
  assert.deepEqual(fts.map((r) => ({ ...r })), [{ nickname: '새 닉네임', bio: '새 소개' }]);
  assert.ok(log.sql.some((s) => /SET nickname = \?, profile_customized = 1, updated_at = \?/.test(s)));
  assert.ok(!log.sql.some((s) => /bio = \?|handle = \?|avatar_url = \?/.test(s)), 'nickname 외 컬럼 SET 금지');
  // R2 번들 patch 는 최신 D1 행 기준(동시 수정된 bio/SNS/장르/핸들 포함)이고 baseline 은 null(patch 시점 재조회)
  assert.equal(h.calls.patch.length, 1);
  assert.equal(h.calls.patchBaseline[0], null);
  assert.equal(h.calls.patch[0].bio, '새 소개');
  assert.equal(h.calls.patch[0].socialLinks.spotify, 'S2');
  assert.deepEqual(h.calls.patch[0].genres, ['rock']);
  assert.equal(h.calls.patch[0].handle, 'h_two');
  assert.equal(h.calls.invalidate.length, 1);
  assert.equal(h.calls.artist, 1);
});

test('비공개 계정은 닉네임 수정 후에도 비공개 유지', async () => {
  const { env, sqlite } = makeEnv();
  seedRow(sqlite, { is_public: 0 });
  await call(build(helpers()), env, '비공개닉');
  assert.equal(sqlite.prepare('SELECT is_public FROM public_profiles').get().is_public, 0);
});

test('신규 닉네임 20자 초과 거부, 20자 허용, 빈 값 거부(쓰기 0)', async () => {
  const { env, sqlite, log } = makeEnv();
  seedRow(sqlite);
  const fn = build(helpers());
  await assert.rejects(() => call(fn, env, 'a'.repeat(21)), (e) => e.code === 'INVALID_NICKNAME' && e.status === 400);
  await assert.rejects(() => call(fn, env, '   '), (e) => e.code === 'INVALID_NICKNAME');
  assert.equal(log.writes, 0);
  await call(fn, env, 'b'.repeat(20));
  assert.equal(sqlite.prepare('SELECT nickname FROM public_profiles').get().nickname, 'b'.repeat(20));
});

test('기존 21~40자 닉네임은 미변경 시 보존(쓰기 0), 변경 시에는 20자 정책 적용', async () => {
  const long = 'c'.repeat(35);
  const { env, sqlite, log } = makeEnv();
  seedRow(sqlite, { nickname: long });
  const h = helpers();
  const fn = build(h);
  const res = await call(fn, env, long);
  assert.equal(res.status, 200);
  assert.equal(log.writes, 0, '미변경 no-op');
  assert.equal(sqlite.prepare('SELECT nickname FROM public_profiles').get().nickname, long);
  await assert.rejects(() => call(fn, env, 'd'.repeat(30)), (e) => e.code === 'INVALID_NICKNAME');
  assert.equal(sqlite.prepare('SELECT nickname FROM public_profiles').get().nickname, long);
});

test('공개 프로필 행 없음: 기존 upsert 경로 후 닉네임만 반영', async () => {
  const { env, sqlite } = makeEnv();
  const h = helpers({
    upsertPublicProfileFromFirebase: async () => { seedRow(sqlite, { nickname: 'fb', bio: '', handle: '', profile_customized: 0 }); },
  });
  const res = await call(build(h), env, '새회원');
  assert.equal(res.status, 200);
  const row = sqlite.prepare('SELECT nickname,profile_customized FROM public_profiles').get();
  assert.equal(row.nickname, '새회원');
  assert.equal(row.profile_customized, 1);
});

test('핸들러 분리: handleMyProfileUpdate 는 mode 만 분기하고 기존 전체 저장 코드는 불변', () => {
  const upd = functionText(worker, 'handleMyProfileUpdate');
  const iMode = upd.indexOf('handleMyProfileNicknameOnly097(request, env, cors, authContext, body)');
  const iAuth = upd.indexOf('requireExploreAuth(request)');
  const iRate = upd.indexOf('enforceUserRateLimit(env, authContext.uid, "profile"');
  const iBody = upd.indexOf('readJsonBody(request, 8192)');
  const iFull = upd.indexOf('nickname.length > 40');
  assert.ok(iAuth >= 0 && iRate > iAuth && iBody > iRate && iMode > iBody && iFull > iMode, '인증→rate limit→body→mode 분기→전체 저장 순서');
  assert.match(upd, /!mutation252 && body && Object\.prototype\.hasOwnProperty\.call\(body, "mode"\)/);
  assert.match(upd, /INVALID_PROFILE_MODE/);
  assert.match(upd, /nickname\.length > 40/, '전체 저장 40자 유지');
});

test('R2 번들: 오래된 번들이 있어도 동시 수정된 최신 D1 값이 번들에 반영(유실 없음)', async () => {
  const { env, sqlite } = makeEnv();
  seedRow(sqlite);
  const staleBundle = { body: { data: { profile: { uid: 'u1', nickname: '기존닉', bio: '소개글', handle: 'h_one', genres: ['pop'], socialLinks: { spotify: 'S' }, followerCount: 7 } } } };
  let written = null;
  // 실제 patchPublicProfileBundle245 와 같은 병합 의미: patch 시점의 번들(오래된 값) 위에 profilePatch 를 덮어씀
  const h = helpers({
    patchPublicProfileBundle245: async (e, uid, patch) => {
      const prev = staleBundle.body.data.profile;
      written = { ...prev, ...patch, socialLinks: { ...prev.socialLinks, ...patch.socialLinks } };
      return { body: { data: { profile: written } } };
    },
  });
  sqlite.prepare("UPDATE public_profiles SET bio='동시 소개', genre_override='[\"jazz\"]', spotify_url='S9' WHERE uid='u1'").run();
  const res = await call(build(h), env, '신규닉');
  assert.equal(written.nickname, '신규닉');
  assert.equal(written.bio, '동시 소개');
  assert.deepEqual(written.genres, ['jazz']);
  assert.equal(written.socialLinks.spotify, 'S9');
  assert.equal(written.followerCount, 7, '번들 고유 통계는 유지');
  assert.equal(res.data.data.profile.bio, '동시 소개');
});

test('미변경(20자 이하 동일 값): 쓰기 0·번들/무효화 호출 0, 응답은 D1 현재 행 기준 전체 형태', async () => {
  const { env, sqlite, log } = makeEnv();
  seedRow(sqlite);
  const h = helpers();
  const res = await call(build(h), env, '기존닉');
  assert.equal(log.writes, 0);
  assert.equal(h.calls.patch.length, 0);
  assert.equal(h.calls.invalidate.length, 0);
  assert.equal(res.data.data.profile.bio, '소개글');
  assert.equal(res.data.data.profile.handle, 'h_one');
});
