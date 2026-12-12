// 좋아요 재전송 정책(#1884)과 팔로우 지연 신호 overlay(#1887)의 통합 시나리오 회귀 테스트.
// 실제 소스(exploreLikeService / exploreLikeReplayPolicy431 / soridrawPersistentCache /
// exploreFollowSyncService / exploreSocialService)를 그대로 transpile 해 하나의 가짜 브라우저
// (공유 localStorage·가짜 시계/타이머·Web Lock·오프라인 토글)와 like-d1only-171 계약을 흉내 낸
// 가짜 서버 위에서 실행한다. 공유 TEST/운영 데이터, 실제 Firebase/Worker 호출 없음.
// 주의(정정): 가짜 서버는 like-d1only-171 "단건" 계약(duplicate=W0, revision-conflict)을 모델링한다.
// 실제 클라이언트가 호출하는 /v1/me/likes/batch 는 069 큐 접수(legacy-queued)라 operationId 중복·순서 방어가
// 없다(scripts/verify-like-queue-replay-semantics.mjs, PR #1891). 따라서 이 테스트의 서버 효과 단언
// (duplicate W0 등)은 171 모델 기준이며, 검증 대상은 클라이언트 동작(타이머·오프라인·재무장·Web Lock·마지막 클릭)이다.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const UID = 'viewer';
const T0 = 1_900_000_000_000;
const settle = async () => { for (let i = 0; i < 25; i += 1) await new Promise((r) => setImmediate(r)); };

const makeMemoryStorage = () => {
  const rows = new Map();
  return {
    rows,
    get length() { return rows.size; },
    key: (i) => [...rows.keys()][i] ?? null,
    getItem: (k) => (rows.has(k) ? rows.get(k) : null),
    setItem: (k, v) => { rows.set(k, String(v)); },
    removeItem: (k) => { rows.delete(k); },
  };
};

// ---- like-d1only-171 계약을 흉내 낸 서버 (preview-worker.js 24395~24445 동일 분기) ----
const makeServer = (world) => {
  const state = new Map();
  const server = {
    state, calls: [], writes: 0, failNext: 0, loseResponseNext: 0, hold: null,
    get(uid, trackId) { return state.get(`${uid}|${trackId}`) || { liked: false, revision: 0, op: '', count: 5 }; },
    async handle(body) {
      if (server.failNext > 0) { server.failNext -= 1; throw new TypeError('network error'); }
      const results = [];
      for (const m of body.mutations) {
        const key = `${body.uid}|${m.trackId}`;
        const st = { ...server.get(body.uid, m.trackId) };
        let status;
        if (st.liked === m.liked) status = st.op === m.operationId ? 'duplicate' : 'already-desired';
        else if (st.revision !== m.expectedRevision) status = 'revision-conflict';
        else {
          st.liked = m.liked; st.revision += 1; st.op = m.operationId; st.count += m.liked ? 1 : -1;
          server.writes += 2; status = 'applied';
        }
        state.set(key, st);
        results.push({ trackId: m.trackId, liked: st.liked, likeCount: st.count, revision: st.revision,
          generation: st.revision, operationId: st.op, status });
      }
      server.calls.push({ at: world.now, uid: body.uid, mutations: body.mutations.map((m) => ({ ...m })), results });
      if (server.loseResponseNext > 0) { server.loseResponseNext -= 1; throw new TypeError('response lost'); }
      return { data: { results, publicSignalAcceptedAt: world.now } };
    },
  };
  return server;
};

const makeWorld = () => {
  const world = { now: T0, tabs: [], online: true, storage: makeMemoryStorage(), locks: new Map() };
  world.server = makeServer(world);
  const rtdbHandlers = [];
  world.rtdb = rtdbHandlers;
  world.advance = async (ms) => {
    const target = world.now + ms;
    for (;;) {
      let next = null;
      for (const tab of world.tabs) for (const t of tab.timers.values()) if (t.at <= target && (!next || t.at < next.t.at)) next = { tab, t };
      if (!next) break;
      world.now = Math.max(world.now, next.t.at);
      next.tab.timers.delete(next.t.id);
      next.t.fn();
      await settle();
    }
    world.now = target;
    await settle();
  };
  world.setOnline = async (online) => {
    world.online = online;
    if (online) { for (const tab of world.tabs) tab.fire('online'); await settle(); }
  };
  return world;
};

