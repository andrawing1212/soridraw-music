// Suno 플레이어: TEST·NEW 배지(관리자 시험 중에만)와 iframe 최소 sandbox (#1603, #1604).
// 실행: node --test test/exploreSunoPlayer.test.mjs
// 합성 검사: 실제 플레이어·훅·배지를 묶는다. 값 보관소는 Firebase 를 쓰지 않는다.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const id = '00000000-1111-4222-8333-444444444444';
const KEY = 'explore.sunoEmbedPlayback';

const bundle = async () => {
  const { outputFiles } = await build({
    stdin: {
      contents: `export * from './src/hooks/useFeatureAccess';
        export { ExploreSunoPlayer, SunoEmbedPlayer } from './src/components/explore/ExploreSunoPlayer';
        export { ingestFeatureFlagValue } from './src/services/featureFlagService';`,
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true, write: false, outdir: 'out', format: 'cjs', platform: 'node', jsx: 'automatic', logLevel: 'silent',
    external: ['react', 'react/jsx-runtime'],
    loader: { '.css': 'empty' },
  });
  const module = { exports: {} };
  new Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, require);
  return module.exports;
};

async function render({ state, admin }) {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); } };
  globalThis.window = { location: { hostname: 'soridraw.com' }, dispatchEvent() {} };
  const app = await bundle();
  app.ingestFeatureFlagValue(JSON.stringify({ v: 1, rev: 1, flags: { [KEY]: state } }));
  let serverReads = 0;
  const user = { signedIn: true, authReady: true, isAdminVerified: admin, uid: 'u1' };
  const adminSource = {
    cachedAdmin: admin, listenerStarted: admin, adminCheckPending: false,
    readIsAdmin: async () => { serverReads += 1; return admin; },
  };
  const request = { id: 't1', title: '합성 곡', selected: 'https://suno.com/song/' + id };
  const html = renderToStaticMarkup(createElement(app.FeatureUserProvider, { user, admin: adminSource },
    createElement(app.ExploreSunoPlayer, { request, close() {} })));
  return { html, serverReads };
}

const BADGE = `data-testid="feature-test-badge-${KEY}"`;

test('TEST·NEW 는 확인된 관리자의 미공개 시험에서만 보인다', async () => {
  assert.ok((await render({ state: 'admin', admin: true })).html.includes(BADGE));
  for (const options of [
    { state: 'member', admin: true },
    { state: 'public', admin: true },
    { state: 'public', admin: false },
    { state: 'member', admin: false },
  ]) {
    const { html, serverReads } = await render(options);
    assert.ok(!html.includes(BADGE), JSON.stringify(options));
    assert.equal(serverReads, 0);
  }
});

test('iframe 은 재생에 필요한 권한만 갖고 앱 창 이동은 허용하지 않는다', async () => {
  const { html } = await render({ state: 'public', admin: false });
  assert.equal(html.match(/<iframe /g).length, 1);
  assert.equal(html.match(/ sandbox="([^"]*)"/)[1],
    'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
});

test('선택 직후에는 곡 정보가 담긴 비조작 placeholder 가 iframe 아래에 그려진다', async () => {
  globalThis.window = { location: { hostname: 'soridraw.com' }, dispatchEvent() {} };
  const app = await bundle();
  const request = { id: 't1', title: '합성 곡', selected: 'https://suno.com/song/' + id, coverUrl: 'data:,c' };
  const html = renderToStaticMarkup(createElement(app.SunoEmbedPlayer, { request, close() {} }));
  const placeholder = html.slice(html.indexOf('class="suno-loading"'), html.indexOf('class="suno-frame"'));
  assert.ok(placeholder.includes('합성 곡') && placeholder.includes('src="data:,c"'));
  assert.ok(!/<(button|a|input)[ >]|role="(button|progressbar|slider)"|\d:\d\d/.test(placeholder));
  assert.equal(html.match(/<iframe /g).length, 1);
  assert.match(html, /<iframe [^>]*\binert=""/);
});

test('Explore 로딩 중에만 플레이어 외곽 라운드를 없앤다', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(path.join(root, 'src/components/explore/exploreSunoPlayer.css'), 'utf8');
  assert.match(css, /body:has\(\.soridraw-explore-page\) \.suno-dock \.explore-suno:has\(> \.suno-loading\) \{ border-radius:0; \}/);
  assert.match(css, /\.suno-dock \.explore-suno \{ position:relative; border-radius:10px; \}/);
});

// 실패 안내는 하나뿐이고, 조회·인증 대기 중에는 어떤 분기도 미리 띄우지 않는다 (#1604).
test('단축 링크 조회 대기 중에는 실패 안내가 없고, 지원하지 않는 링크만 즉시 안내한다', async () => {
  globalThis.window = { location: { hostname: 'soridraw.com' }, dispatchEvent() {} };
  const app = await bundle();
  const render = (props, selected) => renderToStaticMarkup(createElement(app.SunoEmbedPlayer,
    { request: { id: 't1', title: '합성 곡', selected }, close() {}, ...props }));
  for (const legacy of [false, true]) {
    const waiting = render({ legacy }, 'https://suno.com/s/FakeCode');
    assert.ok(!waiting.includes('role="status"'), 'legacy=' + legacy);
    const unsupported = render({ legacy }, 'https://example.invalid/x');
    assert.match(unsupported, /<p role="status">곡을 다시 재생해 주세요\.<\/p>/);
  }
});

test('안내 문구는 하나이며 시간 경과만으로 켜지는 분기가 없다', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(path.join(root, 'src/components/explore/ExploreSunoPlayer.tsx'), 'utf8');
  assert.equal(source.split("'곡을 다시 재생해 주세요.'").length - 1, 1);
  assert.doesNotMatch(source, /원본을 열어|지원하지 않는 Suno|stalled/);
});
