// #1603 #2159 차단 1: 저장(패치) 전에 시작된 first-view 응답이 저장 후 도착해도 새 사진을 되돌리지 못한다.
// 실제 getExplorePublicProfileFirstView / revalidate 를 호출(fetch만 지연 mock, 운영 호출 0).
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync, writeFileSync } from 'node:fs';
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
  writeFileSync('node_modules/.cache/firstView1603.mjs', out.outputFiles[0].text);
  svc = await import(pathToFileURL('node_modules/.cache/firstView1603.mjs').href);
}

const OLD = 'http://api.test/v1/profile-media/u1/avatar?v=100';
const NEW = 'http://api.test/v1/profile-media/u1/avatar?v=200';
const NEWER = 'http://api.test/v1/profile-media/u1/avatar?v=300';
const body = (avatarUrl) => JSON.stringify({ data: { profile: { uid: 'u1', nickname: 'n', avatarUrl, handle: '' }, items: [{ id: 't1', ownerUid: 'u1', ownerAvatarUrl: avatarUrl }], revision: 'r1' } });

// 지연 가능한 fetch: 호출마다 deferred 반환
function installFetch() {
  const pending = [];
  globalThis.fetch = (url) => new Promise((resolve) => { pending.push({ url: String(url), resolve }); });
  const respond = (i, { status = 200, avatarUrl = OLD } = {}) => pending[i].resolve(new Response(status === 304 ? null : body(avatarUrl), { status, headers: { 'X-SORIDRAW-Profile-Revision': 'r1', 'Content-Type': 'application/json' } }));
  return { pending, respond };
}
const tick = () => new Promise((r) => setTimeout(r, 10));
const newRef = () => `u1`; // 같은 uid 캐시를 공유하므로 매 케이스 전에 초기화
const reset = () => { localStorage.clear(); svc.resetOwnerAvatarPatchesForTest?.(); };

async function seedCache(f) {
  const p = svc.getExplorePublicProfileFirstView('u1');
  await tick(); f.respond(f.pending.length - 1, { avatarUrl: OLD });
  const first = await p;
  assert.equal(first.profile.avatarUrl, OLD);
}

test('updated 역전: 저장 전 시작된 재검증이 저장 후 옛 아바타로 도착 → 새 사진 유지(반환·캐시)', { skip }, async () => {
  reset(); const f = installFetch(); await seedCache(f);
  const p = svc.getExplorePublicProfileFirstView('u1', { expectedPublicationSignalVersion: 5 });
  await tick();
  svc.patchExplorePublicProfileFirstViewOwnerAvatar('u1', '', NEW); // 저장 완료
  f.respond(f.pending.length - 1, { avatarUrl: OLD });
  const r = await p;
  assert.equal(r.profile.avatarUrl, NEW);
  assert.equal(r.tracks[0].ownerAvatarUrl, NEW);
  assert.equal(svc.readCachedExplorePublicProfile('u1').avatarUrl, NEW);
});

test('not-modified 역전: await 전에 잡은 옛 cached를 다시 쓰지 않는다', { skip }, async () => {
  reset(); const f = installFetch(); await seedCache(f);
  const p = svc.getExplorePublicProfileFirstView('u1', { expectedPublicationSignalVersion: 6 });
  await tick();
  svc.patchExplorePublicProfileFirstViewOwnerAvatar('u1', '', NEW);
  f.respond(f.pending.length - 1, { status: 304 });
  const r = await p;
  assert.equal(r.profile.avatarUrl, NEW);
  assert.equal(svc.readCachedExplorePublicProfile('u1').avatarUrl, NEW);
});

test('최초 조회 진행 중(캐시 없음) 저장 → 늦게 온 옛 응답도 새 사진으로 보정', { skip }, async () => {
  reset(); const f = installFetch();
  const p = svc.getExplorePublicProfileFirstView('u1');
  await tick();
  svc.patchExplorePublicProfileFirstViewOwnerAvatar('u1', '', NEW); // 캐시가 없어도 등록돼야 함
  f.respond(0, { avatarUrl: OLD });
  const r = await p;
  assert.equal(r.profile.avatarUrl, NEW);
  assert.equal(svc.readCachedExplorePublicProfile('u1').avatarUrl, NEW);
});

