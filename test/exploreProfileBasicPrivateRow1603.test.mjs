// #1603: MyPage basic 프로필 편집 팝업을 실제로 렌더·클릭해 검증한다(격리 mock, 운영 호출 0).
// 공개 프로필 미확인(404: 미생성/명시적 비공개 is_public=0) 계정은 사진 저장으로 아바타 PUT(공개 전환 부수효과)이 나가지 않아야 한다.
// jsdom이 없는 환경에서는 건너뛴다(devDependency 추가 없이 `npm i --no-save jsdom`으로 실행).
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

let JSDOM = null;
try { ({ JSDOM } = await import('jsdom')); } catch { /* skip */ }
const skip = JSDOM ? false : 'jsdom 미설치';

const calls = { upload: 0, nickname: 0, authority: 0 };
globalThis.__calls1603 = calls;

const stub = (filter, contents) => ({
  name: `stub-${filter}`,
  setup(b) {
    b.onResolve({ filter: new RegExp(filter) }, () => ({ path: filter, namespace: 'stub1603' }));
    b.onLoad({ filter: /.*/, namespace: 'stub1603' }, (a) => (a.path === filter ? { contents, loader: 'js', resolveDir: process.cwd() } : null));
  },
});

let Modal = null;
if (JSDOM) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, URL: Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }) });
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const result = await build({
    entryPoints: ['src/components/explore/ExploreProfileEditModal.tsx'],
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    external: ['react', 'react/jsx-runtime', 'lucide-react'],
    loader: { '.css': 'empty' },
    plugins: [
      stub('exploreSocialService$', `export const uploadExploreProfileMedia=async()=>{globalThis.__calls1603.upload++;return 'https://m/avatar.webp'};
        export const uploadExploreProfileMediaDetailed=async()=>{globalThis.__calls1603.upload++;return {url:'https://m/avatar.webp',privateSafe:!!globalThis.__contract1603,isPublic:globalThis.__contract1603?globalThis.__isPublic1603:null,contractMissing:!!globalThis.__missing1603}};
        export const isProfileMediaPrivateSafeContractSeen=()=>!!globalThis.__contractSeen1603;
        export const updateExplorePublicNickname=async(u,n)=>{globalThis.__calls1603.nickname++;return n};
        export const saveExplorePublicProfileUnified=async()=>{throw new Error('full')};export const updateExplorePublicProfile=async()=>{throw new Error('full')};export const uploadExploreProfileMediaBatch=async()=>{throw new Error('full')};`),
      stub('exploreProfileGenreSuggestionService$', 'export const suggestExploreProfileGenres=async()=>({})'),
      stub('profileAvatarAuthority$', 'export const syncSoridrawProfileAvatarAuthority=async()=>{globalThis.__calls1603.authority++}'),
      stub('exploreProfileMediaUrl$', 'export const resolveExploreProfileMediaUrl=(u)=>u'),
      stub('ExploreImageCropModal$', `import React from 'react';export default function C({onApply}){return React.createElement('button',{id:'crop-apply',onClick:()=>onApply(new Blob(['x'],{type:'image/webp'}))},'apply')}`),
    ],
  });
  // node_modules/.cache(gitignored)에 쓰면 bare import(react 등)가 저장소의 node_modules에서 해석된다.
  mkdirSync('node_modules/.cache', { recursive: true });
  writeFileSync('node_modules/.cache/profileEditModal1603.mjs', result.outputFiles[0].text);
  Modal = (await import(pathToFileURL('node_modules/.cache/profileEditModal1603.mjs').href)).default;
}

const React = (await import('react')).default;
const { createRoot } = await import('react-dom/client');
const { act } = await import('react');

