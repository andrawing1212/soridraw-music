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
