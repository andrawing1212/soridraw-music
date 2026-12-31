// #1604 — 최근곡 텍스트 편집의 PC↔모바일 동기화(격리 두 클라이언트, 실기기 검증 아님).
// src/App.tsx 의 실제 대기열·150초 정산·수신 코드와 userDomainSyncService 의 실제 신호 투영을 잘라
// vm 에서 실행한다. Firestore·RTDB·localStorage·타이머는 메모리 가짜이며 네트워크와 실제 데이터는 없다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

// APP_SRC/SYNC_SRC 로 수정 전 소스를 지정해 결함 재현을 비교할 수 있다.
const app = readFileSync(process.env.APP_SRC || 'src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
const sync = readFileSync(process.env.SYNC_SRC || 'src/services/userDomainSyncService.ts', 'utf8').replace(/\r\n/g, '\n');
const toJs = (code) => ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
const moduleUrl = (path, replacements = []) => {
  let js = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  for (const [from, to] of replacements) js = js.replace(from, to);
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
};
const recoveryUrl = moduleUrl('src/lib/recentUnconfirmedRecovery436.ts');
const recovery = await import(recoveryUrl);
const pendingRows = await import(moduleUrl('src/lib/recentPendingTextRows.ts',
  [["'./recentUnconfirmedRecovery436'", `'${recoveryUrl}'`]]));
const guard453 = await import(moduleUrl('src/lib/recentSongCanonicalPreviewGuard453.ts'));
const gate = await import(moduleUrl('src/lib/recentSongsSyncGate.ts'));

const between = (source, start, end) => {
  const a = source.indexOf(start);
  assert.ok(a >= 0, 'missing anchor: ' + start);
  const b = source.indexOf(end, a + start.length);
  assert.ok(b > a, 'missing end anchor: ' + end);
  return source.slice(a, b);
};

const UID = 'owner-a';
const sid = (n) => 'sd_' + String(n).padStart(32, '0');
const song = (n, extra = {}) => ({
  soridrawSongId: sid(n), id: 'local-' + n, title: 'Song ' + n, koreanTitle: 'Song ' + n, prompt: 'p' + n,
  lyrics: { korean: '가사 ' + n, english: 'lyrics ' + n }, createdAt: 1_000 + n,
  appliedKeywords: { generationBatchId: 'batch-' + n }, ...extra,
});
const edit = (row, patch) => ({
  ...row, ...patch,
  appliedKeywords: { ...row.appliedKeywords, editedInStudioAt: (row.appliedKeywords.editedInStudioAt || 10_000) + 1 },
});
const clone = (value) => structuredClone(value);
const tick = async () => { for (let i = 0; i < 8; i += 1) await new Promise((r) => setImmediate(r)); };

const createServer = (songs) => {
  const server = { doc: { songs: clone(songs), syncVersion: 1 }, writes: 0, profileWrites: 0, reads: 0, fail: false, clients: [] };
  server.song = (n) => server.doc.songs.find((row) => row.soridrawSongId === sid(n));
  return server;
};

const createClient = (server, name, { online = true, storage = new Map(), history } = {}) => {
  const client = { name, online, storage, timers: new Map(), listeners: new Map(), recoveryReads: 0, effects: [] };
  let timerId = 0;
  const historyRef = { current: clone(history || server.doc.songs) };
  const cacheKey = 'cache:' + UID;
  const context = vm.createContext({
    console: { warn() {}, error() {}, log() {} },
    structuredClone,
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => { storage.set(key, String(value)); },
      removeItem: (key) => { storage.delete(key); },
    },
    window: {
      setTimeout: (fn, delay) => { client.timers.set(++timerId, { fn, delay }); return timerId; },
      clearTimeout: (id) => { client.timers.delete(id); },
      addEventListener: (type, fn) => { client.listeners.set(type, fn); },
      removeEventListener() {},
      dispatchEvent() {},
    },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    auth: { currentUser: { uid: UID } },
    user: { uid: UID },
    db: {},
    doc: (_db, collection, id) => ({ collection, id }),
    useRef: (current) => ({ current }),
    useCallback: (fn) => fn,
    useEffect: (fn) => { client.effects.push(fn); },
    isSoridrawSongId: (value) => /^sd_[a-f0-9]{32}$/.test(String(value)),
    sanitizeForFirestore: (value) => value,
    markCacheDiagnostic() {},
    showToast() {},
    updateDoc: async () => { server.profileWrites += 1; },
    setDoc: async (_ref, data) => { server.doc = { ...server.doc, ...clone(data) }; server.writes += 1; },
    runTransaction: async (_db, fn) => {
      if (server.fail) throw new Error('unavailable');
      let staged = null;
      const result = await fn({
        get: async () => ({ exists: () => true, data: () => clone(server.doc) }),
        set: (_ref, data) => { staged = clone(data); },
      });
      if (staged) { server.doc = { ...server.doc, ...staged }; server.writes += 1; }
      return result;
    },
    readUserProfileCache: () => null,
    writeUserProfileCache() {},
    RECENT_SONGS_LOCAL_SYNC_VERSION_STORAGE_BASE: 'local-version',
    RECENT_SONGS_SYNC_VERSION_EVENT: 'recent-sync',
    ...gate,
    ...recovery,
    ...guard453,
    ...pendingRows,
    MAX_SYNC_ITEM_JSON_CHARS: 24000,
    MAX_DOCUMENT_IDS: 10,
    rememberRecentSongsPendingSignalVersion: (_uid, version) => { storage.set('pending-signal', String(version)); },
    readRecentSongsPendingSignalVersion: () => Number(storage.get('pending-signal') || 0),
    readRecentSongsAcknowledgedSignalVersion: () => Number(storage.get('ack-signal') || 0),
    acknowledgeRecentSongsSignalVersion: (_uid, version) => { storage.set('ack-signal', String(version)); },
    hasRecentSongsCacheRecoveryFence: () => false,
    getDeviceId: () => name,
    toSyncTimestamp: (value) => Number(value || 0),
    isSameRecentSongSyncItem: (a, b) => Boolean(a && b && a.soridrawSongId === b.soridrawSongId),
    normalizeFavoriteTitleFields: (value) => value,
    historyRef,
    historyIndexRef: { current: 0 },
    resultRef: { current: historyRef.current[0] },
    recentSongsReadyToCacheRef: { current: true },
    preserveHistoryIndexOnNextSnapshotRef: { current: null },
    latestGenerationBatchId: null,
    setHistory() {},
    setResult() {},
    buildRecentMirrorTargets: (rows) => rows.map((row) => ({ targetSongId: row.soridrawSongId })),
    saveRecentSongsCache: (_uid, payload) => { storage.set(cacheKey, JSON.stringify(payload)); return true; },
    loadRecentSongsCache: () => (storage.has(cacheKey) ? JSON.parse(storage.get(cacheKey)) : null),
    runRecentSongsServerSyncIfNeeded: () => { client.recoveryReads += 1; },
    publishRecentSongEditPreviewDelta: async (_uid, item) => {
      context.publish({ domain: 'recent', operation: 'edit-preview', syncItem: { ...item, __recentSongEditPreview: true } }, Date.now());
    },
    runV1MutationBoundary: async (boundary, write) => {
      const result = await write;
      if (result != null) context.publish(boundary, result);
      return result;
    },
  });
  const run = (code) => vm.runInContext(toJs(code), context);
  run(between(app, 'const getLiveSoridrawSongId = ', 'const ensureLiveSoridrawSongId'));
  run(between(app, 'const RECENT_SONG_TEXT_BATCH_MS', 'const SORIDRAW_904_MUSIC_NOTE_LAZY_BUNDLE_ENTRY_RUNTIME'));
  run(between(sync, 'const projectRecentSongForSync', 'const publishSignal'));
  context.publish = (boundary, result) => {
    context.__boundary = boundary;
    context.__result = result;
    const signal = run('buildSignal(__boundary, __result)');
    for (const other of server.clients) if (other !== client && other.online) other.receive(signal);
  };
  const writer = run('(() => {\n'
    + between(app, '  const recentSongTextWriteTimerRef = useRef', '  // Only the demonstrated browser-cache failure')
    + '\nreturn { queue: queueRecentSongTextWrite, pending: recentSongTextWritePendingRef };\n})()');
  context.recentSongTextWritePendingRef = writer.pending;
  const handle = run('(() => {\n'
    + between(app, '    const applyRecentSongSignalItem =', '    window.addEventListener(RECENT_SONGS_SYNC_VERSION_EVENT')
    + '\nreturn handleRecentSongsVersionSignal;\n})()');

  client.errors = [];
  client.receive = (signal) => {
    try { handle({ detail: { uid: UID, ...signal } }); } catch (error) { client.errors.push(String(error)); }
  };
  client.row = (n) => historyRef.current.find((row) => row.soridrawSongId === sid(n));
  client.view = (n) => { context.historyIndexRef.current = historyRef.current.findIndex((row) => row.soridrawSongId === sid(n)); };
  client.editSong = (n, patch, { operation = 'edit', viewing = n } = {}) => {
    const next = edit(client.row(n), patch);
    historyRef.current = historyRef.current.map((row) => (row.soridrawSongId === sid(n) ? next : row));
    client.view(viewing);
    const changedIndex = historyRef.current.indexOf(next);
    writer.queue(UID, historyRef.current, operation, [{ targetSongId: sid(n) }], viewing === n ? undefined : changedIndex);
  };
  client.fireTimers = async () => {
    const due = [...client.timers.values()];
    client.timers.clear();
    for (const timer of due) timer.fn();
    await tick();
    return due.map((timer) => timer.delay);
  };
  client.mount = () => { for (const effect of client.effects) effect(); };
  server.clients.push(client);
  return client;
};

