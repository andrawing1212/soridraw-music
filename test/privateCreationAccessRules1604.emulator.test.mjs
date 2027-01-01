// #1604 비공개 창작물 관리자 접근 축소 후보 — Firestore Emulator 격리 검증.
// 실행: loopback Emulator(demo-* 프로젝트)에서만. 운영·실계정·실데이터 접근 없음, 합성 문서만 사용한다.
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:<port> node --test test/privateCreationAccessRules1604.emulator.test.mjs
// Admin SDK(Functions)는 Rules 를 우회하므로 이 시험의 대상이 아니다. Worker 는 사용자 ID 토큰을 쓰므로 소유자 시나리오가 해당한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import {
  doc, collection, collectionGroup, query, where, orderBy, documentId, getDoc, getDocs,
  setDoc, updateDoc, deleteDoc, deleteField, writeBatch, serverTimestamp, setLogLevel,
} from 'firebase/firestore';

setLogLevel('silent');
const hostPort = String(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.match(hostPort, /^127\.0\.0\.1:\d+$/, 'run only against a loopback demo Firestore emulator');
const [HOST, PORT] = hostPort.split(':');

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const DIR = 'qa/private-creation-access-1604';
const before = read(`${DIR}/deployed-before.rules`);
const candidate = read(`${DIR}/candidate.rules`);
const main = read('firestore.rules');

const OWNER = 'owner-uid';
const ADMINS = {
  'master-uid': { role: 'admin', staffRole: 'master' },
  'staff-uid': { role: 'admin', staffRole: 'admin', adminPermissions: { userManagement: true, appSettings: true, sectionTagManagement: true, vocalManagement: true } },
  'staff-noperm-uid': { role: 'admin', staffRole: 'admin', adminPermissions: {} },
  'legacy-uid': { role: 'admin' },
};

let seq = 0;
async function withEnv(rules, fn) {
  const env = await initializeTestEnvironment({ projectId: `demo-private-1604-${process.pid}-${seq++}`, firestore: { host: HOST, port: Number(PORT), rules } });
  try { return await fn(env); } finally { await env.cleanup(); }
}
const seed = (env, entries) => env.withSecurityRulesDisabled(async (ctx) => {
  for (const [path, data] of entries) await setDoc(doc(ctx.firestore(), path), data);
});
const seedUsers = (env) => seed(env, [
  [`users/${OWNER}`, { uid: OWNER, role: 'free' }],
  ['users/other-uid', { uid: 'other-uid', role: 'free' }],
  ...Object.entries(ADMINS).map(([uid, data]) => [`users/${uid}`, { uid, ...data }]),
]);
const db = (env, uid) => (uid === 'anon' ? env.unauthenticatedContext() : env.authenticatedContext(uid, { email_verified: true })).firestore();

const song = { schemaVersion: 2, musicNote: true, recentVisible: true, v2UpdatedAtMs: 1, title: 'x' };
const bundle = () => ({ schemaVersion: 1, kind: 'musicNote', items: [], itemCount: 0, cursorCreatedAtMs: 0, hasMore: false, deletedIds: [], updatedAtMs: 1, updatedAt: serverTimestamp() });

// [라벨, 문서 경로, 데이터 생성기]
const targets = (u) => [
  ['songs', `users/${u}/songs/s1`, () => ({ ...song })],
  ['v2-playlists', `users/${u}/playlists/p1`, () => ({ name: 'x' })],
  ['v2-playlist-items', `users/${u}/playlists/p1/items/i1`, () => ({ name: 'x' })],
  ['settings', `users/${u}/settings/sections`, () => ({ name: 'x' })],
  ['favorites', `favorites/f_${u}`, () => ({ uid: u, title: 'x', memo: 'a' })],
  ['recent', `user_recent_songs/${u}`, () => ({ name: 'x' })],
  ['structures', `user_structures/${u}`, () => ({ name: 'x' })],
  ['list-cache', `user_list_caches/${u}/bundles/music_note_latest_20`, bundle],
  ['playlists', `user_playlists/${u}/lists/p1`, () => ({ name: 'x' })],
  ['playlist-items', `user_playlists/${u}/lists/p1/items/i1`, () => ({ name: 'x' })],
];

const allowed = async (promise) => {
  try { await promise; return true; } catch (error) {
    if (error?.code === 'permission-denied') return false;
    throw error;
  }
};

async function matrix(rules) {
  return withEnv(rules, async (env) => {
    await seedUsers(env);
    const out = new Map();
    const remove = (path) => env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), path)));
    for (const actor of ['anon', OWNER, 'other-uid', ...Object.keys(ADMINS)]) {
      const owners = actor in ADMINS ? [OWNER, actor] : [OWNER];
      for (const owner of owners) for (const [label, path, make] of targets(owner)) {
        const client = db(env, actor);
        const ref = doc(client, path);
        const record = async (op, promise) => out.set(`${actor}|${owner}|${label}|${op}`, await allowed(promise));
        const reset = () => seed(env, [[path, label === 'list-cache' ? { ...make(), updatedAt: new Date(0) } : make()]]);
        await reset();
        await record('get', getDoc(ref));
        await record('update', updateDoc(ref, label === 'list-cache' ? { updatedAtMs: 2, updatedAt: serverTimestamp() } : label === 'favorites' ? { memo: 'b' } : { name: 'y' }));
        await record('delete', deleteDoc(ref));
        await remove(path);
        await record('get-missing', getDoc(ref));
        await record('delete-missing', deleteDoc(ref));
        await record('create', setDoc(ref, make()));
        await reset();
        const parent = collection(client, path.slice(0, path.lastIndexOf('/')));
        if (label === 'favorites') {
          await record('list-by-uid', getDocs(query(parent, where('uid', '==', owner))));
          await record('list-all', getDocs(parent));
        } else await record('list', getDocs(parent));
      }
    }
    return out;
  });
}

