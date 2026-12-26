import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const toUrl = (source) => {
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
  return `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}#${Math.random()}`;
};

const SPLIT = '.soridraw-studio-split-workspace, .soridraw-studio-compact-mobile-workspace';
const RESULT = '.soridraw-studio-split-workspace > .soridraw-studio-result-pane';
const CENTER = '.soridraw-studio-page-center';

async function setup({ screen = 1, reduced = false } = {}) {
  const classes = new Set();
  const listeners = new Map();
  const calls = [];
  const present = new Map();
  globalThis.getComputedStyle = (element) => ({ display: element.display ?? 'block' });
  const add = (selector, extra) => present.set(selector, {
    ...extra,
    animate: (frames, options) => {
      const call = { selector, frames, options, cancelled: false };
      call.finished = new Promise((resolve, reject) => { call.finish = resolve; call.reject = reject; });
      calls.push(call);
      return { finished: call.finished, cancel: () => { call.cancelled = true; call.reject(new Error('AbortError')); } };
    },
  });
  globalThis.document = {
    documentElement: { classList: { contains: (name) => classes.has(name) }, style: { setProperty() {}, removeProperty() {} } },
    querySelector: (selector) => present.get(selector) ?? null,
  };
  globalThis.window = {
    matchMedia: () => ({ matches: reduced, addEventListener() {} }),
    addEventListener: (name, cb) => listeners.set(name, cb),
    removeEventListener: (name, cb) => { if (listeners.get(name) === cb) listeners.delete(name); },
    localStorage: { getItem: () => JSON.stringify({ popup: 2, screen, animator: 2 }), setItem() {} },
  };
  const scaleUrl = toUrl(read('src/lib/animationScale.ts'));
  (await import(scaleUrl)).initAnimationScale();
  const { showPage, playPageFade } = await import(toUrl(read('src/lib/pageFade.ts').replace("'./animationScale'", `'${scaleUrl}'`)));
  return { showPage, playPageFade, add, present, classes, listeners, calls };
}

test('첫 접속과 같은 화면 재표시에는 재생하지 않고, 이동할 때만 한 번 재생한다', async () => {
  const { showPage, add, calls } = await setup();
  add(CENTER);
  showPage({ pathname: '/explore', view: '' });
  showPage({ pathname: '/explore', view: '' });
  assert.equal(calls.length, 0);
  showPage({ pathname: '/my-page', view: '' });
  showPage({ pathname: '/my-page', view: '' });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].frames, [{ opacity: 0 }, { opacity: 1 }]);
  assert.deepEqual(calls[0].options, { duration: 180, easing: 'ease-out' });
});

test("'화면 전환' 배율만 정확히 한 번 곱하고, 0은 즉시 전환한다", async () => {
  for (const [screen, duration] of [[0.5, 90], [1, 180], [1.5, 270], [2, 360]]) {
    const { playPageFade, add, present, calls } = await setup({ screen });
    add(CENTER);
    playPageFade([present.get(CENTER)]);
    assert.equal(calls[0].options.duration, duration);
  }
  for (const options of [{ screen: 0 }, { screen: 2, reduced: true }]) {
    const { playPageFade, add, present, calls, listeners } = await setup(options);
    add(CENTER);
    playPageFade([present.get(CENTER)]);
    assert.equal(calls.length, 0);
    assert.equal(listeners.has('pointerdown'), false);
  }
});

test('CSS 빌드 배율이 겹치지 않는다: 페이지 페이드용 CSS 규칙이 없다', () => {
  for (const file of ['src/index.css', 'src/components/studio/studioLayout.css', 'src/pages/MyPage.css']) {
    let found = 0;
    postcss.parse(read(file)).walkRules((rule) => { if (/page-?fade/i.test(rule.selector)) found += 1; });
    assert.equal(found, 0, file);
  }
});

test('분할 화면에서 결과 쪽만 바뀌면 결과 쪽만, 제작 화면이 끼면 작업공간 전체를 페이드한다', async () => {
  const { showPage, add, calls } = await setup();
  [SPLIT, RESULT, CENTER].forEach((selector) => add(selector));
  showPage({ pathname: '/studio', view: 'recent' });
  showPage({ pathname: '/studio', view: 'music-note' });
  showPage({ pathname: '/studio', view: 'library' });
  showPage({ pathname: '/studio', view: 'create' });
  showPage({ pathname: '/studio', view: 'recent' });
  assert.deepEqual(calls.map((call) => call.selector), [RESULT, RESULT, SPLIT, SPLIT]);
  // 연속 이동: 앞선 페이드를 끝내고 마지막 것만 남긴다.
  assert.deepEqual(calls.map((call) => call.cancelled), [true, true, true, false]);
});

test('분할바 드래그 중에는 시작하지 않고, 페이드 중 분할바를 잡으면 바로 끝낸다', async () => {
  const { playPageFade, add, present, classes, listeners, calls } = await setup();
  add(CENTER);
  const target = [present.get(CENTER)];
  for (const name of ['soridraw-lite-split-dragging', 'soridraw-split-dragging', 'soridraw-window-resizing']) {
    classes.add(name);
    playPageFade(target);
    classes.delete(name);
  }
  assert.equal(calls.length, 0);
  playPageFade(target);
  listeners.get('pointerdown')({ target: { closest: () => null } });
  assert.equal(calls[0].cancelled, false);
  listeners.get('pointerdown')({ target: { closest: () => ({}) } });
  assert.equal(calls[0].cancelled, true);
  assert.equal(listeners.has('pointerdown'), false);
  // 정상 종료 때도 리스너를 걷는다.
  playPageFade(target);
  calls[1].finish();
  await new Promise((resolve) => setTimeout(resolve));
  assert.equal(listeners.has('pointerdown'), false);
});

test('틀이 display: contents면 실제 박스를 가진 자식을 페이드한다', async () => {
  const { showPage, add, present, calls } = await setup();
  ['builder', 'hidden', 'result'].forEach((name) => add(name, { display: name === 'hidden' ? 'none' : 'block' }));
  add('inner', { display: 'contents', children: [present.get('result')] });
  add(SPLIT, { display: 'contents', children: [present.get('builder'), present.get('hidden'), present.get('inner')] });
  showPage({ pathname: '/explore', view: '' });
  showPage({ pathname: '/studio', view: 'recent' });
  assert.deepEqual(calls.map((call) => call.selector), ['builder', 'result']);
});

// 방금 떠나온 화면으로 돌아갈 때 예전 studioWorkspaceView로 상태를 먼저 바꾸면, 새 화면이 한 번 되돌아갔다가
// 다시 나타나 페이드가 3번 재생된다(뮤직노트↔스튜디오·곡 만들기 깜박임).
test('작업공간 이동 콜백은 현재 화면 값을 의존성으로 둔다(예전 값이면 깜박임)', () => {
  const app = read('src/App.tsx');
  const start = app.indexOf('const navigateStudioWorkspaceView = useCallback(');
  assert.ok(start > 0);
  const deps = app.slice(start).match(/\n  \}, \[([^\]]*)\]\);/);
  assert.ok(deps[1].split(',').map((name) => name.trim()).includes('studioWorkspaceView'));
});
