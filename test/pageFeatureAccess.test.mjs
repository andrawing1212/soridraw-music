// #1603 Feature Flag PR3: 페이지 판정·메뉴 좁히기·고객지원 항목. 실행: npx tsx --test test/pageFeatureAccess.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPageFeatureUser,
  decodePageGates,
  resolveWorkspaceGate,
  encodePageGates,
  isPageListed,
  narrowMenuVisibility,
} from '../src/lib/pageFeatureAccess.ts';
import { ADMIN_VERIFICATION_MODE, getScreenPageIds, needsAdminRoleVerification } from '../src/lib/adminRoleVerification.ts';
import { getAccountMenuEntries } from '../src/components/account/accountMenu.ts';

const guest = { signedIn: false, authReady: true, isAdminVerified: false, uid: null };
const member = { signedIn: true, authReady: true, isAdminVerified: false, uid: 'u1' };
const admin = { signedIn: true, authReady: true, isAdminVerified: true, uid: 'a1' };
const unresolved = { signedIn: true, authReady: false, isAdminVerified: false, uid: 'a1' };
const visibility = { home: true, explore: true, studio: true, musicNote: true, library: true, lab: true, myPage: true };

const gatesFor = (state, user) => decodePageGates(encodePageGates(
  state ? { v: 1, rev: 1, flags: { 'page.library': state, 'page.support': state } } : null,
  user,
));

test('원격 값이 없으면 확인 전 비로그인 포함 전부 open 이고 메뉴 객체도 그대로다', () => {
  for (const user of [guest, member, admin, unresolved]) {
    const gates = gatesFor(null, user);
    assert.ok(Object.values(gates).every((gate) => gate === 'open'));
    assert.equal(narrowMenuVisibility(visibility, gates), visibility);
  }
});

test('상태 × 사용자 판정', () => {
  const table = {
    off: ['blocked', 'blocked', 'blocked', 'blocked'],
    admin: ['blocked', 'blocked', 'open', 'admin-loading'],
    member: ['login', 'open', 'open', 'loading'],
    public: ['open', 'open', 'open', 'open'],
  };
  for (const [state, expected] of Object.entries(table)) {
    [guest, member, admin, unresolved].forEach((user, index) => {
      const gates = gatesFor(state, user);
      assert.equal(gates.library, expected[index], `${state}/${index}`);
      assert.equal(gates.support, expected[index], `${state}/${index}`);
      assert.equal(gates.studio, 'open');
    });
  }
});

test('메뉴는 좁히기만 한다: 숨긴 메뉴는 public 이어도 숨김, blocked·admin-loading 은 내림', () => {
  const hidden = { ...visibility, library: false };
  assert.equal(narrowMenuVisibility(hidden, gatesFor('public', admin)).library, false);
  assert.equal(narrowMenuVisibility(visibility, gatesFor('off', admin)).library, false);
  assert.equal(narrowMenuVisibility(visibility, gatesFor('admin', unresolved)).library, false);
  assert.equal(narrowMenuVisibility(visibility, gatesFor('member', unresolved)).library, true);
  assert.equal(narrowMenuVisibility(visibility, gatesFor('member', guest)).library, true);
  assert.equal(isPageListed('login'), true);
});

test('고객지원 항목: 기본은 기존 순서, 막히면 항목만 빠지고 끝에 구분선이 남지 않는다', () => {
  const base = { signedIn: false, isAdmin: false, canMyPage: true, canExplore: true };
  assert.deepEqual(getAccountMenuEntries(base), ['design-mode', 'divider', 'support']);
  assert.deepEqual(getAccountMenuEntries({ ...base, canSupport: false }), ['design-mode']);
  assert.deepEqual(
    getAccountMenuEntries({ ...base, signedIn: true, canSupport: false }),
    ['my-page', 'my-muse', 'settings', 'divider', 'design-mode', 'divider', 'logout'],
  );
});

test('관리자 확인 방식: 기본은 passive(요청 0), on-demand 는 캐시 관리자 + admin 화면 + 미확인일 때만', () => {
  assert.equal(ADMIN_VERIFICATION_MODE, 'passive');
  const snapshot = { v: 1, rev: 1, flags: { 'page.library': 'admin', 'page.lab': 'off' } };
  const base = { cachedAdmin: true, checkStarted: false, screen: getScreenPageIds('/studio', 'library'), snapshot };
  assert.equal(needsAdminRoleVerification(base), false);
  const on = { ...base, mode: 'on-demand' };
  assert.equal(needsAdminRoleVerification(on), true);
  assert.equal(needsAdminRoleVerification({ ...on, cachedAdmin: false }), false);
  assert.equal(needsAdminRoleVerification({ ...on, checkStarted: true }), false);
  assert.equal(needsAdminRoleVerification({ ...on, snapshot: null }), false);
  assert.equal(needsAdminRoleVerification({ ...on, screen: getScreenPageIds('/lab', 'create') }), false);
  assert.equal(needsAdminRoleVerification({ ...on, screen: getScreenPageIds('/studio', 'create') }), false);
  assert.deepEqual(getScreenPageIds('/admin/users', 'library'), []);
});

test('역할 확인 완료 + 관리자 서버 확인 대기: member 는 open, admin 상태만 로딩, off 는 차단', () => {
  const state = { uid: 'a1', isAuthReady: true, isUserRoleReady: true, isAdminUser: true };
  const gates = (serverRoleCheck) => {
    const { user, adminCheckPending } = buildPageFeatureUser({ ...state, serverRoleCheck });
    return decodePageGates(encodePageGates(
      { v: 1, rev: 1, flags: { 'page.myPage': 'member', 'page.lab': 'admin', 'page.library': 'off' } },
      user,
      adminCheckPending,
    ));
  };
  // 캐시 프로필(확인 없음) → 세션 중간 리스너 연결(대기) → 서버 확인
  const steps = [null, { uid: 'a1', verified: false }, { uid: 'a1', verified: true }].map(gates);
  assert.deepEqual(steps.map((g) => g.myPage), ['open', 'open', 'open']);
  assert.deepEqual(steps.map((g) => g.lab), ['blocked', 'admin-loading', 'open']);
  assert.deepEqual(steps.map((g) => g.library), ['blocked', 'blocked', 'blocked']);
  // 다른 계정의 확인 결과는 쓰지 않는다.
  assert.equal(gates({ uid: 'other', verified: true }).lab, 'blocked');
});

test('F2 작업공간: 메뉴가 숨김이면 flag 가 open 이어도 차단, 역할 확인 전에는 로딩', () => {
  assert.equal(resolveWorkspaceGate({ menuAllowed: false, roleReady: true, gate: 'open' }), 'blocked');
  assert.equal(resolveWorkspaceGate({ menuAllowed: false, roleReady: false, gate: 'open' }), 'loading');
  assert.equal(resolveWorkspaceGate({ menuAllowed: true, roleReady: true, gate: 'open' }), 'open');
  assert.equal(resolveWorkspaceGate({ menuAllowed: true, roleReady: true, gate: 'blocked' }), 'blocked');
});
