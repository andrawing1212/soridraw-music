// #1603 B안 후속: page·feature·version 공통 일회성 확인과 읽기 계측. 실행: npx tsx --test test/adminRoleFeatureHooks.test.mjs
// 합성 검사: 실제 훅·firestoreMeasured 를 묶고 Firebase 만 mock. SSR 은 effect 를 돌리지 않으므로 즉시 실행으로 바꾼다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test, { afterEach } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stubs = {
  'firebase/firestore': `export const doc = (db, ...path) => ({ path: path.join('/') });
    export const getDocFromServer = (ref) => globalThis.__server(ref);`,
  '../firebase': 'export const db = {};',
  './cacheDiagnostics': `export const markFirestoreActualRead = (n, source) => { globalThis.__reads.push([n, source]); };
    export const markFirestoreActualWrite = (n, source) => { globalThis.__writes.push([n, source]); };
    export const markFirestoreActualCacheHit = () => {};`,
  'react-effects': `export * from 'react-real';
    export { createContext, createElement, useContext, useMemo, useRef, useSyncExternalStore } from 'react-real';
    export const useEffect = (effect) => { effect(); };`,
};

const bundle = async (mode) => {
  const { outputFiles } = await build({
    stdin: {
      contents: `export * from './src/hooks/useFeatureAccess';
        export * from './src/hooks/usePageFeatureGates';
        export * from './src/lib/adminRoleVerification';
        export * from './src/constants/featureRegistry';
        export { ingestFeatureFlagValue } from './src/services/featureFlagService';`,
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true, write: false, format: 'cjs', platform: 'node', logLevel: 'silent',
    plugins: [{
      name: 'stubs',
      setup(b) {
        b.onResolve({ filter: /^(firebase\/firestore|\.\.\/firebase|\.\/cacheDiagnostics)$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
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
  const { createRequire } = await import('node:module');
  new Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, createRequire(import.meta.url));
  return module.exports;
};

const settle = () => new Promise((done) => setImmediate(done));

// 성공한 확인은 TTL 타이머를 남긴다. 검사 뒤 로그아웃 처리로 정리한다.
const opened = [];
afterEach(() => { opened.splice(0).forEach((app) => app.adminRoleChecks.syncSession(null)); });

async function session({ mode = 'on-demand', flags, server = async () => ({ data: () => ({ role: 'admin' }) }) }) {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); } };
  globalThis.window = { location: { hostname: 'soridraw.com' }, dispatchEvent() {} };
  globalThis.__reads = [];
  globalThis.__writes = [];
  globalThis.__server = server;
  const app = await bundle(mode);
  opened.push(app);
  app.ingestFeatureFlagValue(JSON.stringify({ v: 1, rev: 1, flags }));
  store.set('soridraw_feature_version_v1_a1', '{"lab.next":"new"}');
  const registry = [app.page('page.lab'), app.feature('lab.tool', 'page.lab'), app.version('lab.next', 'page.lab')];
  const user = { signedIn: true, authReady: true, isAdminVerified: false, uid: 'a1' };

  const render = ({ cachedAdmin = true, listenerStarted = false, pending = false, uid = 'a1', screen, keys = [] }) => {
    const seen = {};
    const current = { ...user, uid, signedIn: Boolean(uid) };
    const admin = { cachedAdmin, listenerStarted, adminCheckPending: pending, readIsAdmin: app.readServerIsAdmin };
    const Target = ({ id }) => {
      const access = app.useFeatureAccess(id, { parentAllowed: true, registry });
      seen[id] = access.loading ? 'loading' : access.usesNewVersion ? 'new' : access.allowed ? 'open' : 'closed';
      return null;
    };
    const Screen = () => {
      if (screen) seen.gate = app.usePageFeatureGates(current, pending, { cachedAdmin, listenerStarted, screen }).lab;
      return createElement(app.FeatureUserProvider, { user: current, admin }, keys.map((id) => createElement(Target, { key: id, id })));
    };
    renderToStaticMarkup(createElement(Screen));
    return seen;
  };
  return { app, render };
}

const adminOnly = { 'page.lab': 'admin' };
const innerOnly = { 'lab.tool': 'admin', 'lab.next': 'admin' };
const keys = ['page.lab', 'lab.tool', 'lab.next'];

test('page 확인 1회의 결과가 feature·version 에도 같게 적용되고, 읽기는 계측 1건·쓰기 0', async () => {
  const { render } = await session({ flags: { ...adminOnly, ...innerOnly } });
  const first = render({ screen: ['lab'], keys });
  assert.deepEqual([first.gate, first['lab.tool'], first['lab.next']], ['admin-loading', 'loading', 'loading']);
  await settle();
  assert.deepEqual(render({ screen: ['lab'], keys }), { gate: 'open', 'page.lab': 'open', 'lab.tool': 'open', 'lab.next': 'new' });
  assert.deepEqual(globalThis.__reads, [[1, 'users:getDocFromServer']]);
  assert.deepEqual(globalThis.__writes, []);
});

test('public 페이지의 admin 기능·버전: 그 대상을 실제로 그릴 때만 1회 확인', async () => {
  const { render } = await session({ flags: innerOnly });
  render({ screen: ['lab'], keys: ['page.lab'] });
  await settle();
  assert.equal(globalThis.__reads.length, 0, '대상이 없는 화면');
  assert.deepEqual(render({ screen: ['lab'], keys: ['lab.tool', 'lab.next'] }), { gate: 'open', 'lab.tool': 'loading', 'lab.next': 'loading' });
  await settle();
  assert.deepEqual(render({ keys: ['lab.tool', 'lab.next'] }), { 'lab.tool': 'open', 'lab.next': 'new' });
  assert.equal(globalThis.__reads.length, 1);
});

test('일반 사용자·루트 리스너·passive 는 추가 읽기 0, 확인 전 권한 확대 없음', async () => {
  for (const [mode, props] of [['on-demand', { cachedAdmin: false }], ['on-demand', { listenerStarted: true }], ['passive', {}]]) {
    let calls = 0;
    const { render } = await session({ mode, flags: { ...adminOnly, ...innerOnly }, server: async () => { calls += 1; } });
    const seen = render({ ...props, screen: ['lab'], keys });
    await settle();
    assert.deepEqual([seen.gate, seen['lab.tool'], calls], ['blocked', 'closed', 0], `${mode} ${JSON.stringify(props)}`);
    assert.notEqual(seen['lab.next'], 'new');
  }
  // 루트 리스너 확인 대기 중에는 page 처럼 feature·version 도 로딩.
  const { render } = await session({ mode: 'passive', flags: { ...adminOnly, ...innerOnly } });
  const waiting = render({ listenerStarted: true, pending: true, screen: ['lab'], keys });
  assert.deepEqual([waiting.gate, waiting['lab.tool'], waiting['lab.next']], ['admin-loading', 'loading', 'loading']);
});

test('세션당 시도 1회: 실패·만료 뒤 재진입은 0, 새 인증 세션·새로고침만 새 시도', async (t) => {
  t.mock.method(console, 'warn', () => {});
  let calls = 0;
  const failing = async () => { calls += 1; throw new Error('unavailable'); };
  const tab = await session({ flags: innerOnly, server: failing });
  const enter = async (props) => { const seen = tab.render({ keys: ['lab.tool'], ...props }); await settle(); return seen; };
  await enter();
  assert.deepEqual(await enter(), { 'lab.tool': 'closed' });
  await enter({ screen: ['lab'] });
  assert.equal(calls, 1, '실패 뒤 재시도 없음');

  await enter({ uid: null, cachedAdmin: false, screen: ['home'] }); // 로그아웃
  globalThis.__server = async () => { calls += 1; return { data: () => ({ role: 'admin' }) }; };
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  await enter();
  assert.equal(calls, 2, '새 인증 세션');
  assert.deepEqual(await enter(), { 'lab.tool': 'open' });
  t.mock.timers.tick(tab.app.ADMIN_ROLE_CHECK_TTL_MS - 1);
  await enter();
  t.mock.timers.tick(1); // 재진입해도 TTL 은 늘지 않는다
  assert.deepEqual(await enter(), { 'lab.tool': 'closed' });
  assert.equal(calls, 2);
  t.mock.timers.reset();

  const reloaded = await session({ flags: innerOnly, server: globalThis.__server });
  reloaded.render({ keys: ['lab.tool'] });
  await settle();
  assert.equal(calls, 3, '새로고침 = 새 보관소');
});

test('앱 기본값(on-demand) Suno 재생: 기본 OFF·다른 화면·일반 사용자 읽기 0, 대상 화면의 관리자만 1회', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const KEY = 'explore.sunoEmbedPlayback';
  const isAdmin = () => ({ data: () => ({ role: 'admin' }) });
  const open = async ({ flags, server = isAdmin, cachedAdmin = true }) => {
    let calls = 0;
    const tab = await session({ mode: null, flags, server: async () => { calls += 1; return server(); } });
    const { app } = tab;
    const user = { signedIn: true, authReady: true, isAdminVerified: false, uid: 'a1' };
    const admin = { cachedAdmin, listenerStarted: false, adminCheckPending: false, readIsAdmin: app.readServerIsAdmin };
    const visit = async (screen) => {
      tab.render({ cachedAdmin, screen: [screen] });
      await settle();
    };
    // ExplorePage 와 같은 호출, 실제 앱 registry.
    const embed = async () => {
      let seen;
      const Target = () => { seen = app.useFeatureAccess(KEY, { parentAllowed: true }); return null; };
      renderToStaticMarkup(createElement(app.FeatureUserProvider, { user, admin }, createElement(Target)));
      await settle();
      return seen.loading ? 'loading' : seen.allowed ? 'open' : 'closed';
    };
    return { app, visit, embed, calls: () => calls };
  };

  const off = await open({ flags: {} });
  await off.visit('explore');
  assert.equal(await off.embed(), 'closed', '기본 OFF');
  assert.equal(off.calls(), 0);

  const flags = { [KEY]: 'admin' };
  const general = await open({ flags, cachedAdmin: false });
  await general.visit('explore');
  assert.equal(await general.embed(), 'closed');
  assert.equal(general.calls(), 0, '일반 사용자');

  const tab = await open({ flags });
  await tab.visit('home');
  await tab.visit('explore');
  assert.equal(tab.calls(), 0, '대상 기능을 그리지 않는 화면');
  assert.equal(await tab.embed(), 'loading');
  assert.equal(await tab.embed(), 'open');
  await tab.visit('explore');
  assert.equal(tab.calls(), 1, '세션·uid 당 1회');
  assert.deepEqual(globalThis.__reads, [[1, 'users:getDocFromServer']]);
  assert.deepEqual(globalThis.__writes, []);

  for (const server of [() => ({ data: () => ({ role: 'user' }) }), () => { throw new Error('permission-denied'); }]) {
    const denied = await open({ flags, server });
    await denied.embed();
    assert.equal(await denied.embed(), 'closed', '권한 불일치·실패는 닫힘');
    assert.equal(denied.calls(), 1, '재시도 없음');
  }
});
