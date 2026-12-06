// #1643 — V4 Music Note Catalog 시작 실패 시 listBundleCache가 onMissing/onError를
// 부른다. 이때 App.tsx 처리기가 로그인 시점 스냅샷(cachedFavs)으로 현재 목록을 덮어쓰면
// 그 사이 Studio 하트·RTDB 신호로 더해진 곡이 사라지고 휴지통 곡이 다시 섞인다.
//
// src/App.tsx의 실제 onMissing/onError 처리기를 잘라 vm에서 실행하고,
// 보이는 목록이 그대로 유지되는지 확인한다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const app = readFileSync('src/App.tsx', 'utf8');
const toJs = (code) => ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

const extractHandlers = () => {
  const start = app.indexOf('            onMissing: (meta) => {');
  assert.ok(start >= 0, 'Music Note onMissing handler missing');
  const errorStart = app.indexOf('            onError: (error) => {', start);
  assert.ok(errorStart > start, 'Music Note onError handler missing');
  const end = app.indexOf('\n            },\n', errorStart);
  assert.ok(end > errorStart, 'Music Note onError handler end missing');
  return app.slice(start, end + '\n            },\n'.length);
};

const runHandlers = (visibleList, cachedFavs) => {
  let favorites = visibleList;
  const sandbox = {
    favorites: () => favorites,
    setFavorites: (next) => {
      favorites = typeof next === 'function' ? next(favorites) : next;
    },
    cachedFavs,
    currentUser: { uid: 'u1' },
    hasCachedMusicNote: true,
    musicNoteBundleMissingHandled: false,
    musicNoteFullCatalogReadyUids: new Set(['u1']),
    preferVerifiedCatalog: true,
    sortFavoriteList: (list) => [...list],
    isFavoriteSoftRemoved: (favorite) => favorite?.hidden === true,
    setHasMoreFavorites: () => {},
    setIsFavoritesLoading: () => {},
    markCacheDiagnostic: () => {},
    console: { warn: () => {}, log: () => {} },
  };
  vm.createContext(sandbox);
  const handlers = vm.runInContext(toJs(`({\n${extractHandlers()}})`), sandbox);
  handlers.onMissing({ fromCache: false });
  handlers.onError(new Error('catalog unavailable'));
  return favorites;
};

test('Music Note Catalog 시작 실패 시 보이는 목록 유지·휴지통 곡 미포함', () => {
  const studioHeartSong = { id: 'heart-new', saved: true };
  const keptSong = { id: 'kept', saved: true };
  const trashedSong = { id: 'trashed', hidden: true };
  const visible = [studioHeartSong, keptSong];
  // 로그인 시점 스냅샷: 하트로 새로 더해진 곡이 없고 휴지통 곡이 섞여 있다.
  const cachedFavs = [keptSong, trashedSong];

  const after = runHandlers(visible, cachedFavs);
  const ids = after.map((favorite) => favorite.id);
  assert.ok(ids.includes('heart-new'), 'Catalog 실패가 Studio 하트로 더해진 곡을 지움');
  assert.ok(!ids.includes('trashed'), 'Catalog 실패가 휴지통 곡을 목록에 다시 넣음');
  assert.deepEqual(ids, ['heart-new', 'kept']);
});
