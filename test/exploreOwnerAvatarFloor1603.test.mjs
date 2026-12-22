// #1603 #2159 범위 보완: 새로고침 후 공개곡 카드 owner 아바타에 옛 사진이 되돌아오지 않는다(하한 영속화). 실제 모듈 함수 호출.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

let JSDOM = null;
try { ({ JSDOM } = await import('jsdom')); } catch { /* skip */ }
const skip = JSDOM ? false : 'jsdom 미설치';
const code = JSDOM ? (await build({ entryPoints: ['src/services/exploreProfileAvatarPatch.ts'], bundle: true, write: false, format: 'esm', platform: 'node' })).outputFiles[0].text : '';
if (JSDOM) Object.defineProperty(globalThis, 'localStorage', { value: new JSDOM('', { url: 'http://localhost/' }).window.localStorage, configurable: true });
let n = 0;
// "새로고침" = 모듈을 새 인스턴스로 다시 로드(메모리 상태 소실, localStorage는 유지)
const loadFresh = () => import(`data:text/javascript;base64,${Buffer.from(code + `\n// ${n++}`).toString('base64')}`);

const A = (v) => `https://api/v1/profile-media/u1/avatar?v=${v}`;

test('새로고침 후에도 공개곡 카드의 옛 owner 아바타(v=100)가 저장한 새 사진(v=200)으로 대체된다', { skip }, async () => {
  localStorage.clear();
  (await loadFresh()).registerOwnerAvatarPatch('u1', A(200)); // 마이페이지 저장
  const afterRefresh = await loadFresh();
  assert.equal(afterRefresh.resolveOwnerAvatarFloorUrl('u1', A(100)), A(200)); // 캐시된 카드 row
  assert.equal(afterRefresh.resolveOwnerAvatarFloorUrl('u1', ''), A(200)); // 아바타 없는 옛 row
  assert.equal(afterRefresh.resolveOwnerAvatarFloorUrl('u1', A(200)), A(200));
});

test('다른 기기의 더 새 사진(v=300)은 허용하고 하한을 올리며, 이후 겹쳐 도착한 v=200은 거부', { skip }, async () => {
  localStorage.clear();
  (await loadFresh()).registerOwnerAvatarPatch('u1', A(200));
  const m = await loadFresh();
  assert.equal(m.resolveOwnerAvatarFloorUrl('u1', A(300)), A(300));
  assert.equal(m.resolveOwnerAvatarFloorUrl('u1', A(200)), A(300)); // 겹친 늦은 응답
  assert.equal((await loadFresh()).resolveOwnerAvatarFloorUrl('u1', A(250)), A(300)); // 새로고침 후에도 상승한 하한 유지
  m.registerOwnerAvatarPatch('u1', A(150)); // 감소 금지
  assert.equal(m.resolveOwnerAvatarFloorUrl('u1', A(100)), A(300));
});

test('다른 UID 곡·하한 없는 계정은 영향 없음, 손상된 저장값은 무시', { skip }, async () => {
  localStorage.clear();
  (await loadFresh()).registerOwnerAvatarPatch('u1', A(200));
  const m = await loadFresh();
  assert.equal(m.resolveOwnerAvatarFloorUrl('u2', 'https://x/other.webp'), 'https://x/other.webp');
  assert.equal(m.resolveOwnerAvatarFloorUrl('u2', ''), null);
  localStorage.setItem('soridraw:own-avatar-floor:1603', '{broken');
  assert.equal((await loadFresh()).resolveOwnerAvatarFloorUrl('u1', A(100)), A(100));
});

test('공개곡 카드 정규화(normalizeTrack)와 본인 편집 저장이 하한을 사용', () => {
  const page = readFileSync('src/pages/ExplorePage.tsx', 'utf8');
  assert.ok(page.includes("avatarUrl: resolveOwnerAvatarFloorUrl(safeText(row.ownerUid ?? row.owner_uid)"));
  assert.ok(page.includes('registerOwnerAvatarPatch(nextProfile.uid, nextProfile.avatarUrl)'));
  const my = readFileSync('src/services/exploreProfileFirstViewService.ts', 'utf8');
  assert.ok(my.includes('registerOwnerAvatarPatch(uid, avatarUrl)'));
});

// 재검토(세션 262) 차단: 버전 없는 등록이 숫자 하한을 지우지 않는다 / 항목 상한 초과에서도 동작. preserveOwnerAvatarAfterPatch 실제 호출.
const data = (uid, avatarUrl) => ({ profile: { uid, avatarUrl }, tracks: [{ ownerUid: uid, ownerAvatarUrl: avatarUrl }] });

test('버전 없는 등록 뒤에도 숫자 하한(v=200) 유지, 이후 더 큰 v(300)는 반영', { skip }, async () => {
  localStorage.clear();
  const m = await loadFresh();
  m.registerOwnerAvatarPatch('u1', A(200));
  m.registerOwnerAvatarPatch('u1', 'https://x/no-version.webp'); // v 없음 → 하한 유지
  assert.equal(m.preserveOwnerAvatarAfterPatch(data('u1', A(100))).profile.avatarUrl, A(200));
  assert.equal(m.preserveOwnerAvatarAfterPatch(data('u1', A(300))).profile.avatarUrl, A(300));
  assert.equal(m.preserveOwnerAvatarAfterPatch(data('u1', A(250))).profile.avatarUrl, A(300));
});

test('UID 항목 상한(최근 5개) 초과: 오래된 UID는 제거돼 최신 응답을 그대로 신뢰, 최근 UID 보호는 유지, 저장 키도 5개 이하', { skip }, async () => {
  localStorage.clear();
  const m = await loadFresh();
  for (let i = 1; i <= 7; i++) m.registerOwnerAvatarPatch(`user${i}`, `https://api/v1/profile-media/user${i}/avatar?v=200`);
  const old = `https://api/v1/profile-media/user1/avatar?v=100`;
  assert.equal(m.preserveOwnerAvatarAfterPatch(data('user1', old)).profile.avatarUrl, old); // 제거됨 → 응답 신뢰
  assert.equal(m.preserveOwnerAvatarAfterPatch(data('user7', 'https://api/v1/profile-media/user7/avatar?v=100')).profile.avatarUrl, 'https://api/v1/profile-media/user7/avatar?v=200');
  assert.ok(Object.keys(JSON.parse(localStorage.getItem('soridraw:own-avatar-floor:1603'))).length <= 5);
  // 새로고침 후에도 상한 유지
  const r = await loadFresh();
  assert.equal(r.preserveOwnerAvatarAfterPatch(data('user2', 'https://api/v1/profile-media/user2/avatar?v=100')).profile.avatarUrl, 'https://api/v1/profile-media/user2/avatar?v=100');
});

// 세션 263 검토: 복원 상한·형식 검증, 버전 없는 하한의 승격
const KEY = 'soridraw:own-avatar-floor:1603';
const entry = (i, v = 200) => [`user${i}`, { url: `https://api/v1/profile-media/user${i}/avatar?v=${v}`, v }];

test('과대 저장값 주입: 6개 이상 항목은 복원 5개까지만, 새로고침 직후에도 상한 유지', { skip }, async () => {
  localStorage.clear();
  localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((i) => entry(i)))));
  const m = await loadFresh();
  const kept = [1, 2, 3, 4, 5, 6, 7].filter((i) => m.preserveOwnerAvatarAfterPatch(data(`user${i}`, `https://api/v1/profile-media/user${i}/avatar?v=100`)).profile.avatarUrl.endsWith('v=200'));
  assert.equal(kept.length, 5);
  m.registerOwnerAvatarPatch('user9', 'https://api/v1/profile-media/user9/avatar?v=200'); // 저장 시 다시 상한 5
  assert.ok(Object.keys(JSON.parse(localStorage.getItem(KEY))).length <= 5);
});

