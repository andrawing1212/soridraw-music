// #1603 Feature Flag PR2: 수신·캐시·훅. 실행: npx tsx --test test/featureFlagService.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { version, page } from '../src/constants/featureRegistry.ts';
import {
  applyVersionPin,
  FeatureUserProvider,
  useFeatureAccess,
  useFeatureVersionChoice,
} from '../src/hooks/useFeatureAccess.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// 매번 새 모듈 인스턴스(= 새로 연 탭)를 만든다.
const load = (file, replacements = {}) => {
  let { outputText } = ts.transpileModule(readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  for (const [specifier, url] of Object.entries(replacements)) {
    outputText = outputText.replaceAll(`'${specifier}'`, () => `'${url}'`);
  }
  return `data:text/javascript;base64,${Buffer.from(`${outputText}\n//${Math.random()}`).toString('base64')}`;
};
const registryUrl = load('src/constants/featureRegistry.ts');
const accessUrl = load('src/lib/featureAccess.ts', { '../constants/featureRegistry': registryUrl });
const frameUrl = load('src/constants/splitFrameGlobal.ts');
const serviceUrl = () => load('src/services/featureFlagService.ts', {
  '../lib/featureAccess': accessUrl,
  '../constants/splitFrameGlobal': frameUrl,
});
const openTab = async () => import(serviceUrl());

function setBrowser(hostname, store = new Map()) {
  const events = [];
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
  };
  globalThis.window = { location: { hostname }, dispatchEvent: (event) => { events.push(event); } };
  return { store, events };
}

const payload = (rev, flags) => JSON.stringify({ v: 1, rev, flags });

test('환경별 키: 커스텀·호스팅 기본 도메인, 알 수 없는 호스트는 없음, 분할 프레임 판별은 그대로', async () => {
  const service = await openTab();
  const frame = await import(frameUrl);
  const hosts = {
    preview: ['preview.soridraw.com', 'soridraw-preview.web.app', 'soridraw-preview.firebaseapp.com'],
    test: ['test.soridraw.com', 'soridraw-test.web.app', 'soridraw-test.firebaseapp.com'],
    production: ['soridraw.com', 'www.soridraw.com', 'soridraw.web.app', 'soridraw.firebaseapp.com',
      'soridraw-app-866a5.web.app', 'soridraw-app-866a5.firebaseapp.com'],
  };
  for (const [env, list] of Object.entries(hosts)) {
    for (const host of list) {
      setBrowser(host);
      assert.equal(service.getFeatureFlagRemoteParam(), `soridraw_feature_flags_${env}_v1`, host);
      const customDomain = /(^|\.)soridraw\.com$/.test(host);
      assert.equal(frame.getSplitFrameEnvironment(), customDomain ? env : null, host);
    }
  }
  for (const host of ['localhost', 'evil.web.app', 'soridraw.web.app.evil.com']) {
    setBrowser(host);
    assert.equal(service.getFeatureFlagRemoteParam(), null, host);
    assert.equal(service.ingestFeatureFlagValue(payload(1, {})), false);
    assert.equal(service.readFeatureFlagSnapshot(), null);
  }
});

test('받은 적 없으면 null, 잘못된 값은 버리고 마지막 정상값 유지, 구독자는 바뀔 때만 호출', async () => {
  const { store } = setBrowser('soridraw.com');
  const service = await openTab();
  let calls = 0;
  const unsubscribe = service.subscribeFeatureFlags(() => { calls += 1; });
  assert.equal(service.readFeatureFlagSnapshot(), null);

  assert.equal(service.ingestFeatureFlagValue(payload(2, { 'page.lab': 'off' })), true);
  const good = service.readFeatureFlagSnapshot();
  assert.deepEqual(good.flags, { 'page.lab': 'off' });
  assert.equal(service.readFeatureFlagSnapshot(), good, '같은 객체');
  for (const bad of ['', '{', 'null', '{"v":2,"rev":3,"flags":{}}', payload(3, { 'page.lab': 'OFF' }), undefined]) {
    assert.equal(service.ingestFeatureFlagValue(bad), false, String(bad));
  }
  assert.equal(service.ingestFeatureFlagValue(payload(2, { 'page.lab': 'off' })), false);
  assert.equal(service.readFeatureFlagSnapshot(), good);
  assert.equal(calls, 1);
  assert.deepEqual([...store.keys()], ['soridraw_feature_flags_last_good_v1_production']);
  unsubscribe();
  service.ingestFeatureFlagValue(payload(4, {}));
  assert.equal(calls, 1);
});

