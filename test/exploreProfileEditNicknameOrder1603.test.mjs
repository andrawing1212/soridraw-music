// #1603 닉네임: 실제 ExploreProfileEditModal 실행으로 (a) 공개 PATCH 성공 직후 호스트 콜백(캐시 패치·보호 등록)이 계정 쓰기(onSaved)보다 먼저 호출되고 onSaved가 실패해도 이미 호출됨,
// (b) 닉네임 변경 없음=meta.nicknameChanged false·공개 닉네임 PATCH 0회, 변경=1회를 검증한다(격리 mock, 운영 호출 0).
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
      stub('exploreSocialService$', `export const uploadExploreProfileMedia=async()=>{globalThis.__calls1603.upload++;globalThis.__order1603.push('upload');if(globalThis.__failUploadOnce1603){globalThis.__failUploadOnce1603=false;throw new Error('network');}return 'https://m/avatar.webp'};
        export const uploadExploreProfileMediaDetailed=async()=>{globalThis.__calls1603.upload++;globalThis.__order1603.push('upload');if(globalThis.__failUploadOnce1603){globalThis.__failUploadOnce1603=false;throw new Error('network');}return {url:'https://m/avatar.webp',privateSafe:!!globalThis.__contract1603,isPublic:globalThis.__contract1603?globalThis.__isPublic1603:null,contractMissing:!!globalThis.__missing1603}};
        export const isProfileMediaPrivateSafeContractSeen=()=>!!globalThis.__contractSeen1603;
        export const updateExplorePublicNickname=async(u,n)=>{globalThis.__calls1603.nickname++;globalThis.__order1603.push('patch');return n};
        export const saveExplorePublicProfileUnified=async(u,d)=>{globalThis.__calls1603.unified=(globalThis.__calls1603.unified||0)+1;globalThis.__order1603.push('unified');if(globalThis.__lostUnified1603){globalThis.__lostUnified1603=false;throw new Error('timeout');}return ({uid:'u1',nickname:d.nickname,avatarUrl:'',backgroundUrl:'',bio:'',handle:d.handle,genres:[],socialLinks:{spotify:'',instagram:'',tiktok:'',youtube:''},followerCount:0,followingCount:0,trackCount:0})};export const updateExplorePublicProfile=async(u,d)=>{globalThis.__calls1603.nickname++;globalThis.__order1603.push('patch');if(globalThis.__lostPatch1603){globalThis.__lostPatch1603=false;throw new Error('timeout');}return {uid:'u1',nickname:d.nickname,avatarUrl:'',backgroundUrl:'',bio:'',handle:d.handle,genres:[],socialLinks:{spotify:'',instagram:'',tiktok:'',youtube:''},followerCount:0,followingCount:0,trackCount:0}};export const uploadExploreProfileMediaBatch=async()=>{throw new Error('full')};`),
      stub('exploreProfileGenreSuggestionService$', 'export const suggestExploreProfileGenres=async()=>({})'),
      stub('profileAvatarAuthority$', 'export const syncSoridrawProfileAvatarAuthority=async()=>{globalThis.__calls1603.authority++}'),
      stub('exploreProfileMediaUrl$', 'export const resolveExploreProfileMediaUrl=(u)=>u'),
      stub('ExploreImageCropModal$', `import React from 'react';export default function C({onApply}){return React.createElement('button',{id:'crop-apply',onClick:()=>onApply(new Blob(['x'],{type:'image/webp'}))},'apply')}`),
    ],
  });
  // node_modules/.cache(gitignored)에 쓰면 bare import(react 등)가 저장소의 node_modules에서 해석된다.
  mkdirSync('node_modules/.cache', { recursive: true });
  writeFileSync('node_modules/.cache/profileEditModalOrder1603.mjs', result.outputFiles[0].text);
  Modal = (await import(pathToFileURL('node_modules/.cache/profileEditModalOrder1603.mjs').href)).default;
}

const React = (await import('react')).default;
const { createRoot } = await import('react-dom/client');
const { act } = await import('react');


