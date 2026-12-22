// #1603 닉네임 동기화: 마이페이지↔마이뮤즈 저장 경로·first-view 캐시·늦은 응답을 실제 서비스 함수 호출로 검증(fetch만 지연 mock).
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

let JSDOM = null;
try { ({ JSDOM } = await import('jsdom')); } catch { /* skip */ }
const skip = JSDOM ? false : 'jsdom 미설치';

let svc = null;
let seq = 0;
if (JSDOM) {
  const dom = new JSDOM('<!doctype html>', { url: 'http://localhost/' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage });
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  const out = await build({
    entryPoints: ['src/services/exploreProfileFirstViewService.ts'], bundle: true, write: false, format: 'esm', platform: 'node',
    define: { 'import.meta.env': '{"VITE_EXPLORE_API_BASE":"http://api.test"}' },
    // firebase 초기화만 스텁(서비스 코드는 실제 그대로 실행)
    plugins: [{ name: 'stub-firebase', setup(b) {
      b.onResolve({ filter: /[\/]firebase(.js)?$/ }, (a) => (a.path.endsWith('firebase') || a.path.endsWith('firebase.js')) && a.path.startsWith('.') ? { path: 'fb', namespace: 'fb1603' } : null);
      b.onLoad({ filter: /.*/, namespace: 'fb1603' }, () => ({ loader: 'js', contents: 'export const auth={currentUser:null};export const db={};export const realtimeDb={};export const getFirebaseAppCheckToken=async()=>null;export default {};' }));
    } }],
  });
  mkdirSync('node_modules/.cache', { recursive: true });
  writeFileSync('node_modules/.cache/firstViewNick1603.mjs', out.outputFiles[0].text);
  svc = await import(pathToFileURL('node_modules/.cache/firstViewNick1603.mjs').href);
}

const body = (nickname) => JSON.stringify({ data: { profile: { uid: 'u1', nickname, avatarUrl: '', handle: '' }, items: [{ id: 't1', ownerUid: 'u1', ownerNickname: nickname }], revision: 'r1' } });
function installFetch() {
  const pending = [];
  globalThis.fetch = (url) => new Promise((resolve) => { pending.push({ url: String(url), resolve }); });
  const respond = (i, { status = 200, nickname = '옛닉' } = {}) => pending[i].resolve(new Response(status === 304 ? null : body(nickname), { status, headers: { 'X-SORIDRAW-Profile-Revision': 'r1', 'Content-Type': 'application/json' } }));
  return { pending, respond };
}
const tick = () => new Promise((r) => setTimeout(r, 10));
const reset = () => { localStorage.clear(); svc.resetOwnerNicknamePatchesForTest?.(); svc.resetOwnerAvatarPatchesForTest?.(); };
async function seedCache(f) {
  const p = svc.getExplorePublicProfileFirstView('u1');
  await tick(); f.respond(f.pending.length - 1, { nickname: '옛닉' });
  assert.equal((await p).profile.nickname, '옛닉');
}

test('마이페이지→마이뮤즈: 저장 직후 캐시 HIT이 새 닉네임(프로필·본인 곡 owner 닉네임)을 반환, 추가 요청 0', { skip }, async () => {
  reset(); const f = installFetch(); await seedCache(f);
  const before = f.pending.length;
  svc.patchExplorePublicProfileFirstViewOwnerNickname('u1', '', '새닉');
  const hit = await svc.getExplorePublicProfileFirstView('u1');
  assert.equal(hit.profile.nickname, '새닉');
  assert.equal(hit.tracks[0].ownerNickname, '새닉');
  assert.equal(f.pending.length, before);
});

test('늦은 응답(updated): 저장 전 시작된 재검증이 옛 닉네임으로 도착해도 새 닉네임 유지', { skip }, async () => {
  reset(); const f = installFetch(); await seedCache(f);
  const p = svc.getExplorePublicProfileFirstView('u1', { expectedPublicationSignalVersion: 5 });
  await tick();
  svc.patchExplorePublicProfileFirstViewOwnerNickname('u1', '', '새닉');
  f.respond(f.pending.length - 1, { nickname: '옛닉' });
  const r = await p;
  assert.equal(r.profile.nickname, '새닉');
  assert.equal(r.tracks[0].ownerNickname, '새닉');
  assert.equal(svc.readCachedExplorePublicProfile('u1').nickname, '새닉');
});