// ---- 실제 소스 로더 (상대 import는 실제 파일, 그 외는 스텁) ----
const makeLoader = (stubs, globals, realAllow) => {
  const cache = new Map();
  const load = (path) => {
    const abs = resolve(path);
    if (cache.has(abs)) return cache.get(abs).exports;
    const code = ts.transpileModule(readFileSync(abs, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText;
    const module = { exports: {} };
    cache.set(abs, module);
    runInNewContext(code, {
      module, exports: module.exports, console, Map, Set, Promise, Number, String, Boolean, Object,
      Array, JSON, Math, URLSearchParams, Error, TypeError, Symbol, RegExp, Date: globals.Date, ...globals,
      require: (name) => {
        if (name in stubs) return stubs[name];
        if (name.startsWith('.')) {
          const target = resolve(dirname(abs), name) + '.ts';
          if (realAllow.some((suffix) => target.replace(/\\/g, '/').endsWith(suffix)) && existsSync(target)) return load(target);
        }
        throw new Error(`unexpected import: ${name}`);
      },
    });
    return module.exports;
  };
  return load;
};

const makeTab = (world, { uid = UID, signIn = true, pendingFollow = [] } = {}) => {
  const tab = { timers: new Map(), listeners: new Map(), nextTimer: 1, follow: null, like: null };
  let markDead; const deathPromise = new Promise((r) => { markDead = r; });
  tab.fire = (type, detail) => { for (const fn of tab.listeners.get(type) || []) fn({ type, detail }); };
  const FakeDate = class extends Date { static now() { return world.now; } };
  const authState = { currentUser: null, cb: null };
  const user = { uid, getIdToken: async () => 'id-token' };
  const window = {
    location: { hostname: 'soridraw.com' },
    localStorage: world.storage,
    crypto: { randomUUID: () => globalThis.crypto.randomUUID() },
    setTimeout: (fn, ms) => { const id = tab.nextTimer++; tab.timers.set(id, { id, at: world.now + Math.max(0, ms), fn }); return id; },
    clearTimeout: (id) => { tab.timers.delete(id); },
    addEventListener: (type, fn) => { const l = tab.listeners.get(type) || []; l.push(fn); tab.listeners.set(type, l); },
    removeEventListener: () => {},
    dispatchEvent: (event) => { window.__events.push(event); return true; },
    __events: [],
  };
  const navigator = {
    get onLine() { return world.online; },
    locks: {
      request: (name, fn) => {
        const prev = world.locks.get(name) || Promise.resolve();
        // 실제 브라우저와 같이 탭이 죽으면 그 탭이 잡은 락은 해제된다.
        const run = prev.then(() => Promise.race([fn(), deathPromise]), () => Promise.race([fn(), deathPromise]));
        world.locks.set(name, run.catch(() => {}));
        return run;
      },
    },
  };
  const fetch = async (url, init = {}) => {
    if (tab.dead) return new Promise(() => {});
    if (!world.online) throw new TypeError('offline');
    const path = String(url).replace('https://api.test', '');
    if (path === '/v1/me/likes/batch') {
      if (world.server.hold) { await world.server.hold; if (tab.dead) return new Promise(() => {}); }
      const payload = await world.server.handle({ uid, ...JSON.parse(init.body) });
      return { ok: true, status: 200, json: async () => payload };
    }
    throw new Error(`unexpected fetch in integration test: ${path}`);
  };
  const handlers = new Map();
  const globals = { window, navigator, fetch, crypto: window.crypto, Date: FakeDate, CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } } };
  const stubs = {
    './exploreCreatorProfileCache': { rememberExploreViewerGenres() {} },
    '../config/exploreEnvironment': { EXPLORE_API_BASE: 'https://api.test', COMMON_PUBLIC_LIKE_WINDOW_ACTIVE_448: true },
    'firebase/auth': { onAuthStateChanged: (_auth, cb) => { authState.cb = cb; return () => {}; } },
    'firebase/database': {
      onValue: (path, ok) => { handlers.set(path, ok); return () => {}; },
      ref: (_db, path) => path,
      set: async () => {},
      runTransaction: async (_ref, update) => ({ snapshot: { val: () => update(null) } }),
    },
    '../firebase': { auth: authState, realtimeDb: {}, getFirebaseAppCheckToken: async () => 'app-check' },
    './exploreLikedTracksService': { patchExploreLikedTrackMembership() {}, reconcileExploreLikedTrackCollectionSnapshot127() {}, seedExploreLikedTrackCandidates129() {} },
    '../lib/cloudflareDiagnostics': { recordCloudflareResponse() {}, recordCloudflareLocalCacheHit() {} },
    './exploreLikeIntent416': {
      readExploreLikeIntent416: () => undefined, readExploreLikeIntentDetail416: () => undefined,
      listExploreLikeIntents416: () => ({}), discardExploreLikeIntentSession416() {}, clearExploreLikeIntent416() {},
      subscribeExploreLikeIntent416: () => () => {}, publishExploreLikeIntent416: async () => null,
      settleExploreLikeIntent416: async () => {},
    },
    './explorePublicLikeSyncService': {
      publishExplorePublicLikeInvalidation192: async () => {}, hasSettledExplorePublicLikeSignal396: () => false,
      readSettledExplorePublicLikeCount396: () => undefined,
    },
    // follow 쪽 외부 의존: 네트워크 계층만 스텁, 캐시는 실제 모듈(공유 localStorage)
    './exploreFollowOrdering354': {}, './exploreFollowingPopupConsistency682': {},
    './exploreFollowBatchService380': { readPendingExploreFollowIntents380: () => pendingFollow },
    './exploreFollowChoice685': { shouldIgnoreExploreFollowSignal685: () => false },
  };
  const real = ['/src/lib/soridrawPersistentCache.ts', '/src/services/exploreEnvironmentParityPolicy.ts',
    '/src/services/exploreLikeReplayPolicy431.ts', '/src/services/exploreSocialService.ts',
    '/src/services/exploreFollowSyncService.ts'];
  let load;
  const persistentCache = () => load('src/lib/soridrawPersistentCache.ts');
  stubs['./exploreSocialSnapshotService'] = {
    // 실제 clearExplorePersonalSocialSnapshot 과 같은 키만 지운다(SOCIAL_SNAPSHOT_CACHE_KEY).
    clearExplorePersonalSocialSnapshot: (owner) => persistentCache().removeSoridrawPersistentCache('explore-social-snapshot-075', owner),
    getExplorePersonalSocialSnapshot: async () => ({ followingUids: [], followingComplete: true }),
    patchExplorePersonalSocialFollow() {},
  };
  load = makeLoader(stubs, globals, real);
  // 원본과 동일한 순서: 서비스 로드 -> onAuthStateChanged 구독 -> 로그인
  tab.like = load('src/services/exploreLikeService.ts');
  tab.follow = load('src/services/exploreFollowSyncService.ts');
  tab.social = load('src/services/exploreSocialService.ts');
  tab.cache = persistentCache();
  tab.user = user; tab.auth = authState; tab.window = window; tab.rtdb = handlers;
  tab.signIn = async () => { authState.currentUser = user; authState.cb(user); await settle(); };
  tab.die = () => { tab.dead = true; markDead(); tab.timers.clear(); world.tabs = world.tabs.filter((t) => t !== tab); };
  world.tabs.push(tab);
  return tab;
};

