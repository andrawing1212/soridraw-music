// #1603 후속: 버전 선택 전 관리자 확인, TEST·NEW 표시, 편집 중 수신값 변경 재검사, 기존 코드 없는 기능의 OFF.
// 실행: npx tsx --test test/featureFollowup.test.mjs
// 합성 검사: 실제 패널·훅·배지를 묶고 Firebase 만 mock. SSR 은 effect 를 돌리지 않으므로 즉시 실행으로 바꾼다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test, { afterEach } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const stubs = {
  'firebase/firestore': `export const doc = (db, ...path) => ({ path: path.join('/') });
    export const getDocFromServer = (ref) => globalThis.__server(ref);`,
  '../firebase': 'export const db = {}; export const functions = {};',
  'firebase/functions': 'export const httpsCallable = () => async () => { throw new Error("게시 호출 금지"); };',
  './cacheDiagnostics': `export const markFirestoreActualRead = (n, source) => { globalThis.__reads.push([n, source]); };
    export const markFirestoreActualWrite = (n, source) => { globalThis.__writes.push([n, source]); };
    export const markFirestoreActualCacheHit = () => {};`,
  'react-effects': `export * from 'react-real';
    export { createContext, createElement, useContext, useMemo, useRef, useState, useSyncExternalStore } from 'react-real';
    export const useEffect = (effect) => { effect(); };`,
};

const bundle = async (mode) => {
  const { outputFiles } = await build({
    stdin: {
      contents: `export * from './src/hooks/useFeatureAccess';
        export * from './src/hooks/useFeatureTestBadge';
        export * from './src/hooks/usePageFeatureGates';
        export * from './src/lib/adminRoleVerification';
        export * from './src/lib/featureFlagAdmin';
        export * from './src/constants/featureRegistry';
        export { default as FeatureFlagPanel } from './src/components/admin/FeatureFlagPanel';
        export { default as FeatureTestBadge } from './src/components/common/FeatureTestBadge';
        export { ingestFeatureFlagValue } from './src/services/featureFlagService';`,
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true, write: false, format: 'cjs', platform: 'node', jsx: 'automatic', logLevel: 'silent',
    external: ['lucide-react', 'react/jsx-runtime'],
    plugins: [{
      name: 'stubs',
      setup(b) {
        b.onResolve({ filter: /^(firebase\/firestore|firebase\/functions|\.\.\/firebase|\.\/cacheDiagnostics)$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
        b.onResolve({ filter: /^react$/ }, (a) => (a.namespace === 'stub'
          ? undefined : { path: 'react-effects', namespace: 'stub' }));
        b.onResolve({ filter: /^react-real$/ }, () => ({ path: 'react', external: true }));
        b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
        b.onLoad({ filter: /adminRoleVerification\.ts$/ }, (a) => ({
          // mode 가 null 이면 앱 기본값을 그대로 검사한다.
          contents: mode
            ? readFileSync(a.path, 'utf8').replace(/(ADMIN_VERIFICATION_MODE: AdminVerificationMode = )'[a-z-]+'/, `$1'${mode}'`)
            : readFileSync(a.path, 'utf8'),
          loader: 'ts',
        }));
      },
    }],
  });
  const module = { exports: {} };
  new Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, require);
  return module.exports;
};

const settle = () => new Promise((done) => setImmediate(done));
const opened = [];
afterEach(() => { opened.splice(0).forEach((app) => app.adminRoleChecks.syncSession(null)); });

async function session({ mode = 'on-demand', flags, choice, legacyVerified = true, cachedAdmin = true }) {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); } };
  globalThis.window = { location: { hostname: 'soridraw.com' }, dispatchEvent() {} };
  globalThis.__reads = [];
  globalThis.__writes = [];
  globalThis.__server = async () => ({ data: () => ({ role: 'admin' }) });
  const app = await bundle(mode);
  opened.push(app);
  app.ingestFeatureFlagValue(JSON.stringify({ v: 1, rev: 1, flags }));
  if (choice) store.set('soridraw_feature_version_v1_a1', JSON.stringify({ 'lab.next': choice }));
  const registry = [app.page('page.lab'), app.version('lab.next', 'page.lab')];
  const display = { 'page.lab': { name: '실험실' }, 'lab.next': { name: '새 실험실', legacyVerified } };
  const user = { signedIn: true, authReady: true, isAdminVerified: false, uid: 'a1' };
  const admin = { cachedAdmin, listenerStarted: false, adminCheckPending: false, readIsAdmin: app.readServerIsAdmin };
  const render = (child) => renderToStaticMarkup(createElement(app.FeatureUserProvider, { user, admin }, child));
  const panel = () => render(createElement(app.FeatureFlagPanel, { registry, display }));
  return { app, render, panel, registry };
}

const choiceButtons = (html) => {
  const block = html.split('data-testid="version-choice-lab.next"')[1].split('</p>')[0];
  return block.match(/<button[^>]*>/g).map((tag) => (tag.includes(' disabled=""') ? 'disabled' : 'enabled'));
};
const BADGE = 'data-testid="feature-test-badge-lab.next"';

test('선택 없는 admin 버전: 관리 화면이 1회 확인하고 버튼이 열린다, 고르기 전 TEST·NEW 없음', async () => {
  const { panel } = await session({ flags: { 'lab.next': 'admin' } });
  assert.deepEqual(choiceButtons(panel()), ['disabled', 'disabled']);
  await settle();
  const html = panel();
  assert.deepEqual(choiceButtons(html), ['enabled', 'enabled']);
  assert.ok(!html.includes(BADGE));
  panel();
  await settle();
  assert.deepEqual(globalThis.__reads, [[1, 'users:getDocFromServer']]);
  assert.deepEqual(globalThis.__writes, []);
});