test('백그라운드 재검증(revalidate) 역전도 새 사진 유지', { skip }, async () => {
  reset(); const f = installFetch(); await seedCache(f);
  let revalidated = null;
  // 재검증은 validatedAt 경과 후에만 나가므로 시계를 하루 앞당겨 호출한다.
  const realNow = Date.now; Date.now = () => realNow() + 86_400_000;
  try { svc.revalidateExplorePublicProfileFirstView335('u1', { onRevalidated: (d) => { revalidated = d; } }); } finally { Date.now = realNow; }
  await tick();
  assert.equal(f.pending.length >= 2, true, '재검증 요청이 나가야 함');
  svc.patchExplorePublicProfileFirstViewOwnerAvatar('u1', '', NEW);
  f.respond(f.pending.length - 1, { avatarUrl: OLD });
  await tick(); await tick();
  assert.equal(revalidated.profile.avatarUrl, NEW);
  assert.equal(svc.readCachedExplorePublicProfile('u1').avatarUrl, NEW);
});

test('다른 기기에서 더 새로 바꾼 사진(v 더 큼)은 그대로 받는다(보호 종료)', { skip }, async () => {
  reset(); const f = installFetch(); await seedCache(f);
  const p = svc.getExplorePublicProfileFirstView('u1', { expectedPublicationSignalVersion: 7 });
  await tick();
  svc.patchExplorePublicProfileFirstViewOwnerAvatar('u1', '', NEW);
  f.respond(f.pending.length - 1, { avatarUrl: NEWER });
  const r = await p;
  assert.equal(r.profile.avatarUrl, NEWER);
});

// 재검토 차단: 보호 기록이 더 새로운 응답(B)으로 삭제되면 안 된다 — A(저장 전 시작, 늦게 도착)·B(발행 신호 조회, 먼저 v=300)가 동시에 진행.
async function twoPaths(aKind) {
  reset(); const f = installFetch(); await seedCache(f);
  const base = f.pending.length;
  // A: 저장 전 시작된 백그라운드 재검증(시계를 앞당겨 요청 발생)
  let aData = null;
  const realNow = Date.now; Date.now = () => realNow() + 86_400_000;
  try { svc.revalidateExplorePublicProfileFirstView335('u1', { onRevalidated: (d) => { aData = d; } }); } finally { Date.now = realNow; }
  await tick();
  assert.equal(f.pending.length, base + 1, 'A 요청');
  svc.patchExplorePublicProfileFirstViewOwnerAvatar('u1', '', NEW); // 저장 v=200
  // B: 발행 신호 조회 — v=300 먼저 도착해 캐시 반영
  const pB = svc.getExplorePublicProfileFirstView('u1', { expectedPublicationSignalVersion: 9 });
  await tick();
  assert.equal(f.pending.length, base + 2, 'B 요청');
  f.respond(base + 1, { avatarUrl: NEWER });
  const b = await pB;
  assert.equal(b.profile.avatarUrl, NEWER);
  // A 늦은 응답(v=100)
  if (aKind === 'updated') f.respond(base, { avatarUrl: OLD }); else f.respond(base, { status: 304 });
  await tick(); await tick();
  return { aData };
}

test('두 경로 동시: B(v=300)가 먼저 반영돼도 A의 늦은 updated(v=100)는 사진을 되돌리지 못함', { skip }, async () => {
  const { aData } = await twoPaths('updated');
  assert.equal(svc.readCachedExplorePublicProfile('u1').avatarUrl, NEWER);
  assert.equal(aData.profile.avatarUrl, NEWER); // 콜백으로 전달된 값도 보호
  assert.equal(aData.tracks[0].ownerAvatarUrl, NEWER);
});

test('두 경로 동시: A의 늦은 not-modified도 캐시를 옛 사진으로 되돌리지 못함', { skip }, async () => {
  await twoPaths('not-modified');
  assert.equal(svc.readCachedExplorePublicProfile('u1').avatarUrl, NEWER);
});
