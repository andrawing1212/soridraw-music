// #1588 — PREVIEW→정식 D2: Recent 미확인 복구(436)·정식 미리보기 보호(453)·
// 실시간 텍스트 동기화(457/460)·가사 버전 이력.
//
// 핵심 계약: 기기에 남은 "유일한 로컬 사본"(서버에 아직 없는 생성곡, 아직 확정되지
// 않은 텍스트 수정)은 어떤 서버 읽기·복구·저장 경로에서도 지워지거나 덮어써지지 않는다.
//
// 순수 모듈뿐 아니라 src/App.tsx 의 실제 코드 조각(최상위 Recent 헬퍼와
// persistRecentSongsDocument, Studio 서버 읽기 함수, 436 복구 effect)을 잘라
// TypeScript 변환 후 vm 에서 실행한다. Firestore·localStorage 는 메모리 가짜다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const read = (path) => readFileSync(path, 'utf8');
const toJs = (code) => ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
const loadModule = async (path) => import('data:text/javascript;base64,' + Buffer.from(
  ts.transpileModule(read(path), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText,
).toString('base64'));

const app = read('src/App.tsx');
const sync = read('src/services/userDomainSyncService.ts');
const between = (source, start, end, from = 0) => {
  const a = source.indexOf(start, from);
  assert.ok(a >= 0, 'missing anchor: ' + start);
  const b = source.indexOf(end, a + start.length);
  assert.ok(b > a, 'missing end anchor: ' + end);
  return source.slice(a, b);
};

const recovery = await loadModule('src/lib/recentUnconfirmedRecovery436.ts');
const guard453 = await loadModule('src/lib/recentSongCanonicalPreviewGuard453.ts');
const gate = await loadModule('src/lib/recentSongsSyncGate.ts');
// 실제 helper 를 같은 436 모듈 위에서 불러온다.
const recoveryUrl = 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(read('src/lib/recentUnconfirmedRecovery436.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText).toString('base64');
const pendingTextRows = await import('data:text/javascript;base64,' + Buffer.from(ts.transpileModule(read('src/lib/recentPendingTextRows.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText.replace("'./recentUnconfirmedRecovery436'", `'${recoveryUrl}'`)).toString('base64'));

const UID = 'owner-a';
const sid = (n) => 'sd_' + String(n).padStart(32, '0');
const song = (n, extra = {}) => ({
  soridrawSongId: sid(n), id: 'local-' + n, title: 'Song ' + n, prompt: 'p' + n,
  lyrics: { korean: '가사 ' + n, english: 'lyrics ' + n }, createdAt: 1_000 + n,
  appliedKeywords: { generationBatchId: 'batch-' + n }, ...extra,
});
const clone = (value) => structuredClone(value);
const tick = async (n = 6) => { for (let i = 0; i < n; i += 1) await new Promise((r) => setTimeout(r, 0)); };

const memoryStorage = () => {
  const map = new Map();
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
};

// Fake canonical aggregate document `user_recent_songs/{uid}`.
const fakeFirestore = (initial) => {
  const state = { doc: initial ? clone(initial) : null, writes: 0, reads: 0, transactions: 0 };
  return {
    state,
    getDocFromServer: async () => {
      state.reads += 1;
      const snapshot = state.doc ? clone(state.doc) : null;
      return { exists: () => Boolean(snapshot), data: () => snapshot, metadata: { fromCache: false } };
    },
    runTransaction: async (_db, fn) => {
      state.transactions += 1;
      let staged = null;
      const result = await fn({
        get: async () => {
          state.reads += 1;
          const snapshot = state.doc ? clone(state.doc) : null;
          return { exists: () => Boolean(snapshot), data: () => snapshot };
        },
        set: (_ref, data) => { staged = clone(data); },
      });
      if (staged) { state.doc = { ...(state.doc || {}), ...staged }; state.writes += 1; }
      return result;
    },
    setDoc: async (_ref, data) => { state.doc = { ...(state.doc || {}), ...clone(data) }; state.writes += 1; },
  };
};

// One vm context per scenario. Real top-level App.tsx helpers + real libs.
// pendingSignal: an unacknowledged RTDB/profile change, i.e. the normal reason
// Studio performs its one canonical read. Without it a warm cache costs R0.
const createHarness = ({ canonical, cache = null, backup = [], unconfirmed = [], pendingMarker = false, pendingInMemory = null, pendingSignal = 1, marker = null }) => {
  const storage = memoryStorage();
  if (unconfirmed.length) storage.setItem('soridraw_recent_unconfirmed_generated_v1_' + UID, JSON.stringify(unconfirmed));
  const firestore = fakeFirestore(canonical);
  const local = { cache: cache ? clone(cache) : null, saves: [], applied: [] };
  const auth = { currentUser: { uid: UID } };
  const context = vm.createContext({
    console: { warn() {}, error() {}, log() {} },
    localStorage: storage,
    structuredClone,
    queueMicrotask,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    window: { dispatchEvent() {} },
    auth,
    db: {},
    doc: (_db, collection, id) => ({ collection, id }),
    isSoridrawSongId: (value) => typeof value === 'string' && /^sd_[a-f0-9]{32}$/.test(value),
    sanitizeForFirestore: (value) => value,
    markCacheDiagnostic() {},
    updateDoc: async () => {},
    readUserProfileCache: () => null,
    writeUserProfileCache() {},
    runTransaction: firestore.runTransaction,
    setDoc: firestore.setDoc,
    getDocFromServer: firestore.getDocFromServer,
    RECENT_SONGS_LOCAL_SYNC_VERSION_STORAGE_BASE: 'soridraw_recent_songs_local_sync_version_v2',
    RECENT_SONGS_SYNC_VERSION_EVENT: 'soridraw:recent-songs-sync-version-v2',
    ...gate,
    ...recovery,
    ...pendingTextRows,
    ...guard453,
    // Inside-App state used by the extracted blocks.
    user: { uid: UID },
    location: { pathname: '/studio' },
    recentSongsSessionVerifiedUids: new Set(),
    recentSongsSessionReadInFlightUids: new Set(),
    recentUnconfirmedRecoveryAttemptedUids436: new Set(),
    recentSongsSaveInFlightRef: { current: 0 },
    recentSongTextWritePendingRef: { current: pendingInMemory },
    recentSongsReadyToCacheRef: { current: false },
    preserveHistoryIndexOnNextSnapshotRef: { current: null },
    hasRecentSongTextPendingMarker: () => pendingMarker || Boolean(marker),
    readRecentSongTextPendingMarker: () => marker,
    readRecentSongsPendingSignalVersion: () => pendingSignal,
    readRecentSongsAcknowledgedSignalVersion: () => 0,
    readRecentSongsRetainedDraftGap460: () => 0,
    readRecentSongsVerifiedRetainedDraftGap460: () => 0,
    verifyRecentSongsRetainedDraftGap460() {},
    acknowledgeRecentSongsSignalVersion() {},
    normalizeRecentSongList: (value) => (Array.isArray(value) ? clone(value) : []),
    loadRecentSongsCache: () => (local.cache ? clone(local.cache) : null),
    loadRecentSongsBackup: () => clone(backup),
    saveRecentSongsCache: (_uid, payload) => { local.saves.push(clone(payload)); local.cache = clone(payload); return true; },
    applyRecentSongsState: (songs) => { local.applied.push(clone(songs)); },
    runV1MutationBoundary: async (_ctx, value) => value,
    buildRecentMirrorTargets: () => [],
    useEffect: (fn) => { fn(); },
  });
  const run = (code) => vm.runInContext(toJs(code), context);
  run(between(app, 'const getLiveSoridrawSongId = ', 'const ensureLiveSoridrawSongId'));
  run(between(app, 'const getRecentSongsVersionStorageKey = ', 'const SORIDRAW_904_MUSIC_NOTE_LAZY_BUNDLE_ENTRY_RUNTIME'));
  return { context, run, storage, firestore, local };
};

// Real Studio read path: runRecentSongsServerSyncIfNeeded from App.tsx.
const studioReadBlock = between(app,
  '    const ref = doc(db, "user_recent_songs", user.uid);\n    let cancelledRecentSongsRead = false;',
  '    const applyRecentSongSignalItem =');
const runStudioRead = async (harness) => {
  const runRead = harness.run('(() => {\n' + studioReadBlock + '\nreturn runRecentSongsServerSyncIfNeeded;\n})()');
  runRead();
  await tick();
};

test('Studio 서버 읽기: 병합 불가로 보류한 곡만 남으면 읽기는 진행하고 그 행의 초안만 유지한다', async () => {
  const draft = song(1, { title: '보류 초안' });
  const serverRows = [song(1), song(2, { title: '다른 기기 변경' })];
  for (const held of [true, false]) {
    const h = createHarness({
      canonical: { songs: serverRows, syncVersion: 5_000_000 },
      cache: { history: [draft, song(2)], historyIndex: 0, latestGenerationBatchId: null },
      pendingInMemory: { uid: UID, songs: [draft, song(2)], held },
      marker: { held, songIds: [sid(1)] },
    });
    await runStudioRead(h);
    assert.equal(h.firestore.state.reads, held ? 1 : 0);
    assert.deepEqual(h.local.cache.history.map((row) => row.title),
      held ? ['보류 초안', '다른 기기 변경'] : ['보류 초안', 'Song 2']);
  }
});

// Real one-time 436 recovery effect from App.tsx.
const recoveryEffect = between(app,
  '  // Only a prior real generation that did not reach Firestore is eligible',
  '  }, [user?.uid, location.pathname]);') + '  }, [user?.uid, location.pathname]);';

const nineCanonical = Array.from({ length: 9 }, (_, i) => song(i + 1));
const tenthLocalOnly = song(10, { createdAt: 9_000_000 });
const localTen = [tenthLocalOnly, ...clone(nineCanonical)];

test('Studio 서버 읽기: 서버에 아직 없는 미확인 생성곡(유일한 사본)이 있으면 로컬 캐시를 덮어쓰지 않는다', async () => {
  const h = createHarness({
    canonical: { songs: nineCanonical, syncVersion: 5_000_000 },
    cache: { history: localTen, historyIndex: 0, latestGenerationBatchId: null },
    unconfirmed: [sid(10)],
  });
  await runStudioRead(h);
  assert.equal(h.firestore.state.reads, 1, '정확히 한 번 읽음');
  assert.equal(h.local.saves.length, 0, '로컬 캐시 저장(덮어쓰기) 0회');
  assert.deepEqual(h.local.cache.history.map((s) => s.soridrawSongId), localTen.map((s) => s.soridrawSongId));
  assert.ok(h.storage.getItem('soridraw_recent_unconfirmed_generated_v1_' + UID).includes(sid(10)), '미확인 표시 유지');
  assert.equal(h.firestore.state.writes, 0, '서버 쓰기 0');
});

test('Studio 서버 읽기: 표시가 없던 구버전 생성곡도 정식 문서보다 새로우면 보존한다', async () => {
  const h = createHarness({
    canonical: { songs: nineCanonical, syncVersion: 5_000_000 },
    cache: { history: localTen, historyIndex: 0, latestGenerationBatchId: null },
  });
  await runStudioRead(h);
  assert.equal(h.firestore.state.reads, 1);
  assert.equal(h.local.saves.length, 0);
  assert.equal(h.local.cache.history.length, 10);
});

test('Studio 서버 읽기: 정식 문서가 없으면 남은 로컬 캐시를 지우지 않는다', async () => {
  const h = createHarness({ canonical: null, cache: { history: localTen, historyIndex: 0, latestGenerationBatchId: null } });
  await runStudioRead(h);
  assert.equal(h.firestore.state.reads, 1);
  assert.equal(h.local.saves.length, 0);
  assert.equal(h.local.cache.history.length, 10);
  assert.equal(h.firestore.state.writes, 0, '로그인 시 문서를 새로 만들지 않음');
});

test('Studio 서버 읽기(app520): 문서도 캐시도 없으면 UID 백업에서 화면만 복구하고 서버에는 쓰지 않는다', async () => {
  const h = createHarness({ canonical: null, cache: null, backup: localTen });
  await runStudioRead(h);
  assert.equal(h.firestore.state.reads, 1);
  assert.equal(h.local.saves.length, 1);
  assert.equal(h.local.cache.history.length, 10);
  assert.equal(h.firestore.state.writes, 0);
});

test('Studio 서버 읽기(app520): 실제로 비어 있는 정식 문서는 오래된 백업을 되살리지 않는다', async () => {
  const h = createHarness({ canonical: { songs: [], syncVersion: 7 }, cache: null, backup: localTen });
  await runStudioRead(h);
  assert.equal(h.firestore.state.reads, 1);
  assert.deepEqual(h.local.cache.history, []);
});

test('Studio 서버 읽기: 변경 신호가 없는 따뜻한 캐시는 서버 읽기 0회(R0)', async () => {
  const h = createHarness({ canonical: { songs: nineCanonical, syncVersion: 1 }, cache: { history: localTen, historyIndex: 0 }, pendingSignal: 0 });
  await runStudioRead(h);
  assert.equal(h.firestore.state.reads, 0);
  assert.equal(h.local.saves.length, 0);
});

test('Studio 서버 읽기: 대기 중인 텍스트 수정이 있으면 서버 읽기 자체를 미룬다(R0)', async () => {
  const pending = { uid: UID, songs: localTen, operation: 'edit', mutationEpoch: 0 };
  const h = createHarness({ canonical: { songs: nineCanonical, syncVersion: 1 }, cache: { history: localTen, historyIndex: 0 }, pendingInMemory: pending });
  await runStudioRead(h);
  assert.equal(h.firestore.state.reads, 0);
  assert.equal(h.local.saves.length, 0);
});

test('Studio 서버 읽기(453): 아직 확정되지 않은 다른 기기 텍스트 미리보기를 오래된 정식 행으로 되돌리지 않는다', async () => {
  const canonicalRow = song(3, { title: 'old title', favoriteFirestoreId: 'fav-3', coverUrl: 'canonical-cover', appliedKeywords: { generationBatchId: 'batch-3', editedInStudioAt: 100 } });
  const previewRow = { ...song(3), title: 'new title', lyrics: { korean: '새 가사', english: 'new lyrics' }, favoriteFirestoreId: null, coverUrl: null, __recentSongEditPreview: true, appliedKeywords: { generationBatchId: 'batch-3', editedInStudioAt: 200 } };
  const canonicalSongs = [song(1), song(2), canonicalRow];
  const h = createHarness({
    canonical: { songs: canonicalSongs, syncVersion: 5_000_000 },
    cache: { history: [song(1), song(2), previewRow], historyIndex: 0 },
  });
  await runStudioRead(h);
  assert.equal(h.firestore.state.reads, 1);
  assert.equal(h.local.saves.length, 1);
  const saved = h.local.cache.history.find((s) => s.soridrawSongId === sid(3));
  assert.equal(saved.title, 'new title', '미확정 미리보기 텍스트 유지');
  assert.equal(saved.lyrics.korean, '새 가사');
  assert.equal(saved.favoriteFirestoreId, 'fav-3', '정식 하트 ID는 미리보기 null로 지워지지 않음');
  assert.equal(saved.coverUrl, 'canonical-cover', '정식 미디어 유지');
  assert.equal(saved.__recentSongEditPreview, true);
});

test('453 순수 함수: 정식에 아직 없는 미리보기 행·식별자 없는 행은 삭제되지 않고 남는다', () => {
  const orphan = { ...song(42), __recentSongEditPreview: true };
  const noId = { title: 'no id', __recentSongEditPreview: true };
  const result = guard453.protectRecentCanonicalSnapshotFromPreview453([song(1)], [orphan, noId], (s) => s.soridrawSongId || '');
  assert.equal(result.hasUnsettledPreview, true);
  assert.ok(result.songs.some((s) => s.soridrawSongId === sid(42)));
  assert.ok(result.songs.some((s) => s.title === 'no id'));
  // 정식 쪽 수정이 더 새로우면 정식이 이긴다(오래된 미리보기를 되살리지 않음).
  const newerCanonical = song(5, { title: 'canonical newer', appliedKeywords: { editedInStudioAt: 300 } });
  const olderPreview = { ...song(5), title: 'stale preview', __recentSongEditPreview: true, appliedKeywords: { editedInStudioAt: 100 } };
  const settled = guard453.protectRecentCanonicalSnapshotFromPreview453([newerCanonical], [olderPreview], (s) => s.soridrawSongId);
  assert.equal(settled.songs[0].title, 'canonical newer');
});

test('436 복구 effect: 9 정식 + 10 로컬(새 생성곡 1개)만 정식에 되살리고 로컬 사본은 그대로 둔다', async () => {
  const h = createHarness({
    canonical: { songs: nineCanonical, syncVersion: 5_000_000 },
    cache: { history: localTen, historyIndex: 0, latestGenerationBatchId: null },
    unconfirmed: [sid(10)],
  });
  h.run(recoveryEffect);
  await tick(12);
  assert.equal(h.firestore.state.writes, 1, '트랜잭션 쓰기 1회');
  assert.deepEqual(h.firestore.state.doc.songs.map((s) => s.soridrawSongId), localTen.map((s) => s.soridrawSongId));
  assert.equal(h.storage.getItem('soridraw_recent_unconfirmed_generated_v1_' + UID), null, '정식 커밋 후에만 미확인 표시 해제');
  assert.equal(h.local.cache.history.length, 10);
  // 같은 세션 재진입은 다시 시도하지 않는다(R0/W0).
  h.run(recoveryEffect);
  await tick(6);
  assert.equal(h.firestore.state.transactions, 1);
});

test('436 복구 effect: 출처가 불확실하면(정식 변경 이후 생성 아님) 정식에 쓰지 않고 로컬 사본·표시를 보존한다', async () => {
  const oldTenth = song(10, { createdAt: 4_000_000 });
  const h = createHarness({
    canonical: { songs: nineCanonical, syncVersion: 5_000_000 },
    cache: { history: [oldTenth, ...clone(nineCanonical)], historyIndex: 0 },
    unconfirmed: [sid(10)],
  });
  h.run(recoveryEffect);
  await tick(12);
  assert.equal(h.firestore.state.writes, 0);
  assert.equal(h.local.saves.length, 0, '로컬 캐시 변경 0');
  assert.equal(h.local.cache.history.length, 10);
  assert.ok(h.storage.getItem('soridraw_recent_unconfirmed_generated_v1_' + UID).includes(sid(10)));
});

test('436 복구 effect: 정식 문서가 없으면(명시적 비움일 수 있음) 아무것도 쓰지 않는다', async () => {
  const h = createHarness({ canonical: null, cache: { history: localTen, historyIndex: 0 }, unconfirmed: [sid(10)] });
  h.run(recoveryEffect);
  await tick(12);
  assert.equal(h.firestore.state.writes, 0);
  assert.equal(h.local.cache.history.length, 10);
});

test('436 순수 함수: 9+1 정확한 경우 외에는 계획하지 않고, 입력 로컬 배열을 변경하지 않는다', () => {
  const ids = (s) => s.soridrawSongId;
  const localCopy = clone(localTen);
  const plan = recovery.planRecentUnconfirmedRecovery436(nineCanonical, localCopy, [sid(10)], 5_000_000, ids);
  assert.deepEqual(plan.recovered.map(ids), [sid(10)]);
  assert.deepEqual(localCopy, localTen, '순수 함수: 로컬 입력 불변');
  assert.equal(recovery.planRecentUnconfirmedRecovery436(nineCanonical, localTen, [], 5_000_000, ids), null, '표시 없으면 추측 복구 안 함');
  assert.equal(recovery.planRecentUnconfirmedRecovery436(nineCanonical.slice(1), localTen, [sid(10)], 5_000_000, ids), null, '정식 행이 빠진 경우(삭제 가능성) 거부');
  assert.equal(recovery.planRecentUnconfirmedRecovery436(nineCanonical, localTen, [sid(10)], 0, ids), null);
});

test('정확한 행 저장(436): 오래된 9곡 로컬 묶음이 다른 기기가 만든 정식 10곡을 덮어쓰지 않는다', async () => {
  const otherDeviceTen = [song(99), ...clone(nineCanonical)];
  const h = createHarness({ canonical: { songs: otherDeviceTen, syncVersion: 10 } });
  const edited = { ...song(4), title: 'edited on this device', favoriteFirestoreId: null, appliedKeywords: { generationBatchId: 'batch-4', editedInStudioAt: 500 } };
  const staleLocalNine = clone(nineCanonical).map((s) => (s.soridrawSongId === sid(4) ? edited : s));
  const version = await h.run(`persistRecentSongsDocument({ id: '${UID}' }, ${JSON.stringify(staleLocalNine)}, undefined, ${JSON.stringify(edited)})`);
  assert.ok(version > 0);
  const stored = h.firestore.state.doc.songs;
  assert.equal(stored.length, 10, '다른 기기의 10번째 곡 보존');
  assert.ok(stored.some((s) => s.soridrawSongId === sid(99)));
  assert.equal(stored.find((s) => s.soridrawSongId === sid(4)).title, 'edited on this device');
});

test('정확한 행 저장(436): 다른 기기에서 지운 곡은 텍스트 저장으로 되살리지 않는다', async () => {
  const h = createHarness({ canonical: { songs: nineCanonical.filter((s) => s.soridrawSongId !== sid(4)), syncVersion: 10 } });
  const edited = { ...song(4), title: 'edited' };
  const version = await h.run(`persistRecentSongsDocument({ id: '${UID}' }, [], undefined, ${JSON.stringify(edited)})`);
  assert.equal(version, null);
  assert.equal(h.firestore.state.writes, 0);
});

test('저장 게이트: 고아 대기 표시는 빈 캐시의 정식 읽기를 막지 않지만, 실제 초안은 서버 스냅샷보다 우선한다', () => {
  assert.equal(gate.shouldDeferRecentSongsServerReadForPendingText({ hasPendingMarker: true, cachedSongCount: 0, pendingInMemorySongCount: 0 }), false);
  assert.equal(gate.shouldDeferRecentSongsServerReadForPendingText({ hasPendingMarker: true, cachedSongCount: 3, pendingInMemorySongCount: 0 }), true);
  assert.equal(gate.shouldDeferRecentSongsServerReadForPendingText({ hasPendingMarker: false, cachedSongCount: 0, pendingInMemorySongCount: 1 }), true);
  // 첫 retained RTDB 항목은 전체 목록 확인이 아니므로 ACK 하지 않는다.
  assert.equal(gate.canAcknowledgeRecentSongsInlineSignal({ itemApplied: true, itemPersisted: true, itemPartial: false, signalVersion: 9, initialRetained: true }), false);
  assert.equal(gate.canAcknowledgeRecentSongsInlineSignal({ itemApplied: true, itemPersisted: false, itemPartial: false, signalVersion: 9, initialRetained: false }), false);
  assert.equal(gate.canAcknowledgeRecentSongsInlineSignal({ itemApplied: true, itemPersisted: true, itemPartial: false, signalVersion: 9, initialRetained: false }), true);
  assert.equal(gate.needsRecentSongsRetainedDraftGapRead460(10, 10), false, '같은 retained 초안은 재읽기 0');
  assert.equal(gate.needsRecentSongsRetainedDraftGapRead460(11, 10), true);
});

test('실시간 텍스트 미리보기(457): RTDB 초안은 하트·공개·미디어·생성 식별 필드를 바꾸지 못한다', () => {
  const picked = guard453.pickRecentSongLiveTextPreview457({
    title: 't', lyrics: { korean: 'k' }, favoriteFirestoreId: null, isPublic: false, coverUrl: null, soridrawSongId: null, updatedAtMs: 1,
  });
  assert.deepEqual(Object.keys(picked).sort(), ['__recentSongEditPreview', 'lyrics', 'title', 'updatedAtMs']);
  const applied = guard453.pickRecentSongLiveAppliedKeywords457({ generationBatchId: null, generationIndex: null, secondaryLanguage: 'ja', editedInStudioAt: 5, lyricLanguages: null });
  assert.deepEqual(applied, { secondaryLanguage: 'ja', editedInStudioAt: 5 });
  // 연결 확인: 수신 경로가 실제로 화이트리스트를 사용한다.
  const applyBlock = between(app, '    const applyRecentSongSignalItem = ', '    const handleRecentSongsVersionSignal = ');
  assert.match(applyBlock, /pickRecentSongLiveTextPreview457\(incoming\)/);
  assert.match(applyBlock, /pickRecentSongLiveAppliedKeywords457\(incomingApplied\)/);
  assert.match(applyBlock, /return \{ applied: true, cachedSuccessfully, partial/);
});

test('RTDB 구독: 첫 retained 초안은 gap 토큰만 남기고, edit-preview 는 정식 버전/ACK 로 취급하지 않는다', () => {
  const dispatch = between(sync, "  if (signal.operation === 'edit-preview') {", '  window.dispatchEvent(new CustomEvent(RECENT_SONGS_SYNC_EVENT');
  assert.match(dispatch, /if \(initialRetained\) rememberRecentSongsRetainedDraftGap460\(uid, signal.version\);/);
  assert.match(dispatch, /!initialRetained && !hasRecentSongsCacheRecoveryFence\(uid\)/);
  assert.match(sync, /let firstRecentSnapshot = true;/);
  assert.match(sync, /dispatchSignal\(safeUid, 'recentSongs', signal, initialRetained\)/);
  // 경로는 기존 userSync/$uid/recentSongs 하나뿐이다(새 RTDB 경로 없음).
  const paths = [...sync.matchAll(/`userSync\/\$\{safeUid\}\/([A-Za-z]+)`/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(paths)].sort(), ['explorePublication', 'musicNote', 'recentSongs']);
});

test('가사 버전 이력: 추가·동시 병합·용량·로컬 탐색(서버 0회)·한국어 기준 캡처', () => {
  const entry = (id, at, lang, text) => ({ id, at, lang, text, title: lang });
  const en = entry('a', 1, 'en', 'original'); const en2 = entry('b', 2, 'en', 'regenerated');
  let archive = recovery.appendRecentLyricVersion(null, 'foreign', en, en2);
  archive = recovery.appendRecentLyricVersion(archive, 'foreign', en2, entry('c', 3, 'ja', 'Japanese'));
  assert.deepEqual(archive.foreign.entries.map((x) => x.id), ['a', 'b', 'c']);
  assert.equal(archive.foreign.selectedId, 'c');
  const other = recovery.appendRecentLyricVersion(null, 'foreign', en, entry('e', 5, 'de', 'German'));
  assert.deepEqual(recovery.mergeRecentLyricHistory(archive, other).foreign.entries.map((x) => x.id), ['a', 'b', 'c', 'e']);
  assert.throws(() => recovery.mergeRecentLyricHistory(archive, { foreign: { entries: [{ ...en, text: 'collision' }], selectedId: 'a' } }), /conflict/);
  assert.throws(() => recovery.assertRecentLyricHistoryBudget({ foreign: { entries: [entry('x', 1, 'ko', '가'.repeat(17000))], selectedId: 'x' } }), /capacity/);
  // 오래된 다른 기기 텍스트 저장은 최신 텍스트를 지우지 않고 이력만 합친다.
  const base = { id: 'song', lyrics: { english: 'Japanese' }, coverUrl: 'keep', favoriteFirestoreId: 'note', appliedKeywords: { editedInStudioAt: 10 }, lyricGenerationHistoryV1: archive };
  const incoming = { ...base, lyrics: { english: 'German' }, appliedKeywords: { editedInStudioAt: 9 }, lyricGenerationHistoryV1: other };
  const rows = recovery.patchExactRecentTextRow436([base], incoming, (s) => s.id);
  assert.equal(rows[0].lyrics.english, 'Japanese');
  assert.equal(rows[0].favoriteFirestoreId, 'note');
  assert.equal(rows[0].lyricGenerationHistoryV1.foreign.entries.length, 4);
  // 로컬 탐색은 기록을 바꾸지 않는다.
  const snapshot = JSON.stringify(archive);
  const current = { lang: 'ja', text: 'Japanese', title: 'ja' };
  let view = recovery.resolveRecentLyricLocalView(archive.foreign, current);
  for (let i = 0; i < 5; i += 1) { const step = recovery.stepRecentLyricLocalView(view, 'prev'); if (step) view = recovery.resolveRecentLyricLocalView(archive.foreign, current, step.cursor || undefined); }
  assert.equal(view.entry.id, 'a');
  assert.equal(JSON.stringify(archive), snapshot);
  const navBlock = between(app, "    if (target !== 'title') {", "    // Title selection still mutates the current result", app.indexOf('const handleNavigateRecentSongLocalVersion'));
  assert.match(navBlock, /setLocalLyricCursor\(key,step.cursor\)/);
  assert.doesNotMatch(navBlock, /persistLyricHistoryLocallyOrExactly|queueRecentSongTextWrite|setResult\(|setHistory\(|await |runTransaction|publishRecentSong/);
  const ko = recovery.appendRecentLyricVersion(recovery.appendRecentLyricVersion(null, 'ko', entry('k1', 1, 'ko', '첫'), entry('k2', 2, 'ko', '둘')), 'ko', entry('k2', 2, 'ko', '둘'), entry('k3', 3, 'ko', '셋'));
  assert.equal(recovery.captureDisplayedKoreanLyric(recovery.resolveRecentLyricLocalView(ko.ko, { lang: 'ko', text: '셋', title: 'ko' }, 'k2')).text, '둘');
  // 브라우저 저장 실패 시에만 정확한 행 트랜잭션으로 즉시 저장, 평소에는 150초 묶음.
  let exact = 0;
  assert.deepEqual(gate.stageRecentLyricOrCommitExact(() => true, async () => { exact += 1; }), { mode: 'local' });
  assert.equal(exact, 0);
  assert.equal(gate.stageRecentLyricOrCommitExact(() => false, async () => { exact += 1; }).mode, 'server');
});

test('범위 고정: Stage414 pagehide 조기 저장·APP508 편집 초안 투영은 이번 이식에 포함하지 않는다', () => {
  assert.doesNotMatch(app, /addEventListener\('pagehide', flushOnPendingPageExit\)/);
  const opener = between(app, '  const openRecentSongEditor = (', '  const closeRecentSongEditor = ');
  assert.doesNotMatch(opener, /getRecentLinkedTitleView/);
});
