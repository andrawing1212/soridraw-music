// #1603: 서버 확인·게시 실패 안내(복구 가능 / 콘솔 복구 필요)와 '서버 값 확인' 선행.
// 실행: npx tsx --test test/featureFlagServerError.test.mjs
// 서버 코어는 대역 deps 로만 실행한다. 패널은 게시 상수만 시험용으로 켠 사본을 묶고 호출은 mock 한다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import serverCore from '../functions/src/adminFeatureFlagsCore.ts';
import { describeFeatureFlagServerError, FEATURE_FLAG_PUBLISH_ENABLED } from '../src/lib/featureFlagAdmin.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { FLAG_PARAMS, handleFeatureFlagRequest, MAX_FLAG_REVISION } = serverCore;
const SUNO = 'explore.sunoEmbedPlayback';
const param = (value) => ({ defaultValue: { value: typeof value === 'string' ? value : JSON.stringify(value) } });
const good = { v: 1, rev: 3, flags: { [SUNO]: 'admin' } };

/** 실제 서버 코어를 부르고 httpsCallable 처럼 functions/ 접두 코드로 실패시킨다. */
const callServer = async (remote, data) => {
  try {
    return await handleFeatureFlagRequest({ uid: 'm', origin: 'https://soridraw.com', data }, {
      enabledEnvironments: remote.enabled ?? ['production'],
      getUserData: async () => ({ staffRole: remote.staffRole ?? 'master' }),
      getTemplate: async () => {
        if (remote.readFails) throw new Error('raw');
        return structuredClone(remote.template);
      },
      publishTemplate: async (template) => {
        if (remote.publishFails) throw new Error('raw');
        remote.template = { ...template, etag: `${template.etag}+` };
        return { etag: remote.template.etag };
      },
    });
  } catch (error) {
    throw Object.assign(new Error(error.message), { code: `functions/${error.code}` });
  }
};
const remoteOf = (parameter, extra = {}) => ({
  template: { etag: 'e1', parameters: parameter ? { [FLAG_PARAMS.production]: parameter } : {}, ...extra },
});
const READ = { action: 'read', environment: 'production' };
const publishOf = (rev, to = 'off') => ({
  action: 'publish', environment: 'production', expectedRevision: rev, expectedEtag: 'e1',
  changes: [{ key: SUNO, from: 'admin', to }],
});
const failure = async (remote, data) => {
  const error = await callServer(remote, data).then(() => assert.fail('거절되어야 한다'), (caught) => caught);
  return describeFeatureFlagServerError(error, data.action);
};

test('서버가 콘솔 복구를 요구하는 5가지는 모두 콘솔 복구 필요', async () => {
  const cases = [
    [remoteOf(null, { parameterGroups: { g: { parameters: { [FLAG_PARAMS.production]: {} } } } }), READ],
    [remoteOf({ ...param(good), conditionalValues: { c: {} } }), READ],
    [remoteOf(param('{')), READ],
    [remoteOf(param({ v: 1, rev: 1, flags: { [SUNO]: 'open' } })), READ],
    [remoteOf(param({ ...good, rev: MAX_FLAG_REVISION })), publishOf(MAX_FLAG_REVISION)],
  ];
  for (const [remote, data] of cases) {
    const result = await failure(remote, data);
    assert.equal(result.kind, 'console', result.text);
    assert.match(result.text, /반복하지 마세요.*별도 승인.*"off"로 명시.*'서버 값 확인'부터/);
  }
  const source = readFileSync(path.join(root, 'functions/src/adminFeatureFlagsCore.ts'), 'utf8');
  assert.equal(source.match(/precondition\("[^"]*콘솔 복구/g).length, cases.length, '새 콘솔 복구 오류는 이 시험에 추가');
});

test('복구 가능 오류: 서버 값 확인이 먼저이고, 적용 여부를 단정하지 않는다', async () => {
  const ok = () => remoteOf(param(good));
  for (const [remote, data, pattern] of [
    [ok(), publishOf(2), /적용됐는지는 아직 알 수 없습니다/],
    [{ ...ok(), publishFails: true }, publishOf(3), /적용됐는지는 아직 알 수 없습니다/],
    [{ ...ok(), readFails: true }, READ, /확인되기 전에는 게시할 수 없습니다/],
    [{ ...ok(), staffRole: 'admin' }, publishOf(3), /아무것도 바뀌지 않았습니다. 마스터 계정/],
    [{ ...ok(), enabled: [] }, publishOf(3), /아무것도 바뀌지 않았습니다. 위 사유를 해결한 뒤/],
  ]) {
    const { kind, text } = await failure(remote, data);
    assert.equal(kind, 'recoverable', text);
    assert.match(text, pattern);
    assert.match(text, /먼저 '서버 값 확인'/);
    const off = text.indexOf('새 기능 모두 비공개');
    if (data.action === 'publish') assert.ok(off > text.indexOf('서버 값 확인'), text);
  }
});

test('SDK 영문 오류·알 수 없는 값은 한국어 안내로 바꾼다', () => {
  for (const error of [Object.assign(new Error('internal'), { code: 'functions/internal' }), null, 'x', {}]) {
    const { kind, text } = describeFeatureFlagServerError(error, 'publish');
    assert.equal(kind, 'recoverable');
    assert.match(text, /^게시 결과를 확인하지 못했습니다\. 적용됐는지는 아직 알 수 없습니다/);
  }
});

