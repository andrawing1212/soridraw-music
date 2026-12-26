import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import postcss from 'postcss';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const compile = (file, replacements = []) => {
  let source = readFileSync(path.join(root, file), 'utf8');
  for (const [from, to] of replacements) source = source.replace(from, to);
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  return `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}#${Math.random()}`;
};

const KEY = 'soridraw.animationScale.v1';
const ALL = { popup: 1, screen: 1, animator: 1 };

async function loadStore({ initial, reduced = false, failWrite = false, failRead = false, dropWrite = false } = {}) {
  const data = new Map(Object.entries({ other: 'keep', ...(initial === undefined ? {} : { [KEY]: initial }) }));
  const vars = new Map();
  const handlers = {};
  const writes = [];
  const flags = { failWrite, failRead, dropWrite };
  const media = { matches: reduced, addEventListener: (_, cb) => { handlers.media = cb; } };
  globalThis.document = { documentElement: { style: { setProperty: (k, v) => vars.set(k, v), removeProperty: (k) => vars.delete(k) } } };
  globalThis.window = {
    matchMedia: () => media,
    addEventListener: (name, cb) => { handlers[name] = cb; },
    localStorage: {
      getItem: (k) => { if (flags.failRead) throw new Error('blocked'); return data.has(k) ? data.get(k) : null; },
      setItem: (k, v) => { if (flags.failWrite) throw new Error('QuotaExceededError'); writes.push([k, v]); if (!flags.dropWrite) data.set(k, v); },
    },
  };
  const store = await import(compile('src/lib/animationScale.ts'));
  store.initAnimationScale();
  return { store, data, vars, handlers, writes, flags, media };
}

test('기존 사용자(저장값 없음)와 손상된 값은 1배이고 CSS 변수를 만들지 않는다', async () => {
  for (const initial of [undefined, '', '{', 'null', '[]', '{"popup":3,"screen":"2","animator":-1}']) {
    const { store, vars, writes } = await loadStore({ initial });
    assert.deepEqual({ ...store.getSavedAnimationScales() }, ALL, String(initial));
    assert.equal(vars.size, 0);
    assert.equal(writes.length, 0);
  }
});

test('세 값을 한 번의 쓰기로 저장해 바로 적용하고, 재접속 때 복원한다', async () => {
  const { store, data, vars, writes } = await loadStore();
  let notified = 0;
  store.subscribeAnimationScales(() => { notified += 1; });
  assert.equal(store.saveAnimationScales({ popup: 0, screen: 0.5, animator: 2 }), true);
  assert.equal(writes.length, 1);
  assert.equal(notified, 1);
  assert.deepEqual(Object.fromEntries(vars), { '--sd-anim-popup': '0', '--sd-anim-screen': '0.5', '--sd-anim-animator': '2' });
  assert.equal(store.scaleAnimationMs(220, 'animator') + 40, 480);
  assert.equal(data.get('other'), 'keep');

  const again = await loadStore({ initial: data.get(KEY) });
  assert.deepEqual({ ...again.store.getEffectiveAnimationScales() }, { popup: 0, screen: 0.5, animator: 2 });
  // 기본값으로 다시 저장하면 변수를 모두 걷어 기존과 같은 상태가 된다.
  assert.equal(again.store.saveAnimationScales(ALL), true);
  assert.equal(again.vars.size, 0);
});

test('각 범주는 서로 독립이다', async () => {
  for (const category of ['popup', 'screen', 'animator']) {
    for (const value of [0, 0.5, 1.5, 2]) {
      const { store, vars } = await loadStore();
      store.saveAnimationScales({ ...ALL, [category]: value });
      assert.deepEqual([...vars], [[`--sd-anim-${category}`, String(value)]]);
      for (const other of ['popup', 'screen', 'animator']) {
        assert.equal(store.scaleAnimationMs(100, other), other === category ? 100 * value : 100);
      }
    }
  }
});

test('저장 실패(용량 초과·기록 누락)면 false이고 저장값·적용값이 그대로다', async () => {
  for (const failure of ['failWrite', 'dropWrite']) {
    const before = '{"popup":0.5,"screen":1,"animator":1}';
    const { store, data, vars, flags } = await loadStore({ initial: before });
    flags[failure] = true;
    let notified = 0;
    store.subscribeAnimationScales(() => { notified += 1; });
    assert.equal(store.saveAnimationScales({ popup: 2, screen: 2, animator: 2 }), false);
    assert.equal(data.get(KEY), before);
    assert.deepEqual([...vars], [['--sd-anim-popup', '0.5']]);
    assert.equal(notified, 0);
  }
  const { store } = await loadStore({ failRead: true });
  assert.deepEqual({ ...store.getEffectiveAnimationScales() }, ALL);
});

