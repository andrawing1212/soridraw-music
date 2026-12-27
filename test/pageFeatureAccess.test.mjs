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
import {
  ADMIN_ROLE_CHECK_TTL_MS,
  ADMIN_VERIFICATION_MODE,
  applyAdminRoleCheck,
  createAdminRoleCheckStore,
  getScreenPageIds,
  needsAdminRoleVerification,
} from '../src/lib/adminRoleVerification.ts';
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

test('관리자 확인 방식: 기본은 on-demand, passive 는 요청 0, on-demand 는 캐시 관리자 + admin 화면 + 미확인일 때만', () => {
  assert.equal(ADMIN_VERIFICATION_MODE, 'on-demand');
  const snapshot = { v: 1, rev: 1, flags: { 'page.library': 'admin', 'page.lab': 'off' } };
  const base = { cachedAdmin: true, checkStarted: false, screen: getScreenPageIds('/studio', 'library'), snapshot };
  assert.equal(needsAdminRoleVerification({ ...base, mode: 'passive' }), false);
  const on = base;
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

// B(on-demand) 일회성 확인. 읽기는 mock 카운트만 센다.
const counted = (result) => {
  const read = () => { read.count += 1; return result(); };
  read.count = 0;
  return read;
};
const adminFlags = { v: 1, rev: 1, flags: { 'page.lab': 'admin', 'page.library': 'admin' } };
const cachedUser = { signedIn: true, authReady: true, isAdminVerified: false, uid: 'a1' };
const labGate = (store, overrides = {}) => {
  const merged = applyAdminRoleCheck({
    mode: 'on-demand', user: cachedUser, adminCheckPending: false, cachedAdmin: true, listenerStarted: false,
    status: store.peek('a1'), screen: ['lab'], snapshot: adminFlags, ...overrides,
  });
  return decodePageGates(encodePageGates(adminFlags, merged.user, merged.adminCheckPending)).lab;
};

test('일회성 확인: 동시·반복 요청과 화면 재진입에도 세션당 읽기 1번', async () => {
  const store = createAdminRoleCheckStore();
  const read = counted(async () => true);
  assert.equal(labGate(store), 'admin-loading');
  const first = store.request('a1', read);
  const second = store.request('a1', read);
  assert.equal(labGate(store), 'admin-loading');
  await Promise.all([first, second]);
  await store.request('a1', read);
  assert.equal(read.count, 1);
  assert.equal(labGate(store), 'open');
  store.syncSession(null);
});

test('일회성 확인: 관리자 아님·읽기 실패는 닫히고 다시 읽지 않는다', async (t) => {
  t.mock.method(console, 'warn', () => {});
  for (const result of [async () => false, async () => { throw new Error('unavailable'); }]) {
    const store = createAdminRoleCheckStore();
    const read = counted(result);
    await store.request('a1', read);
    await store.request('a1', read);
    assert.equal(read.count, 1);
    assert.equal(labGate(store), 'blocked');
  }
});

test('철회: 로그아웃·계정 변경은 즉시 폐기, 늦은 응답은 무시', async () => {
  const store = createAdminRoleCheckStore();
  await store.request('a1', async () => true);
  store.syncSession(null);
  assert.equal(store.peek('a1'), undefined);
  let resolve;
  const late = store.request('a1', () => new Promise((done) => { resolve = done; }));
  store.syncSession('b1');
  resolve(true);
  await late;
  assert.equal(store.peek('a1'), undefined);
  assert.equal(store.peek('b1'), undefined);
});

test('철회: 만료되면 재확인 읽기 없이 닫힌다', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const store = createAdminRoleCheckStore();
  const read = counted(async () => true);
  let notified = 0;
  await store.request('a1', read);
  store.subscribe(() => { notified += 1; });
  t.mock.timers.tick(ADMIN_ROLE_CHECK_TTL_MS - 1);
  assert.equal(labGate(store), 'open');
  t.mock.timers.tick(1);
  assert.equal(notified, 1);
  assert.equal(labGate(store), 'blocked');
  await store.request('a1', read);
  assert.equal(read.count, 1);
});

test('철회: 루트 리스너가 붙거나 캐시가 비관리자가 되면 일회성 결과를 쓰지 않는다', async () => {
  const store = createAdminRoleCheckStore();
  await store.request('a1', async () => true);
  assert.equal(labGate(store, { listenerStarted: true }), 'blocked');
  assert.equal(labGate(store, { listenerStarted: true, adminCheckPending: true }), 'admin-loading');
  assert.equal(labGate(store, { cachedAdmin: false }), 'blocked');
  store.syncSession(null);
});

test('일반 사용자·admin flag 없는 화면·passive 는 입력을 바꾸지 않는다(읽기 요청 없음)', () => {
  const base = { cachedAdmin: true, checkStarted: false, screen: ['lab'], snapshot: adminFlags, mode: 'on-demand' };
  assert.equal(needsAdminRoleVerification({ ...base, cachedAdmin: false }), false);
  assert.equal(needsAdminRoleVerification({ ...base, screen: ['home'] }), false);
  assert.equal(needsAdminRoleVerification({ ...base, mode: 'passive' }), false);
  const store = createAdminRoleCheckStore();
  assert.equal(labGate(store, { mode: 'passive' }), 'blocked');
  assert.equal(labGate(store, { cachedAdmin: false }), 'blocked');
  assert.equal(labGate(store, { screen: ['home'] }), 'blocked');
});
