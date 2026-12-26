// #1603 Feature Flag PR1: 등록부 + 순수 평가 함수. 실행: npx tsx --test test/featureAccess.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { FEATURE_DEFINITIONS, FEATURE_STATES, page, feature, version } from '../src/constants/featureRegistry.ts';
import {
  evaluateFeatureAccess,
  getFeatureVersionStorageKey,
  parseFeatureFlagPayload,
  parseFeatureVersionChoices,
  resolveAdminUsesNewVersion,
} from '../src/lib/featureAccess.ts';

const registry = [
  page('page.studio'),
  feature('studio.create.sample', 'page.studio'),
  feature('studio.create.sample.sub', 'studio.create.sample'),
  version('studio.sampleVersion', 'page.studio'),
];

const bools = [true, false];
const users = bools.flatMap((signedIn) => bools.flatMap((authReady) => bools.flatMap((isAdminVerified) => (
  ['u1', null].map((uid) => ({ signedIn, authReady, isAdminVerified, uid }))
))));
const guest = { signedIn: false, authReady: true, isAdminVerified: false, uid: null };
const member = { signedIn: true, authReady: true, isAdminVerified: false, uid: 'u1' };
const admin = { signedIn: true, authReady: true, isAdminVerified: true, uid: 'a1' };
const pending = { signedIn: false, authReady: false, isAdminVerified: false, uid: null };

// undefined = 원격 값에 키 없음, 'bogus' = 검증을 거치지 않은 값
const remoteValues = [undefined, ...FEATURE_STATES, 'bogus'];
const snap = (flags) => ({ v: 1, rev: 1, flags });
const evaluate = (key, flags, user, extra = {}) => evaluateFeatureAccess({
  key, snapshot: flags === null ? null : snap(flags), user, parentAllowed: true, registry, ...extra,
});

test('등록부: 페이지 키·종류별 기본값·부모 구조', () => {
  assert.deepEqual(FEATURE_DEFINITIONS.map((d) => d.key), [
    'page.home', 'page.studio', 'page.musicNote', 'page.library',
    'page.explore', 'page.support', 'page.myPage', 'page.lab',
  ]);
  const keys = new Set(FEATURE_DEFINITIONS.map((d) => d.key));
  assert.equal(keys.size, FEATURE_DEFINITIONS.length);
  for (const d of FEATURE_DEFINITIONS) {
    assert.equal(d.codeDefault, d.kind === 'page' ? 'public' : 'off', d.key);
    assert.doesNotMatch(d.key, /admin|auth/i);
    if (d.parent !== null) assert.ok(keys.has(d.parent), d.key);
  }
});

test('원격 값이 없으면 기존 페이지는 기존 판정 그대로', () => {
  for (const d of FEATURE_DEFINITIONS) {
    for (const user of users) {
      for (const parentAllowed of bools) {
        for (const snapshot of [null, snap({})]) {
          const result = evaluateFeatureAccess({ key: d.key, snapshot, user, parentAllowed });
          assert.equal(result.allowed, parentAllowed, d.key);
          assert.equal(result.loading, false);
          assert.equal(result.usesNewVersion, false);
        }
      }
    }
  }
});

test('상태 × 사용자 표(설계 3-3)', () => {
  const expected = {
    off: [false, false, false],
    admin: [false, false, true],
    member: [false, true, true],
    public: [true, true, true],
  };
  for (const [state, row] of Object.entries(expected)) {
    [guest, member, admin].forEach((user, i) => {
      assert.equal(evaluate('studio.create.sample', { 'studio.create.sample': state }, user).allowed, row[i], `${state}/${i}`);
    });
  }
  assert.equal(evaluate('studio.create.sample', { 'studio.create.sample': 'member' }, guest).reason, 'login-required');
});

