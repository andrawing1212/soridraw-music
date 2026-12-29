// #1603 PR5: 저장·게시 규칙의 격리 시험(Firebase 연결 없음, Remote Config 는 대역).
// 실행(저장소 루트): npx tsx --test functions/scripts/test-admin-feature-flags.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { FEATURE_DEFINITIONS, FEATURE_STATES, feature, page, version } from '../../src/constants/featureRegistry.ts';
import { parseFeatureFlagPayload } from '../../src/lib/featureAccess.ts';
import {
  buildExplicitOffChanges,
  buildFeatureFlagPublishRequest,
  buildRestoreChanges,
  canSelectState,
  CANDIDATE_ONLY_KEYS,
  isPublishSupported,
  FEATURE_DISPLAY,
  FEATURE_FLAG_PUBLISH_ENABLED,
  getPublishBlockNote,
  parseFeatureFlagServerState,
} from '../../src/lib/featureFlagAdmin.ts';
// functions/ 는 CommonJS 라 잠금 버전 tsx 4.21.0 에서는 이름 import 가 되지 않는다. 기본 import 로 받는다.
import core from '../src/adminFeatureFlagsCore.ts';

const {
  FEATURE_FLAG_SERVICE_ACCOUNT_ID, guardRemoteConfig, handleFeatureFlagRequest, isLiveRemoteConfigRuntime, isStateAllowed, MAX_FLAG_REVISION, SERVER_FEATURE_DEFINITIONS,
} = core;

const PARAM = 'soridraw_feature_flags_preview_v1';
const RUNTIME_EMAIL = `${FEATURE_FLAG_SERVICE_ACCOUNT_ID}@sample.iam.gserviceaccount.com`;
const KEY = 'explore.sunoEmbedPlayback';
const ORIGIN = 'https://preview.soridraw.com';
const OTHER = { defaultValue: { value: 'keep-me' }, conditionalValues: { ios: { value: 'x' } } };
const json = (flags, rev = 3) => JSON.stringify({ v: 1, rev, flags });

/** ETag 가 낡으면 거절하는 Remote Config 대역. */
function fake({ value = json({ 'future.key': 'whatever' }), staff = 'master', parameter, groups, registry, enabled = ['preview'] } = {}) {
  const store = {
    version: 1,
    parameters: { other: structuredClone(OTHER) },
    groups,
    published: 0,
    userReads: 0,
    templateReads: 0,
  };
  if (parameter) store.parameters[PARAM] = parameter;
  else if (value !== null) store.parameters[PARAM] = { defaultValue: { value } };
  const deps = {
    enabledEnvironments: enabled,
    registry,
    getUserData: async () => { store.userReads += 1; return staff ? { staffRole: staff } : { role: 'admin' }; },
    getTemplate: async () => {
      store.templateReads += 1;
      return { etag: `etag-${store.version}`, parameters: structuredClone(store.parameters), parameterGroups: store.groups };
    },
    publishTemplate: async (template) => {
      if (template.etag !== `etag-${store.version}`) throw new Error('version mismatch');
      store.version += 1;
      store.published += 1;
      store.parameters = structuredClone(template.parameters);
      return { etag: `etag-${store.version}` };
    },
  };
  const call = (data, { uid = 'u1', origin = ORIGIN } = {}) => handleFeatureFlagRequest({ uid, origin, data }, deps);
  const read = () => call({ action: 'read', environment: 'preview' });
  const publish = async (changes, overrides = {}) => {
    const current = await read();
    return call({
      action: 'publish', environment: 'preview', expectedRevision: current.rev, expectedEtag: current.etag, changes, ...overrides,
    });
  };
  const flags = () => JSON.parse(store.parameters[PARAM].defaultValue.value).flags;
  return { store, deps, call, read, publish, flags };
}
const rejects = (promise, code) => assert.rejects(promise, (error) => error.code === code);
const open = [{ key: KEY, from: 'off', to: 'admin' }];

test('서버 등록부 = 게시 지원 클라이언트 등록부 + legacyVerified; 후보 3키는 로컬 전용', () => {
  assert.deepEqual(CANDIDATE_ONLY_KEYS, ['explore.sunoResponsivePlayer', 'musicNote.sunoEmbedPlayback', 'explore.sunoHiddenPlayback']);
  const pending = FEATURE_DEFINITIONS.filter((item) => !isPublishSupported(item.key));
  assert.deepEqual(pending.map((item) => item.key), CANDIDATE_ONLY_KEYS);
  assert(pending.every((item) => item.codeDefault === 'off' && item.kind === 'feature'));
  const client = FEATURE_DEFINITIONS.filter((item) => isPublishSupported(item.key)).map((item) => ({ ...item, legacyVerified: FEATURE_DISPLAY[item.key]?.legacyVerified === true }));
  const server = SERVER_FEATURE_DEFINITIONS.map((item) => ({ ...item, legacyVerified: item.legacyVerified === true }));
  assert.deepEqual(server, client);
});

