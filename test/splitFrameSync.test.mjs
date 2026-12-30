// #1604 분할 프레임 RC 동기화. 실행: npx tsx --test test/splitFrameSync.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const toUrl = (code) => `data:text/javascript;base64,${Buffer.from(`${code}\n//${Math.random()}`).toString('base64')}`;
// 매번 새 모듈 인스턴스(= 새로 연 탭)를 만든다.
const load = (file, replacements = {}) => {
  let { outputText } = ts.transpileModule(readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  for (const [specifier, url] of Object.entries(replacements)) {
    outputText = outputText.replaceAll(`'${specifier}'`, () => `'${url}'`);
  }
  return toUrl(outputText);
};

// 한 origin 의 브라우저: localStorage 와 Remote Config IndexedDB(active/fetched)를 탭들이 공유한다.
function createBrowser(hostname) {
  const store = new Map();
  const db = { active: {}, activeEtag: 0, fetched: {}, etag: 0 };
  const tabs = [];
  const calls = { fetchAndActivate: 0, onConfigUpdate: 0 };

  const openTab = async () => {
    const tab = { memory: {}, listeners: new Map(), observer: null };
    tab.window = {
      location: { hostname },
      addEventListener: (type, fn) => {
        if (!tab.listeners.has(type)) tab.listeners.set(type, new Set());
        tab.listeners.get(type).add(fn);
      },
      removeEventListener: (type, fn) => tab.listeners.get(type)?.delete(fn),
      dispatchEvent: () => true,
    };
    tab.enter = () => {
      globalThis.window = tab.window;
      globalThis.localStorage = {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, value) => {
          if (store.get(key) === String(value)) return;
          store.set(key, String(value));
          // 브라우저처럼 값을 바꾼 탭을 뺀 나머지에만 storage 이벤트를 보낸다.
          for (const other of tabs.filter((item) => item !== tab)) {
            const previous = globalThis.window;
            globalThis.window = other.window;
            other.listeners.get('storage')?.forEach((fn) => fn({ key, newValue: String(value) }));
            globalThis.window = previous;
          }
        },
      };
      globalThis.__rc = {
        activate: async () => {
          if (db.etag === db.activeEtag) return false; // 다른 탭이 먼저 activate: 이 탭 메모리는 그대로
          db.active = { ...db.fetched };
          db.activeEtag = db.etag;
          tab.memory = db.active;
          return true;
        },
        ensureInitialized: async () => { tab.memory = db.active; },
        fetchAndActivate: async () => { calls.fetchAndActivate += 1; return globalThis.__rc.activate(); },
        getString: (key) => tab.memory[key] || '',
        getValue: (key) => ({ getSource: () => (tab.memory[key] ? 'remote' : 'default'), asString: () => tab.memory[key] || '' }),
        onConfigUpdate: (observer) => { calls.onConfigUpdate += 1; tab.observer = observer; },
      };
    };
    tab.enter();
    const stub = (code) => toUrl(code);
    const remoteConfigUrl = stub(`
      const rc = globalThis.__rc;
      export const activate = () => rc.activate();
      export const ensureInitialized = () => rc.ensureInitialized();
      export const fetchAndActivate = () => rc.fetchAndActivate();
      export const getRemoteConfig = () => ({ settings: {}, defaultConfig: {} });
      export const getString = (_, key) => rc.getString(key);
      export const getValue = (_, key) => rc.getValue(key);
      export const isSupported = async () => true;
      export const onConfigUpdate = (_, observer) => { rc.onConfigUpdate(observer); return () => {}; };
    `);
    tab.signal = await import(load('src/services/versionSignalService.ts', {
      '../firebase': stub(''),
      'firebase/app': stub('export const getApp = () => ({});'),
      'firebase/remote-config': remoteConfigUrl,
      '../constants/splitFrameGlobal': load('src/constants/splitFrameGlobal.ts'),
      './featureFlagService': stub('export const getFeatureFlagRemoteParam = () => null; export const ingestFeatureFlagValue = () => {};'),
    }));
    tabs.push(tab);
    await tab.signal.startPreviewVersionSignal();
    return tab;
  };

  // 서버 게시 후 그 탭의 SDK 가 fetch 해 next 를 부른 상황.
  const publish = (changes) => { db.fetched = { ...db.fetched, ...changes }; db.etag += 1; };
  const notify = async (tab, keys) => {
    tab.enter();
    tab.observer.next({ getUpdatedKeys: () => new Set(keys) });
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { openTab, publish, notify, calls, store };
}

const key = (env) => `soridraw_split_frame_${env}_v1`;
const value = (mode, revision) => JSON.stringify({ mode, revision });
const state = (tab) => tab.signal.readSplitFrameRemoteState();

test('알려진 호스트는 모두 자기 환경 키를 받고, 쓰기 환경 판별은 커스텀 도메인 그대로', async () => {
  const hosts = {
    preview: ['preview.soridraw.com', 'soridraw-preview.web.app', 'soridraw-preview.firebaseapp.com'],
    test: ['test.soridraw.com', 'soridraw-test.web.app', 'soridraw-test.firebaseapp.com'],
    production: ['soridraw.com', 'www.soridraw.com', 'soridraw.web.app', 'soridraw.firebaseapp.com',
      'soridraw-app-866a5.web.app', 'soridraw-app-866a5.firebaseapp.com'],
  };
  const revisions = { preview: 11, test: 22, production: 33 };
  const frame = await import(load('src/constants/splitFrameGlobal.ts'));
  for (const [env, list] of Object.entries(hosts)) {
    for (const host of list) {
      const browser = createBrowser(host);
      browser.publish(Object.fromEntries(Object.entries(revisions).map(([name, rev]) => [key(name), value('pure-pane', rev)])));
      const tab = await browser.openTab();
      assert.equal(state(tab).revision, revisions[env], host);
      const customDomain = /(^|\.)soridraw\.com$/.test(host);
      assert.equal(frame.getSplitFrameEnvironment(), customDomain ? env : null, host);
    }
  }
  for (const host of ['localhost', 'evil.web.app', 'soridraw.web.app.evil.com']) {
    const browser = createBrowser(host);
    browser.publish({ [key('production')]: value('pure-pane', 1) });
    const tab = await browser.openTab();
    assert.deepEqual(state(tab), { mode: 'pure-pane-hybrid', revision: 0, ready: false }, host);
  }
});

test('다른 탭이 먼저 activate 해도(또는 next 를 못 받아도) 기존 탭이 최신 revision 을 받는다: 추가 fetch 0', async () => {
  for (const host of ['soridraw.com', 'soridraw.web.app']) {
    const browser = createBrowser(host);
    browser.publish({ [key('production')]: value('pure-pane', 1) });
    const first = await browser.openTab();
    const late = await browser.openTab();
    const hidden = await browser.openTab(); // next 자체를 받지 못하는 백그라운드 탭
    const fetches = browser.calls.fetchAndActivate;
    browser.publish({ [key('production')]: value('local-responsive', 2) });
    await browser.notify(first, [key('production')]);
    await browser.notify(late, [key('production')]); // activate() === false
    for (const tab of [first, late, hidden]) {
      assert.deepEqual(state(tab), { mode: 'local-responsive', revision: 2, ready: true }, host);
    }
    assert.equal(browser.calls.fetchAndActivate, fetches);
    assert.equal(browser.calls.onConfigUpdate, 3, '탭당 기존 리스너 1개');
  }
});

test('새 탭·재접속 탭은 저장된 최신값을 받고, 오래된 revision·손상값·다른 환경 값은 거부', async () => {
  const browser = createBrowser('soridraw.com');
  browser.publish({ [key('production')]: value('local-responsive', 5) });
  const tab = await browser.openTab();
  const reopened = await browser.openTab();
  assert.equal(state(reopened).revision, 5);
  const emit = (storageKey, newValue) => {
    tab.enter();
    tab.listeners.get('storage').forEach((fn) => fn({ key: storageKey, newValue }));
  };
  const sharedKey = 'soridraw_split_frame_shared_v1_production';
  assert.equal(browser.store.get(sharedKey), value('local-responsive', 5));
  for (const bad of [value('pure-pane', 4), value('pure-pane', 5), value('nope', 9), '{', null]) {
    emit(sharedKey, bad);
    assert.equal(state(tab).mode, 'local-responsive', String(bad));
    assert.equal(state(tab).revision, 5, String(bad));
  }
  emit('soridraw_split_frame_shared_v1_preview', value('pure-pane', 9));
  assert.equal(state(tab).revision, 5);
  // 마스터 적용 성공 응답은 같은 브라우저의 다른 탭에도 즉시 전달된다.
  tab.enter();
  tab.signal.publishConfirmedSplitFrameRemote('pure-pane', 6);
  assert.deepEqual(state(reopened), { mode: 'pure-pane', revision: 6, ready: true });
});