test('일반 사용자·passive·호환 미확인·비 admin 상태는 선택 때문에 읽지 않는다', async () => {
  for (const options of [
    { cachedAdmin: false, flags: { 'lab.next': 'admin' } },
    { mode: 'passive', flags: { 'lab.next': 'admin' } },
    { legacyVerified: false, flags: { 'lab.next': 'admin' } },
    { flags: { 'lab.next': 'off' } },
    { flags: { 'lab.next': 'admin', 'page.lab': 'off' } },
  ]) {
    const { panel } = await session(options);
    panel();
    await settle();
    panel();
    assert.equal(globalThis.__reads.length, 0, JSON.stringify(options));
  }
});

test('TEST·NEW: 확인된 관리자가 신규를 실행 중일 때만, 공개 수신 뒤 제거', async () => {
  const tab = await session({ flags: { 'lab.next': 'admin' }, choice: 'new' });
  const { app, render, panel, registry } = tab;
  const Screen = () => {
    const access = app.useFeatureAccess('lab.next', { parentAllowed: true, registry });
    return createElement(app.FeatureTestBadge, { featureKey: 'lab.next', access, registry });
  };
  assert.equal(render(createElement(Screen)), '', '확인 전');
  await settle();
  assert.match(render(createElement(Screen)), /TEST · NEW/);
  assert.ok(panel().includes(BADGE));
  app.ingestFeatureFlagValue(JSON.stringify({ v: 1, rev: 2, flags: { 'lab.next': 'public' } }));
  assert.equal(render(createElement(Screen)), '');

  const general = await session({ cachedAdmin: false, flags: { 'lab.next': 'public' } });
  const General = () => {
    const access = general.app.useFeatureAccess('lab.next', { parentAllowed: true, registry: general.registry });
    assert.equal(access.usesNewVersion, true);
    return createElement(general.app.FeatureTestBadge, { featureKey: 'lab.next', access, registry: general.registry });
  };
  assert.equal(general.render(createElement(General)), '');
});

test('TEST·NEW 판정: 새 기능·버전만, 로딩·차단·기존 버전·페이지는 제외', async () => {
  const { app } = await session({ flags: {} });
  const tool = app.feature('lab.tool', 'page.lab');
  const next = app.version('lab.next', 'page.lab');
  const on = { allowed: true, loading: false, usesNewVersion: true, reason: 'allowed' };
  const run = (definition, state, access = on, isVerifiedAdmin = true) => (
    app.isFeatureTestRunning({ definition, state, access, isVerifiedAdmin })
  );
  assert.equal(run(tool, 'admin', { ...on, usesNewVersion: false }), true);
  assert.equal(run(next, 'admin'), true);
  assert.equal(run(next, 'off'), true, '화면에 고정된 신규 버전은 보류 수신 뒤에도 미공개');
  assert.equal(run(next, 'admin', { ...on, usesNewVersion: false }), false);
  assert.equal(run(tool, 'admin', { ...on, allowed: false }), false);
  assert.equal(run(tool, 'admin', { ...on, loading: true }), false);
  assert.equal(run(tool, 'member'), false);
  assert.equal(run(next, 'public'), false);
  assert.equal(run(next, 'admin', on, false), false);
  assert.equal(run(app.page('page.lab'), 'admin'), false);
  assert.equal(run(undefined, 'admin'), false);
});

test('편집 중 수신값이 바뀌면 게시 후보에서 하향 게이트를 다시 검사한다', async () => {
  const { app, registry } = await session({ flags: {} });
  const snapshot = (state) => ({ v: 1, rev: 3, flags: { 'lab.next': state } });
  const unverified = { 'lab.next': { name: '새 실험실' } };
  const verified = { 'lab.next': { name: '새 실험실', legacyVerified: true } };
  const preview = (state, to, display) => app.buildFeatureFlagPublishPreview(snapshot(state), { 'lab.next': to }, registry, display);
  // off 에서 '회원 공개'를 골랐는데 그 사이 전체 공개가 수신됨 → 하향이므로 후보를 만들지 않는다.
  assert.ok(preview('off', 'member', unverified).json);
  const stale = preview('public', 'member', unverified);
  assert.equal(stale.json, null);
  assert.match(stale.error, /'새 실험실'/);
  assert.equal(preview('member', 'off', unverified).json, null);
  assert.ok(preview('public', 'member', verified).json);
});

test('기존 코드가 없는 새 기능: 비공개로 바꾸면 관리자 포함 전원 차단, 복구 버튼은 없다', async () => {
  const { app } = await session({ flags: {} });
  const registry = [app.page('page.lab'), app.feature('lab.tool', 'page.lab')];
  const result = app.buildFeatureFlagPublishPreview(
    { v: 1, rev: 1, flags: { 'lab.tool': 'public' } }, { 'lab.tool': 'off' }, registry, {},
  );
  assert.equal(JSON.parse(result.json).flags['lab.tool'], 'off', '코드 기본값이 아니라 명시적 off 로 남는다');
  assert.equal(app.getRestoreUi(registry[1], false).supported, false);
  const { evaluateFeatureAccess } = await import('../src/lib/featureAccess.ts');
  for (const isAdminVerified of [false, true]) {
    const access = evaluateFeatureAccess({
      key: 'lab.tool', registry, parentAllowed: true, snapshot: JSON.parse(result.json),
      user: { signedIn: true, authReady: true, isAdminVerified, uid: 'u' },
    });
    assert.deepEqual([access.allowed, access.loading, access.usesNewVersion], [false, false, false]);
  }
});
