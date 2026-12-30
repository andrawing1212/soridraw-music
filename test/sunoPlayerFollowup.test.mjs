// APP521 후속 (#1604): 캐시 즉시 읽기, 화면 진입 접기 판정, Studio 하단 도크 폭.
// 실행: node --test test/sunoPlayerFollowup.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: `export * from './src/components/explore/sunoLayout';
      export * from './src/lib/sunoShareResolver';
      export { sunoTarget } from './src/lib/exploreSunoPlayback';`,
    resolveDir: process.cwd(), loader: 'ts',
  },
  bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent',
});
const app = await import('data:text/javascript,' + encodeURIComponent(outputFiles[0].text));
const id = '00000000-1111-4222-8333-444444444444';
const box = (left, right) => ({ left, right, top: 0, bottom: 100 });

test('확인한 단축 링크만 서버 호출 없이 즉시 읽는다', async () => {
  let calls = 0;
  const resolve = app.createSunoShareResolver({
    parse: app.sunoTarget, endpoint: () => 'https://worker.invalid', getToken: async () => 't',
    fetchImpl: async () => { calls++; return { ok: true, json: async () => ({ ok: true, songId: id }) }; },
  });
  const short = 'https://suno.com/s/abc';
  assert.equal(resolve.peek(short), null);
  assert.equal(calls, 0);
  await resolve(short, new AbortController().signal);
  assert.equal(resolve.peek(short), 'https://suno.com/embed/' + id);
  assert.equal(resolve.peek('https://example.com/s/abc'), null);
  assert.equal(calls, 1);
});

test('Explore 진입은 펼치기, 그 밖의 모든 페이지 진입은 접기, 같은 페이지는 유지', () => {
  const others = ['/', '/studio', '/history', '/suno-library', '/my-page', '/suno-api-settings', '/lab',
    '/support', '/admin/users', '/added-later', '/explorer'];
  for (const to of others) assert.equal(app.routeEntryMini('/explore', to), true, to);
  for (const from of others) assert.equal(app.routeEntryMini(from, '/explore'), false, from);
  assert.equal(app.routeEntryMini('/history', '/studio'), true);
  for (const path of ['/explore', ...others]) assert.equal(app.routeEntryMini(path, path), null);
  assert.equal(app.routeEntryMini('/explore', '/explore/'), null);
});

test('좌우 분할만 결과 영역 안에 두고 그 밖은 레일 사이 전체를 쓴다', () => {
  // 태블릿·좁은 창: pane 과 builder 가 같은 열(여백만 있음).
  assert.deepEqual(app.studioDockInsets(810, box(12, 798), box(12, 798), null, null, null), { left: 0, right: 0 });
  // 분할: 손잡이 오른쪽부터 pane 끝까지.
  assert.deepEqual(app.studioDockInsets(1430, box(601, 1138), box(82, 601), box(593, 617), box(0, 64), box(1138, 1430)),
    { left: 617, right: 292 });
  // 분할이 아닌 넓은 화면: 보이는 레일만 비운다.
  assert.deepEqual(app.studioDockInsets(1430, box(82, 1120), box(82, 1120), null, box(0, 64), box(1138, 1430)),
    { left: 64, right: 292 });
  // 화면 밖 drawer 는 레일이 아니다.
  assert.deepEqual(app.studioDockInsets(810, null, box(12, 798), null, box(-292, 0), box(810, 1102)), { left: 0, right: 0 });
});