test('인증 확인 전: admin·member 는 로딩, off 는 차단, public 은 통과', () => {
  const key = 'studio.create.sample';
  for (const state of ['admin', 'member']) {
    for (const user of users.filter((u) => !u.authReady)) {
      const result = evaluate(key, { [key]: state }, user);
      assert.deepEqual([result.allowed, result.loading, result.reason], [false, true, 'auth-loading']);
    }
  }
  assert.equal(evaluate(key, { [key]: 'off' }, pending).loading, false);
  assert.equal(evaluate(key, { [key]: 'public' }, pending).allowed, true);
});

test('관리자는 실시간 확인된 로그인 관리자만', () => {
  const key = 'studio.create.sample';
  for (const user of users) {
    const result = evaluate(key, { [key]: 'admin' }, user);
    assert.equal(result.allowed, user.signedIn && user.authReady && user.isAdminVerified && user.uid !== null);
  }
});

test('등록부에 없는 키는 항상 차단, 원격의 모르는 키는 무시', () => {
  for (const key of ['nope', 'page.admin', '__proto__', 'constructor', 'toString']) {
    for (const user of users) {
      const result = evaluate(key, { [key]: 'public' }, user);
      assert.deepEqual([result.allowed, result.usesNewVersion, result.reason], [false, false, 'unknown-key']);
    }
  }
  assert.equal(evaluate('page.studio', { 'page.unknown': 'off' }, guest).allowed, true);
});

test('부모 flag 가 막으면 자식도 막힘', () => {
  const open = { 'studio.create.sample': 'public', 'studio.create.sample.sub': 'public', 'studio.sampleVersion': 'public' };
  for (const key of Object.keys(open)) {
    const result = evaluate(key, { ...open, 'page.studio': 'off' }, member);
    assert.deepEqual([result.allowed, result.usesNewVersion], [false, false], key);
  }
  assert.equal(evaluate('studio.create.sample.sub', { ...open, 'studio.create.sample': 'admin' }, member).allowed, false);
  // 조상이 로딩이어도 자신이 off 면 로딩이 아니라 차단
  assert.equal(evaluate('studio.create.sample', { 'page.studio': 'member' }, pending).loading, false);
  assert.equal(evaluate('studio.create.sample', { ...open, 'page.studio': 'member' }, pending).loading, true);
});

test('잘못된 등록(없는 부모·순환·version 부모)은 차단', () => {
  const broken = [
    feature('a.orphan', 'missing'),
    feature('a.x', 'a.y'),
    feature('a.y', 'a.x'),
    page('page.studio'),
    version('a.v', 'page.studio'),
    feature('a.underVersion', 'a.v'),
  ];
  for (const key of ['a.orphan', 'a.x', 'a.underVersion']) {
    const flags = Object.fromEntries(broken.map((d) => [d.key, 'public']));
    assert.equal(evaluate(key, flags, admin, { registry: broken }).allowed, false, key);
  }
});

test('버전 flag: 대상이 아니면 기존 버전, off 는 전원 기존', () => {
  const key = 'studio.sampleVersion';
  const chosen = { [key]: 'new' };
  const use = (state, user, versionChoices) => evaluate(key, state ? { [key]: state } : null, user, { versionChoices });
  for (const user of [guest, member, admin]) {
    for (const state of [undefined, 'off']) {
      const result = use(state, user, chosen);
      assert.deepEqual([result.allowed, result.usesNewVersion], [true, false]);
    }
  }
  assert.deepEqual(['admin', 'member', 'public'].map((s) => use(s, guest).usesNewVersion), [false, false, true]);
  assert.deepEqual(['admin', 'member', 'public'].map((s) => use(s, member, chosen).usesNewVersion), [false, true, true]);
  for (const state of ['admin', 'member', 'public']) {
    assert.equal(use(state, admin).usesNewVersion, false, '선택 전 기본은 기존 버전');
    assert.equal(use(state, admin, { [key]: 'legacy' }).usesNewVersion, false);
    assert.equal(use(state, admin, chosen).usesNewVersion, true);
    const loading = use(state, pending, chosen);
    assert.deepEqual([loading.allowed, loading.usesNewVersion, loading.loading], [true, false, true]);
  }
});