async function run({ hasPublicProfile, nicknameEdit, contractSeen = false, serverContract = false, isPublic = null, missing = false }) {
  Object.assign(calls, { upload: 0, nickname: 0, authority: 0 });
  globalThis.__contractSeen1603 = contractSeen; globalThis.__contract1603 = serverContract; globalThis.__isPublic1603 = isPublic; globalThis.__missing1603 = missing;
  const events = { saved: 0, closed: 0, savedNickname: null, meta: null, errorText: '' };
  const host = document.getElementById('root');
  const root = createRoot(host);
  const user = { uid: 'u1', displayName: '기존', email: 'a@b.c' };
  const profile = { uid: 'u1', nickname: '기존', avatarUrl: '', backgroundUrl: '', bio: '', handle: '', genres: [], socialLinks: { spotify: '', instagram: '', tiktok: '', youtube: '' }, followerCount: 0, followingCount: 0, trackCount: 0 };
  await act(async () => {
    root.render(React.createElement(Modal, { user, profile, variant: 'basic', hasPublicProfile, publicNickname: hasPublicProfile ? '기존' : '', onClose: () => { events.closed++; }, onSaved: (p, meta) => { events.saved++; events.savedNickname = p.nickname; events.meta = meta; } }));
  });
  const picker = host.querySelector('.soridraw-explore-profile-avatar-picker');
  const fileInput = host.querySelector('input[type=file]');
  // 사진 선택(숨은 input 직접 호출 = picker 비활성도 우회하는 최악 경로)
  const file = new window.File(['x'], 'a.webp', { type: 'image/webp' });
  Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
  await act(async () => { fileInput.dispatchEvent(new window.Event('change', { bubbles: true })); });
  await act(async () => { host.querySelector('#crop-apply')?.click(); });
  if (nicknameEdit) {
    const input = host.querySelector('#soridraw-profile-nickname');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    await act(async () => { setter.call(input, '새닉네임'); input.dispatchEvent(new window.Event('input', { bubbles: true })); });
  }
  await act(async () => { host.querySelector('.is-save').click(); });
  events.errorText = host.querySelector('[role=alert]')?.textContent || '';
  const pickerDisabled = picker.disabled;
  await act(async () => { root.unmount(); });
  return { ...events, ...calls, pickerDisabled };
}

test('비공개/미생성(hasPublicProfile=false): 사진을 골라 저장해도 아바타 PUT 0회, 변경 없으면 그냥 닫힘', { skip }, async () => {
  const r = await run({ hasPublicProfile: false, nicknameEdit: false });
  assert.equal(r.upload, 0);
  assert.equal(r.authority, 0);
  assert.equal(r.nickname, 0);
  assert.equal(r.pickerDisabled, true);
  assert.equal(r.saved, 0);
  assert.equal(r.closed, 1);
});

test('비공개/미생성: 사진+닉네임 저장 시 아바타 PUT·공개 닉네임 쓰기 0회, 계정 닉네임만 호스트로 전달', { skip }, async () => {
  const r = await run({ hasPublicProfile: false, nicknameEdit: true });
  assert.equal(r.upload, 0);
  assert.equal(r.nickname, 0);
  assert.equal(r.saved, 1);
  assert.equal(r.savedNickname, '새닉네임');
});

test('양성 대조: 공개 프로필 있는 계정은 같은 조작으로 아바타 PUT 1회', { skip }, async () => {
  const r = await run({ hasPublicProfile: true, nicknameEdit: false });
  assert.equal(r.meta.avatarSaved, true); // #1603 사진 동기화: 호스트가 마이뮤즈 캐시를 갱신할 신호
  assert.equal(r.upload, 1);
  assert.equal(r.pickerDisabled, false);
  assert.equal(r.saved, 1);
});

test('신서버 계약 감지 후 미생성/비공개 계정: 사진 선택·저장 허용, isPublic=false 반영·헤더 아바타 동기화 안 함', { skip }, async () => {
  const r = await run({ hasPublicProfile: false, nicknameEdit: false, contractSeen: true, serverContract: true, isPublic: false });
  assert.equal(r.pickerDisabled, false);
  assert.equal(r.upload, 1);
  assert.equal(r.authority, 0);
  assert.equal(r.saved, 1);
  assert.equal(r.meta.avatarIsPublic, false);
});

test('신서버 응답 isPublic=true면 헤더 아바타 동기화, 구서버(isPublic 없음) 공개 계정은 기존대로 동기화', { skip }, async () => {
  const a = await run({ hasPublicProfile: true, contractSeen: true, serverContract: true, isPublic: true });
  assert.equal(a.authority, 1);
  const b = await run({ hasPublicProfile: true });
  assert.equal(b.authority, 1);
  assert.equal(b.meta.avatarIsPublic, null);
});

test('계약 미감지(구서버 호환): 미생성/비공개 계정 제한 유지', { skip }, async () => {
  const r = await run({ hasPublicProfile: false, contractSeen: false });
  assert.equal(r.pickerDisabled, true);
  assert.equal(r.upload, 0);
});

