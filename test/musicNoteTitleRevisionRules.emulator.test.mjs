// #1603 제목 전용 단조 revision(titleRevision) Rules 후보 — Firestore Emulator 격리 검증.
// 실행: loopback Emulator(demo-* 프로젝트)에서만. 운영·실계정·실데이터 접근 없음, 합성 문서만 사용한다.
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:<port> node --test test/musicNoteTitleRevisionRules.emulator.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, deleteField } from 'firebase/firestore';
import { buildTitleRevisionCandidateRules, CURRENT_FAVORITES_BLOCK, CANDIDATE_FAVORITES_BLOCK } from '../qa/music-note-title-revision/titleRevisionRules.mjs';

const hostPort = String(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.match(hostPort, /^127\.0\.0\.1:\d+$/, 'run only against a loopback demo Firestore emulator');
const [HOST, PORT] = hostPort.split(':');
// firestore.rules 에는 후보(titleRevision 강제)가 통합돼 있다. 기준선(통합 전 Rules)은 통합본의 favorites 블록 하나만
// 기존 블록으로 되돌려 복원하고, 통합본이 후보 빌더 결과와 바이트 동일한지 먼저 확인한다.
const integratedRules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const integratedAt = integratedRules.indexOf(CANDIDATE_FAVORITES_BLOCK);
assert.ok(integratedAt >= 0 && integratedRules.indexOf(CANDIDATE_FAVORITES_BLOCK, integratedAt + 1) < 0, 'firestore.rules 에 후보 favorites 블록이 정확히 1개 통합돼 있어야 한다');
const currentRules = integratedRules.replace(CANDIDATE_FAVORITES_BLOCK, CURRENT_FAVORITES_BLOCK);
const candidateRules = buildTitleRevisionCandidateRules(currentRules);
assert.equal(candidateRules, integratedRules, '통합된 firestore.rules 는 후보 빌더 결과와 정확히 같아야 한다');

const makeEnv = (projectId, rules) => initializeTestEnvironment({ projectId, firestore: { host: HOST, port: Number(PORT), rules } });
const OWNER = 'owner-uid';
const seedSong = async (env, id, fields = {}) => env.withSecurityRulesDisabled(async (ctx) => {
  await setDoc(doc(ctx.firestore(), 'favorites', id), { uid: OWNER, title: 'A', koreanTitle: 'A', englishTitle: '', memo: 'm0', ...fields });
});
const serverDoc = async (env, id) => {
  let data;
  await env.withSecurityRulesDisabled(async (ctx) => { data = (await getDoc(doc(ctx.firestore(), 'favorites', id))).data(); });
  return data;
};
// 같은 계정의 서로 다른 두 기기 = 서로 다른 인증 컨텍스트/연결(요청은 서버에서 순차 판정)
const device = (env) => env.authenticatedContext(OWNER).firestore();
const song = (db, id) => doc(db, 'favorites', id);

test('후보 Rules: 같은 문서 비교만 사용하고 Rules 종속 읽기(get/exists)를 추가하지 않는다', () => {
  const block = candidateRules.slice(candidateRules.indexOf('SORIDRAW_MUSIC_NOTE_TITLE_REVISION_1603'));
  const favorites = block.slice(0, block.indexOf('\n    }\n') + 7);
  assert.ok(!/\b(get|exists|getAfter|existsAfter)\(\/databases/.test(favorites), 'favorites 블록에 문서 읽기 호출 없음');
  assert.ok(/noteTitleKeysChanged/.test(favorites) && /titleRevision/.test(favorites));
  // 현재 favorites 블록 이외의 Rules 는 그대로다.
  assert.equal(candidateRules.replace(/\/\/ Favorites collection[\s\S]*?\n    }\n/, ''), currentRules.replace(/\/\/ Favorites collection[\s\S]*?\n    }\n/, ''));
});