test('저장 문자열 4KB 초과·UID/URL 과대·비유한 v는 무시', { skip }, async () => {
  localStorage.clear();
  localStorage.setItem(KEY, JSON.stringify({ u1: { url: `https://api/${'x'.repeat(5000)}?v=200`, v: 200 } }));
  assert.equal((await loadFresh()).resolveOwnerAvatarFloorUrl('u1', A(100)), A(100)); // 과대 raw → 전체 무시
  localStorage.setItem(KEY, JSON.stringify({ ['u'.repeat(200)]: { url: A(200), v: 200 }, u2: { url: 'https://api/' + 'y'.repeat(600), v: 200 }, u3: { url: A(200), v: 'NaN' } }));
  const m = await loadFresh();
  assert.equal(m.resolveOwnerAvatarFloorUrl('u'.repeat(200), A(100)), A(100));
  assert.equal(m.resolveOwnerAvatarFloorUrl('u2', A(100)), A(100));
  assert.equal(m.resolveOwnerAvatarFloorUrl('u3', A(100)), A(200)); // 비정상 v는 URL에서 재유도
});

test('버전 없는 하한은 버전 있는 응답으로 승격(새로고침 후에도), 숫자 하한은 버전 없는 등록이 못 덮음', { skip }, async () => {
  localStorage.clear();
  const m = await loadFresh();
  m.registerOwnerAvatarPatch('u1', 'https://x/no-version.webp'); // v 없음으로 최초 등록
  assert.equal(m.resolveOwnerAvatarFloorUrl('u1', A(150)), A(150)); // 승격
  assert.equal(m.resolveOwnerAvatarFloorUrl('u1', A(100)), A(150)); // 이제 숫자 하한
  assert.equal((await loadFresh()).resolveOwnerAvatarFloorUrl('u1', A(120)), A(150)); // 새로고침 후 지속
  m.registerOwnerAvatarPatch('u1', 'https://x/other-no-version.webp'); // 숫자 하한 보호
  assert.equal(m.resolveOwnerAvatarFloorUrl('u1', A(100)), A(150));
});

// 세션 264: 비유한/과대 URL 버전은 '버전 없음'으로 취급해 하한이 Infinity가 되지 않는다.
const HUGE = (n = 400) => `https://api/v1/profile-media/u1/avatar?v=${'9'.repeat(n)}`;

test('비유한 URL 버전(400자리·1e999) 등록 후에도 유한 버전 갱신 허용', { skip }, async () => {
  for (const bad of [HUGE(), 'https://api/v1/profile-media/u1/avatar?v=1e999']) {
    localStorage.clear();
    const m = await loadFresh();
    m.registerOwnerAvatarPatch('u1', bad); // 버전 없음으로 등록
    assert.equal(m.resolveOwnerAvatarFloorUrl('u1', A(150)), A(150)); // 정상 유한 버전이 승격
    assert.equal(m.resolveOwnerAvatarFloorUrl('u1', A(100)), A(150));
  }
});

test('저장값 복원: 비유한 v(1e999)·과대 URL 버전 항목은 버전 없음으로 복원되어 이후 유한 갱신 허용', { skip }, async () => {
  localStorage.clear();
  localStorage.setItem(KEY, `{"u1":{"url":"${HUGE(30)}","v":1e999}}`); // JSON 1e999 → Infinity
  const m = await loadFresh();
  assert.equal(m.resolveOwnerAvatarFloorUrl('u1', A(150)), A(150));
  assert.equal((await loadFresh()).resolveOwnerAvatarFloorUrl('u1', A(120)), A(150));
});
