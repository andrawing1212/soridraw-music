// #1603 닉네임 하한(UID별 최신 확정 닉네임): 추천/최신 등 서로 다른 사본·새로고침·늦은 옛 응답에도 되돌아가지 않음. 실제 모듈 함수 호출.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

let JSDOM = null;
try { ({ JSDOM } = await import('jsdom')); } catch { /* skip */ }
const skip = JSDOM ? false : 'jsdom 미설치';
const code = JSDOM ? (await build({ entryPoints: ['src/services/exploreProfileNicknameSync.ts'], bundle: true, write: false, format: 'esm', platform: 'node' })).outputFiles[0].text : '';
if (JSDOM) Object.defineProperty(globalThis, 'localStorage', { value: new JSDOM('', { url: 'http://localhost/' }).window.localStorage, configurable: true });
let n = 0;
const loadFresh = () => import(`data:text/javascript;base64,${Buffer.from(code + `\n// ${n++}`).toString('base64')}`); // "새로고침"=모듈 재로드(localStorage 유지)
const KEY = 'soridraw:own-nickname-floor:1603';
const fv = (nickname) => ({ profile: { uid: 'u1', nickname }, tracks: [{ ownerUid: 'u1', ownerNickname: nickname }] });

test('동일 UID의 추천(옛 이름)·최신(새 이름) 사본이 모두 저장한 닉네임으로 표시, 즉시 저장 후 반영', { skip }, async () => {
  localStorage.clear();
  const m = await loadFresh();
  m.registerOwnerNicknamePatch('u1', '새닉네임');
  assert.equal(m.resolveOwnerNicknameFloor('u1', '옛닉네임'), '새닉네임'); // 추천 사본
  assert.equal(m.resolveOwnerNicknameFloor('u1', '새닉네임'), '새닉네임'); // 최신 사본
  assert.equal(m.resolveOwnerNicknameFloor('u1', ''), '새닉네임'); // 이름 없는 옛 row
});

test('새로고침 후에도 유지, 다른 UID는 영향 없음', { skip }, async () => {
  localStorage.clear();
  (await loadFresh()).registerOwnerNicknamePatch('u1', '새닉네임');
  const m = await loadFresh();
  assert.equal(m.resolveOwnerNicknameFloor('u1', '옛닉네임'), '새닉네임');
  assert.equal(m.resolveOwnerNicknameFloor('u2', '다른사람'), '다른사람');
  assert.equal(m.resolveOwnerNicknameFloor('', 'x'), 'x');
});

test('과거 응답 순서 역전: 늦게 저장된 값 우선, 이전 시각 등록은 무시', { skip }, async () => {
  localStorage.clear();
  const m = await loadFresh();
  m.registerOwnerNicknamePatch('u1', 'B', Date.now() - 1000);
  m.registerOwnerNicknamePatch('u1', 'A', Date.now() - 5000); // 늦게 도착한 더 오래된 저장 기록
  assert.equal(m.resolveOwnerNicknameFloor('u1', 'A'), 'B');
});

test('first-view: 저장 전 시작된 옛 응답은 보정, 저장 이후 시작된 다른 닉네임(타기기 변경)은 수용하고 하한도 올라감', { skip }, async () => {
  const T = Date.now() - 10000;
  localStorage.clear();
  const m = await loadFresh();
  m.registerOwnerNicknamePatch('u1', '저장닉', T);
  assert.equal(m.preserveOwnerNicknameAfterPatch(fv('옛닉'), T - 100).profile.nickname, '저장닉');
  const newer = m.preserveOwnerNicknameAfterPatch(fv('타기기닉'), T + 100);
  assert.equal(newer.profile.nickname, '타기기닉');
  assert.equal(m.resolveOwnerNicknameFloor('u1', '옛닉'), '타기기닉'); // 카드들도 같은 최신 값
  assert.equal((await loadFresh()).resolveOwnerNicknameFloor('u1', '저장닉'), '타기기닉');
});

test('복원 상한: 과대 raw·항목 수·uid/닉네임 길이·비유한/미래 시각·TTL 초과·손상 값은 신뢰하지 않음', { skip }, async () => {
  const now = Date.now();
  localStorage.setItem(KEY, JSON.stringify({ u1: { nickname: 'x'.repeat(3000), at: now } }));
  assert.equal((await loadFresh()).resolveOwnerNicknameFloor('u1', '원본'), '원본');
  localStorage.setItem(KEY, JSON.stringify({ u1: { nickname: '긴'.repeat(65), at: now }, u2: { nickname: 'a', at: 1e999 }, u3: { nickname: 'a', at: now + 10 * 86400000 }, u4: { nickname: 'a', at: now - 2 * 86400000 }, u5: { nickname: 12, at: now }, ['k'.repeat(200)]: { nickname: 'a', at: now } }));
  const m = await loadFresh();
  for (const u of ['u1', 'u2', 'u3', 'u4', 'u5']) assert.equal(m.resolveOwnerNicknameFloor(u, '원본'), '원본', u);
  localStorage.setItem(KEY, '{broken');
  assert.equal((await loadFresh()).resolveOwnerNicknameFloor('u1', '원본'), '원본');
  const entries = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`s${i}`, { nickname: `n${i}`, at: now }]));
  localStorage.setItem(KEY, JSON.stringify(entries));
  const f = await loadFresh();
  assert.equal(Array.from({ length: 9 }, (_, i) => f.resolveOwnerNicknameFloor(`s${i}`, 'z')).filter((v) => v !== 'z').length, 5);
  for (let i = 0; i < 8; i++) f.registerOwnerNicknamePatch(`m${i}`, `n${i}`);
  assert.ok(Object.keys(JSON.parse(localStorage.getItem(KEY))).length <= 5);
});

test('기존 21~40자 닉네임은 하한으로 등록·표시되어도 잘리지 않음', { skip }, async () => {
  localStorage.clear();
  const long = '가'.repeat(30);
  const m = await loadFresh();
  m.registerOwnerNicknamePatch('u1', long);
  assert.equal(m.resolveOwnerNicknameFloor('u1', '옛'), long);
});

test('normalizeTrack(추천·최신·인기·검색 공통)이 하한을 사용하고 마이페이지·마이뮤즈 저장이 하한을 등록', () => {
  const page = readFileSync('src/pages/ExplorePage.tsx', 'utf8');
  assert.ok(page.includes('resolveOwnerNicknameFloor(safeText(row.ownerUid ?? row.owner_uid)'));
  assert.ok(page.includes('onPublicNicknameSaved={(nickname) => registerOwnerNicknamePatch(user.uid, nickname)}'));
  assert.ok(readFileSync('src/services/exploreProfileFirstViewService.ts', 'utf8').includes('registerOwnerNicknamePatch(uid, nickname)'));
});