test('호환 미확인 버전 규칙은 클라이언트 canSelectState 와 전 조합 일치', () => {
  for (const definition of [version('a.v', 'page.a'), feature('a.f', 'page.a'), page('page.a')]) {
    for (const legacyVerified of [true, false]) {
      for (const current of FEATURE_STATES) {
        for (const next of FEATURE_STATES) {
          assert.equal(
            isStateAllowed({ ...definition, legacyVerified }, current, next),
            canSelectState({ definition, current, next, legacyVerified }),
          );
        }
      }
    }
  }
});

test('인증·권한: 비로그인·admin·구형 관리자 거절, 비로그인은 읽기 0', async () => {
  const anonymous = fake();
  await rejects(anonymous.call({ action: 'read', environment: 'preview' }, { uid: null }), 'unauthenticated');
  assert.equal(anonymous.store.userReads + anonymous.store.templateReads, 0);
  for (const staff of ['admin', null]) {
    const target = fake({ staff });
    await rejects(target.call({ action: 'read', environment: 'preview' }), 'permission-denied');
    assert.equal(target.store.templateReads, 0);
  }
});

test('환경: Origin 불일치·미승인 환경·기본값(빈 목록) 거절', async () => {
  const target = fake();
  await rejects(target.call({ action: 'read', environment: 'production' }), 'permission-denied');
  await rejects(target.call({ action: 'read', environment: 'preview' }, { origin: 'https://evil.example' }), 'permission-denied');
  await rejects(target.call({ action: 'read', environment: 'preview' }, { origin: 'constructor' }), 'permission-denied');
  await rejects(fake({ enabled: [] }).read(), 'failed-precondition');
  await rejects(
    target.call({ action: 'read', environment: 'production' }, { origin: 'https://soridraw.com' }),
    'failed-precondition',
  );
});

test('스키마: 전체 JSON·추가 필드·모르는 키·잘못된 값·중복·빈 목록 거절', async () => {
  const target = fake();
  const cases = [
    [], [{ key: 'future.key', from: 'off', to: 'public' }], [{ key: KEY, from: 'off', to: 'everyone' }],
    [{ key: KEY, from: 'off', to: 'admin', extra: 1 }], [...open, ...open], 'x',
  ];
  for (const changes of cases) await rejects(target.publish(changes), 'invalid-argument');
  await rejects(target.publish(open, { flags: { [KEY]: 'public' } }), 'invalid-argument');
  await rejects(target.publish(open, { expectedEtag: 1 }), 'invalid-argument');
  await rejects(target.call({ action: 'delete', environment: 'preview' }), 'invalid-argument');
  assert.equal(target.store.published, 0);
});

test('게시: 고른 키만 바뀌고 rev+1, 모르는 flag·다른 파라미터 보존, 앱 파서 통과', async () => {
  const target = fake();
  const result = await target.publish(open);
  assert.equal(result.rev, 4);
  assert.equal(result.etag, 'etag-2');
  assert.deepEqual(target.flags(), { 'future.key': 'whatever', [KEY]: 'admin' });
  assert.deepEqual(target.store.parameters.other, OTHER);
  assert.equal(parseFeatureFlagPayload(result.value).flags[KEY], 'admin');
  assert.equal(target.store.parameters[PARAM].conditionalValues, undefined);
});

test('파라미터가 없으면 rev 0 에서 만든다', async () => {
  const target = fake({ value: null });
  assert.equal((await target.read()).rev, 0);
  assert.equal((await target.publish(open)).rev, 1);
});

test('충돌: 낡은 rev·ETag(콘솔의 rev 미증가 수정 포함)·from 불일치·게시 경합', async () => {
  const target = fake();
  const before = await target.read();
  target.store.version += 1; // rev 를 올리지 않은 다른 템플릿 수정
  const stale = { action: 'publish', environment: 'preview', expectedRevision: before.rev, expectedEtag: before.etag, changes: open };
  await rejects(target.call(stale), 'aborted');
  await rejects(target.publish(open, { expectedRevision: 2 }), 'aborted');
  await rejects(target.publish([{ key: KEY, from: 'public', to: 'off' }]), 'aborted');
  assert.equal(target.store.published, 0);
  const getTemplate = target.deps.getTemplate;
  const current = await target.read();
  target.deps.getTemplate = async () => { const template = await getTemplate(); target.store.version += 1; return template; };
  await rejects(target.call({ ...stale, expectedEtag: `etag-${target.store.version}`, expectedRevision: current.rev }), 'aborted');
  assert.equal(target.store.published, 0);
});