async function run({ variant = 'basic', nicknameEdit = '', photo = false, savedThrows = false, profileNickname = '기존', bioEdit = '', failFirstUpload = false, clickSave = 1, savedThrowsOnce = false, lostPatch = false, lostUnified = false, inspect = null }) {
  globalThis.__failUploadOnce1603 = failFirstUpload; globalThis.__lostPatch1603 = lostPatch; globalThis.__lostUnified1603 = lostUnified; let hostThrown = false;
  Object.assign(calls, { upload: 0, nickname: 0, authority: 0, unified: 0 });
  globalThis.__order1603 = []; globalThis.__contractSeen1603 = false; globalThis.__contract1603 = false; globalThis.__missing1603 = false;
  const ev = { metas: [], cbNicknames: [], savedError: null, closed: 0 };
  const host = document.getElementById('root');
  const root = createRoot(host);
  const user = { uid: 'u1', displayName: profileNickname, email: 'a@b.c' };
  const profile = { uid: 'u1', nickname: profileNickname, avatarUrl: '', backgroundUrl: '', bio: '', handle: 'oldhandle', genres: [], socialLinks: { spotify: '', instagram: '', tiktok: '', youtube: '' }, followerCount: 0, followingCount: 0, trackCount: 0 };
  await act(async () => {
    root.render(React.createElement(Modal, {
      user, profile, variant, hasPublicProfile: true, publicNickname: profileNickname,
      onClose: () => { ev.closed++; },
      onPublicNicknameSaved: (n) => { ev.cbNicknames.push(n); globalThis.__order1603.push('cb'); if (globalThis.__cbThrows) throw new Error('cache'); },
      onSaved: async (p, meta) => { globalThis.__order1603.push('saved'); ev.metas.push(meta); if (savedThrows || (savedThrowsOnce && !hostThrown)) { hostThrown = true; throw new Error('firestore'); } },
    }));
  });
  if (photo) {
    const fileInput = host.querySelector('input[type=file]');
    Object.defineProperty(fileInput, 'files', { value: [new window.File(['x'], 'a.webp', { type: 'image/webp' })], configurable: true });
    await act(async () => { fileInput.dispatchEvent(new window.Event('change', { bubbles: true })); });
    await act(async () => { host.querySelector('#crop-apply')?.click(); });
  }
  if (nicknameEdit) {
    const input = host.querySelector('#soridraw-profile-nickname');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    await act(async () => { setter.call(input, nicknameEdit); input.dispatchEvent(new window.Event('input', { bubbles: true })); });
  }
  if (bioEdit) {
    const bio = host.querySelector('#soridraw-profile-bio');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    await act(async () => { setter.call(bio, bioEdit); bio.dispatchEvent(new window.Event('input', { bubbles: true })); });
  }
  for (let i = 0; i < clickSave; i++) {
    await act(async () => { host.querySelector('.is-save').click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
  }
  await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
  if (inspect) await inspect(host);
  const out = { ...ev, order: [...globalThis.__order1603], patches: calls.nickname, uploads: calls.upload, unified: calls.unified };
  await act(async () => { root.unmount(); });
  return out;
}

test('basic: 공개 PATCH 성공 직후 콜백 → 이후 onSaved(계정 쓰기), 닉네임 변경=PATCH 1회', { skip }, async () => {
  const r = await run({ variant: 'basic', nicknameEdit: '새닉네임' });
  assert.deepEqual(r.order, ['patch', 'cb', 'saved']);
  assert.deepEqual(r.cbNicknames, ['새닉네임']);
  assert.equal(r.patches, 1);
  assert.equal(r.metas[0].nicknameChanged, true);
});

test('basic: 계정 쓰기(onSaved)가 실패해도 캐시 패치 콜백은 이미 호출됨', { skip }, async () => {
  const r = await run({ variant: 'basic', nicknameEdit: '새닉네임', savedThrows: true });
  assert.deepEqual(r.order, ['patch', 'cb', 'saved']);
  assert.equal(r.closed, 0); // 실패 시 팝업 유지(재시도)
});

test('basic: 사진만 저장하면 닉네임 PATCH 0회·콜백 0회·nicknameChanged=false', { skip }, async () => {
  const r = await run({ variant: 'basic', photo: true });
  assert.equal(r.patches, 0);
  assert.deepEqual(r.cbNicknames, []);
  assert.equal(r.metas[0].nicknameChanged, false);
  assert.equal(r.uploads, 1);
});

test('full(마이뮤즈): 닉네임 변경 저장 → PATCH 1회 후 콜백, onSaved meta.nicknameChanged=true', { skip }, async () => {
  const r = await run({ variant: 'full', nicknameEdit: '새닉네임' });
  assert.deepEqual(r.order, ['patch', 'cb', 'saved']);
  assert.equal(r.patches, 1);
  assert.equal(r.metas[0].nicknameChanged, true);
});

test('full(마이뮤즈): 사진만 저장(닉네임 동일)하면 콜백 0회·nicknameChanged=false → 계정 쓰기 0', { skip }, async () => {
  const r = await run({ variant: 'full', photo: true });
  assert.deepEqual(r.cbNicknames, []);
  assert.equal(r.metas[0].nicknameChanged, false);
  assert.ok(!r.order.includes('cb'));
});

test('기존 21~40자 닉네임은 사진만 저장해도 보존(변경 없음 → 공개 PATCH 0·계정 쓰기 신호 없음), 신규 변경은 20자 제한', { skip }, async () => {
  const long = '가'.repeat(30);
  for (const variant of ['basic', 'full']) {
    const r = await run({ variant, photo: true, profileNickname: long });
    assert.deepEqual(r.cbNicknames, [], variant);
    assert.equal(r.metas[0]?.nicknameChanged, false, variant);
  }
  const tooLong = await run({ variant: 'basic', nicknameEdit: '나'.repeat(25), profileNickname: long }); // input maxLength=20 + 변경 시 20자 정책
  assert.ok(tooLong.cbNicknames.every((n) => n.length <= 20));
});

// 세션 270: 's'가 들어간 닉네임에서도 변경 판정이 공백 정규화 기준과 일치해야 한다(이전 /s+/g 오타).
test("full: 's' 포함 닉네임 'asb'→'a b' 변경은 감지(보호 등록·계정 반영 신호 true)", { skip }, async () => {
  const r = await run({ variant: 'full', profileNickname: 'asb', nicknameEdit: 'a b' });
  assert.equal(r.metas[0].nicknameChanged, true);
  assert.deepEqual(r.cbNicknames, ['a b']);
});

test("full: 'asb' 유지 + 소개만 변경은 비변경 판정(콜백 0·nicknameChanged=false → 계정 쓰기 0)", { skip }, async () => {
  const r = await run({ variant: 'full', profileNickname: 'asb', bioEdit: '새 소개' });
  assert.equal(r.metas[0].nicknameChanged, false);
  assert.deepEqual(r.cbNicknames, []);
});

// 간헐 저장 오류 분석: 사진 업로드가 일시 실패한 뒤 재시도해도 이미 성공한 공개 PATCH를 다시 보내지 않는다(단일 논리 저장).
// full 변형은 프로필 필드+사진을 단일 통합 요청(unified)으로 보내고, 사진만이면 PATCH가 없으므로 재시도 중복 PATCH 경로가 구조적으로 없다(코드 분석, 별도 가드 불필요).
test('basic: 사진 업로드 일시 실패 후 재시도해도 공개 닉네임 PATCH 재전송 0(done 가드)', { skip }, async () => {
  const r = await run({ variant: 'basic', nicknameEdit: '새닉네임', photo: true, failFirstUpload: true, clickSave: 2 });
  assert.equal(r.patches, 1);
  assert.equal(r.order.filter((x) => x === 'upload').length, 2);
  assert.equal(r.metas.length, 1);
});

test('호스트 캐시 패치 콜백이 예외를 던져도 저장 실패로 오인하지 않음', { skip }, async () => {
  globalThis.__cbThrows = true;
  const r = await run({ variant: 'basic', nicknameEdit: '새닉네임' });
  globalThis.__cbThrows = false;
  assert.equal(r.metas.length, 1);
  assert.equal(r.closed, 1);
});

// ── full 재저장 중복 방지(성공 응답을 받은 단계만 건너뜀, 불확실하면 재전송) ──
test('full(PATCH): 서버 성공 후 호스트 예외 → 재저장에서 PATCH 재전송 0, 콜백 1회', { skip }, async () => {
  const r = await run({ variant: 'full', nicknameEdit: '새닉네임', savedThrowsOnce: true, clickSave: 2 });
  assert.equal(r.patches, 1);
  assert.deepEqual(r.cbNicknames, ['새닉네임']);
  assert.equal(r.metas.length, 2); // 호스트는 두 번 호출(첫 번째 예외, 두 번째 성공)
  assert.equal(r.closed, 1);
});

test('full(PATCH): 응답 유실(예외)이면 성공으로 단정하지 않고 재전송 유지', { skip }, async () => {
  const r = await run({ variant: 'full', nicknameEdit: '새닉네임', lostPatch: true, clickSave: 2 });
  assert.equal(r.patches, 2);
  assert.deepEqual(r.cbNicknames, ['새닉네임']); // 콜백은 성공 응답 이후 1회만
  assert.equal(r.metas.length, 1);
});

test('full(통합 PUT: 필드+사진): 서버 성공 후 호스트 예외 → 재저장에서 통합 PUT 재전송 0', { skip }, async () => {
  const r = await run({ variant: 'full', nicknameEdit: '새닉네임', photo: true, savedThrowsOnce: true, clickSave: 2 });
  assert.equal(r.unified, 1);
  assert.deepEqual(r.cbNicknames, ['새닉네임']);
  assert.equal(r.closed, 1);
});

test('full(통합 PUT): 응답 유실이면 재전송 유지', { skip }, async () => {
  const r = await run({ variant: 'full', nicknameEdit: '새닉네임', photo: true, lostUnified: true, clickSave: 2 });
  assert.equal(r.unified, 2);
  assert.equal(r.metas.length, 1);
});

test('full(사진만): 업로드 실패 후 재시도 → 성공 후 호스트 예외 → 재저장에서 업로드 재전송 0', { skip }, async () => {
  const r = await run({ variant: 'full', photo: true, failFirstUpload: true, savedThrowsOnce: true, clickSave: 3 });
  assert.equal(r.order.filter((x) => x === 'upload').length, 2); // 실패 1 + 성공 1, 이후 재저장은 건너뜀
  assert.equal(r.patches, 0);
  assert.equal(r.closed, 1);
});

// 세션 276: 다른 입력의 새 요청(성공·실패·불확실)이 이전 성공 기록을 무효화해야 한다.
async function runScript(steps, { photo = false } = {}) {
  Object.assign(calls, { upload: 0, nickname: 0, authority: 0, unified: 0 });
  globalThis.__order1603 = []; globalThis.__contractSeen1603 = false; globalThis.__contract1603 = false; globalThis.__missing1603 = false;
  globalThis.__failUploadOnce1603 = false;
  const ev = { saved: [], sent: [] };
  const host = document.getElementById('root');
  const root = createRoot(host);
  const user = { uid: 'u1', displayName: '기존', email: 'a@b.c' };
  const profile = { uid: 'u1', nickname: '기존', avatarUrl: '', backgroundUrl: '', bio: '', handle: 'oldhandle', genres: [], socialLinks: { spotify: '', instagram: '', tiktok: '', youtube: '' }, followerCount: 0, followingCount: 0, trackCount: 0 };
  await act(async () => {
    root.render(React.createElement(Modal, { user, profile, variant: 'full', hasPublicProfile: true, publicNickname: '기존', onClose: () => {}, onPublicNicknameSaved: () => {},
      onSaved: async (p) => { ev.saved.push(p.nickname); if (globalThis.__hostThrow1603) throw new Error('firestore'); } }));
  });
  if (photo) {
    const fileInput = host.querySelector('input[type=file]');
    Object.defineProperty(fileInput, 'files', { value: [new window.File(['x'], 'a.webp', { type: 'image/webp' })], configurable: true });
    await act(async () => { fileInput.dispatchEvent(new window.Event('change', { bubbles: true })); });
    await act(async () => { host.querySelector('#crop-apply')?.click(); });
  }
  for (const st of steps) {
    globalThis.__lostPatch1603 = Boolean(st.lost); globalThis.__lostUnified1603 = Boolean(st.lost); globalThis.__hostThrow1603 = Boolean(st.hostThrows);
    const before = { patch: calls.nickname, unified: calls.unified };
    const input = host.querySelector('#soridraw-profile-nickname');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    await act(async () => { setter.call(input, st.nick); input.dispatchEvent(new window.Event('input', { bubbles: true })); });
    await act(async () => { host.querySelector('.is-save').click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
    ev.sent.push({ nick: st.nick, patch: calls.nickname - before.patch, unified: calls.unified - before.unified });
  }
  await act(async () => { root.unmount(); });
  return ev;
}

test('PATCH: A 성공(호스트 예외) → B 응답 유실 → 다시 A 저장 시 A의 과거 성공 기록을 재사용하지 않고 전송', { skip }, async () => {
  const ev = await runScript([{ nick: 'AA닉', hostThrows: true }, { nick: 'BB닉', lost: true }, { nick: 'AA닉' }]);
  assert.deepEqual(ev.sent.map((x) => x.patch), [1, 1, 1]); // 세 번째(A 재저장)도 전송됨
});

test('PATCH: 같은 입력의 연속 재시도는 건너뜀(A 성공→호스트 예외→A 재저장 0회)', { skip }, async () => {
  const ev = await runScript([{ nick: 'AA닉', hostThrows: true }, { nick: 'AA닉' }]);
  assert.deepEqual(ev.sent.map((x) => x.patch), [1, 0]);
});

test('통합 PUT: A 성공(호스트 예외) → B 응답 유실 → 다시 A 저장 시 전송', { skip }, async () => {
  const ev = await runScript([{ nick: 'AA닉', hostThrows: true }, { nick: 'BB닉', lost: true }, { nick: 'AA닉' }], { photo: true });
  assert.deepEqual(ev.sent.map((x) => x.unified), [1, 1, 1]);
});

test('통합 PUT: 같은 입력의 연속 재시도는 건너뜀', { skip }, async () => {
  const ev = await runScript([{ nick: 'AA닉', hostThrows: true }, { nick: 'AA닉' }], { photo: true });
  assert.deepEqual(ev.sent.map((x) => x.unified), [1, 0]);
});

// APP479: 닉네임 입력 속성(모바일 키보드 계정·주소·비밀번호 자동완성 제안 억제; 브라우저 정책상 완전 차단은 보장하지 않음)
test('닉네임 입력: 속성 6개(type/inputMode/autocomplete/autocapitalize/spellcheck/autocorrect) + maxLength 20, basic·full 공통', { skip }, async () => {
  for (const variant of ['basic', 'full']) {
    let attrs = null;
    await run({ variant, clickSave: 0, inspect: (host) => { const i = host.querySelector('#soridraw-profile-nickname'); attrs = { type: i.getAttribute('type'), inputmode: i.getAttribute('inputmode'), autocomplete: i.getAttribute('autocomplete'), autocapitalize: i.getAttribute('autocapitalize'), spellcheck: i.getAttribute('spellcheck'), autocorrect: i.getAttribute('autocorrect'), maxlength: i.getAttribute('maxlength') }; } });
    assert.deepEqual(attrs, { type: 'text', inputmode: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', autocorrect: 'off', maxlength: '20' }, variant);
  }
});

test('닉네임 입력: 기본 입력·붙여넣기(한글/영문 혼합) 값이 그대로 저장 경로에 전달됨', { skip }, async () => {
  for (const text of ['새닉네임', 'Abc 한글 123']) {
    const r = await run({ variant: 'basic', nicknameEdit: text });
    assert.deepEqual(r.cbNicknames, [text]);
  }
});
