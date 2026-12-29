// #1603: 라이브러리(page.library)는 '전체 공개' 외 상태를 고르거나 게시할 수 없다. 서버·화면 규칙.
// 실행: npx tsx --test test/featureFlagLibraryGuard.test.mjs
// 서버 코어는 대역 deps 로만 실행한다(Firebase 연결 없음).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import serverCore from '../functions/src/adminFeatureFlagsCore.ts';
import { FEATURE_DEFINITIONS, FEATURE_STATES } from '../src/constants/featureRegistry.ts';
import {
  buildExplicitOffChanges,
  buildFeatureFlagPublishPreview,
  buildRestoreChanges,
  getPublishBlockNote,
  PUBLIC_ONLY_KEYS,
} from '../src/lib/featureFlagAdmin.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { FLAG_PARAMS, handleFeatureFlagRequest } = serverCore;
const LIB = 'page.library';
const SUNO = 'explore.sunoEmbedPlayback';
const CLOSED = ['off', 'admin', 'member'];
const PARAM = FLAG_PARAMS.production;

/** flags 가 저장된 대역 서버. 조회·게시 횟수를 센다. */
function fake(flags) {
  const store = {
    reads: 0,
    published: 0,
    parameters: {
      other: { defaultValue: { value: 'keep-me' } },
      [PARAM]: { defaultValue: { value: JSON.stringify({ v: 1, rev: 3, flags }) } },
    },
  };
  const call = (data) => handleFeatureFlagRequest({ uid: 'm', origin: 'https://soridraw.com', data }, {
    enabledEnvironments: ['production'],
    getUserData: async () => ({ staffRole: 'master' }),
    getTemplate: async () => {
      store.reads += 1;
      return { etag: 'e1', parameters: structuredClone(store.parameters) };
    },
    publishTemplate: async (template) => {
      store.published += 1;
      store.parameters = structuredClone(template.parameters);
      return { etag: 'e2' };
    },
  });
  const publish = (changes) => call({
    action: 'publish', environment: 'production', expectedRevision: 3, expectedEtag: 'e1', changes,
  });
  const stored = () => JSON.parse(store.parameters[PARAM].defaultValue.value).flags;
  return { store, publish, stored };
}

test('서버·클라이언트의 공개 전용 키 목록이 같다', () => {
  assert.deepEqual(serverCore.PUBLIC_ONLY_KEYS, PUBLIC_ONLY_KEYS);
  assert.deepEqual(PUBLIC_ONLY_KEYS, [LIB]);
});

test('서버: 라이브러리를 public 외로 바꾸는 요청은 섞인 변경까지 전부 거절(원격 설정 호출 0)', async () => {
  for (const from of FEATURE_STATES) {
    for (const to of CLOSED) {
      const server = fake({ [LIB]: from, [SUNO]: 'off' });
      await assert.rejects(
        server.publish([{ key: SUNO, from: 'off', to: 'admin' }, { key: LIB, from, to }]),
        (error) => error.code === 'invalid-argument' && /전체 공개/.test(error.message),
      );
      assert.deepEqual([server.store.reads, server.store.published], [0, 0]);
      assert.deepEqual(server.stored(), { [LIB]: from, [SUNO]: 'off' });
    }
  }
});

test('서버: 이미 비공개인 값은 무관한 게시에서 그대로, public 복구는 가능', async () => {
  for (const state of CLOSED) {
    const unrelated = fake({ [LIB]: state, 'future.key': 'x' });
    await unrelated.publish([{ key: SUNO, from: 'off', to: 'admin' }]);
    assert.deepEqual(unrelated.stored(), { [LIB]: state, 'future.key': 'x', [SUNO]: 'admin' });
    assert.equal(unrelated.store.parameters.other.defaultValue.value, 'keep-me');

    const recovery = fake({ [LIB]: state, [SUNO]: 'off' });
    const result = await recovery.publish([{ key: LIB, from: state, to: 'public' }]);
    assert.equal(result.rev, 4);
    assert.deepEqual(recovery.stored(), { [LIB]: 'public', [SUNO]: 'off' });
  }
});

const snapshotOf = (flags) => ({ rev: 3, flags });

test('화면 규칙: 게시 후보·직전 되돌리기를 막고, 복구와 무관한 변경은 통과', () => {
  for (const to of CLOSED) {
    const open = snapshotOf({ [LIB]: 'public' });
    assert.equal(buildFeatureFlagPublishPreview(open, { [LIB]: to }).json, null);
    assert.match(getPublishBlockNote(open, [{ key: LIB, from: 'public', to }]), /^'라이브러리'.*'전체 공개'만/);

    // 복구 게시를 되돌리면 다시 닫는 변경이라 막힌다.
    const recovered = [{ key: LIB, from: to, to: 'public' }];
    assert.equal(getPublishBlockNote(snapshotOf({ [LIB]: to }), recovered), null);
    assert.match(getPublishBlockNote(open, buildRestoreChanges(recovered)), /'전체 공개'만/);
  }
  const closed = snapshotOf({ [LIB]: 'admin' });
  assert.equal(JSON.parse(buildFeatureFlagPublishPreview(closed, { [SUNO]: 'admin' }).json).flags[LIB], 'admin');
  assert.equal(JSON.parse(buildFeatureFlagPublishPreview(closed, { [LIB]: 'public' }).json).flags[LIB], 'public');
  const newKeys = ['explore.sunoResponsivePlayer','musicNote.sunoEmbedPlayback','explore.sunoHiddenPlayback'];
  const legacy = FEATURE_DEFINITIONS.filter(({key}) => !newKeys.includes(key));
  assert.deepEqual(buildExplicitOffChanges(closed,legacy).map(({ key }) => key), [SUNO]);
  assert.deepEqual(buildExplicitOffChanges(closed).map(({ key }) => key), [SUNO,...newKeys.slice(0,2)]);
});

test('기능 공개 탭: 라이브러리는 현재 값과 전체 공개만 누를 수 있고, 다른 페이지는 그대로', async () => {
  const { outputFiles } = await build({
    stdin: {
      contents: "export { default as Tab } from './src/components/admin/featureFlag/ReleaseTab';"
        + "export { buildFeatureFlagRows } from './src/lib/featureFlagAdmin';",
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true, write: false, format: 'cjs', platform: 'node', jsx: 'automatic', logLevel: 'silent',
    external: ['react', 'react/jsx-runtime', 'lucide-react'],
  });
  const module = { exports: {} };
  new Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, require);
  const { createElement } = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  for (const current of FEATURE_STATES) {
    const view = {
      rows: module.exports.buildFeatureFlagRows(snapshotOf({ [LIB]: current })),
      registry: [], display: {}, states: {}, draft: {}, menuModes: {}, hasSnapshot: true,
      setState() {},
      getAudience: () => ({ audience: 'public', blockedBy: null }),
    };
    const html = renderToStaticMarkup(createElement(module.exports.Tab, { view }));
    const buttons = (key) => {
      const row = html.split(`data-testid="flag-row-${key}"`)[1].split('data-testid="flag-row-')[0];
      return Object.fromEntries([...row.matchAll(/<button[^>]*data-state="(\w+)"[^>]*>/g)]
        .map(([tag, state]) => [state, !tag.includes('disabled=""')]));
    };
    assert.deepEqual(buttons(LIB), Object.fromEntries(
      [...FEATURE_STATES].reverse().map((state) => [state, state === current || state === 'public']),
    ));
    assert.deepEqual(Object.values(buttons('page.home')), [true, true, true, true]);
    assert.equal(html.match(/flag-public-only-/g).length, 1);
  }
});