test('늦은 응답(not-modified)·최초 조회 진행 중 저장도 새 닉네임 유지', { skip }, async () => {
  reset(); let f = installFetch(); await seedCache(f);
  const p = svc.getExplorePublicProfileFirstView('u1', { expectedPublicationSignalVersion: 6 });
  await tick();
  svc.patchExplorePublicProfileFirstViewOwnerNickname('u1', '', '새닉');
  f.respond(f.pending.length - 1, { status: 304 });
  assert.equal((await p).profile.nickname, '새닉');
  reset(); f = installFetch(); // 캐시 없음: 최초 조회 중 저장
  const cold = svc.getExplorePublicProfileFirstView('u1');
  await tick();
  svc.patchExplorePublicProfileFirstViewOwnerNickname('u1', '', '새닉');
  f.respond(0, { nickname: '옛닉' });
  const r = await cold;
  assert.equal(r.profile.nickname, '새닉');
  assert.equal(svc.readCachedExplorePublicProfile('u1').nickname, '새닉');
});

test('저장 이후 시작된 응답은 서버 확정값으로 신뢰(타 기기의 더 새 닉네임 반영)', { skip }, async () => {
  reset(); const f = installFetch(); await seedCache(f);
  svc.patchExplorePublicProfileFirstViewOwnerNickname('u1', '', '새닉');
  await tick(); // 저장 시각 이후에 요청 시작
  const p = svc.getExplorePublicProfileFirstView('u1', { expectedPublicationSignalVersion: 7 });
  await tick();
  f.respond(f.pending.length - 1, { nickname: '다른기기닉' });
  assert.equal((await p).profile.nickname, '다른기기닉');
});

// 마이뮤즈→마이페이지: 계정 원본(users·Auth) 동기화 — 실제 함수 호출
const accountCode = (await build({ entryPoints: ['src/services/exploreAccountNicknameSync.ts'], bundle: true, write: false, format: 'esm', platform: 'node' })).outputFiles[0].text;
const { syncAccountNicknameFromPublicSave } = await import(`data:text/javascript;base64,${Buffer.from(accountCode).toString('base64')}`);
const writers = (log, { failUsers = false, failAuth = false } = {}) => ({
  writeUsersDoc: async (n) => { if (failUsers) throw new Error('rules'); log.users.push(n); },
  updateAuthDisplayName: async (n) => { if (failAuth) throw new Error('auth'); log.auth.push(n); },
});

test('마이뮤즈→마이페이지: 닉네임이 바뀐 경우에만 users 쓰기 1회·Auth 1회, 같으면 0회', async () => {
  let log = { users: [], auth: [] };
  assert.equal(await syncAccountNicknameFromPublicSave('옛닉', '새닉', writers(log)), 'synced');
  assert.deepEqual(log, { users: ['새닉'], auth: ['새닉'] });
  log = { users: [], auth: [] };
  assert.equal(await syncAccountNicknameFromPublicSave('새닉', ' 새닉 ', writers(log)), 'unchanged');
  assert.equal(await syncAccountNicknameFromPublicSave('옛닉', '', writers(log)), 'unchanged');
  assert.deepEqual(log, { users: [], auth: [] });
});

test('Auth 갱신 실패는 무시, users 쓰기 실패는 호출부로 전달', async () => {
  const log = { users: [], auth: [] };
  assert.equal(await syncAccountNicknameFromPublicSave('a', 'b', writers(log, { failAuth: true })), 'synced');
  await assert.rejects(() => syncAccountNicknameFromPublicSave('a', 'b', writers(log, { failUsers: true })), /rules/);
});

test('연결 확인: 마이페이지 저장·마이뮤즈 전체 편집이 각각 캐시 패치/계정 동기화를 호출', () => {
  const my = readFileSync('src/pages/MyPage.tsx', 'utf8');
  assert.ok(my.includes('patchExplorePublicProfileFirstViewOwnerNickname(uid, saved.handle'));
  const page = readFileSync('src/pages/ExplorePage.tsx', 'utf8');
  assert.ok(page.includes('syncAccountNicknameFromPublicSave(currentAccountNickname, nextProfile.nickname'));
  assert.ok(page.includes('registerOwnerNicknamePatch(nextProfile.uid, nextProfile.nickname)'));
});