test('오프라인으로 새로 연 탭은 환경별 마지막 정상값을 쓰고, 손상된 저장값은 무시', async () => {
  const { store } = setBrowser('soridraw.com');
  (await openTab()).ingestFeatureFlagValue(payload(5, { 'page.lab': 'admin' }));
  const reopened = await openTab();
  assert.deepEqual(reopened.readFeatureFlagSnapshot().flags, { 'page.lab': 'admin' });
  setBrowser('preview.soridraw.com', store);
  assert.equal(reopened.readFeatureFlagSnapshot(), null, '다른 환경 값을 섞지 않는다');
  setBrowser('soridraw.com', new Map([['soridraw_feature_flags_last_good_v1_production', '{']]));
  assert.equal((await openTab()).readFeatureFlagSnapshot(), null);
});

test('다른 탭이 저장한 값은 다음 읽기에 반영, 저장소가 막혀도 이번 세션 값 유지', async () => {
  setBrowser('soridraw.com');
  const first = await openTab();
  const second = await openTab();
  first.ingestFeatureFlagValue(payload(1, { 'page.lab': 'public' }));
  second.readFeatureFlagSnapshot();
  first.ingestFeatureFlagValue(payload(2, { 'page.lab': 'off' }));
  assert.equal(second.readFeatureFlagSnapshot().rev, 2);

  globalThis.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal(second.ingestFeatureFlagValue(payload(3, {})), true);
  assert.equal(second.readFeatureFlagSnapshot().rev, 3, '옛 저장값으로 되돌아가지 않는다');
  globalThis.localStorage = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => { throw new Error('SecurityError'); } };
  const blocked = await openTab();
  assert.equal(blocked.readFeatureFlagSnapshot(), null);
  blocked.ingestFeatureFlagValue(payload(9, {}));
  assert.equal(blocked.readFeatureFlagSnapshot().rev, 9);
});

test('관리자 버전 선택: uid 별 기기 저장, uid 없으면 저장 안 함', async () => {
  const { store } = setBrowser('soridraw.com');
  const service = await openTab();
  service.writeFeatureVersionChoice(null, 'studio.x', 'new');
  assert.equal(store.size, 0);
  service.writeFeatureVersionChoice('a1', 'studio.x', 'new');
  assert.equal(store.get('soridraw_feature_version_v1_a1'), '{"studio.x":"new"}');
  const choices = service.readFeatureVersionChoices('a1');
  assert.equal(service.readFeatureVersionChoices('a1'), choices);
  assert.deepEqual(service.readFeatureVersionChoices('a2'), {});
});

test('다른 탭 저장(storage 이벤트) → 구독자 알림, 손상값·다른 키 무시, 마지막 해제 때 정리', async () => {
  const { store } = setBrowser('soridraw.com');
  const handlers = new Set();
  globalThis.window.addEventListener = (type, handler) => { if (type === 'storage') handlers.add(handler); };
  globalThis.window.removeEventListener = (type, handler) => { if (type === 'storage') handlers.delete(handler); };
  const first = await openTab();
  const second = await openTab();
  let calls = 0;
  let others = 0;
  const off = second.subscribeFeatureFlags(() => { calls += 1; });
  const offOther = second.subscribeFeatureFlags(() => { others += 1; });
  assert.equal(handlers.size, 1);
  const key = 'soridraw_feature_flags_last_good_v1_production';
  const fire = (eventKey, newValue) => handlers.forEach((handler) => handler({ key: eventKey, newValue }));

  first.ingestFeatureFlagValue(payload(2, { 'page.lab': 'off' }));
  assert.equal(second.readFeatureFlagSnapshot().rev, 2);
  fire(key, store.get(key)); // 이미 읽은 뒤에도 알림은 나간다
  assert.deepEqual([calls, others], [1, 1]);

  for (const bad of ['{', null, '{"v":2,"rev":3,"flags":{}}']) {
    if (bad === null) store.delete(key); else store.set(key, bad);
    fire(key, bad);
    assert.equal(second.readFeatureFlagSnapshot().rev, 2);
  }
  fire('soridraw_feature_flags_last_good_v1_preview', payload(9, {}));
  fire(null, null);
  assert.deepEqual([calls, others], [1, 1]);

  off();
  assert.equal(handlers.size, 1);
  offOther();
  assert.equal(handlers.size, 0);
});

