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
  version('studio.create.sample.nextUi', 'studio.create.sample'),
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
    'page.explore', 'explore.sunoEmbedPlayback', 'explore.sunoResponsivePlayer',
    'musicNote.sunoEmbedPlayback', 'explore.sunoHiddenPlayback', 'page.support', 'page.myPage', 'page.lab',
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
          assert.equal(result.allowed, parentAllowed && d.kind === 'page', d.key);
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
  // admin(선공개) 단계: 선택 전·legacy 는 기존, 본인이 new 를 고르면 신규
  assert.equal(use('admin', admin).usesNewVersion, false, '선택 전 기본은 기존 버전');
  assert.equal(use('admin', admin, { [key]: 'legacy' }).usesNewVersion, false);
  assert.equal(use('admin', admin, chosen).usesNewVersion, true);
  // member·public 공개 뒤에는 선택과 무관하게 관리자도 신규
  for (const state of ['member', 'public']) {
    for (const versionChoices of [undefined, chosen, { [key]: 'legacy' }]) {
      assert.equal(use(state, admin, versionChoices).usesNewVersion, true, state);
    }
  }
  // 인증 확인 전: admin·member 는 로딩, public 은 신원과 무관하게 신규, off 는 기존
  for (const [state, usesNewVersion, loading] of [['admin', false, true], ['member', false, true], ['public', true, false], ['off', false, false]]) {
    const result = use(state, pending, chosen);
    assert.deepEqual([result.allowed, result.usesNewVersion, result.loading], [true, usesNewVersion, loading], state);
  }
});

// 설계 3-3 표를 구현과 별도로 옮겨 적은 기대값. 열: 비로그인 · 일반 로그인 · 확인된 관리자
const DESIGN_TABLE = {
  off: [false, false, false],
  admin: [false, false, true],
  member: [false, true, true],
  public: [true, true, true],
};
const column = (user) => {
  if (!user.signedIn) return 0;
  return user.isAdminVerified && user.uid ? 2 : 1;
};
// 'yes' 통과 · 'no' 차단 · 'wait' 인증 확인 대기
const verdict = (state, user) => {
  if (!user.authReady) return { off: 'no', admin: 'wait', member: 'wait', public: 'yes' }[state];
  return DESIGN_TABLE[state][column(user)] ? 'yes' : 'no';
};
const closed = (loading = false) => ({ allowed: false, usesNewVersion: false, loading });

function expectedAccess({ chain, flags, user, parentAllowed, choice }) {
  const stateOf = (definition) => {
    const value = flags?.[definition.key];
    if (value === undefined) return definition.kind === 'page' ? 'public' : 'off';
    return value in DESIGN_TABLE ? value : 'off';
  };
  const [own, ...ancestors] = chain;
  const above = ancestors.map((definition) => verdict(stateOf(definition), user));
  if (!parentAllowed || above.includes('no')) return closed();
  const state = stateOf(own);
  if (own.kind !== 'version') {
    const self = verdict(state, user);
    if (self === 'no') return closed();
    if (self === 'wait' || above.includes('wait')) return closed(true);
    return { allowed: true, usesNewVersion: false, loading: false };
  }
  if (above.includes('wait')) return closed(true);
  const self = verdict(state, user);
  if (self === 'wait') return { allowed: true, usesNewVersion: false, loading: true };
  // 관리자 선택은 admin 단계 한정. member·public 은 대상이면 신규.
  const usesNewVersion = self === 'yes' && (state !== 'admin' || choice === 'new');
  return { allowed: true, usesNewVersion, loading: false };
}

const chainOf = (key) => {
  const chain = [];
  for (let next = key; next !== null;) {
    const definition = registry.find((d) => d.key === next);
    chain.push(definition);
    next = definition.parent;
  }
  return chain;
};
// 사슬의 모든 키에 모든 원격값을 조합한다.
const flagCombinations = (chain) => chain.reduce((combos, { key }) => combos.flatMap((flags) => (
  remoteValues.map((value) => (value === undefined ? flags : { ...flags, [key]: value }))
)), [{}]);

test('속성: 조상 사슬 전체 조합에서 설계 표와 일치하고 기존 판정보다 넓어지지 않음', () => {
  for (const { key } of registry) {
    const chain = chainOf(key);
    let opened = 0;
    let upgraded = 0;
    for (const flags of [null, ...flagCombinations(chain)]) {
      for (const user of users) {
        for (const choice of [undefined, 'new', 'legacy']) {
          for (const parentAllowed of bools) {
            const { allowed, usesNewVersion, loading } = evaluate(key, flags, user, {
              parentAllowed, versionChoices: choice ? { [key]: choice } : undefined,
            });
            const context = JSON.stringify({ key, flags, user, choice, parentAllowed });
            assert.deepEqual(
              { allowed, usesNewVersion, loading },
              expectedAccess({ chain, flags, user, parentAllowed, choice }),
              context,
            );
            if (!parentAllowed) assert.equal(allowed, false, context);
            if (allowed) opened += 1;
            if (usesNewVersion) upgraded += 1;
          }
        }
      }
    }
    // 검증이 비어 있지 않은지: 모든 키가 실제로 열리고, version 키는 신규 버전까지 간다.
    assert.ok(opened > 0, key);
    assert.equal(upgraded > 0, chain[0].kind === 'version', key);
  }
});

test('version: 조상이 admin·member 이면 인증 확인 전에는 닫힌 로딩', () => {
  for (const key of ['studio.sampleVersion', 'studio.create.sample.nextUi']) {
    for (const ancestor of chainOf(key).slice(1)) {
      for (const state of ['admin', 'member']) {
        for (const own of ['off', 'public']) {
          const flags = { 'page.studio': 'public', 'studio.create.sample': 'public', [key]: own, [ancestor.key]: state };
          for (const user of users.filter((u) => !u.authReady)) {
            const result = evaluate(key, flags, user);
            assert.deepEqual(
              [result.allowed, result.usesNewVersion, result.loading],
              [false, false, true],
              JSON.stringify({ key, flags, user }),
            );
          }
        }
      }
    }
  }
});

test('flags 없는 snapshot 은 예외 없이 미수신으로 처리', () => {
  for (const snapshot of [{}, { v: 1, rev: 1 }, { v: 1, rev: 1, flags: null }]) {
    assert.equal(evaluateFeatureAccess({ key: 'page.studio', snapshot, user: guest, parentAllowed: true }).allowed, true);
    assert.equal(evaluateFeatureAccess({ key: 'studio.create.sample', snapshot, user: admin, parentAllowed: true, registry }).allowed, false);
  }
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
        const expected = isAdmin && { off: false, admin: choice === 'new', member: true, public: true }[state];
        assert.equal(resolveAdminUsesNewVersion({ state, isAdmin, choice }), expected, `${state}/${isAdmin}/${choice}`);
      }
    }
  }
});