// ── 패널: 훅을 간단한 저장소로 바꿔 버튼 onClick 을 직접 부른다. ──
async function openPanel(remote, { enabled = true } = {}) {
  const { outputFiles } = await build({
    stdin: { contents: "export { default } from './src/components/admin/FeatureFlagPanel';", resolveDir: root, loader: 'ts' },
    bundle: true, write: false, format: 'cjs', platform: 'node', jsx: 'automatic', logLevel: 'silent',
    external: ['lucide-react', 'react/jsx-runtime'],
    plugins: [{
      name: 'stubs',
      setup(b) {
        b.onResolve({ filter: /^react$|featureFlagPublishClient$|\/(ReleaseTab|UpdateTab)$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
        b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({
          loader: 'js',
          contents: a.path === 'react'
            ? 'export const useState = (v) => globalThis.__useState(v); export const useSyncExternalStore = (_, get) => get();'
            : a.path.endsWith('Client')
              ? 'export const callFeatureFlagFunction = (request) => globalThis.__call(request);'
              : 'export default () => null;',
        }));
        b.onLoad({ filter: /featureFlagAdmin\.ts$/ }, (a) => ({
          loader: 'ts',
          contents: readFileSync(a.path, 'utf8')
            .replace(/FEATURE_FLAG_PUBLISH_ENABLED: boolean = (?:true|false)/, `FEATURE_FLAG_PUBLISH_ENABLED: boolean = ${enabled}`),
        }));
      },
    }],
  });
  const cells = [];
  let cursor = 0;
  const calls = [];
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  globalThis.window = { location: { hostname: 'soridraw.com' }, dispatchEvent() {}, confirm: () => true };
  globalThis.__useState = (initial) => {
    const index = cursor++;
    if (!(index in cells)) cells[index] = initial;
    return [cells[index], (next) => { cells[index] = typeof next === 'function' ? next(cells[index]) : next; }];
  };
  globalThis.__call = async (request) => { calls.push(request.action); return callServer(remote, request); };
  const module = { exports: {} };
  new Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, require);
  const nodes = () => {
    cursor = 0;
    const list = [];
    const walk = (node) => {
      if (Array.isArray(node)) node.forEach(walk);
      else if (node?.props) { list.push(node); walk(node.props.children); }
    };
    walk(module.exports.default({}));
    return list;
  };
  const text = (node) => (Array.isArray(node) ? node.map(text).join('')
    : node?.props ? text(node.props.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '');
  const button = (label) => nodes().find((node) => node.type === 'button' && text(node).startsWith(label));
  return {
    calls,
    button,
    page: () => text(nodes()[0]),
    status: () => text(nodes().find((node) => node.props.role === 'status')),
    click: async (label) => { assert.equal(button(label).props.disabled, false, label); await button(label).props.onClick(); },
  };
}
const OFF = '새 기능 모두 비공개';

test('패널: 확인 전 게시 불가 → 실패 → 다시 확인 → 명시 off 게시', async () => {
  const remote = remoteOf(param(good));
  const panel = await openPanel(remote);
  assert.match(panel.page(), /'서버 값 확인' 뒤에 할 수 있습니다/);
  assert.equal(panel.button(OFF).props.disabled, true);
  await panel.click('서버 값 확인');
  remote.publishFails = true;
  await panel.click(OFF);
  assert.match(panel.status(), /^복구 가능/);
  assert.equal(panel.button(OFF).props.disabled, true, '실패 뒤에는 다시 확인해야 한다');
  remote.publishFails = false;
  await panel.click('서버 값 확인');
  await panel.click(OFF);
  assert.match(panel.status(), /^rev 4로 게시했습니다/);
  assert.equal(JSON.parse(remote.template.parameters[FLAG_PARAMS.production].defaultValue.value).flags[SUNO], 'off');
  assert.deepEqual(panel.calls, ['read', 'publish', 'read', 'publish'], '자동 재시도·자동 확인 없음');
});

test('패널: 콘솔 복구가 필요하면 게시 버튼이 열리지 않는다', async () => {
  const panel = await openPanel(remoteOf(param('{')));
  await panel.click('서버 값 확인');
  assert.match(panel.status(), /^콘솔 복구 필요/);
  assert.equal(panel.button(OFF).props.disabled, true);
  assert.equal(panel.button('Remote Config 게시').props.disabled, true);
});

test('게시 상수를 false 로 되돌리면: 버튼 비활성, 눌러도 호출 0, 새 안내 없음', async () => {
  assert.equal(FEATURE_FLAG_PUBLISH_ENABLED, true);
  const panel = await openPanel(remoteOf(param(good)), { enabled: false });
  for (const label of ['서버 저장', 'Remote Config 게시']) {
    assert.equal(panel.button(label).props.disabled, true);
    await panel.button(label).props.onClick();
  }
  assert.deepEqual(panel.calls, []);
  assert.doesNotMatch(panel.page(), /'서버 값 확인' 뒤에/);
});