test('빌드 플래그로 해제했는데 PUT 응답에 계약이 없으면(구서버) 성공 처리하지 않고 경고, onSaved 미호출', { skip }, async () => {
  const r = await run({ hasPublicProfile: false, contractSeen: true, serverContract: false, missing: true });
  assert.equal(r.upload, 1);
  assert.equal(r.saved, 0);
  assert.equal(r.closed, 0);
  assert.match(r.errorText, /공개 상태로 바뀌었을 수 있습니다/);
});

// 감지 로직 실행 테스트(실제 모듈을 번들해 호출)
const trackerBundle = await build({ entryPoints: ['src/services/profileMediaContract.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { createProfileMediaContractTracker } = await import(`data:text/javascript;base64,${Buffer.from(trackerBundle.outputFiles[0].text).toString('base64')}`);
const OK = { profileMediaContract: 'private-safe-098', isPublic: false };

test('감지: 계약 O → 허용·isPublic 반영 / X(구서버) → 제한 유지', () => {
  const t = createProfileMediaContractTracker(false);
  assert.equal(t.isPrivateSafe(), false);
  let r = t.note({ url: 'u', updatedAt: 1 });
  assert.deepEqual(r, { privateSafe: false, isPublic: null, contractMissing: false });
  assert.equal(t.isPrivateSafe(), false);
  r = t.note(OK);
  assert.deepEqual(r, { privateSafe: true, isPublic: false, contractMissing: false });
  assert.equal(t.isPrivateSafe(), true);
});

test('감지: isPublic이 boolean이 아니거나 계약 값이 다르면 무시', () => {
  const t = createProfileMediaContractTracker(false);
  for (const bad of [{ profileMediaContract: 'private-safe-098', isPublic: 'false' }, { profileMediaContract: 'private-safe-098', isPublic: 0 }, { profileMediaContract: 'private-safe-098' }]) {
    assert.equal(t.note(bad).isPublic, null);
  }
  const t2 = createProfileMediaContractTracker(false);
  for (const bad of [null, undefined, 'x', 5, {}, { profileMediaContract: 'private-safe-097', isPublic: true }, { profileMediaContract: true }]) {
    assert.equal(t2.note(bad).privateSafe, false);
  }
  assert.equal(t2.isPrivateSafe(), false);
});

test('감지: 빌드 플래그 ON이면 해제, 응답에 계약 없으면 경고 신호+세션 재제한, 이후 계약 응답이면 복구', () => {
  const t = createProfileMediaContractTracker(true);
  assert.equal(t.isPrivateSafe(), true);
  const r = t.note({ url: 'u' });
  assert.equal(r.contractMissing, true);
  assert.equal(t.isPrivateSafe(), false);
  assert.equal(t.note(OK).contractMissing, false);
  assert.equal(t.isPrivateSafe(), true);
  const t2 = createProfileMediaContractTracker(true);
  t2.note(OK);
  assert.equal(t2.note({ url: 'u' }).contractMissing, false); // 이미 신서버 확인
  assert.equal(t2.isPrivateSafe(), true);
});

test('플래그 기본 OFF: 서비스는 VITE_PROFILE_MEDIA_PRIVATE_SAFE_098==="1"일 때만 ON', () => {
  const svc = readFileSync('src/services/exploreSocialService.ts', 'utf8');
  assert.ok(svc.includes("String(import.meta.env.VITE_PROFILE_MEDIA_PRIVATE_SAFE_098 || '') === '1'"));
});

// 서버 #2146(098) 병합 후 계약: 아바타 PUT은 is_public을 SET하지 않고 RETURNING으로 확인한다(클라이언트 제한 해제의 전제).
test('서버 계약(098): 아바타 PUT은 공개 전환(is_public = 1)을 하지 않고 비공개 보존', () => {
  const worker = readFileSync('cloudflare/explore-worker/canonical/preview-worker.js', 'utf8');
  const start = worker.indexOf('async function handleProfileMediaUpload(');
  const body = worker.slice(start, worker.indexOf('\nasync function', start + 10));
  assert.ok(!body.includes('is_public = 1'));
  assert.ok(body.includes('ensureOwnProfileRowForMedia098'));
  assert.ok(body.includes('RETURNING is_public'));
});