test('속성: 모든 상태×사용자×원격값 조합에서 기존 판정보다 넓어지지 않음', () => {
  const keys = [...registry.map((d) => d.key), 'unknown.key'];
  const flagsOf = (key, own, parent) => Object.fromEntries(
    [['page.studio', parent], [key, own]].filter(([, value]) => value !== undefined),
  );
  let count = 0;
  for (const key of keys) {
    for (const own of remoteValues) {
      for (const parent of remoteValues) {
        for (const snapshotMissing of bools) {
          for (const user of users) {
            for (const choice of [undefined, 'new', 'legacy']) {
              for (const parentAllowed of bools) {
                const result = evaluate(key, snapshotMissing ? null : flagsOf(key, own, parent), user, {
                  parentAllowed, versionChoices: choice ? { [key]: choice } : undefined,
                });
                const context = JSON.stringify({ key, own, parent, snapshotMissing, user, choice, parentAllowed, result });
                if (result.allowed) assert.ok(parentAllowed && key !== 'unknown.key', context);
                if (result.usesNewVersion) {
                  assert.ok(result.allowed && !result.loading && user.authReady, context);
                  assert.equal(key, 'studio.sampleVersion', context);
                  if (user.signedIn && user.isAdminVerified && user.uid) assert.equal(choice, 'new', context);
                }
                if (result.loading) assert.ok(!user.authReady && !result.usesNewVersion, context);
                if (result.loading && key !== 'studio.sampleVersion') assert.equal(result.allowed, false, context);
                count += 1;
              }
            }
          }
        }
      }
    }
  }
  assert.equal(count, keys.length * remoteValues.length ** 2 * 2 * users.length * 3 * 2);
});

test('parseFeatureFlagPayload: 정상·손상·모르는 키', () => {
  const good = { v: 1, rev: 12, flags: { 'page.support': 'public', 'page.lab': 'off', 'future.key': 'admin' } };
  assert.deepEqual(parseFeatureFlagPayload(JSON.stringify(good)), good);
  assert.deepEqual(parseFeatureFlagPayload(good), good);
  assert.deepEqual(parseFeatureFlagPayload({ v: 1, rev: 0, flags: { 'future.key': 'beta' } }), { v: 1, rev: 0, flags: {} });
  const bad = [
    undefined, null, '', '{', 'null', '[]', 1,
    { rev: 1, flags: {} }, { v: 2, rev: 1, flags: {} }, { v: '1', rev: 1, flags: {} },
    { v: 1, flags: {} }, { v: 1, rev: -1, flags: {} }, { v: 1, rev: 1.5, flags: {} }, { v: 1, rev: '1', flags: {} },
    { v: 1, rev: 1 }, { v: 1, rev: 1, flags: [] }, { v: 1, rev: 1, flags: null },
    { v: 1, rev: 1, flags: { 'page.lab': 'OFF' } }, { v: 1, rev: 1, flags: { 'page.lab': false } },
  ];
  for (const raw of bad) assert.equal(parseFeatureFlagPayload(raw), null, JSON.stringify(raw));
  const proto = parseFeatureFlagPayload('{"v":1,"rev":1,"flags":{"__proto__":"public"}}');
  assert.equal(Object.getPrototypeOf(proto.flags), Object.prototype);
});

test('관리자 버전 선택 헬퍼', () => {
  assert.equal(getFeatureVersionStorageKey('abc'), 'soridraw_feature_version_v1_abc');
  assert.equal(getFeatureVersionStorageKey(null), null);
  assert.equal(getFeatureVersionStorageKey(''), null);
  assert.deepEqual(parseFeatureVersionChoices('{"a":"new","b":"legacy","c":"x"}'), { a: 'new', b: 'legacy' });
  for (const raw of [null, '', '{', '[]', '"new"']) assert.deepEqual(parseFeatureVersionChoices(raw), {});
  for (const state of FEATURE_STATES) {
    for (const isAdmin of bools) {
      for (const choice of [undefined, 'new', 'legacy']) {
        assert.equal(resolveAdminUsesNewVersion({ state, isAdmin, choice }), isAdmin && choice === 'new' && state !== 'off');
      }
    }
  }
});