const outboxKey = (world) => [...world.storage.rows.keys()].find((k) => decodeURIComponent(k).includes('explore-like-outbox-120'));
const readOutbox = (world) => { const k = outboxKey(world); return k ? JSON.parse(world.storage.rows.get(k)).data : {}; };
const likeKeys = (world) => [...world.storage.rows.keys()].filter((k) => /explore-like|explore-liked/.test(decodeURIComponent(k))).sort();
const likeSnapshot = (world) => Object.fromEntries(likeKeys(world).map((k) => [k, world.storage.rows.get(k)]));

// ===== 1. 정상 30초 묶음: W1(2행) 1회, 추가 요청 없음 =====
test('정상 경로: 클릭 30초 뒤 한 번만 전송되고 쓰기는 곡당 W1(2행)', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  await world.advance(29_000);
  assert.equal(world.server.calls.length, 0, '30초 전에는 전송하지 않는다');
  await world.advance(2_000);
  assert.equal(world.server.calls.length, 1);
  assert.equal(world.server.writes, 2);
  assert.deepEqual(readOutbox(world), {});
  await world.advance(60 * 60_000);
  assert.equal(world.server.calls.length, 1, '폴링·재시도 없음');
});

// ===== 2. 오프라인: 소진 없이 건너뛰고 online 에서 한 번에 저장 =====
test('오프라인 중에는 전송·소진 없이 건너뛰고, 재연결(online) 시 같은 클릭이 저장된다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await world.setOnline(false);
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  await world.advance(10 * 60_000);
  assert.equal(world.server.calls.length, 0);
  const row = readOutbox(world).trackA;
  assert.equal(row.retryCount, 0);
  assert.equal(row.canonicalInFlight416, undefined, '오프라인에서는 전송 마커를 쓰지 않는다');
  await world.setOnline(true);
  await world.advance(1_000);
  assert.equal(world.server.calls.length, 1);
  assert.equal(world.server.state.get(`${UID}|trackA`).liked, true);
  assert.deepEqual(readOutbox(world), {});
});