test('기준선(현재 Rules): 이전 요청이 늦게 도착하면 타기기 제목을 무조건 덮어쓴다 — 문제 재현', async () => {
  const env = await makeEnv('demo-sd316-baseline', currentRules);
  try {
    await seedSong(env, 's1');
    const b = device(env), a = device(env);
    await assertSucceeds(updateDoc(song(b, 's1'), { title: 'Z', koreanTitle: 'Z' }));
    await assertSucceeds(updateDoc(song(a, 's1'), { title: 'X', koreanTitle: 'X' })); // 늦게 도착한 이전 요청
    assert.equal((await serverDoc(env, 's1')).title, 'X', 'Z 가 소실됨(현재 Rules 의 성질)');
  } finally { await env.cleanup(); }
});

test('후보 Rules', async (t) => {
  const env = await makeEnv('demo-sd316-candidate', candidateRules);
  try {
    // owner 의 users 문서가 없어도 소유자 경로는 통과해야 한다 = Rules 종속 읽기 없음의 간접 증거
    await t.test('정상 증분: revision 없는 기존 문서 → 제목 변경은 titleRevision 1 로 W1 성공', async () => {
      await seedSong(env, 'n1');
      await assertSucceeds(updateDoc(song(device(env), 'n1'), { title: 'B', koreanTitle: 'B', titleRevision: 1 }));
      const d = await serverDoc(env, 'n1');
      assert.deepEqual([d.title, d.titleRevision], ['B', 1]);
      await assertSucceeds(updateDoc(song(device(env), 'n1'), { title: 'C', titleRevision: 2 }));
      assert.equal((await serverDoc(env, 'n1')).titleRevision, 2);
    });

    await t.test('이전 요청 지연 → 타기기 저장 → 이전 요청 도착: 거절, 타기기 제목 유지', async () => {
      await seedSong(env, 'd1', { titleRevision: 4 });
      const b = device(env), a = device(env);
      await assertSucceeds(updateDoc(song(b, 'd1'), { title: 'Z', koreanTitle: 'Z', titleRevision: 5 }));
      await assertFails(updateDoc(song(a, 'd1'), { title: 'X', koreanTitle: 'X', titleRevision: 5 })); // base 4 에서 만든 늦은 요청
      const d = await serverDoc(env, 'd1');
      assert.deepEqual([d.title, d.titleRevision], ['Z', 5]);
    });

    await t.test('동일 base 동시 요청: 먼저 승인된 저장만 성공', async () => {
      await seedSong(env, 'c1', { titleRevision: 7 });
      const writers = ['P', 'Q', 'R'].map((v) => updateDoc(song(device(env), 'c1'), { title: v, titleRevision: 8 }));
      const results = await Promise.allSettled(writers);
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
      const d = await serverDoc(env, 'c1');
      assert.equal(d.titleRevision, 8);
      assert.ok(['P', 'Q', 'R'].includes(d.title));
    });

    await t.test('ACK 유실/중복: 같은 요청 재전송은 멱등 통과(서버 불변), 다른 기기가 덮은 뒤 재전송은 거절', async () => {
      await seedSong(env, 'k1', { titleRevision: 1 });
      const a = device(env);
      await assertSucceeds(updateDoc(song(a, 'k1'), { title: 'X', titleRevision: 2 }));
      await assertSucceeds(updateDoc(song(a, 'k1'), { title: 'X', titleRevision: 2 })); // ACK 유실 재전송: 값·revision 불변
      assert.deepEqual([(await serverDoc(env, 'k1')).title, (await serverDoc(env, 'k1')).titleRevision], ['X', 2]);
      await assertSucceeds(updateDoc(song(device(env), 'k1'), { title: 'Y', titleRevision: 3 }));
      await assertFails(updateDoc(song(a, 'k1'), { title: 'X', titleRevision: 2 })); // 이미 Y 가 승인됨
      assert.equal((await serverDoc(env, 'k1')).title, 'Y');
    });

    await t.test('구버전 무조건 제목 쓰기(revision 없음)·revision 후퇴·건너뛰기·비정수는 거절', async () => {
      await seedSong(env, 'o1', { titleRevision: 3 });
      const a = device(env);
      await assertFails(updateDoc(song(a, 'o1'), { title: 'old-client' }));
      await assertFails(updateDoc(song(a, 'o1'), { title: 'old-client', titleRevision: 3 }));
      await assertFails(updateDoc(song(a, 'o1'), { title: 'old-client', titleRevision: 2 }));
      await assertFails(updateDoc(song(a, 'o1'), { title: 'old-client', titleRevision: 5 }));
      await assertFails(updateDoc(song(a, 'o1'), { title: 'old-client', titleRevision: '4' }));
      await assertFails(updateDoc(song(a, 'o1'), { title: 'old-client', titleRevision: 4.5 }));
      await assertFails(updateDoc(song(a, 'o1'), { title: deleteField() }));
      await assertFails(updateDoc(song(a, 'o1'), { displayGenre: null })); // 키 추가도 제목 변경
      assert.deepEqual([(await serverDoc(env, 'o1')).title, (await serverDoc(env, 'o1')).titleRevision], ['A', 3]);
    });

    await t.test('비제목 저장(메모/잠금/숨김/가사 등)은 revision 없이 그대로 통과, revision 후퇴·건너뛰기만 거절', async () => {
      await seedSong(env, 'm1', { titleRevision: 2 });
      const a = device(env);
      await assertSucceeds(updateDoc(song(a, 'm1'), { memo: 'm1', isLocked: true, updatedAtMs: 10 }));
      await assertSucceeds(updateDoc(song(a, 'm1'), { hidden: true, favoriteHidden: true, trashedAt: 11 }));
      await assertSucceeds(updateDoc(song(a, 'm1'), { lyrics: { korean: '가사' }, appliedKeywords: { x: 1 } }));
      await assertFails(updateDoc(song(a, 'm1'), { memo: 'm2', titleRevision: 1 }));
      await assertFails(updateDoc(song(a, 'm1'), { memo: 'm2', titleRevision: 9 }));
      const d = await serverDoc(env, 'm1');
      assert.deepEqual([d.memo, d.titleRevision, d.title], ['m1', 2, 'A']);
    });

    await t.test('혼합 patch: 제목+메모는 revision 이 맞아야 하며 어긋나면 메모까지 전부 거절(원자적)', async () => {
      await seedSong(env, 'x1', { titleRevision: 1 });
      const a = device(env);
      await assertFails(updateDoc(song(a, 'x1'), { title: 'T', memo: 'mixed' }));
      assert.deepEqual([(await serverDoc(env, 'x1')).memo, (await serverDoc(env, 'x1')).title], ['m0', 'A']);
      await assertSucceeds(updateDoc(song(a, 'x1'), { title: 'T', memo: 'mixed', titleRevision: 2, searchTokens: ['t'] }));
      assert.deepEqual([(await serverDoc(env, 'x1')).memo, (await serverDoc(env, 'x1')).title], ['mixed', 'T']);
    });

    await t.test('이전 전체 문서 스냅샷으로 setDoc 해도 제목/revision 롤백은 거절', async () => {
      await seedSong(env, 'f1', { titleRevision: 5, title: 'NEW' });
      const stale = { uid: OWNER, title: 'OLD', koreanTitle: 'OLD', englishTitle: '', memo: 'm0', titleRevision: 4 };
      await assertFails(setDoc(song(device(env), 'f1'), stale));
      assert.deepEqual([(await serverDoc(env, 'f1')).title, (await serverDoc(env, 'f1')).titleRevision], ['NEW', 5]);
    });

    await t.test('다른 계정은 소유자 문서를 바꿀 수 없고, 관리자 경로도 같은 revision 규칙을 따른다', async () => {
      await seedSong(env, 'a1', { titleRevision: 1 });
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'users', 'admin-uid'), { uid: 'admin-uid', role: 'admin', accountStatus: 'active' });
      });
      const other = env.authenticatedContext('other-uid').firestore();
      await assertFails(updateDoc(song(other, 'a1'), { title: 'hijack', titleRevision: 2 }));
      const admin = env.authenticatedContext('admin-uid').firestore();
      await assertFails(updateDoc(song(admin, 'a1'), { title: 'admin-edit' }));
      await assertSucceeds(updateDoc(song(admin, 'a1'), { title: 'admin-edit', titleRevision: 2 }));
    });

    await t.test('공유 읽기 전용 사본(explore_shared_ + sharedReadOnly)은 원작자의 새 제목으로 전체 재저장(setDoc merge)이 계속 가능', async () => {
      await seedSong(env, 'explore_shared_u_t1', { sharedReadOnly: true, title: 'creator-old' });
      await assertSucceeds(setDoc(song(device(env), 'explore_shared_u_t1'), { uid: OWNER, sharedReadOnly: true, title: 'creator-new' }, { merge: true }));
      assert.equal((await serverDoc(env, 'explore_shared_u_t1')).title, 'creator-new');
      // 일반 곡에는 이 예외가 적용되지 않는다.
      await seedSong(env, 'sh2');
      await assertFails(setDoc(song(device(env), 'sh2'), { uid: OWNER, title: 'x' }, { merge: true }));
    });

    await t.test('sharedReadOnly 자기 부여 우회 차단: 일반 곡(자동 ID)에 스스로 켜도 revision 없는 제목 쓰기는 거절', async () => {
      await seedSong(env, 'AutoId20charsxxxxxx1', { titleRevision: 2 });
      const a = device(env);
      // 켜는 쓰기 자체는 제목을 안 바꾸므로 통과할 수 있다(문서 ID 가 일반 곡이라 면제가 성립하지 않는다).
      await assertSucceeds(updateDoc(song(a, 'AutoId20charsxxxxxx1'), { sharedReadOnly: true }));
      await assertFails(updateDoc(song(a, 'AutoId20charsxxxxxx1'), { title: 'bypass' }));
      await assertFails(setDoc(song(a, 'AutoId20charsxxxxxx1'), { uid: OWNER, sharedReadOnly: true, title: 'bypass' }, { merge: true }));
      assert.deepEqual([(await serverDoc(env, 'AutoId20charsxxxxxx1')).title, (await serverDoc(env, 'AutoId20charsxxxxxx1')).titleRevision], ['A', 2]);
      // 공유 사본 ID 라도 저장돼 있는 문서가 sharedReadOnly 가 아니면(일반 곡이 같은 ID 로 있는 경우) 면제되지 않는다.
      await seedSong(env, 'explore_shared_u_t2', { titleRevision: 1 });
      await assertFails(setDoc(song(a, 'explore_shared_u_t2'), { uid: OWNER, sharedReadOnly: true, title: 'x' }, { merge: true }));
    });

    await t.test('create 검증: titleRevision 은 없거나 0 이상의 정수. 비정수·음수로 문서를 잠그는 생성은 거절', async () => {
      const a = device(env);
      await assertSucceeds(setDoc(song(a, 'cr1'), { uid: OWNER, title: 't' }));
      await assertSucceeds(setDoc(song(a, 'cr2'), { uid: OWNER, title: 't', titleRevision: 0 }));
      await assertFails(setDoc(song(a, 'cr3'), { uid: OWNER, title: 't', titleRevision: 'x' }));
      await assertFails(setDoc(song(a, 'cr4'), { uid: OWNER, title: 't', titleRevision: -1 }));
      await assertFails(setDoc(song(a, 'cr5'), { uid: OWNER, title: 't', titleRevision: 1.5 }));
      await assertFails(setDoc(song(a, 'cr6'), { uid: OWNER, title: 't', titleRevision: null }));
      // 이후 정상 update 는 잠기지 않는다.
      await assertSucceeds(updateDoc(song(a, 'cr1'), { title: 'u', titleRevision: 1 }));
    });

    await t.test('이미 비정수 revision 으로 저장된 문서(과거 잘못된 값)는 올바른 정수로 고치는 쓰기가 통과해 잠기지 않는다', async () => {
      await seedSong(env, 'bad1', { titleRevision: 'oops' });
      const a = device(env);
      await assertFails(updateDoc(song(a, 'bad1'), { memo: 'x' })); // 요청이 비정수를 유지하면 거절
      await assertSucceeds(updateDoc(song(a, 'bad1'), { memo: 'x', titleRevision: 0 })); // 정수로 교정
      await assertSucceeds(updateDoc(song(a, 'bad1'), { title: 'ok', titleRevision: 1 }));
    });

    await t.test('제거(하트 취소)된 곡을 하트로 다시 저장하는 setDoc merge(Studio 제목 포함)는 revision 없이 통과, 제거 상태 유지 제목 쓰기는 거절', async () => {
      await seedSong(env, 'rm1', { titleRevision: 3, favoriteRemoved: true, saved: false, title: 'old' });
      const a = device(env);
      await assertFails(updateDoc(song(a, 'rm1'), { title: 'stale-while-removed' })); // 제거 상태 유지
      await assertFails(updateDoc(song(a, 'rm1'), { title: 'x', favoriteRemoved: true, saved: false, titleRevision: 9 }));
      await assertSucceeds(setDoc(song(a, 'rm1'), { uid: OWNER, title: 'studio-title', favoriteRemoved: false, saved: true }, { merge: true }));
      const d = await serverDoc(env, 'rm1');
      assert.deepEqual([d.title, d.titleRevision, d.saved], ['studio-title', 3, true]);
      // 복원된 뒤에는 다시 revision 조건이 적용된다.
      await assertFails(updateDoc(song(a, 'rm1'), { title: 'after' }));
      // 복원 전이로 revision 을 후퇴·건너뛰게 할 수 없다.
      await seedSong(env, 'rm2', { titleRevision: 3, favoriteRemoved: true, saved: false });
      await assertFails(setDoc(song(a, 'rm2'), { uid: OWNER, title: 'x', favoriteRemoved: false, saved: true, titleRevision: 1 }, { merge: true }));
      await assertFails(setDoc(song(a, 'rm2'), { uid: OWNER, title: 'x', favoriteRemoved: false, saved: true, titleRevision: 8 }, { merge: true }));
    });

    await t.test('휴지통(hidden/trashedAt/deletedAt만 설정, favoriteRemoved 없음)에 있는 곡을 Studio 하트 setDoc merge(제목 포함)로 복원하는 전이는 통과, 휴지통 상태 유지·revision 후퇴/건너뛰기·살아있는 곡의 제목 덮어쓰기는 거절', async () => {
      const trashed = { titleRevision: 3, title: 'old', hidden: true, favoriteHidden: true, deletedAt: 5, trashedAt: 5 };
      const studio = { uid: OWNER, title: 'studio-title', koreanTitle: 'studio-title', hidden: false, favoriteHidden: false, deletedAt: null, trashedAt: null, favoriteRemoved: false, saved: true };
      const a = device(env);
      await seedSong(env, 'tz1', trashed);
      await assertSucceeds(setDoc(song(a, 'tz1'), studio, { merge: true }));
      const d = await serverDoc(env, 'tz1');
      assert.deepEqual([d.title, d.titleRevision, d.hidden, d.trashedAt], ['studio-title', 3, false, null]);
      // 복원된 뒤에는 다시 revision 조건이 적용된다(살아있는 곡의 revision 없는 제목 쓰기는 거절).
      await assertFails(setDoc(song(a, 'tz1'), { ...studio, title: 'again' }, { merge: true }));
      // 휴지통 상태를 유지한 채(복원 아님) 제목만 바꾸는 쓰기는 거절. 일부 필드만 풀어도 복원이 아니다.
      await seedSong(env, 'tz2', trashed);
      await assertFails(updateDoc(song(a, 'tz2'), { title: 'x' }));
      await assertFails(setDoc(song(a, 'tz2'), { ...studio, trashedAt: 6, hidden: true, favoriteHidden: true, deletedAt: 6 }, { merge: true }));
      await assertFails(setDoc(song(a, 'tz2'), { ...studio, trashedAt: 5 }, { merge: true }));
      await assertFails(setDoc(song(a, 'tz2'), { ...studio, hidden: true }, { merge: true }));
      await assertFails(setDoc(song(a, 'tz2'), { ...studio, favoriteHidden: true }, { merge: true }));
      await assertFails(setDoc(song(a, 'tz2'), { ...studio, deletedAt: 5 }, { merge: true }));
      // 복원 전이로 revision 을 후퇴·건너뛰게 할 수 없고, 비정수도 거절
      await assertFails(setDoc(song(a, 'tz2'), { ...studio, titleRevision: 1 }, { merge: true }));
      await assertFails(setDoc(song(a, 'tz2'), { ...studio, titleRevision: 8 }, { merge: true }));
      await assertFails(setDoc(song(a, 'tz2'), { ...studio, titleRevision: 'x' }, { merge: true }));
      assert.deepEqual([(await serverDoc(env, 'tz2')).title, (await serverDoc(env, 'tz2')).titleRevision], ['old', 3]);
      // 살아있는 곡(휴지통·제거 아님)의 서로 다른 제목 setDoc merge 는 면제되지 않는다.
      await seedSong(env, 'tz3', { titleRevision: 3, title: 'music-note-edited' });
      await assertFails(setDoc(song(a, 'tz3'), studio, { merge: true }));
      assert.equal((await serverDoc(env, 'tz3')).title, 'music-note-edited');
      // 휴지통 문서에서 이미 revision +1 이 반영된 복원(클라이언트가 base+1 을 함께 보낸 경우)도 통과
      await seedSong(env, 'tz4', trashed);
      await assertSucceeds(setDoc(song(a, 'tz4'), { ...studio, titleRevision: 4 }, { merge: true }));
    });

    await t.test('휴지통 이동 같은 제거 성격 쓰기에 제목이 섞이면 revision 이 있어야 하며(클라이언트가 함께 싣는다) 없으면 거절', async () => {
      await seedSong(env, 'tr1', { titleRevision: 1 });
      const a = device(env);
      await assertFails(updateDoc(song(a, 'tr1'), { hidden: true, favoriteHidden: true, trashedAt: 5, title: 'with-title' }));
      await assertSucceeds(updateDoc(song(a, 'tr1'), { hidden: true, favoriteHidden: true, trashedAt: 5, title: 'with-title', titleRevision: 2 }));
    });

    await t.test('제목 불변 + revision +1 은 허용(의도된 동작): 서버와 같은 제목 재입력이 거절돼 분류 읽기·실패 문구가 생기지 않게 한다', async () => {
      await seedSong(env, 'ub1', { titleRevision: 4, title: 'same' });
      const a = device(env);
      await assertSucceeds(updateDoc(song(a, 'ub1'), { title: 'same', titleRevision: 5 }));
      await assertSucceeds(updateDoc(song(a, 'ub1'), { memo: 'm', titleRevision: 5 }));
      await assertFails(updateDoc(song(a, 'ub1'), { memo: 'm2', titleRevision: 7 }));
    });

    await t.test('삭제 후 같은 ID 재생성: revision 이 초기화되는 알려진 잔여 위험(문서화)', async () => {
      await seedSong(env, 'r1', { titleRevision: 6, title: 'before' });
      const a = device(env);
      await assertSucceeds(deleteDoc(song(a, 'r1')));
      await assertSucceeds(setDoc(song(a, 'r1'), { uid: OWNER, title: 'recreated', titleRevision: 0 }));
      // base 5 에서 만든 늦은 요청(rev 6)은 거절되지만, base 0 에서 만든 늦은 요청(rev 1)은 통과한다 = 잔여 위험.
      await assertFails(updateDoc(song(a, 'r1'), { title: 'late-old', titleRevision: 6 }));
      await assertSucceeds(updateDoc(song(a, 'r1'), { title: 'late-base0', titleRevision: 1 }));
    });
  } finally { await env.cleanup(); }
});