test('후보 파일 정합성: 배포본 원문 고정, 후보는 main 에서 1:1 문의 블록만 뺀 것', () => {
  assert.equal(createHash('sha256').update(before).digest('hex'), '61665699c9d37790ca4ca09318b5e305b00e523e1291393aa848c7c129af0dfd');
  const start = main.indexOf('    // SORIDRAW_SUPPORT_INQUIRY_1603');
  const end = main.indexOf('    // 3. Default Deny');
  assert.ok(start > 0 && end > start);
  assert.equal(main.slice(0, start) + main.slice(end), candidate);
  assert.equal(candidate.includes('support_inquiries'), false);
  assert.equal(before.includes('support_inquiries'), false);
});

test('권한 행렬: 확장 0, 줄어드는 것은 관리자의 타인 비공개 접근뿐', async () => {
  const was = await matrix(before);
  for (const [name, rules] of [['candidate', candidate], ['main', main]]) {
    const now = await matrix(rules);
    assert.equal(now.size, was.size);
    const expanded = [...now].filter(([key, ok]) => ok && !was.get(key)).map(([key]) => key);
    assert.deepEqual(expanded, [], `${name}: 권한 확장`);
    let removed = 0;
    for (const [key, ok] of was) {
      if (!ok || now.get(key)) continue;
      removed += 1;
      const [actor, owner, , op] = key.split('|');
      assert.ok(actor in ADMINS, `${name}: 일반 계정 권한 감소 ${key}`);
      // 본인 문서에서 줄어드는 것은 "전 회원 목록"과 "없는 favorites 문서" 접근뿐(일반 회원과 같아짐).
      assert.ok(owner !== actor || /^(list|list-all|get-missing|delete-missing)$/.test(op), `${name}: 관리자 본인 권한 감소 ${key}`);
    }
    for (const [key, ok] of now) {
      const [actor, owner] = key.split('|');
      if (actor !== owner) assert.equal(ok, false, `${name}: 타인 접근 허용 ${key}`);
    }
    assert.ok(removed > 0);
    console.log(`# ${name}: cases=${now.size} removed=${removed} expanded=0`);
  }
});