// ===== 3. 연결이 죽어 있는데 onLine=true: 재전송 1회 소진 후 online 재무장 1회 =====
test('실패 → 30초 뒤 1회 재전송 → 소진 후 보류 → online 재무장 1회로 저장, 이후 추가 전송 없음', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  world.server.failNext = 2;
  await world.advance(31_000);
  assert.equal(world.server.calls.length, 0);
  assert.equal(readOutbox(world).trackA.retryCount, 1);
  await world.advance(31_000); // 단 1회 재전송(실패)
  assert.equal(readOutbox(world).trackA.retryCount, 3, '재전송 소진(>=2)');
  await world.advance(30 * 60_000);
  assert.equal(world.server.calls.length, 0, '소진 후 폴링 없음');
  await world.setOnline(true); // 실제 online 전이
  await world.advance(1_000);
  assert.equal(world.server.calls.length, 1);
  assert.equal(world.server.state.get(`${UID}|trackA`).liked, true);
  assert.deepEqual(readOutbox(world), {});
  await world.setOnline(true);
  await world.advance(60_000);
  assert.equal(world.server.calls.length, 1, '두 번째 online 은 아무것도 보내지 않는다');
});

// ===== 4. 응답 유실(서버는 적용): 재전송은 duplicate W0 =====
test('응답 유실 후 재전송은 duplicate(W0)로 끝나고 서버 쓰기는 1회(2행)뿐', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  world.server.loseResponseNext = 1;
  await world.advance(31_000);
  assert.equal(world.server.writes, 2);
  await world.advance(31_000);
  assert.equal(world.server.calls.length, 2);
  assert.equal(world.server.calls[1].results[0].status, 'duplicate');
  assert.equal(world.server.writes, 2, '재전송은 추가 쓰기 없음');
  assert.deepEqual(readOutbox(world), {});
});

// ===== 5. 마지막 클릭 보호 =====
test('실패 후 사용자가 다시 누르면 새 operation만 전송되고 마지막 클릭이 서버 최종 상태', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  world.server.failNext = 1;
  await world.advance(31_000); // 실패, 재전송 대기
  await tab.like.setExploreTrackLike(tab.user, 'trackA', false, 6); // 마지막 클릭 = 취소
  await world.advance(31_000);
  const sent = world.server.calls.flatMap((c) => c.mutations);
  assert.ok(sent.length >= 1);
  assert.equal(sent[sent.length - 1].liked, false);
  assert.ok(sent.every((m) => m.liked === false), '오래된 like 재전송이 새 클릭을 덮지 않는다');
  assert.equal(world.server.get(UID, 'trackA').liked, false);
  assert.deepEqual(readOutbox(world), {});
});

test('전송 중 새 클릭이 와도(in-flight) 마지막 클릭이 최종 상태로 저장된다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  let release; world.server.hold = new Promise((r) => { release = r; });
  await world.advance(31_000); // 요청이 서버 도착 전 보류 중
  await tab.like.setExploreTrackLike(tab.user, 'trackA', false, 6);
  world.server.hold = null; release(); await settle();
  await world.advance(31_000);
  assert.equal(world.server.get(UID, 'trackA').liked, false);
  assert.deepEqual(readOutbox(world), {});
  assert.equal(world.server.calls.length, 2, 'like 1회 + 마지막 취소 1회');
});

// ===== 6. 교차탭 =====
test('두 탭이 같은 outbox 를 동시에 보아도 한 번만 전송된다 (Web Lock 직렬화)', async () => {
  const world = makeWorld(); const a = makeTab(world); await a.signIn();
  await a.like.setExploreTrackLike(a.user, 'trackA', true, 5);
  const b = makeTab(world); await b.signIn(); // 새 탭이 로그인 시 같은 행을 보고 타이머를 건다
  await world.advance(31_000);
  assert.equal(world.server.calls.length, 1, '중복 전송 없음');
  assert.equal(world.server.writes, 2);
  assert.deepEqual(readOutbox(world), {});
});

