// #1603: 음원 생성·크레딧·API 설정 표시가 라이브러리 결과 화면과 함께 열리고 닫히는지 검사한다.
// 실행: npx tsx --test test/musicApiLibraryGate.test.mjs
// App.tsx 의 실제 판정식·표시 조건을 꺼내 실제 판정 함수의 결과로 계산한다. 네트워크·유료 호출 0.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DEFAULT_NAVIGATION_MENU_VISIBILITY } from '../src/constants/navigationVisibility.ts';
import {
  buildPageFeatureUser,
  decodePageGates,
  encodePageGates,
  narrowMenuVisibility,
  resolveWorkspaceGate,
} from '../src/lib/pageFeatureAccess.ts';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const pick = (pattern) => {
  const found = [...app.matchAll(pattern)];
  assert.equal(found.length, 1, String(pattern));
  return found[0][1];
};
const showExpression = pick(/const canShowMusicApi = (.+);/g);
const modalExpression = pick(/\{(showMusicApiModal && .+) && \(\r?\n/g);
const evaluateShow = new Function('listedMenuVisibility', 'pageGates', `return ${showExpression};`);
const evaluateModal = new Function('showMusicApiModal', 'canShowMusicApi', `return ${modalExpression};`);

const session = (uid, overrides = {}) => buildPageFeatureUser({
  uid, isAuthReady: true, isUserRoleReady: true, isAdminUser: false, serverRoleCheck: null, ...overrides,
});
const users = {
  guest: session(null),
  member: session('u1'),
  admin: session('a1', { isAdminUser: true, serverRoleCheck: { uid: 'a1', verified: true } }),
  // 권한 미확인: 인증 전, 역할 확인 전, 캐시만 관리자, 서버 확인 대기, 다른 계정의 확인 결과
  authPending: session(null, { isAuthReady: false }),
  rolePending: session('u1', { isUserRoleReady: false }),
  cachedAdmin: session('a1', { isAdminUser: true }),
  adminPending: session('a1', { isAdminUser: true, serverRoleCheck: { uid: 'a1', verified: false } }),
  otherAdmin: session('a1', { isAdminUser: true, serverRoleCheck: { uid: 'b1', verified: true } }),
};
const visible = { ...DEFAULT_NAVIGATION_MENU_VISIBILITY, library: true };

const judge = (state, { user, adminCheckPending }, visibility = visible) => {
  const snapshot = state ? { v: 1, rev: 1, flags: { 'page.library': state } } : null;
  const gates = decodePageGates(encodePageGates(snapshot, user, adminCheckPending));
  const show = evaluateShow(narrowMenuVisibility(visibility, gates), gates);
  return {
    show,
    modal: evaluateModal(true, show),
    result: resolveWorkspaceGate({ menuAllowed: visibility.library, roleReady: true, gate: gates.library }) === 'open',
  };
};

test('표시 8곳이 모두 같은 판정을 쓰고 원래 메뉴 값은 직접 쓰지 않는다', () => {
  const props = [...app.matchAll(/(showMusicApi\w*)=\{canShowMusicApi\}/g)].map((match) => match[1]).sort();
  assert.deepEqual(props, [
    'showMusicApi', 'showMusicApi',
    'showMusicApiCredits', 'showMusicApiCredits',
    'showMusicApiGeneration', 'showMusicApiGeneration', 'showMusicApiGeneration',
  ]);
  assert.equal(app.match(/\{canShowMusicApi && \(\s*<div className="soridraw-result-music-api-card/g)?.length, 1);
  assert.doesNotMatch(app, /[={]\s*menuVisibility\.library\b/);
});

test('원격 값이 없으면 모든 사용자에게 기존 menuVisibility.library 와 같다', () => {
  for (const [name, user] of Object.entries(users)) {
    for (const library of [true, false]) {
      const { show, modal } = judge(null, user, { ...visible, library });
      assert.equal(show, library, name);
      assert.equal(modal, library, name);
    }
  }
});

test('네 상태 × 사용자: 생성 표시·생성 창·결과 화면이 함께 열리고 닫힌다', () => {
  const opened = {
    public: Object.keys(users),
    member: ['member', 'admin', 'cachedAdmin', 'adminPending', 'otherAdmin'],
    admin: ['admin'],
    off: [],
  };
  for (const [state, names] of Object.entries(opened)) {
    for (const [name, user] of Object.entries(users)) {
      const open = names.includes(name);
      assert.deepEqual(judge(state, user), { show: open, modal: open, result: open }, `${state}/${name}`);
    }
  }
});

test('생성 창을 연 뒤 메뉴 비공개 설정이 도착하면 창도 닫힌다', () => {
  for (const state of [null, 'public', 'member', 'admin']) {
    assert.equal(judge(state, users.admin).modal, true, String(state));
    assert.equal(judge(state, users.admin, { ...visible, library: false }).modal, false, String(state));
  }
});

test('메뉴 설정 수신 전(기본값)이나 메뉴 비공개면 flag 가 열려 있어도 생성 표시는 닫힌다', () => {
  assert.equal(DEFAULT_NAVIGATION_MENU_VISIBILITY.library, false);
  for (const state of [null, 'public', 'member', 'admin', 'off']) {
    for (const [name, user] of Object.entries(users)) {
      assert.equal(judge(state, user, DEFAULT_NAVIGATION_MENU_VISIBILITY).show, false, `${state}/${name}`);
    }
  }
});

test('기존 보호 유지: 관리자 전용 메뉴 판정, 생성 요청 전 로그인 확인', () => {
  assert.match(app, /if \(!menuVisibility\[key\]\) return false;\s*if \(menuAdminOnly\[key\]\) return false;/);
  assert.match(app, /library: listedMenuVisibility\.library && \(!menuAdminOnly\.library \|\| isAdminMenuUser\)/);
  const loginCheck = app.indexOf('setIsMusicApiGenerating(true);');
  const request = app.indexOf('cloudfunctions.net/createSunoTrack');
  assert.ok(loginCheck > 0 && request > loginCheck);
  assert.match(app.slice(loginCheck, request), /if \(!user\) \{\s*showToast\("로그인이 필요합니다\."\);\s*return;/);
});