test('기존 값을 해석할 수 없으면 덮어쓰지 않는다', async () => {
  const broken = [
    { value: 'not json' }, { value: '{"v":2,"rev":1,"flags":{}}' }, { value: json({ [KEY]: 'onn' }) },
    { parameter: { defaultValue: { useInAppDefault: true } } },
    { parameter: { defaultValue: { value: json({}) }, conditionalValues: { ios: { value: json({}) } } } },
    { value: null, groups: { g: { parameters: { [PARAM]: {} } } } },
  ];
  for (const options of broken) {
    const target = fake(options);
    await rejects(target.read(), 'failed-precondition');
    assert.equal(target.store.published, 0);
  }
});

test('부모 권한: 상위보다 넓게 열 수 없고, 닫기는 항상 가능', async () => {
  const target = fake({ value: json({ 'page.explore': 'admin', [KEY]: 'public' }) });
  await rejects(target.publish([{ key: KEY, from: 'public', to: 'public' }]), 'invalid-argument');
  await target.publish([{ key: KEY, from: 'public', to: 'member' }]);
  await rejects(target.publish([{ key: KEY, from: 'member', to: 'public' }]), 'failed-precondition');
  // 부모를 같은 게시에서 함께 열면 허용한다.
  await target.publish([{ key: KEY, from: 'member', to: 'public' }, { key: 'page.explore', from: 'admin', to: 'public' }]);
  assert.equal(target.flags()[KEY], 'public');
});

test('legacyVerified: 미확인 버전은 admin 불가·공개 축소 불가, 확인되면 off 복귀', async () => {
  const registry = [page('page.studio'), version('studio.editor', 'page.studio')];
  const target = fake({ value: json({}), registry });
  await rejects(target.publish([{ key: 'studio.editor', from: 'off', to: 'admin' }]), 'failed-precondition');
  await target.publish([{ key: 'studio.editor', from: 'off', to: 'public' }]);
  await rejects(target.publish([{ key: 'studio.editor', from: 'public', to: 'off' }]), 'failed-precondition');
  const verified = fake({
    value: json({ 'studio.editor': 'public' }), registry: [registry[0], { ...registry[1], legacyVerified: true }],
  });
  await verified.publish([{ key: 'studio.editor', from: 'public', to: 'off' }]);
  assert.equal(verified.flags()['studio.editor'], 'off');
});

test('명시적 off·되돌리기: 키를 지우지 않고 새 rev 로 게시', async () => {
  const target = fake({ value: json({}) });
  const server = parseFeatureFlagServerState(await target.read(), 'preview');
  const off = buildExplicitOffChanges(server.snapshot);
  assert.deepEqual(off, [{ key: KEY, from: 'off', to: 'off' }]); // 키가 없어도 "off" 를 올린다.
  await target.call(buildFeatureFlagPublishRequest('preview', server, off));
  assert.equal(target.flags()[KEY], 'off');
  assert.deepEqual(buildRestoreChanges(off), []);

  await target.publish(open);
  const restored = await target.publish(buildRestoreChanges(open));
  assert.equal(target.flags()[KEY], 'off');
  assert.equal(restored.rev, 6);
});

test('게시 실패는 aborted 이며 서버 원문 오류를 노출하지 않는다', async () => {
  const target = fake();
  target.deps.publishTemplate = async () => { throw new Error('secret-project-detail'); };
  await assert.rejects(target.publish(open), (error) => error.code === 'aborted' && !error.message.includes('secret'));
  target.deps.getTemplate = async () => { throw new Error('secret-project-detail'); };
  await assert.rejects(target.read(), (error) => error.code === 'unavailable' && !error.message.includes('secret'));
});

test('클라이언트: 게시는 승인 후 켜져 있고, 다른 환경·형식의 응답은 버린다', () => {
  assert.equal(FEATURE_FLAG_PUBLISH_ENABLED, true);
  const ok = { ok: true, environment: 'preview', etag: 'e', value: json({}) };
  assert.equal(parseFeatureFlagServerState(ok, 'preview').snapshot.rev, 3);
  for (const bad of [null, { ...ok, ok: false }, { ...ok, environment: 'test' }, { ...ok, value: 'x' }]) {
    assert.equal(parseFeatureFlagServerState(bad, 'preview'), null);
  }
});

test('rev: 상한이면 게시하지 않고, 상한 직전은 앱이 읽는 값으로 게시', async () => {
  const full = fake({ value: json({}, MAX_FLAG_REVISION) });
  assert.equal((await full.read()).rev, MAX_FLAG_REVISION);
  await rejects(full.publish(open), 'failed-precondition');
  assert.equal(full.store.published, 0);
  const last = await fake({ value: json({}, MAX_FLAG_REVISION - 1) }).publish(open);
  assert.equal(parseFeatureFlagPayload(last.value).rev, MAX_FLAG_REVISION);
  for (const rev of ['9007199254740992', '1e400', '-1', '1.5', '"3"']) {
    await rejects(fake({ value: `{"v":1,"rev":${rev},"flags":{}}` }).read(), 'failed-precondition');
  }
  const target = fake();
  for (const expectedRevision of [-1, 1.5, MAX_FLAG_REVISION + 1, '3', NaN]) {
    await rejects(target.publish(open, { expectedRevision }), 'invalid-argument');
  }
});

