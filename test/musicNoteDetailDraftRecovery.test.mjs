import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const transpile = (code) => ts.transpileModule(code, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function extractFunction(page, name) {
  const start = page.indexOf(`  const ${name} =`);
  assert.notEqual(start, -1, name);
  const end = page.indexOf('\n  };', start);
  assert.notEqual(end, -1, name);
  return page.slice(start, end + '\n  };'.length);
}

function createDraftStorage() {
  const records = new Map();
  const database = {
    transaction() {
      const transaction = {
        objectStore: () => ({
          get: (key) => request(() => records.get(key)),
          getAll: () => request(() => [...records.values()]),
          put: (record) => request(() => records.set(record.key, record)),
          delete: (key) => records.delete(key),
        }),
      };
      function request(value) {
        const result = {};
        queueMicrotask(() => {
          result.result = structuredClone(value());
          result.onsuccess?.();
          transaction.oncomplete?.();
        });
        return result;
      }
      return transaction;
    },
  };
  const indexedDB = {
    open() {
      const request = { result: database };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
  const exports = {};
  runInNewContext(transpile(source('src/lib/musicNoteDetailDraft.ts')), { exports, indexedDB });
  return exports;
}

test('a pruned recovered detail draft is retired after save and never replayed on page exit', async () => {
  const drafts = createDraftStorage();
  const user = { uid: 'account' };
  const song = { id: 'note', updatedAtMs: 100, prompt: 'already saved', lyrics: { korean: 'original' } };
  await drafts.writeMusicNoteDetailDraft(user.uid, song.id, 100, {
    prompt: 'already saved',
    lyrics: { korean: 'edited' },
  }, 101);

  const writes = [];
  const exports = {};
  const noop = () => {};
  const emptyRef = () => ({ current: null });
  const page = source('src/pages/FavoritesPage.tsx');
  const names = [
    'pruneFavoriteDetailPatchAgainstBaseline',
    'openFavoriteDetail',
    'flushFavoriteDetailPendingPatch',
    'flushAllMusicNoteLocalChangesForPageExit',
  ];
  const functions = names.map((name) => extractFunction(page, name)).join('\n');
  runInNewContext(transpile(`${functions}\nObject.assign(exports, { ${names.join(', ')} });`), {
    ...drafts,
    exports,
    user,
    auth: { currentUser: user },
    console,
    favoriteDetailOpenRequestRef: { current: 0 },
    favoriteDetailServerBaselineRef: emptyRef(),
    favoriteDetailPendingPatchRef: emptyRef(),
    favoriteDetailDraftPersistInFlightRef: emptyRef(),
    favoriteDetailFlushInFlightRef: emptyRef(),
    popupOpenedSongIdRef: emptyRef(),
    activeFavoriteEditorSongIdRef: emptyRef(),
    favoriteEditorReadySongIdRef: emptyRef(),
    isMusicNoteSharedView: false,
    isSharedMusicNoteItem: () => false,
    isMusicNoteCardStateDirty: () => false,
    hydrateCatalogFavorite: async (value) => value,
    getFavoriteDocumentId: (value) => value.id,
    getMusicNoteDetailSourceVersion: (value) => value?.updatedAtMs,
    mergeMusicNoteDetailPatch: drafts.mergeMusicNoteDetailDraft,
    normalizeFavoritePromptForDisplay: String,
    normalizeFavoriteLyricsForDisplay: String,
    setSelectedSong: noop,
    setIsFavoriteDetailOpening: noop,
    setFavoriteDetailSaveStatus: noop,
    clearFavoriteDetailFlushTimer: noop,
    scheduleFavoriteDetailFlush: noop,
    rememberMusicNoteMediaPreview: noop,
    syncFavoriteSunoCardMedia: noop,
    patchMusicNoteDetailCache: noop,
    closeSelectedSong: noop,
    favoritesStore: { getFavorites: () => [song] },
    updateFavorite: async (id, updates) => writes.push({ id, updates: structuredClone(updates) }),
  });

  await exports.openFavoriteDetail(song);
  await exports.flushFavoriteDetailPendingPatch('manual');
  assert.deepEqual(writes, [{ id: song.id, updates: { lyrics: { korean: 'edited' } } }]);

  song.prompt = 'changed on another device';
  await exports.flushAllMusicNoteLocalChangesForPageExit();
  assert.equal(writes.length, 1, 'must not replay the original draft after the recovered patch settles');
  assert.equal(await drafts.readMusicNoteDetailDraft(user.uid, song.id), null);
});

test('list refresh cannot turn hydrated detail back into a catalog summary', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const start = page.indexOf('    setSelectedSong((prev: any) => {\n      if (!prev || prev.id !== latestSong.id) return prev;');
  assert.notEqual(start, -1);
  const end = page.indexOf('\n    });', start);
  assert.notEqual(end, -1);
  const updater = page.slice(start, end + '\n    });'.length);
  const apply = (prev, latestSong) => {
    let result;
    runInNewContext(transpile(updater), {
      latestSong,
      favoriteDetailPendingPatchRef: { current: null },
      setSelectedSong: update => { result = update(prev); },
    });
    return result;
  };
  const summary = { id: 'note', __catalogSummary: true, prompt: '' };
  const hydrated = { id: 'note', __catalogSummary: false, prompt: 'original' };
  assert.equal(apply(hydrated, summary).__catalogSummary, false);
  assert.equal(apply(hydrated, summary).prompt, 'original');
  assert.equal(apply(summary, summary).__catalogSummary, true);
  assert.equal(apply(summary, hydrated).__catalogSummary, false);
});