const three = () => [song(1), song(2), song(3)];

test('150초 안에 두 곡을 편집해도 정본과 상대 기기에 모두 남는다 (PC→모바일, 모바일→PC)', async () => {
  for (const [from, to] of [['pc', 'mobile'], ['mobile', 'pc']]) {
    const server = createServer(three());
    const sender = createClient(server, from);
    const receiver = createClient(server, to);
    sender.editSong(1, { title: '새 제목', koreanTitle: '새 제목' });
    sender.editSong(2, { prompt: '새 프롬프트', lyrics: { korean: '새 가사', english: 'new' } });
    assert.equal(receiver.row(1).title, '새 제목', '정산 전 미리보기');
    assert.equal(receiver.row(2).prompt, '새 프롬프트');
    assert.equal(server.writes, 0, '150초 전 정본 쓰기 0');
    await sender.fireTimers();
    assert.equal(server.song(1).title, '새 제목', '먼저 편집한 곡도 정본에 저장');
    assert.equal(server.song(2).lyrics.korean, '새 가사');
    assert.equal(server.song(3).title, 'Song 3');
    assert.deepEqual([server.writes, server.profileWrites], [1, 1], 'W2 유지');
    assert.equal(receiver.row(1).title, '새 제목');
    assert.deepEqual(receiver.errors, []);
    assert.equal(receiver.recoveryReads, 0, '수신 기기 R0');
  }
});