const registry = [page('page.studio'), version('studio.sample', 'page.studio')];
const admin = { signedIn: true, authReady: true, isAdminVerified: true, uid: 'a1' };
const member = { signedIn: true, authReady: true, isAdminVerified: false, uid: 'u1' };

test('훅: Provider·인자 주입, 저장된 값과 관리자 선택 반영, Provider 가 없으면 닫힘', () => {
  setBrowser('soridraw.com', new Map([
    ['soridraw_feature_flags_last_good_v1_production', payload(1, { 'studio.sample': 'admin' })],
    ['soridraw_feature_version_v1_a1', '{"studio.sample":"new"}'],
    ['soridraw_feature_version_v1_u1', '{"studio.sample":"new"}'],
  ]));
  const seen = [];
  const Probe = ({ options }) => {
    seen.push([
      useFeatureAccess('studio.sample', { parentAllowed: true, registry, ...options }).usesNewVersion,
      useFeatureAccess('page.studio', { parentAllowed: false, registry, ...options }).allowed,
      useFeatureVersionChoice('studio.sample', options?.user).choice,
      useFeatureVersionChoice('studio.sample', options?.user).canChoose,
    ]);
    return null;
  };
  renderToStaticMarkup(createElement(FeatureUserProvider, { user: admin }, createElement(Probe)));
  renderToStaticMarkup(createElement(FeatureUserProvider, { user: admin }, createElement(Probe, { options: { user: member } })));
  renderToStaticMarkup(createElement(Probe));
  assert.deepEqual(seen, [
    [true, false, 'new', true],
    [false, false, undefined, false], // 일반 사용자: 기기에 선택이 있어도 admin 단계는 기존 버전
    [false, false, undefined, false], // Provider 없음: 확인 전으로 취급
  ]);
});

test('버전 고정: 열린 화면은 유지, 계정·권한·화면 진입이 바뀌거나 차단되면 즉시 반영', () => {
  const legacy = { allowed: true, reason: 'flag-off', usesNewVersion: false, loading: false };
  const next = { allowed: true, reason: 'allowed', usesNewVersion: true, loading: false };
  const first = applyVersionPin(null, 'a', legacy);
  assert.equal(applyVersionPin(first.pin, 'a', next).result, legacy);
  assert.equal(applyVersionPin(first.pin, 'b', next).result, next);
  const blocked = { allowed: false, reason: 'parent-menu', usesNewVersion: false, loading: false };
  assert.deepEqual(applyVersionPin(first.pin, 'a', blocked), { pin: null, result: blocked });
  const loading = { allowed: true, reason: 'auth-loading', usesNewVersion: false, loading: true };
  assert.equal(applyVersionPin(null, 'a', loading).pin, null);
});

// ── 기존 Remote Config 연결 재사용 (firebase 대역) ──