test('전송 중 탭이 종료된 고아 행은 새 탭이 로그인 시 1회 복구한다', async () => {
  const world = makeWorld(); const a = makeTab(world); await a.signIn();
  await a.like.setExploreTrackLike(a.user, 'trackA', true, 5);
  let never; world.server.hold = new Promise((r) => { never = r; });
  await world.advance(31_000); // a 가 마커를 쓰고 응답을 못 받은 채 종료
  assert.equal(readOutbox(world).trackA.canonicalInFlight416, true);
  a.die(); world.server.hold = null; never();
  const b = makeTab(world); await b.signIn(); // 앱 재시작: 로그인 시 기존 타이머만 재무장
  await world.advance(31_000);
  assert.equal(world.server.state.get(`${UID}|trackA`).liked, true);
  assert.deepEqual(readOutbox(world), {});
  assert.equal(world.server.writes, 2);
});

// ===== 7. 팔로우 지연 신호 overlay(#1887)와의 상호작용 =====
const followSignal = (over = {}) => ({
  version: T0 + 5_000, at: T0 + 5_000, originDeviceId: 'phone', targetUid: 'artist', following: true,
  actorFollowingCount: 3, targetFollowerCount: 9, ...over,
});

test('팔로우 놓친 신호 resync/overlay 는 좋아요 outbox·하트·잠금 키를 한 바이트도 바꾸지 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  tab.follow.subscribeExploreFollowSync377(UID, () => {});
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  const before = likeSnapshot(world);
  assert.ok(Object.keys(before).length >= 2, 'outbox + liked-state 존재');
  // 팔로우 캐시 하나를 미리 만들어 두어 실제로 비워지는지 확인
  tab.cache.writeSoridrawPersistentCache({ cacheKey: 'explore-follow-state', sourceType: 'explore_follow_state', schemaVersion: 1, dataVersion: 1, uid: UID, data: { complete: true, states: { artist: false } } });
  world.now = T0 + 5 * 60_000 + 10_000; // 신호 도착이 늦었다(2분 초과, 10분 이내) => RESYNC_RECENT
  const handler = tab.rtdb.get(`userSync/${UID}/exploreFollow`);
  assert.ok(handler, '팔로우 신호 구독');
  handler({ val: () => followSignal() });
  await settle();
  assert.equal(tab.social.resyncExploreFollowCachesAfterMissedSignal(UID, 'other'), true);
  assert.equal(world.storage.rows.has(encodeURIComponent('soridraw_cache_envelope_v1') + ':' + encodeURIComponent('production') + ':' + encodeURIComponent(UID) + ':' + encodeURIComponent('explore-follow-state')), false, '팔로우 캐시는 비워짐');
  assert.deepEqual(likeSnapshot(world), before, '좋아요 키는 불변');
  await world.advance(31_000);
  assert.equal(world.server.state.get(`${UID}|trackA`).liked, true, '좋아요 저장은 영향 없이 진행');
});

test('좋아요 재전송·online 재무장은 팔로우 캐시/overlay 를 건드리지 않고 중복 반영하지 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  tab.cache.writeSoridrawPersistentCache({ cacheKey: 'explore-follow-state', sourceType: 'explore_follow_state', schemaVersion: 1, dataVersion: 1, uid: UID, data: { complete: true, states: { artist: true } } });
  tab.cache.writeSoridrawPersistentCache({ cacheKey: 'explore-social-snapshot-075', sourceType: 'explore_social_snapshot', schemaVersion: 1, dataVersion: 1, uid: UID, data: { followingUids: ['artist'] } });
  const followBefore = Object.fromEntries([...world.storage.rows].filter(([k]) => /follow|social/.test(decodeURIComponent(k))));
  assert.equal(Object.keys(followBefore).length, 2);
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  world.server.failNext = 2;
  await world.advance(100_000);
  await world.setOnline(true);
  await world.advance(5_000);
  assert.equal(world.server.state.get(`${UID}|trackA`).liked, true);
  const followAfter = Object.fromEntries([...world.storage.rows].filter(([k]) => /follow|social/.test(decodeURIComponent(k))));
  assert.deepEqual(followAfter, followBefore, '팔로우 저장소 불변');
  assert.equal(world.server.writes, 2, '좋아요 서버 쓰기는 곡당 1회(W1=2행)');
});

test('대기 중인 로컬 팔로우 클릭이 있으면 resync 는 아무것도 지우지 않고 좋아요도 영향 없다 (마지막 클릭 보호)', async () => {
  const world = makeWorld(); const tab = makeTab(world, { pendingFollow: [{ targetUid: 'artist' }] }); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  const before = new Map(world.storage.rows);
  assert.equal(tab.social.resyncExploreFollowCachesAfterMissedSignal(UID, 'artist', { following: true, at: T0, version: T0 }), false);
  assert.deepEqual(new Map(world.storage.rows), before);
});