test('미리보기를 놓친 기기도 정산 신호 하나로 여러 곡을 받는다', async () => {
  const server = createServer(three());
  const pc = createClient(server, 'pc');
  const mobile = createClient(server, 'mobile', { online: false });
  pc.editSong(1, { title: 'A2' });
  pc.editSong(2, { title: 'B2' });
  mobile.online = true;
  await pc.fireTimers();
  assert.deepEqual([mobile.row(1).title, mobile.row(2).title], ['A2', 'B2']);
  assert.deepEqual(mobile.errors, []);
  assert.equal(mobile.recoveryReads, 0);
});

test('신호 한도를 넘는 여러 곡 정산은 수신 기기가 정본을 1회 확인한다', async () => {
  const long = '가'.repeat(9000);
  const server = createServer(three());
  const pc = createClient(server, 'pc');
  const mobile = createClient(server, 'mobile', { online: false });
  pc.editSong(1, { lyrics: { korean: long, english: long } });
  pc.editSong(2, { lyrics: { korean: long, english: '' } });
  mobile.online = true;
  await pc.fireTimers();
  assert.deepEqual(mobile.errors, []);
  assert.equal(mobile.recoveryReads, 1);
});

test('정산 전 새로고침 후에도 편집한 모든 곡이 저장된다', async () => {
  const server = createServer(three());
  const first = createClient(server, 'pc');
  first.editSong(1, { title: 'A2' });
  first.editSong(2, { title: 'B2' });
  server.clients.length = 0;
  const reloaded = createClient(server, 'pc', { storage: first.storage });
  reloaded.mount();
  await reloaded.fireTimers();
  assert.deepEqual([server.song(1).title, server.song(2).title], ['A2', 'B2']);
});

test('다른 곡을 보는 동안 끝난 가사 작업은 바뀐 곡을 저장·전송한다', async () => {
  const server = createServer(three());
  const pc = createClient(server, 'pc');
  const mobile = createClient(server, 'mobile');
  pc.editSong(2, { lyrics: { korean: '추가 생성', english: 'added' } }, { operation: 'add-lyrics-language', viewing: 1 });
  assert.equal(mobile.row(2).lyrics.korean, '추가 생성');
  await pc.fireTimers();
  assert.equal(server.song(2).lyrics.korean, '추가 생성');
});

test('대기 중인 모든 곡의 로컬 편집은 상대의 미리보기에 덮이지 않는다', () => {
  const server = createServer(three());
  const pc = createClient(server, 'pc');
  const mobile = createClient(server, 'mobile', { online: false });
  pc.editSong(1, { title: 'PC A' });
  pc.editSong(2, { title: 'PC B' });
  mobile.editSong(1, { title: 'stale A' });
  assert.equal(pc.row(1).title, 'PC A');
});