async function startSignal(remote, { activateResult = true, fetchResult = true } = {}) {
  const calls = { onConfigUpdate: 0, fetchAndActivate: 0, activate: 0, listener: null };
  globalThis.__rc = {
    calls,
    remote,
    activateResult,
    fetchResult,
    config: { settings: {}, defaultConfig: {} },
  };
  const stub = (source) => `data:text/javascript;base64,${Buffer.from(`${source}\n//${Math.random()}`).toString('base64')}`;
  const remoteConfigUrl = stub(`
    const s = () => globalThis.__rc;
    export const getRemoteConfig = () => s().config;
    export const isSupported = async () => true;
    export const ensureInitialized = async () => {};
    export const fetchAndActivate = async () => { s().calls.fetchAndActivate += 1; return s().fetchResult; };
    export const activate = async () => { s().calls.activate += 1; return s().activateResult; };
    export const getString = (_, key) => s().remote[key] ?? s().config.defaultConfig[key] ?? '';
    export const getValue = (_, key) => ({
      asString: () => getString(_, key),
      getSource: () => (key in s().remote ? 'remote' : key in s().config.defaultConfig ? 'default' : 'static'),
    });
    export const onConfigUpdate = (_, observer) => { s().calls.onConfigUpdate += 1; s().calls.listener = observer; return () => {}; };
  `);
  const service = serviceUrl();
  const signal = await import(load('src/services/versionSignalService.ts', {
    '../firebase': stub(''),
    'firebase/app': stub('export const getApp = () => ({});'),
    'firebase/remote-config': remoteConfigUrl,
    './featureFlagService': service,
    '../constants/splitFrameGlobal': frameUrl,
  }));
  await signal.startPreviewVersionSignal();
  await signal.startPreviewVersionSignal();
  const push = async (changes) => {
    Object.assign(remote, changes);
    calls.listener.next({ getUpdatedKeys: () => new Set(Object.keys(changes)) });
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { signal, flags: await import(service), calls, push };
}

const FLAG_KEY = 'soridraw_feature_flags_production_v1';

test('연결: 리스너 1개·추가 fetch 0, 첫 수신과 실시간 변경 반영, 다른 환경 키 무시', async () => {
  const { store } = setBrowser('soridraw.com');
  store.set('soridraw_stage5_rc_bootstrap_complete_v1', 'true');
  const { flags, calls, push } = await startSignal({ [FLAG_KEY]: payload(1, { 'page.lab': 'off' }) });
  assert.equal(flags.readFeatureFlagSnapshot().rev, 1);
  await push({ [FLAG_KEY]: payload(2, {}) });
  assert.equal(flags.readFeatureFlagSnapshot().rev, 2);
  await push({ [FLAG_KEY]: '{broken' });
  assert.equal(flags.readFeatureFlagSnapshot().rev, 2);
  const activations = calls.activate;
  await push({ soridraw_feature_flags_preview_v1: payload(7, {}) });
  assert.equal(calls.activate, activations);
  assert.equal(flags.readFeatureFlagSnapshot().rev, 2);
  assert.deepEqual([calls.onConfigUpdate, calls.fetchAndActivate], [1, 0]);
});

test('연결: 다른 탭이 먼저 activate 한 경우(false)는 이 탭의 옛 메모리 값으로 덮지 않음', async () => {
  setBrowser('soridraw.com');
  const { flags, push } = await startSignal({ [FLAG_KEY]: payload(1, {}) }, { activateResult: false });
  await push({ [FLAG_KEY]: payload(0, { 'page.lab': 'public' }) });
  assert.equal(flags.readFeatureFlagSnapshot().rev, 1);
});

test('연결: 분할 bootstrap 은 fetchAndActivate 가 true 일 때만 flag 를 넘긴다', async () => {
  for (const [fetchResult, rev] of [[true, 2], [false, 1]]) {
    const { store } = setBrowser('soridraw.com');
    store.set('soridraw_stage5_rc_bootstrap_complete_v1', 'true');
    const remote = { [FLAG_KEY]: payload(1, {}) };
    const { signal, flags, calls } = await startSignal(remote, { fetchResult });
    remote[FLAG_KEY] = payload(2, {});
    await signal.ensureSplitFrameRemoteBootstrap();
    assert.equal(calls.fetchAndActivate, 1);
    assert.equal(flags.readFeatureFlagSnapshot().rev, rev, String(fetchResult));
  }
});

test('회귀: 버전 신호·분할 프레임 동작 불변, flag 키가 없으면 null', async () => {
  const { events } = setBrowser('soridraw.com');
  const frameKey = 'soridraw_split_frame_production_v1';
  const { signal, flags, calls, push } = await startSignal({
    soridraw_preview_version_signal_v1: '{"genres":1}',
    [frameKey]: '{"mode":"pure-pane","revision":3}',
  });
  assert.deepEqual(signal.readSplitFrameRemoteState(), { mode: 'pure-pane', revision: 3, ready: true });
  assert.equal(calls.fetchAndActivate, 1, '기존 1회 bootstrap 그대로');
  assert.equal(flags.readFeatureFlagSnapshot(), null);
  events.length = 0;
  await push({ soridraw_preview_version_signal_v1: '{"genres":2}' });
  assert.deepEqual(events.filter((e) => e.type === signal.VERSION_SIGNAL_DATA_EVENT).map((e) => e.detail.versions), [{ genres: 2 }]);
  await push({ [frameKey]: '{"mode":"local-responsive","revision":4}' });
  assert.equal(signal.readSplitFrameRemoteState().mode, 'local-responsive');
  assert.equal(signal.readVersionSignalDiagnostics().realtimeEvents, 1);
  events.length = 0;
  await push({ [FLAG_KEY]: payload(1, {}) });
  assert.equal(events.length, 0, 'flag 변경은 기존 이벤트를 만들지 않는다');
  assert.equal(flags.readFeatureFlagSnapshot().rev, 1);
  assert.equal(calls.onConfigUpdate, 1);
});
