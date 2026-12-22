// #1603 APP480 후속: 보호키 없음 + 이미 저장된 본인 확정 닉네임 + 구형 두 목록 사본(재저장 없음)에서 1회 시드로 일관 표시. 실제 서비스 함수 호출(fetch만 mock).
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

let JSDOM = null;
try { ({ JSDOM } = await import('jsdom')); } catch { /* skip */ }
const skip = JSDOM ? false : 'jsdom 미설치';
let svc = null; let freshCode = '';
if (JSDOM) {
  const dom = new JSDOM('<!doctype html>', { url: 'http://localhost/' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage });
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  const stubFirebase = { name: 'stub-firebase', setup(b) {
    b.onResolve({ filter: /[\/]firebase(.js)?$/ }, (a) => (a.path.endsWith('firebase') || a.path.endsWith('firebase.js')) && a.path.startsWith('.') ? { path: 'fb', namespace: 'fb1603' } : null);
    b.onLoad({ filter: /.*/, namespace: 'fb1603' }, () => ({ loader: 'js', contents: 'export const auth={currentUser:null};export const db={};export const realtimeDb={};export const getFirebaseAppCheckToken=async()=>null;export default {};' }));
  } };
  const out = await build({
    stdin: { contents: "export * from './src/services/exploreProfileFirstViewService.ts'; export { setOwnerNicknameSeedUid, resolveOwnerNicknameFloor, preserveOwnerNicknameAfterPatch, seedOwnerNicknameFloor, registerOwnerNicknamePatch } from './src/services/exploreProfileNicknameSync.ts';", resolveDir: process.cwd(), loader: 'ts' },
    bundle: true, write: false, format: 'esm', platform: 'node',
    define: { 'import.meta.env': '{"VITE_EXPLORE_API_BASE":"http://api.test"}' }, plugins: [stubFirebase],
  });
  mkdirSync('node_modules/.cache', { recursive: true });
  writeFileSync('node_modules/.cache/firstViewNickSeed1603.mjs', out.outputFiles[0].text);
  svc = await import(pathToFileURL('node_modules/.cache/firstViewNickSeed1603.mjs').href);
  freshCode = (await build({ entryPoints: ['src/services/exploreProfileNicknameSync.ts'], bundle: true, write: false, format: 'esm', platform: 'node' })).outputFiles[0].text;
}
let n = 0;
const loadFresh = () => import(`data:text/javascript;base64,${Buffer.from(freshCode + `\n// ${n++}`).toString('base64')}`);
const KEY = 'soridraw:own-nickname-floor:1603';
const body = (nickname) => JSON.stringify({ data: { profile: { uid: 'u1', nickname, avatarUrl: '', handle: '' }, items: [{ id: 't1', ownerUid: 'u1', ownerNickname: nickname }], revision: 'r1' } });
function installFetch() {
  const pending = [];
  globalThis.fetch = (url) => new Promise((resolve) => { pending.push({ url: String(url), resolve }); });
  return { pending, respond: (i, nickname) => pending[i].resolve(new Response(body(nickname), { status: 200, headers: { 'X-SORIDRAW-Profile-Revision': 'r1', 'Content-Type': 'application/json' } })) };
}
const tick = () => new Promise((r) => setTimeout(r, 10));
// APP479에서 이미 닉네임을 바꾼 브라우저: 본인 first-view 캐시에는 확정 닉네임이 있고 보호키만 없다.
async function existingBrowser(f) {
  localStorage.clear(); svc.resetOwnerNicknamePatchesForTest(); svc.resetOwnerAvatarPatchesForTest();
  const p = svc.getExplorePublicProfileFirstView('u1');
  await tick(); f.respond(f.pending.length - 1, '확정닉'); await p;
  svc.resetOwnerNicknamePatchesForTest(); // 보호키 제거(재저장 없음)
  assert.equal(localStorage.getItem(KEY), null);
}

test('보호키 없음+구형 추천/최신 사본: 시드 전에는 옛 이름, 본인 first-view 확정값 시드 후 두 사본 모두 확정 닉네임, 추가 요청 0', { skip }, async () => {
  const f = installFetch(); await existingBrowser(f);
  const calls = f.pending.length;
  assert.equal(svc.resolveOwnerNicknameFloor('u1', '구형추천'), '구형추천'); // 수정 전 동작(시드 없음)
  svc.seedOwnOwnerNicknameFloorFromFirstView('u1');
  assert.equal(svc.resolveOwnerNicknameFloor('u1', '구형추천'), '확정닉');
  assert.equal(svc.resolveOwnerNicknameFloor('u1', '구형최신'), '확정닉');
  assert.equal(f.pending.length, calls);
});

test('시드 후 새로고침해도 유지, 다른 UID는 시드·보정 없음', { skip }, async () => {
  const f = installFetch(); await existingBrowser(f);
  svc.seedOwnOwnerNicknameFloorFromFirstView('u1');
  const m = await loadFresh();
  assert.equal(m.resolveOwnerNicknameFloor('u1', '구형'), '확정닉');
  assert.equal(m.resolveOwnerNicknameFloor('u2', '남의닉'), '남의닉');
  svc.seedOwnOwnerNicknameFloorFromFirstView('u2'); // 캐시 없는 다른 UID
  assert.equal(svc.resolveOwnerNicknameFloor('u2', '남의닉'), '남의닉');
});

test('시드는 로그인 본인 UID만: 타인 first-view 응답은 시드하지 않음, null/빈값/비문자열/과대 값 무시', { skip }, async () => {
  const f = installFetch(); await existingBrowser(f);
  svc.setOwnerNicknameSeedUid('me');
  assert.equal(svc.seedOwnerNicknameFloor('u1', '타인닉'), false); // 본인 UID 아님
  svc.seedOwnOwnerNicknameFloorFromFirstView('me'); // seed uid=me, 캐시 없음
  for (const bad of [null, undefined, '', '   ', 123, {}, 'x'.repeat(65)]) assert.equal(svc.seedOwnerNicknameFloor('me', bad), false);
  assert.equal(svc.resolveOwnerNicknameFloor('u1', '원본'), '원본');
});

test('단조: 이미 있는 더 새로운 하한은 시드가 덮어쓰지 않고, 늦은 옛 응답은 보정·저장 이후 타기기 변경은 수용', { skip }, async () => {
  const f = installFetch(); await existingBrowser(f);
  svc.registerOwnerNicknamePatch('u1', '방금저장', Date.now());
  svc.seedOwnOwnerNicknameFloorFromFirstView('u1'); // 캐시에는 '확정닉'이 있지만 하한 유지
  assert.equal(svc.resolveOwnerNicknameFloor('u1', '구형'), '방금저장');
  // 순서 역전: 시드/저장 이전에 시작한 옛 응답
  const fv = (nickname) => ({ profile: { uid: 'u1', nickname }, tracks: [{ ownerUid: 'u1', ownerNickname: nickname }] });
  assert.equal(svc.preserveOwnerNicknameAfterPatch(fv('옛닉'), Date.now() - 60000).profile.nickname, '방금저장');
  // 타기기에서 더 새로 바꾼 서버 확정 응답
  assert.equal(svc.preserveOwnerNicknameAfterPatch(fv('타기기닉'), Date.now() + 5).profile.nickname, '타기기닉');
  assert.equal(svc.resolveOwnerNicknameFloor('u1', '구형'), '타기기닉');
});

test('24h TTL 만료 뒤에도 서버 확정 응답(보호키 없음)이 오면 재시드, 기존 21~40자 닉네임 보존', { skip }, async () => {
  const f = installFetch(); await existingBrowser(f);
  const long = '가'.repeat(30);
  svc.setOwnerNicknameSeedUid('u1');
  const fv = { profile: { uid: 'u1', nickname: long }, tracks: [] };
  svc.preserveOwnerNicknameAfterPatch(fv, Date.now());
  assert.equal(svc.resolveOwnerNicknameFloor('u1', '구형'), long);
});

test('ExplorePage가 로그인 본인 UID로 시드 호출(렌더 중 목록 정규화보다 먼저)', () => {
  const page = readFileSync('src/pages/ExplorePage.tsx', 'utf8');
  assert.ok(page.includes('seedOwnOwnerNicknameFloorFromFirstView(user.uid)'));
});