test('소유자: 저장·수정·휴지통·복구·하트 해제·재저장·영구 삭제', async () => {
  await withEnv(candidate, async (env) => {
    await seedUsers(env);
    const me = db(env, OWNER);
    const note = doc(me, 'favorites', 'n1');
    await assertSucceeds(setDoc(note, { uid: OWNER, title: 'A', saved: true, updatedAtMs: 1 }));
    await assertSucceeds(updateDoc(note, { title: 'B', titleRevision: 1, updatedAtMs: 2 }));
    await assertSucceeds(updateDoc(note, { hidden: true, trashedAt: 3 }));
    await assertSucceeds(updateDoc(note, { hidden: false, trashedAt: deleteField() }));
    await assertSucceeds(updateDoc(note, { saved: false, favoriteRemoved: true }));
    await assertSucceeds(setDoc(note, { uid: OWNER, title: 'B', saved: true, favoriteRemoved: false }, { merge: true }));
    await assertSucceeds(deleteDoc(note));
    await assertSucceeds(setDoc(note, { uid: OWNER, title: 'A' }));
    await assertFails(setDoc(doc(me, 'favorites', 'n2'), { uid: 'other-uid', title: 'A' }));

    const v2 = doc(me, `users/${OWNER}/songs/s1`);
    await assertSucceeds(setDoc(v2, song));
    await assertSucceeds(updateDoc(v2, { musicNote: false }));
    await assertFails(updateDoc(v2, { legacyFavoriteId: 'forged' }));
    await assertSucceeds(deleteDoc(v2));

    const recent = doc(me, `user_recent_songs/${OWNER}`);
    await assertSucceeds(setDoc(recent, { songs: [{ id: 'a' }] }));
    await assertSucceeds(setDoc(recent, { songs: [] }, { merge: true }));
    await assertSucceeds(deleteDoc(recent));
  });
});

test('소유자 다중 기기 동기화: 변경분 조회·동기화 신호·목록 캐시·폴더·플레이리스트 batch', async () => {
  await withEnv(candidate, async (env) => {
    await seedUsers(env);
    const a = db(env, OWNER);
    const b = db(env, OWNER);
    await assertSucceeds(setDoc(doc(a, 'favorites', 'n1'), { uid: OWNER, title: 'A', updatedAtMs: 10 }));
    const delta = await assertSucceeds(getDocs(query(collection(b, 'favorites'), where('uid', '==', OWNER), where('updatedAtMs', '>', 5), orderBy('updatedAtMs', 'asc'))));
    assert.equal(delta.size, 1);
    await assertSucceeds(getDocs(query(collection(b, 'favorites'), where(documentId(), '==', 'n1'), where('uid', '==', OWNER))));
    await assertSucceeds(updateDoc(doc(a, 'users', OWNER), { syncVersions: { musicNote: 1, recentSongs: 1, library: 1, playlists: 1 }, favoriteSyncSignal: { v: 1 } }));
    await assertSucceeds(updateDoc(doc(a, 'users', OWNER), { exploreLikeSyncSignal: { version: 1, previousVersion: 0, results: [] } }));
    await assertSucceeds(getDoc(doc(b, 'users', OWNER)));

    const cache = `user_list_caches/${OWNER}/bundles/music_note_latest_20`;
    await assertSucceeds(setDoc(doc(a, cache), bundle()));
    await assertSucceeds(getDoc(doc(b, cache)));

    await assertSucceeds(setDoc(doc(a, `user_structures/${OWNER}`), { folders: ['f'] }, { merge: true }));
    await assertSucceeds(getDoc(doc(b, `user_structures/${OWNER}`)));
    await assertSucceeds(setDoc(doc(a, `users/${OWNER}/settings/sections`), { s: 1 }));

    const add = writeBatch(a);
    add.set(doc(a, `user_playlists/${OWNER}/lists/p1`), { name: 'p', itemsRevision: 1 });
    add.set(doc(a, `user_playlists/${OWNER}/lists/p1/items/i1`), { order: 1 });
    await assertSucceeds(add.commit());
    const move = writeBatch(b);
    move.delete(doc(b, `user_playlists/${OWNER}/lists/p1/items/i1`));
    move.set(doc(b, `user_playlists/${OWNER}/lists/p2`), { name: 'q', itemsRevision: 1 });
    move.set(doc(b, `user_playlists/${OWNER}/lists/p2/items/i1`), { order: 1 });
    await assertSucceeds(move.commit());
    assert.equal((await assertSucceeds(getDocs(collection(a, `user_playlists/${OWNER}/lists`)))).size, 2);
    assert.equal((await assertSucceeds(getDocs(collection(a, `user_playlists/${OWNER}/lists/p2/items`)))).size, 1);
  });
});