test('다른 탭의 저장을 따라가고, OS 동작 줄이기에서는 1배보다 길어지지 않는다', async () => {
  const { store, data, handlers, vars, media } = await loadStore();
  data.set(KEY, '{"popup":2,"screen":0,"animator":1.5}');
  handlers.storage({ key: KEY });
  assert.deepEqual({ ...store.getEffectiveAnimationScales() }, { popup: 2, screen: 0, animator: 1.5 });
  media.matches = true;
  handlers.media();
  assert.deepEqual({ ...store.getEffectiveAnimationScales() }, { popup: 1, screen: 0, animator: 1 });
  assert.deepEqual([...vars], [['--sd-anim-screen', '0']]);
  assert.deepEqual({ ...store.getSavedAnimationScales() }, { popup: 2, screen: 0, animator: 1.5 });
});

test('저장값만 바뀌어도(OS 동작 줄이기로 적용값이 같을 때) 설정 화면에 알리고, 같은 값이면 알리지 않는다', async () => {
  const { store, data, handlers } = await loadStore({ reduced: true });
  let notified = 0;
  store.subscribeAnimationScales(() => { notified += 1; });
  data.set(KEY, '{"popup":2,"screen":1,"animator":1}');
  handlers.storage({ key: KEY });
  assert.equal(notified, 1);
  const saved = store.getSavedAnimationScales();
  assert.deepEqual({ ...saved }, { popup: 2, screen: 1, animator: 1 });
  assert.deepEqual({ ...store.getEffectiveAnimationScales() }, ALL);
  handlers.storage({ key: KEY });
  assert.equal(notified, 1);
  assert.equal(store.getSavedAnimationScales(), saved);
});

test('CSS 시간값에 배율을 한 번만 곱하고 제외 대상은 그대로 둔다', async () => {
  const { default: plugin } = await import(compile('vite/animationScalePostcss.ts'));
  const run = async (css, times = 1) => {
    let out = css;
    for (let i = 0; i < times; i += 1) out = (await postcss([plugin()]).process(out, { from: undefined })).css;
    return out;
  };
  const a = (time) => `calc(${time}*var(--sd-anim-animator,1))`;
  assert.equal(
    await run('.x{transition:opacity 120ms ease,transform .4s cubic-bezier(.34, 1.56, .64, 1) calc(var(--i, 0) * 55ms)}', 2),
    `.x{transition:opacity ${a('120ms')} ease, transform ${a('.4s')} cubic-bezier(.34, 1.56, .64, 1) ${a('calc(var(--i, 0) * 55ms)')}}`,
  );
  assert.equal(await run('.x{transition-duration:220ms, 0s;transition-delay:var(--d)}'),
    `.x{transition-duration:${a('220ms')}, 0s;transition-delay:${a('var(--d)')}}`);
  assert.match(await run('html::view-transition-group(a){animation-duration:260ms}'), /--sd-anim-screen/);
  assert.match(await run('.soridraw-page-title-description{transition:opacity 120ms}'), /--sd-anim-popup/);
  for (const untouched of [
    '.spin{animation:spin 1s linear infinite}',
    '.eq i{animation:bar calc(.92s + (var(--i) * .05s)) ease infinite;animation-delay:calc(var(--i) * -.11s)}',
    '.eq i{animation-delay:-.11s;animation:bar 1s ease infinite}',
    '.x{animation:spin 1s linear;animation-duration:2s;animation-iteration-count:infinite}',
    '.x{transition:none}',
    '.x{animation:var(--animate-spin)}',
    '.splitter{transition:color .12s}',
    '.x{--tw-duration:200ms}',
    '@media (prefers-reduced-motion: reduce){.x{transition-duration:0.01ms}}',
  ]) assert.equal(await run(untouched), untouched);
  // 무한 반복이 없는 규칙과, 같은 규칙의 transition은 계속 배율을 받는다.
  assert.equal(await run('.x{animation:in .4s both;animation-delay:.1s}'), `.x{animation:in ${a('.4s')} both;animation-delay:${a('.1s')}}`);
  assert.equal(await run('.x{animation:spin 1s infinite;transition:opacity 120ms}'), `.x{animation:spin 1s infinite;transition:opacity ${a('120ms')}}`);
});

const motionUrl = pathToFileURL(path.join(root, 'node_modules/motion/dist/es/react.mjs')).href;
const { scaleTransition, scaleMotionProps } = await import(compile('src/lib/scaledMotionTransition.ts', [["'motion/react'", `'${motionUrl}'`]]));