test('정산 실패는 30초 간격 2회까지만 재시도하고 online 복귀 때 복구한다', async () => {
  const server = createServer(three());
  const pc = createClient(server, 'pc');
  pc.mount();
  pc.editSong(1, { title: 'A2' });
  server.fail = true;
  await pc.fireTimers();
  assert.deepEqual(await pc.fireTimers(), [30_000]);
  assert.deepEqual(await pc.fireTimers(), [30_000]);
  assert.equal(pc.timers.size, 0, '무제한 재시도 없음');
  assert.ok([...pc.storage.keys()].some((key) => key.startsWith('soridraw_recent_text_pending')), '미저장 표시는 보존');
  server.fail = false;
  pc.listeners.get('online')();
  await tick();
  assert.equal(server.song(1).title, 'A2');
  assert.equal(server.writes, 1);
});

test('한 곡의 가사 이력 병합 예외는 그 곡만 보류하고 다른 곡은 저장한다', async () => {
  const history = (id, text) => ({ ko: { entries: [{ id, at: 1, lang: 'ko', text, title: 't' }], selectedId: id } });
  const server = createServer([song(1, { lyricGenerationHistoryV1: history('same', 'canonical') }), song(2), song(3)]);
  const pc = createClient(server, 'pc');
  pc.mount();
  pc.editSong(1, { title: 'A2', lyricGenerationHistoryV1: history('same', 'conflict') });
  pc.editSong(2, { title: 'B2' });
  await pc.fireTimers();
  assert.deepEqual([server.song(1).title, server.song(2).title], ['Song 1', 'B2']);
  const marker = () => JSON.parse([...pc.storage].find(([key]) => key.startsWith('soridraw_recent_text_pending'))[1]);
  assert.deepEqual(marker().songIds, [sid(1)], '실패한 초안만 대기 유지');
  assert.equal(pc.timers.size, 0);
  assert.equal(marker().held, true, '보류만 남으면 서버 읽기·다른 곡 저장을 막지 않는다');
  // 보류 곡이 남아 있어도 이후 편집은 계속 정산된다. 그 곡만 있어도 marker 는 지워지지 않는다.
  pc.editSong(3, { title: 'C2' });
  await pc.fireTimers();
  assert.equal(server.song(3).title, 'C2');
  pc.listeners.get('online')();
  await tick();
  assert.deepEqual(marker().songIds, [sid(1)]);
});

test('병합 예외 곡은 새 곡 저장 병합도 중단시키지 않는다', () => {
  const history = (text) => ({ ko: { entries: [{ id: 'same', at: 1, lang: 'ko', text, title: 't' }], selectedId: 'same' } });
  const { rows, failed } = pendingRows.applyPendingRecentTextRows(
    [song(9), song(1, { lyricGenerationHistoryV1: history('canonical') }), song(2)],
    [edit(song(1), { lyricGenerationHistoryV1: history('conflict') }), edit(song(2), { title: 'B2' })],
    (row) => row.soridrawSongId);
  assert.deepEqual(rows.map((row) => row.title), ['Song 9', 'Song 1', 'B2']);
  assert.equal(failed[0].row.soridrawSongId, sid(1));
  assert.match(app, /heldDrafts\.get/);
});

test('하트를 정산 경계로 써도 대기 곡의 mirror 대상이 유지된다', () => {
  const merged = pendingRows.mergePendingMirrorTargets(
    [{ targetSongId: sid(2), at: 2 }], [{ targetSongId: sid(1), at: 1 }, { targetSongId: sid(2), at: 1 }]);
  assert.deepEqual(merged.map((t) => [t.targetSongId, t.at]), [[sid(2), 2], [sid(1), 1]]);
  const heart = between(app, '  const handleToggleCurrentStudioFavorite = async', "console.warn('Studio favorite toggle failed.'");
  assert.equal((heart.match(/mirrorTargets: mergePendingMirrorTargets\(/g) || []).length, 4);
  assert.doesNotMatch(heart, /mirrorTargets: buildRecentMirrorTargets\(\[nextCommittedSong\]/);
});

test('새 곡 저장 병합에 대기 편집을 덧씌우고 더 새로운 정본 텍스트는 보존한다', () => {
  const stable = (row) => row.soridrawSongId;
  const merged = [song(9), song(1), edit(edit(song(2), { title: '정본 최신' }), {})];
  const { rows } = pendingRows.applyPendingRecentTextRows(merged,
    [edit(song(1), { title: '대기 A' }), edit(song(2), { title: '낡은 B' })], stable);
  assert.deepEqual(rows.map((row) => row.title), ['Song 9', '대기 A', '정본 최신']);
  assert.match(app, /applyPendingRecentTextRows\(updatedSongs, pendingText\.syncItems/);
});
