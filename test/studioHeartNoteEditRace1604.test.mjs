// #1604 — 하트 저장 직후(30초 정산 전) 뮤직노트 편집·삭제(격리, 실기기 검증 아님).
// src/App.tsx 의 실제 하트 정산(flushStudioHeartPendingIntent)·updateFavorite 코드를 잘라 vm 에서 실행한다.
// 가짜 서버는 로컬 emulator 에서 확인한 현재 Rules 동작처럼 없는 문서의 update·get 을 permission-denied 로 거절한다.
// toggleFavorite 는 정산 결과(문서 생성·병합 저장)만 흉내 낸다. 네트워크와 실제 데이터는 없다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const app = readFileSync(process.env.APP_SRC || 'src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
const toJs = (code) => ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
const load = (path) => import('data:text/javascript;base64,' + Buffer.from(ts.transpileModule(readFileSync(path, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText).toString('base64'));
const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => { storage.set(key, String(value)); },
  removeItem: (key) => { storage.delete(key); },
};
const batch = await load('src/lib/studioHeartBatch.ts');
const revision = await load('src/lib/musicNoteTitleRevision.ts');

const between = (start, end) => {
  const a = app.indexOf(start);
  assert.ok(a >= 0, 'missing anchor: ' + start);
  const b = app.indexOf(end, a + start.length);
  assert.ok(b > a, 'missing end anchor: ' + end);
  return app.slice(a, b);
};

const UID = 'owner-a';
const ID = 'rs_new_song';
const denied = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
const tick = async () => { for (let i = 0; i < 10; i += 1) await new Promise((r) => setImmediate(r)); };

const createClient = ({ serverDoc = null, baselineSaved = false, desiredSaved = true, online = true, saveFails = false, superseded = false } = {}) => {
  storage.clear();
  const server = { docs: new Map(serverDoc ? [[ID, { ...serverDoc }]] : []), log: [] };
  const heartSong = { soridrawSongId: 'sd_1', title: '처음 제목', koreanTitle: '처음 제목', favoriteFirestoreId: ID };
  batch.writeStudioHeartPendingIntent({
    schemaVersion: 1, uid: UID, documentId: ID, identityKey: 'sd_1', baselineSaved, desiredSaved,
    baselineFavorite: null, song: heartSong, updatedAtMs: 1000, retryCount: 0,
  });
  let rows = [{ ...heartSong, id: ID, firestoreId: ID, uid: UID, __studioHeartPendingLocal: true }];
  const toasts = [];
  const ref = (id) => ({ id });
  const update = (target, patch) => {
    if (!server.docs.has(target.id)) throw denied();
    server.docs.set(target.id, { ...server.docs.get(target.id), ...patch });
    server.log.push('update');
  };
  let releaseSave = null;
  const client = { server, toasts, saveFails, saveAttempts: 0, holdSave: false, releaseSave: () => releaseSave?.(), rows: () => rows };
  const context = vm.createContext({
    console: { warn() {}, error() {}, log() {} },
    ...batch,
    ...revision,
    user: { uid: UID },
    auth: { currentUser: { uid: UID } },
    navigator: { onLine: online },
    db: {},
    doc: (_db, _collection, id) => ref(id),
    updateDoc: async (target, patch) => update(target, patch),
    getDocFromServer: async (target) => {
      if (!server.docs.has(target.id)) throw denied();
      return { exists: () => true, data: () => ({ ...server.docs.get(target.id) }) };
    },
    runTransaction: async (_db, fn) => fn({
      get: async (target) => {
        if (!server.docs.has(target.id)) throw denied();
        return { exists: () => true, data: () => ({ ...server.docs.get(target.id) }) };
      },
      update: (target, patch) => update(target, patch),
    }),
    runV1MutationBoundary: async (_context, write) => (typeof write === 'function' ? write() : write),
    toggleFavorite: async (song) => {
      if (client.holdSave) await new Promise((resolve) => { releaseSave = resolve; });
      client.saveAttempts += 1;
      if (client.saveFails) throw new Error('unavailable');
      server.docs.set(ID, { ...(server.docs.get(ID) || {}), uid: UID, title: song.title, koreanTitle: song.koreanTitle, favoriteRemoved: false });
      server.log.push('heart-save');
      rows = [{ ...song, id: ID, firestoreId: ID, uid: UID }];
    },
    studioHeartCommitInFlightRef: { current: new Set() },
    studioHeartCommitWaitRef: { current: new Map() },
    studioHeartConflictRecheckOnceRef: { current: new Set() },
    studioHeartIntentTimersRef: { current: new Map() },
    clearStudioHeartIntentTimer() {},
    scheduleStudioHeartPendingIntent() {},
    removeStudioHeartIntentLocal: (uid, id) => batch.removeStudioHeartPendingIntent(uid, id),
    updateStudioHeartPendingIntent() {},
    isStudioHeartRemoteSuperseded: () => superseded,
    STUDIO_HEART_HANDOFF_ENABLED: false,
    STUDIO_HEART_RETRY_MS: 60_000,
    normalizeFavoriteTitleFields: (value) => value,
    favoritesStore: { getFavorites: () => rows, setFavorites: (next) => { rows = next; } },
    setFavorites: (next) => { rows = typeof next === 'function' ? next(rows) : next; },
    sanitizeForFirestore: (value) => value,
    shouldRefreshFavoriteSearchTokens: () => false,
    buildFavoriteIdentityKey: () => 'key',
    buildFavoriteSearchTokens: () => [],
    musicNoteLyricFingerprint: () => 'fp',
    isFavoriteSoftRemoved: (value) => value?.favoriteRemoved === true,
    hasMusicNoteTitlePatch: () => false,
    isFavoriteDeletedTombstoned: () => false,
    rememberFavoriteDeletedTombstones() {},
    forgetFavoriteDeletedTombstones() {},
    rememberMusicNoteMediaPreview() {},
    noteMusicNoteRemoval() {},
    rememberRecentHeartAuthority() {},
    patchFavoriteCacheImmediately() {},
    writeFavoritesCache() {},
    sortFavoriteList: (value) => value,
    showToast: (message) => toasts.push(message),
    handleFirestoreError: (error) => { throw error; },
    OperationType: { UPDATE: 'update' },
    MUSIC_NOTE_FENCE_ENABLED: false,
    isMusicNoteFenceDefiniteRejection: () => false,
    mergeLyricOriginIds: () => [],
    assertLyricOriginReferencesKept() {},
  });
  const gateStart = app.includes('const settleStudioHeartSaveBeforeNoteWrite = async')
    ? 'const settleStudioHeartSaveBeforeNoteWrite = async' : 'const updateFavorite = async';
  vm.runInContext(toJs([
    between('const flushStudioHeartPendingIntent = async', 'const scheduleStudioHeartPendingIntent ='),
    between(gateStart, 'type MusicNoteBulkOperation'),
    'globalThis.api = { updateFavorite, flushStudioHeartPendingIntent };',
  ].join('\n')), context);
  client.api = context.api;
  return client;
};

// 전송 전에 거절된 것으로 표시돼야 상세 저장이 임시본을 복원한다.
const heartPending = { message: 'music-note-heart-save-pending', musicNoteCanonicalWriteRejected: true };
const inactive = { uid: UID, title: '처음 제목', koreanTitle: '처음 제목', favoriteRemoved: true };
const trash = { hidden: true, favoriteHidden: true, isPublic: false, deletedAt: 1, trashedAt: 1 };

test('새 곡 하트 직후 제목 편집: 그 곡 저장을 먼저 끝내고 편집을 반영한다', async () => {
  const client = createClient();
  await client.api.updateFavorite(ID, { title: '고친 제목', koreanTitle: '고친 제목' });
  assert.deepEqual(client.server.log, ['heart-save', 'update']);
  assert.equal(client.server.docs.get(ID).title, '고친 제목');
  assert.equal(client.server.docs.get(ID).titleRevision, 1);
  assert.equal(batch.readStudioHeartPendingIntent(UID, ID), null, '남은 30초 정산이 옛 제목을 다시 쓰지 않는다');
});

test('새 곡 하트 직후 휴지통 이동: 실패하지 않고, 뒤늦은 정산이 되살리지 않는다', async () => {
  const client = createClient();
  await client.api.updateFavorite(ID, trash);
  await client.api.flushStudioHeartPendingIntent(ID);
  assert.deepEqual(client.server.log, ['heart-save', 'update']);
  assert.equal(client.server.docs.get(ID).hidden, true);
});

test('새 곡 하트 직후 가사 저장(transaction)도 문서를 만든 뒤 반영한다', async () => {
  const client = createClient();
  await client.api.updateFavorite(ID, { lyrics: { korean: '고친 가사' } }, 'fp');
  assert.equal(client.server.docs.get(ID).lyrics.korean, '고친 가사');
});

test('해제했던 곡을 다시 하트 저장한 직후의 제목 편집을 30초 정산이 덮지 않는다', async () => {
  const client = createClient({ serverDoc: { uid: UID, title: '처음 제목', koreanTitle: '처음 제목', favoriteRemoved: true } });
  await client.api.updateFavorite(ID, { title: '고친 제목', koreanTitle: '고친 제목' });
  await client.api.flushStudioHeartPendingIntent(ID);
  assert.equal(client.server.docs.get(ID).title, '고친 제목');
});

test('정산이 이미 진행 중이면 기다린 뒤 편집하고 저장을 두 번 하지 않는다', async () => {
  const client = createClient();
  client.holdSave = true;
  const settling = client.api.flushStudioHeartPendingIntent(ID);
  await tick();
  const editing = client.api.updateFavorite(ID, { title: '고친 제목' });
  await tick();
  assert.deepEqual(client.server.log, []);
  client.releaseSave();
  await Promise.all([settling, editing]);
  assert.deepEqual(client.server.log, ['heart-save', 'update']);
});

test('이미 저장돼 있던 곡(해제 후 재저장, 최종 상태 동일)은 30초 계약 그대로 둔다', async () => {
  const client = createClient({ serverDoc: { uid: UID, title: '처음 제목' }, baselineSaved: true });
  await client.api.updateFavorite(ID, { title: '고친 제목' });
  assert.deepEqual(client.server.log, ['update']);
  assert.ok(batch.readStudioHeartPendingIntent(UID, ID));
});

test('저장이 실패하면 편집을 성공으로 만들지 않고 하트 대기분을 남긴다', async () => {
  const client = createClient({ saveFails: true });
  await assert.rejects(client.api.updateFavorite(ID, { title: '고친 제목' }), heartPending);
  assert.equal(client.server.docs.has(ID), false);
  assert.equal(batch.readStudioHeartPendingIntent(UID, ID).retryCount, 1);
});

test('오프라인에서는 정산을 앞당기지 않는다(대기·재접속 복구 유지)', async () => {
  const client = createClient({ online: false });
  await assert.rejects(client.api.updateFavorite(ID, { title: '고친 제목' }));
  assert.deepEqual(client.server.log, []);
  assert.equal(batch.readStudioHeartPendingIntent(UID, ID).retryCount, 0);
});

test('뮤직노트 상세 저장의 서버 제목 읽기 전에도 같은 정산을 거친다', () => {
  const page = readFileSync('src/pages/FavoritesPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  const read = page.slice(page.indexOf('const readOwnedServerSongForTitle = async'), page.indexOf('const adoptServerTitleStateIntoBaseline'));
  assert.ok(read.indexOf('await settlePendingStudioHeartSave') >= 0);
  assert.ok(read.indexOf('await settlePendingStudioHeartSave') < read.indexOf('getDocFromServer('));
  assert.match(app, /settlePendingStudioHeartSave=\{settleStudioHeartSaveBeforeNoteWrite\}/);
});

test('뮤직노트의 하트 해제·삭제와 폴더 이동 진입점도 같은 정산을 거친다(연결 확인)', () => {
  const toggle = between('const toggleFavorite = async (song: SongResult', 'const findLocalExistingFavorite');
  assert.match(toggle, /if \(!options\?\.trustedRecentStudio\) await settleStudioHeartSaveBeforeNoteWrite\(/);
  const page = readFileSync('src/pages/FavoritesPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.equal(page.match(/settlePendingStudioHeartSave\?\.\(id\)\)\);\n      const batch = writeBatch/g)?.length, 2);
  // 폴더 변경 전의 원본 확인 읽기보다도 먼저 정산한다.
  assert.match(page, /await settlePendingStudioHeartSave\?\.\(id\);\n            const snap = await getDocFromServer\(doc\(db, 'favorites', id\)\);\n            if \(!snap\.exists\(\)\) throw new Error\('FOLDER_CANONICAL_MISSING'\)/);
});

test('정산 뒤 뮤직노트 새 제목이 최근곡 행에 투영되고 언어별 가사·다른 언어 제목은 그대로다', async () => {
  const { buildRecentLinkedNoteTitleIndex, projectRecentLinkedNoteTitle } = await import('../src/lib/recentLinkedNoteTitle508.mjs');
  const recent = {
    soridrawSongId: 'sd_1', title: '처음 제목', koreanTitle: '처음 제목', englishTitle: 'First', favoriteFirestoreId: ID,
    lyrics: { korean: '가사', english: 'lyrics', japanese: '歌詞' },
    appliedKeywords: { secondaryLanguage: 'en', titlesByLanguage: { ko: '처음 제목', en: 'First', ja: '最初' } },
  };
  const project = (notes) => projectRecentLinkedNoteTitle(recent, buildRecentLinkedNoteTitleIndex(notes, UID, () => false), UID);
  const client = createClient();
  assert.equal(project(client.rows()), recent, '대기 중인 화면 전용 행은 투영하지 않는다');
  await client.api.updateFavorite(ID, { title: '고친 제목 | Fixed', koreanTitle: '고친 제목', englishTitle: 'Fixed' });
  const shown = project(client.rows());
  assert.equal(shown.koreanTitle, '고친 제목');
  assert.equal(shown.englishTitle, 'Fixed');
  assert.equal(shown.appliedKeywords.titlesByLanguage.ja, '最初');
  assert.equal(shown.lyrics, recent.lyrics);
});

test('비활성 문서가 있는 곡: 저장이 실패하면 편집을 쓰지 않고, 재시도 성공 뒤 다시 저장한 편집이 남는다', async () => {
  const client = createClient({ serverDoc: inactive, saveFails: true });
  await assert.rejects(client.api.updateFavorite(ID, { title: '고친 제목' }), heartPending);
  assert.deepEqual(client.server.log, []);
  assert.equal(client.server.docs.get(ID).title, '처음 제목');
  assert.ok(batch.readStudioHeartPendingIntent(UID, ID));
  client.saveFails = false;
  await client.api.updateFavorite(ID, { title: '고친 제목' });
  await client.api.flushStudioHeartPendingIntent(ID);
  assert.equal(client.server.docs.get(ID).title, '고친 제목');
});

test('진행 중이던 정산이 실패하면 함께 기다린 두 편집 모두 새 정산까지 기다리고 쓰지 않는다', async () => {
  const client = createClient({ serverDoc: inactive, saveFails: true });
  client.holdSave = true;
  const settling = client.api.flushStudioHeartPendingIntent(ID);
  await tick();
  const results = [];
  const edits = ['하나', '둘'].map((title) => client.api.updateFavorite(ID, { title })
    .then(() => results.push('wrote'), (error) => results.push(error.message)));
  await tick();
  client.releaseSave();
  await tick();
  assert.deepEqual(results, [], '두 번째 편집도 새로 시작한 정산을 기다린다');
  client.releaseSave();
  await Promise.all([settling, ...edits]);
  assert.deepEqual(results, ['music-note-heart-save-pending', 'music-note-heart-save-pending']);
  assert.equal(client.saveAttempts, 2);
  assert.deepEqual(client.server.log, []);
});

test('비활성 문서가 있는 곡: 오프라인이거나 원격 보류 상태면 편집을 쓰지 않는다', async () => {
  for (const options of [{ online: false }, { superseded: true }]) {
    const client = createClient({ serverDoc: inactive, ...options });
    await assert.rejects(client.api.updateFavorite(ID, { title: '고친 제목' }), heartPending);
    assert.deepEqual(client.server.log, []);
    assert.equal(client.saveAttempts, 0);
  }
});

test('폴더 저장·개별 폴더 변경의 동기화 항목에는 정산 전 행의 화면 전용 표시가 남지 않는다', async () => {
  const page = readFileSync('src/pages/FavoritesPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  const start = page.indexOf('const commitMusicNoteFolderUpdates = async');
  const end = page.indexOf('const patchMusicNoteIndividualFolderChangesLocally');
  assert.ok(start >= 0 && end > start);
  const pending = { id: ID, firestoreId: ID, uid: UID, title: '처음 제목', __studioHeartPendingLocal: true };
  let rows = [pending];
  const sent = [];
  const context = vm.createContext({
    favoritesStore: { getFavorites: () => rows },
    // 정산이 끝나면 저장소의 행은 정본이 되지만, 호출자가 먼저 잡은 행에는 표시가 남아 있다.
    settlePendingStudioHeartSave: async () => { rows = [{ ...pending, __studioHeartPendingLocal: undefined }]; },
    MUSIC_NOTE_FOLDER_WRITE_BATCH_LIMIT: 400,
    writeBatch: () => ({ update() {}, commit: async () => {} }),
    doc: (_db, _collection, id) => ({ id }),
    db: {},
    user: { uid: UID },
    activeFavoriteSource: [pending],
    favorites: [pending],
    getFavoriteDocumentId: (song) => song?.firestoreId || song?.id || '',
    runV1MutationBoundary: async (mutation) => { sent.push(...mutation.syncItems); },
  });
  vm.runInContext(toJs(page.slice(start, end) + '\nglobalThis.api = { commitMusicNoteFolderUpdates, commitMusicNoteIndividualFolderPatches };'), context);
  await context.api.commitMusicNoteFolderUpdates([ID], { noteFolderIds: ['f1'] });
  rows = [pending];
  await context.api.commitMusicNoteIndividualFolderPatches([{ id: ID, updates: { noteFolderIds: [] } }], 'folder-update', [pending]);
  assert.equal(sent.length, 2);
  for (const item of sent) assert.equal('__studioHeartPendingLocal' in item, false);
  assert.deepEqual(sent.map((item) => [...item.noteFolderIds]), [['f1'], []]);
});