test('부모 제한: 화면 안내와 서버 판정이 전 조합 일치', async () => {
  const states = FEATURE_STATES;
  for (const parent of states) for (const from of states) for (const to of states) {
    if (from === to) continue;
    const target = fake({ value: json({ 'page.explore': parent, [KEY]: from }) });
    const { snapshot } = parseFeatureFlagServerState(await target.read(), 'preview');
    const changes = [{ key: KEY, from, to }];
    const note = getPublishBlockNote(snapshot, changes);
    if (note) await rejects(target.publish(changes), 'failed-precondition');
    else await target.publish(changes);
  }
});

test('복구 충돌: 되돌리기가 막혀도 값은 그대로이고 명시 off 는 가능', async () => {
  const target = fake({ value: json({ 'page.explore': 'admin', [KEY]: 'public' }) });
  const closed = [{ key: KEY, from: 'public', to: 'admin' }];
  await target.publish(closed);
  const server = parseFeatureFlagServerState(await target.read(), 'preview');
  assert.match(getPublishBlockNote(server.snapshot, buildRestoreChanges(closed)), /익스플로어.*새 기능 모두 비공개/);
  await rejects(target.publish(buildRestoreChanges(closed)), 'failed-precondition');
  assert.equal(target.flags()[KEY], 'admin');
  const off = buildExplicitOffChanges(server.snapshot);
  assert.equal(getPublishBlockNote(server.snapshot, off), null);
  await target.publish(off);
  assert.equal(target.flags()[KEY], 'off');
});

test('실행 환경: 에뮬레이터·demo·로컬에서는 Remote Config 클라이언트를 만들지 않는다', async () => {
  const live = { K_SERVICE: 'adminsetfeatureflags', GCLOUD_PROJECT: 'sample' };
  assert.equal(isLiveRemoteConfigRuntime(live), true);
  const blocked = [
    {}, { GCLOUD_PROJECT: 'sample' }, process.env,
    { ...live, FUNCTIONS_EMULATOR: 'true' }, { ...live, FIRESTORE_EMULATOR_HOST: 'x' },
    { ...live, FIREBASE_AUTH_EMULATOR_HOST: 'x' }, { ...live, FIREBASE_EMULATOR_HUB: 'x' },
    { ...live, GCLOUD_PROJECT: 'demo-x' }, { ...live, NODE_TEST_CONTEXT: 'child' },
  ];
  for (const env of blocked) {
    let clients = 0;
    let lookups = 0;
    const target = fake();
    const real = { getTemplate: target.deps.getTemplate, publishTemplate: target.deps.publishTemplate };
    const guarded = guardRemoteConfig(env, async () => { lookups += 1; return RUNTIME_EMAIL; }, () => { clients += 1; return real; });
    await rejects(guarded.publishTemplate({ etag: 'etag-1', parameters: {} }), 'failed-precondition');
    Object.assign(target.deps, guarded);
    await rejects(target.read(), 'failed-precondition');
    assert.equal(lookups + clients + target.store.templateReads + target.store.published, 0);
  }
  const target = fake();
  Object.assign(target.deps, guardRemoteConfig(live, async () => RUNTIME_EMAIL, () => ({ ...fake().deps })));
  assert.equal((await target.read()).rev, 3);
});

test('실행 계정: 기본 계정·다른 프로젝트·확인 실패면 조회·게시 모두 거절(호출 0)', async () => {
  const env = { K_SERVICE: 'adminsetfeatureflags', GCLOUD_PROJECT: 'sample' };
  const lookups = [
    async () => '', async () => 'default', async () => '123-compute@developer.gserviceaccount.com',
    async () => 'sample@appspot.gserviceaccount.com', async () => RUNTIME_EMAIL.replace('@sample.', '@other.'),
    async () => { throw new Error('metadata down'); },
  ];
  const cases = [...lookups.map((lookup) => [env, lookup]), [{ K_SERVICE: 'x' }, async () => RUNTIME_EMAIL]];
  for (const [runtime, lookup] of cases) {
    let clients = 0;
    const target = fake();
    const guarded = guardRemoteConfig(runtime, lookup, () => { clients += 1; return fake().deps; });
    await rejects(guarded.publishTemplate({ etag: 'etag-1', parameters: {} }), 'failed-precondition');
    Object.assign(target.deps, guarded);
    await rejects(target.read(), 'failed-precondition');
    assert.equal(clients, 0);
  }
});