for (const [kind, data] of [
  ['suno_shares', { ownerUid: OWNER, trackId: 't', title: 'x', isPublic: true }],
  ['music_note_shares', { ownerUid: OWNER, title: 'x', isPublic: true, songs: [{ id: 'a' }] }],
]) {
  test(`공개·공유·공유 철회: ${kind}`, async () => {
    await withEnv(candidate, async (env) => {
      await seedUsers(env);
      const me = db(env, OWNER);
      const path = `${kind}/sh1`;
      await assertSucceeds(setDoc(doc(me, path), data));
      await assertSucceeds(getDoc(doc(db(env, 'anon'), path)));
      await assertSucceeds(getDoc(doc(db(env, 'other-uid'), path)));
      await assertFails(updateDoc(doc(db(env, 'other-uid'), path), { isPublic: false }));
      await assertSucceeds(updateDoc(doc(me, path), { isPublic: false }));
      await assertFails(getDoc(doc(db(env, 'anon'), path)));
      await assertFails(getDoc(doc(db(env, 'other-uid'), path)));
      await assertSucceeds(getDoc(doc(me, path)));
      await assertSucceeds(updateDoc(doc(me, path), { isPublic: true }));
      // 공유 운영 관리(관리자 내림)는 이번 범위에서 바꾸지 않는다.
      await assertSucceeds(updateDoc(doc(db(env, 'master-uid'), path), { isPublic: false }));
      await assertSucceeds(deleteDoc(doc(me, path)));
    });
  });
}

test('공개 트랙과 좋아요: 공개 조회·철회', async () => {
  await withEnv(candidate, async (env) => {
    await seedUsers(env);
    const me = db(env, OWNER);
    const other = db(env, 'other-uid');
    const track = `suno_tracks/${OWNER}/tracks/t1`;
    await assertSucceeds(setDoc(doc(me, track), { isPublic: true }));
    await assertSucceeds(getDoc(doc(other, track)));
    await assertSucceeds(getDocs(query(collectionGroup(other, 'tracks'), where('isPublic', '==', true))));
    await assertSucceeds(updateDoc(doc(me, track), { isPublic: false }));
    await assertFails(getDoc(doc(other, track)));
    await assertFails(getDoc(doc(db(env, 'master-uid'), track)));
    await assertSucceeds(setDoc(doc(other, 'playlist_likes/g1/users/other-uid'), { at: 1 }));
    await assertSucceeds(setDoc(doc(other, 'playlist_like_counts/g1'), { count: 1 }));
    await assertSucceeds(deleteDoc(doc(other, 'playlist_likes/g1/users/other-uid')));
  });
});

test('정상 운영 관리 기능과 서버 전용 경로는 그대로', async () => {
  await withEnv(candidate, async (env) => {
    await seedUsers(env);
    await seed(env, [['admin_permission_audit/a1', { a: 1 }], ['user_api_keys/x', { a: 1 }]]);
    const master = db(env, 'master-uid');
    const staff = db(env, 'staff-uid');
    const noPerm = db(env, 'staff-noperm-uid');
    for (const admin of [master, staff, db(env, 'legacy-uid')]) {
      await assertSucceeds(getDoc(doc(admin, 'users', OWNER)));
      await assertSucceeds(getDocs(collection(admin, 'users')));
      await assertSucceeds(updateDoc(doc(admin, 'users', OWNER), { role: 'pro' }));
      await assertSucceeds(setDoc(doc(admin, 'app_settings', 'navigation_visibility'), { a: 1 }));
      await assertSucceeds(setDoc(doc(admin, 'section_tags', 't1'), { a: 1 }));
      await assertSucceeds(setDoc(doc(admin, 'vocalTones', 'v1'), { a: 1 }));
      await assertFails(getDoc(doc(admin, 'user_api_keys', 'x')));
    }
    await assertSucceeds(getDoc(doc(master, 'admin_permission_audit', 'a1')));
    await assertFails(getDoc(doc(staff, 'admin_permission_audit', 'a1')));
    await assertFails(getDocs(collection(noPerm, 'users')));
    await assertSucceeds(getDoc(doc(noPerm, 'app_settings', 'private_setting')));
  });
});