test('motion 전환: 시간·스프링·무한 반복·즉시 완료', () => {
  assert.deepEqual(scaleTransition({ duration: 0.2, delay: 0.1, ease: 'easeOut' }, 2), { duration: 0.4, delay: 0.2, ease: 'easeOut' });
  assert.deepEqual(scaleTransition({ type: 'spring', stiffness: 400, damping: 30 }, 2), { type: 'spring', stiffness: 100, damping: 15 });
  assert.deepEqual(scaleTransition({ ease: 'linear' }, 0.5), { ease: 'linear', duration: 0.15 });
  assert.deepEqual(scaleTransition({ duration: 0.2, delay: 0.1 }, 0), { duration: 0, delay: 0 });
  const loop = { duration: 2, repeat: Infinity, repeatDelay: 0.18 };
  assert.deepEqual(scaleTransition({ opacity: { duration: 0.28 }, scale: loop }, 0), { opacity: { duration: 0, delay: 0 }, scale: loop });
});

test('motion 전환이 없으면 motion 기본 전환에 배율을 곱한다', () => {
  const props = { initial: { opacity: 0 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, transition: { duration: 0.1 } } };
  const half = scaleMotionProps(props, 0.5);
  assert.equal(half.animate.transition.opacity.duration, 0.15);
  assert.equal(half.animate.transition.y.stiffness, 2000);
  assert.equal(half.exit.transition.duration, 0.05);
  assert.deepEqual(props.exit.transition, { duration: 0.1 });
  const off = scaleMotionProps(props, 0);
  assert.equal(off.animate.transition.y.duration, 0);
});

test('앱 코드는 배율 래퍼를 거치지 않고 motion/react를 직접 쓰지 않는다', () => {
  const files = readdirSync(path.join(root, 'src'), { recursive: true }).map(String)
    .filter((file) => /\.tsx?$/.test(file) && statSync(path.join(root, 'src', file)).isFile());
  const direct = files.filter((file) => /from ['"](motion|framer-motion)[^'"]*['"]/.test(readFileSync(path.join(root, 'src', file), 'utf8')))
    .map((file) => file.replaceAll('\\', '/')).sort();
  assert.deepEqual(direct, ['lib/scaledMotion.tsx', 'lib/scaledMotionTransition.ts']);
});

const { POPUP_MOTION_PROPS } = await import(compile('src/lib/popupEffects.ts'));

test('팝업 효과: opacity·y·scale만 쓰고, 배율 0은 즉시 끝나며 1배 값은 원래 타이밍이다', () => {
  for (const [name, props] of Object.entries(POPUP_MOTION_PROPS)) {
    for (const pose of [props.initial, props.animate, props.exit]) {
      for (const key of Object.keys(pose || {})) assert.ok(['opacity', 'y', 'scale'].includes(key), `${name}.${key}`);
    }
    for (const key of Object.keys(props.initial || {})) assert.equal(props.animate[key], key === 'y' ? 0 : 1, `${name}.${key}`);
    const off = scaleMotionProps(props, 0);
    for (const target of [off.animate, off.exit]) {
      const perValue = Object.values(target.transition).filter((value) => typeof value === 'object');
      for (const transition of perValue.length ? perValue : [target.transition]) {
        if (Object.keys(target).length > 1) assert.equal(transition.duration, 0, name);
      }
    }
  }
  // 2664ffa58 직전 값
  assert.deepEqual(POPUP_MOTION_PROPS.studioModal.initial, { opacity: 0, scale: 0.95, y: 20 });
  assert.deepEqual(POPUP_MOTION_PROPS.studioModal.transition, { type: 'spring', duration: 0.4, bounce: 0.3 });
  assert.deepEqual(POPUP_MOTION_PROPS.noteDetail.transition, { duration: 0.18, ease: 'easeOut' });
  assert.equal(scaleMotionProps(POPUP_MOTION_PROPS.noteDetail, 2).exit.transition.duration, 0.36);
});

test('popup 속성을 쓰는 요소에 initial/animate/exit/transition을 함께 주지 않는다(중복 적용 금지)', () => {
  const files = readdirSync(path.join(root, 'src'), { recursive: true }).map(String).filter((file) => file.endsWith('.tsx'));
  let count = 0;
  for (const file of files) {
    const source = ts.createSourceFile(file, readFileSync(path.join(root, 'src', file), 'utf8'), ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
    const visit = (node) => {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const names = node.attributes.properties.filter(ts.isJsxAttribute).map((attribute) => attribute.name.getText());
        if (names.includes('popup')) {
          count += 1;
          assert.deepEqual(names.filter((name) => ['initial', 'animate', 'exit', 'transition', 'motionScale'].includes(name)), [], file);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.ok(count > 40, String(count));
});
