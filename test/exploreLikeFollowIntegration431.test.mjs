// 좋아요 '축소 안전 재전송'(APP424 후보, #1884 후속)과 팔로우 지연 신호 overlay(#1887)의 통합 시나리오 회귀 테스트.
// 자동 재시도는 fetch 호출 전 실패(POST 0 확정)만, fetch 이후의 모든 실패는 모호(ambiguous)로 보류한다.
// 실제 소스(exploreLikeService / exploreLikeReplayPolicy431 / soridrawPersistentCache /
// exploreFollowSyncService / exploreSocialService)를 그대로 transpile 해 하나의 가짜 브라우저
// (공유 localStorage·가짜 시계/타이머·Web Lock·오프라인 토글)와 like-d1only-171 계약을 흉내 낸
// 가짜 서버 위에서 실행한다. 공유 TEST/운영 데이터, 실제 Firebase/Worker 호출 없음.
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
    state, calls: [], writes: 0, failNext: 0, loseResponseNext: 0, hold: null, httpErrorNext: 0, badJsonNext: 0,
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
  const world = { now: T0, tabs: [], online: true, storage: makeMemoryStorage(), locks: new Map(), posts: [] };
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

const makeTab = (world, { uid = UID, signIn = true, pendingFollow = [], settledPublic = false } = {}) => {
  const tab = { timers: new Map(), listeners: new Map(), nextTimer: 1, follow: null, like: null, authFail: 0, hangAuth: null, hints: {} };
  let markDead; const deathPromise = new Promise((r) => { markDead = r; });
  tab.fire = (type, detail) => { for (const fn of tab.listeners.get(type) || []) fn({ type, detail }); };
  const FakeDate = class extends Date { static now() { return world.now; } };
  const authState = { currentUser: null, cb: null };
  const user = {
    uid,
    getIdToken: async () => {
      if (tab.hangAuth) await tab.hangAuth; // 인증 preflight 중 문서 종료 등
      if (tab.dead) return new Promise(() => {});
      if (tab.authFail > 0) { tab.authFail -= 1; throw new Error('auth/network-request-failed'); }
      return 'id-token';
    },
  };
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
      // fetch 호출 = 요청이 클라이언트를 떠났을 수 있음. 서버 도착 여부와 무관하게 기록한다.
      world.posts.push({ at: world.now, uid, keepalive: init.keepalive === true, mutations: JSON.parse(init.body).mutations.map((m) => ({ ...m })) });
      if (world.server.hold) { await world.server.hold; if (tab.dead) return new Promise(() => {}); }
      if (world.server.httpErrorNext > 0) {
        world.server.httpErrorNext -= 1;
        return { ok: false, status: 503, json: async () => ({ message: 'service unavailable' }) };
      }
      const payload = await world.server.handle({ uid, ...JSON.parse(init.body) });
      if (world.server.badJsonNext > 0) {
        world.server.badJsonNext -= 1;
        return { ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token < in JSON'); } };
      }
      return { ok: true, status: 200, json: async () => payload };
    }
    if (path.startsWith('/v1/me/social-snapshot')) { // 기존 canonical 읽기(app189 정산 증명) 응답
      world.snapshotReads = (world.snapshotReads || 0) + 1;
      if (world.snapshotHold) await world.snapshotHold;
      const liked = world.snapshot?.liked || [];
      return { ok: true, status: 200, json: async () => ({ ok: true, data: {
        viewerProfile: {}, likedTrackIds: liked, likesComplete: true, exactLikeCount: liked.length,
        likesSnapshotSource: 'd1', freshCanonicalSettlement: world.snapshot?.fresh === true } }) };
    }
    throw new Error(`unexpected fetch in integration test: ${path}`);
  };
  const handlers = new Map();
  const document = {
    visibilityState: 'visible',
    addEventListener: (type, fn) => { const l = tab.listeners.get(type) || []; l.push(fn); tab.listeners.set(type, l); },
  };
  tab.hide = async () => { document.visibilityState = 'hidden'; tab.fire('visibilitychange'); await settle(); };
  tab.pagehide = async () => { tab.fire('pagehide'); await settle(); };
  const globals = { window, document, navigator, fetch, crypto: window.crypto, Date: FakeDate, CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } } };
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
      // tab.hints[trackId] = { liked, operationId, at, version, status, optimisticLikeCount }: 이 기기가 받은 비공개 416 힌트
      readExploreLikeIntent416: (_uid, id) => tab.hints[id]?.liked,
      readExploreLikeIntentDetail416: (_uid, id) => (tab.hints[id] ? { trackId: id, ...tab.hints[id] } : null),
      listExploreLikeIntents416: () => Object.fromEntries(Object.entries(tab.hints).map(([id, h]) => [id, h.liked])),
      discardExploreLikeIntentSession416() {}, clearExploreLikeIntent416() {},
      subscribeExploreLikeIntent416: () => () => {}, publishExploreLikeIntent416: async (_uid, intent) => { (tab.publishedLikeIntents ??= []).push({ ...intent }); return null; },
      settleExploreLikeIntent416: async () => {},
    },
    './explorePublicLikeSyncService': {
      publishExplorePublicLikeInvalidation192: async () => {}, hasSettledExplorePublicLikeSignal396: () => settledPublic,
      readSettledExplorePublicLikeCount396: () => undefined,
    },
    // follow 쪽 외부 의존: 네트워크 계층만 스텁, 캐시는 실제 모듈(공유 localStorage)
    './exploreFollowOrdering354': {}, './exploreFollowingPopupConsistency682': {},
    './exploreFollowBatchService380': { readPendingExploreFollowIntents380: () => pendingFollow },
    './exploreFollowChoice685': { shouldIgnoreExploreFollowSignal685: () => false, readExploreFollowLocalChoices685: () => [], readFollowRepairProofs466:()=>null, mergeFollowRepairProofs466:(a,b)=>[...a,...b] },
  };
  const real = ['/src/lib/soridrawPersistentCache.ts', '/src/services/exploreEnvironmentParityPolicy.ts',
    '/src/services/exploreLikeReplayPolicy431.ts', '/src/services/exploreLikeExitFirstSend413.ts', '/src/services/exploreSocialService.ts',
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
  tab.signalPath = `userSync/${uid}/exploreLike`;
  // RTDB 는 항상 첫 스냅샷(유지된 마지막 변경 또는 null)을 준다.
  tab.deliverSignal = async (raw) => { handlers.get(tab.signalPath)?.({ val: () => raw }); await settle(); };
  tab.signIn = async ({ firstSnapshot = true } = {}) => {
    authState.currentUser = user; authState.cb(user); await settle();
    if (firstSnapshot) await tab.deliverSignal(null);
  };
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

// ===== 3. 인증 preflight 실패(fetch 호출 전 = POST 0 확정): 기존 30초·1회 재전송, 소진 후 online 재무장 1회 =====
test('인증 preflight 실패(POST 0)는 30초 뒤 1회 재전송 → 소진 후 보류 → online 재무장 1회로 저장', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  tab.authFail = 2;
  await world.advance(31_000);
  assert.equal(world.posts.length, 0, 'fetch 호출 전 실패: POST 0');
  let row = readOutbox(world).trackA;
  assert.equal(row.retryCount, 1);
  assert.equal(row.sendPhase431, 'prefetch', 'POST 0 이 확정된 상태로 남는다');
  await world.advance(31_000); // 단 1회 재전송(다시 preflight 실패)
  assert.equal(world.posts.length, 0);
  row = readOutbox(world).trackA;
  assert.equal(row.retryCount, 3, '재전송 소진(>=2)');
  await world.advance(30 * 60_000);
  assert.equal(world.posts.length, 0, '소진 후 폴링 없음');
  await world.setOnline(true); // 실제 online 전이
  await world.advance(1_000);
  assert.equal(world.posts.length, 1);
  assert.equal(world.server.state.get(`${UID}|trackA`).liked, true);
  assert.deepEqual(readOutbox(world), {});
  await world.setOnline(true);
  await world.advance(60_000);
  assert.equal(world.posts.length, 1, '두 번째 online 은 아무것도 보내지 않는다');
});

test('인증 preflight 실패 1회 뒤 30초 재전송이 같은 operationId 로 성공한다(첫 POST 는 0회)', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  const operationId = readOutbox(world).trackA.operationId;
  tab.authFail = 1;
  await world.advance(31_000);
  assert.equal(world.posts.length, 0);
  await world.advance(31_000);
  assert.equal(world.posts.length, 1);
  assert.equal(world.posts[0].mutations[0].operationId, operationId, '같은 operationId');
  assert.equal(world.server.writes, 2);
  assert.deepEqual(readOutbox(world), {});
});

// ===== 4. fetch 호출 이후의 모든 실패는 모호 → 보류(자동 재전송·재무장·ACK·삭제 없음) =====
const assertParkedAmbiguous = async (world, tab, label, { posts = 1 } = {}) => {
  const before = JSON.stringify(readOutbox(world).trackA);
  await world.advance(31_000);
  assert.equal(world.posts.length, posts, label + ': 첫 시도 1회만(재전송 없음)');
  const row = readOutbox(world).trackA;
  assert.ok(row, label + ': 행 보존(삭제·ACK 없음)');
  assert.equal(row.sendPhase431, 'ambiguous', label + ': 모호 상태');
  const operationId = row.operationId;
  await world.advance(2 * 60 * 60_000);
  await world.setOnline(true); await world.advance(5_000); // 재연결도 재무장하지 않는다
  const reborn = makeTab(world); await reborn.signIn(); // 앱 재시작도 마찬가지
  await world.advance(60 * 60_000);
  assert.equal(world.posts.length, posts, label + ': 시간·online·재시작 후에도 추가 POST 없음');
  assert.equal(readOutbox(world).trackA.operationId, operationId, label + ': 같은 operation 으로 보존');
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), true, label + ': 미확정 상태에서도 사용자의 하트 유지');
  return before;
};

test('transport 오류(요청이 나갔을 수 있음)는 모호로 보류하고 자동 재전송하지 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  world.server.failNext = 1;
  await assertParkedAmbiguous(world, tab, 'transport');
  assert.equal(world.server.calls.length, 0);
});

test('응답 유실(서버는 적용)은 모호로 보류하고 재전송하지 않는다 → 서버 쓰기는 1회(2행)뿐', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  world.server.loseResponseNext = 1;
  await assertParkedAmbiguous(world, tab, '응답 유실');
  assert.equal(world.server.writes, 2);
  assert.equal(world.server.calls.length, 1);
});

test('HTTP 오류 응답은 모호로 보류하고 재전송하지 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  world.server.httpErrorNext = 1;
  await assertParkedAmbiguous(world, tab, 'HTTP 503');
});

test('잘못된 JSON 응답(서버는 접수)도 모호로 보류하고 재전송하지 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  world.server.badJsonNext = 1;
  await assertParkedAmbiguous(world, tab, '잘못된 JSON');
  assert.equal(world.server.writes, 2);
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

test('fetch 직후 탭이 종료된 고아 행은 모호로 보류되어 새 탭/재연결/시간이 지나도 재전송하지 않는다', async () => {
  const world = makeWorld(); const a = makeTab(world); await a.signIn();
  await a.like.setExploreTrackLike(a.user, 'trackA', true, 5);
  let never; world.server.hold = new Promise((r) => { never = r; });
  await world.advance(31_000); // a 는 fetch 를 호출해 모호 마커를 쓰고 응답을 못 받은 채 종료
  assert.equal(world.posts.length, 1);
  assert.equal(readOutbox(world).trackA.canonicalInFlight416, true);
  assert.equal(readOutbox(world).trackA.sendPhase431, 'ambiguous');
  a.die(); world.server.hold = null; never();
  const b = makeTab(world); await b.signIn(); // 앱 재시작: 로그인 시 기존 타이머만 재무장
  await world.advance(31_000);
  await world.setOnline(true); await world.advance(2 * 60 * 60_000);
  assert.equal(world.posts.length, 1, '자동 재전송 없음');
  assert.equal(world.server.calls.length, 0);
  assert.ok(readOutbox(world).trackA, '행 보존');
  assert.equal(b.like.readExploreTrackLikeMembership127(UID, 'trackA'), true);
});

test('인증 preflight 중 탭이 종료된 고아 행(fetch 호출 전 = POST 0)은 새 탭이 로그인 시 1회 복구한다', async () => {
  const world = makeWorld(); const a = makeTab(world); await a.signIn();
  await a.like.setExploreTrackLike(a.user, 'trackA', true, 5);
  let release; a.hangAuth = new Promise((r) => { release = r; });
  await world.advance(31_000); // 마커만 쓰고 preflight 중 종료 — fetch 는 호출되지 않음
  assert.equal(readOutbox(world).trackA.sendPhase431, 'prefetch');
  a.die(); release();
  assert.equal(world.posts.length, 0);
  const b = makeTab(world); await b.signIn();
  await world.advance(31_000);
  assert.equal(world.posts.length, 1);
  assert.equal(world.server.state.get(`${UID}|trackA`).liked, true);
  assert.deepEqual(readOutbox(world), {});
  assert.equal(world.server.writes, 2);
});

// ===== 7. 팔로우 지연 신호 overlay(#1887)와의 상호작용 =====
test('좋아요 재전송·online 재무장은 팔로우 캐시/overlay 를 건드리지 않고 중복 반영하지 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  tab.cache.writeSoridrawPersistentCache({ cacheKey: 'explore-follow-state', sourceType: 'explore_follow_state', schemaVersion: 1, dataVersion: 1, uid: UID, data: { complete: true, states: { artist: true } } });
  tab.cache.writeSoridrawPersistentCache({ cacheKey: 'explore-social-snapshot-075', sourceType: 'explore_social_snapshot', schemaVersion: 1, dataVersion: 1, uid: UID, data: { followingUids: ['artist'] } });
  const followBefore = Object.fromEntries([...world.storage.rows].filter(([k]) => /follow|social/.test(decodeURIComponent(k))));
  assert.equal(Object.keys(followBefore).length, 2);
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  tab.authFail = 2; // fetch 전 실패(POST 0)만 재전송·재무장 대상
  await world.advance(100_000);
  await world.setOnline(true);
  await world.advance(5_000);
  assert.equal(world.server.state.get(`${UID}|trackA`).liked, true);
  const followAfter = Object.fromEntries([...world.storage.rows].filter(([k]) => /follow|social/.test(decodeURIComponent(k))));
  assert.deepEqual(followAfter, followBefore, '팔로우 저장소 불변');
  assert.equal(world.server.writes, 2, '좋아요 서버 쓰기는 곡당 1회(W1=2행)');
});

// ===== 8. 보류(모호) 항목이 확정 관측을 가리지 않는다 (APP424 필수 추가 계약) =====
// 활성 batch 경로는 operationId dedupe 가 없고 마지막 수신 의도가 이긴다. 모호 행을 자동 재전송하지 않는 대신,
// 보류된 미확정 행이 같은 곡의 이후 '확정' 관측(계정 신호)을 영구히 가리지 않아야 한다. 행은 삭제·ACK 하지 않고 유지한다.
let signalChain = new WeakMap();
const confirmedSignal = (world, tab, results, over = {}) => {
  const previous = signalChain.get(tab) || 0;
  const version = over.version ?? Math.max(world.now + 5_000, previous + 1);
  signalChain.set(tab, version);
  return { version, previousVersion: previous, results: results.map((r) => ({ ownerUid: 'owner', ...r })), ...over, ...(over.version ? {} : {}) };
};
const parkAmbiguousLike = async (world, tab, { reachedServer = true } = {}) => {
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  if (reachedServer) world.server.loseResponseNext = 1; else world.server.failNext = 1;
  await world.advance(31_000);
  const row = readOutbox(world).trackA;
  assert.equal(row.sendPhase431, 'ambiguous');
  return row;
};
const phoneUnlikesTrackA = (world) => {
  const st = { ...world.server.get(UID, 'trackA') };
  world.server.state.set(`${UID}|trackA`, { ...st, liked: false, revision: st.revision + 1, op: 'phone-op', count: Math.max(0, st.count - 1) });
};
const displayCount = (tab, likeCount) => tab.like.overlayExploreLikeDisplayCounts(UID, [{ id: 'trackA', likeCount }])[0].likeCount;

test('보류된 A like 뒤 허용된 canonical unlike 신호: 하트·숫자·내 좋아요가 확정 상태를 따르고 행/전송은 그대로', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const parked = await parkAmbiguousLike(world, tab); // 서버에는 like 적용, 응답 유실 → 모호 보류
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), true, '미확정 동안은 사용자의 하트');
  assert.equal(displayCount(tab, 5), 6, '미확정 동안은 낙관 숫자');
  assert.deepEqual(Array.from(tab.like.getExploreKnownLikeCandidateIds127(UID)), ['trackA']);
  phoneUnlikesTrackA(world); // 다른 기기가 서버에서 취소(수신 시각이 더 늦음)
  await tab.deliverSignal(confirmedSignal(world, tab, [{ trackId: 'trackA', liked: false, likeCount: 4 }]));
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), false, '하트: 확정 상태');
  assert.equal(displayCount(tab, 6), 4, '숫자: 확정 신호의 count (발명 count 아님)');
  assert.deepEqual(Array.from(tab.like.getExploreKnownLikeCandidateIds127(UID)), [], '내 좋아요 목록에서 빠짐');
  assert.deepEqual(Array.from(tab.like.reconcileExploreLikedTrackCollectionState(UID, ['trackA'])), []);
  const row = readOutbox(world).trackA;
  assert.equal(row.operationId, parked.operationId, '행은 같은 operation 으로 유지(삭제·ACK 아님)');
  assert.equal(row.confirmedObservation431.liked, false);
  assert.equal(row.sendPhase431, 'ambiguous');
  await world.advance(2 * 60 * 60_000);
  assert.equal(world.posts.length, 1, '관측이 있어도 자동 재전송 없음');
  assert.equal(world.server.get(UID, 'trackA').liked, false, '서버 최종 상태는 다른 기기의 취소');
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), false);
  assert.equal(displayCount(tab, 4), 4, '잠금 만료 뒤에도 공유 count 그대로(비워 둔 값 없음)');
});

test('새로고침(새 탭) 후에도 확정 관측이 유지되고 보류 행은 그대로 남는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const parked = await parkAmbiguousLike(world, tab);
  phoneUnlikesTrackA(world);
  const signal = confirmedSignal(world, tab, [{ trackId: 'trackA', liked: false, likeCount: 4 }]);
  await tab.deliverSignal(signal);
  tab.die();
  const reloaded = makeTab(world); await reloaded.signIn({ firstSnapshot: false });
  await reloaded.deliverSignal(signal); // 유지된 마지막 변경이 다시 전달되어도 이미 본 버전이므로 무시
  assert.equal(reloaded.like.readExploreTrackLikeMembership127(UID, 'trackA'), false);
  assert.equal(displayCount(reloaded, 6), 4);
  assert.deepEqual(Array.from(reloaded.like.getExploreKnownLikeCandidateIds127(UID)), []);
  assert.equal(readOutbox(world).trackA.operationId, parked.operationId);
  await world.advance(60 * 60_000);
  assert.equal(world.posts.length, 1);
});

test('canonical 근거 없음: 무관한 곡·오래된 신호·같은 곡의 이전 상태 신호는 보류 행을 가리지도 지우지도 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const parked = await parkAmbiguousLike(world, tab);
  await tab.deliverSignal(confirmedSignal(world, tab, [{ trackId: 'trackA', liked: false, likeCount: 4 }],
    { version: parked.ambiguousAt431 - 1_000 })); // 첫 fetch 보다 이전에 발행된 신호 = 근거 아님
  await tab.deliverSignal(confirmedSignal(world, tab, [{ trackId: 'trackB', liked: true, likeCount: 3 }])); // 무관한 곡
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackB'), true, '무관한 곡은 정상 반영');
  const row = readOutbox(world).trackA;
  assert.equal(row.confirmedObservation431, undefined, '근거 없으면 관측을 기록하지 않는다');
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), true, '기존 pending/unknown UX 유지');
  assert.equal(displayCount(tab, 5), 6);
  assert.equal(row.operationId, parked.operationId);
  await world.advance(2 * 60 * 60_000);
  assert.equal(world.posts.length, 1);
  assert.ok(readOutbox(world).trackA, '신호 부재만으로 삭제·ACK 하지 않는다');
});

test('같은 상태의 확정 신호도 행을 삭제·ACK 하지 않는다(부울 동등만으로 정리하지 않음), 숫자는 확정 값', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const parked = await parkAmbiguousLike(world, tab);
  await tab.deliverSignal(confirmedSignal(world, tab, [{ trackId: 'trackA', liked: true, likeCount: 9 }]));
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), true);
  assert.equal(displayCount(tab, 5), 9, '확정 count');
  assert.equal(readOutbox(world).trackA.operationId, parked.operationId, '행 유지');
  assert.equal(world.posts.length, 1);
});

test('보류 + 독립 신규 클릭 혼합: 새 곡 B 만 보내고 보류된 A 는 그대로, A 를 다시 누르면 새 operation 만 전송', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const parked = await parkAmbiguousLike(world, tab);
  const parkedJson = JSON.stringify(readOutbox(world).trackA);
  await tab.like.setExploreTrackLike(tab.user, 'trackB', true, 1); // 독립 신규 클릭
  await world.advance(31_000);
  assert.equal(world.posts.length, 2);
  assert.deepEqual(world.posts[1].mutations.map((m) => m.trackId), ['trackB'], 'B 만 전송, 보류된 A 는 포함하지 않는다');
  assert.equal(world.server.state.get(`${UID}|trackB`).liked, true);
  assert.equal(JSON.stringify(readOutbox(world).trackA), parkedJson, 'A 보류 행은 바이트 단위로 불변');
  assert.equal(readOutbox(world).trackB, undefined, 'B 는 정상 ACK 로 정리');
  // 사용자가 A 를 다시 누르면 새 operation 이 전송되고, 옛 operation 은 다시 보내지지 않는다
  await tab.like.setExploreTrackLike(tab.user, 'trackA', false, 6);
  await world.advance(31_000);
  const sentA = world.posts.flatMap((p) => p.mutations).filter((m) => m.trackId === 'trackA');
  assert.equal(sentA.length, 2);
  assert.notEqual(sentA[1].operationId, parked.operationId);
  assert.equal(sentA[1].liked, false);
  assert.equal(sentA.filter((m) => m.operationId === parked.operationId).length, 1, '옛 operationId 는 1회만');
});

test('관측 후 새 클릭 B: 확정 관측을 기준으로 새 operation 을 보내고 마지막 클릭이 최종', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const parked = await parkAmbiguousLike(world, tab, { reachedServer: false }); // 요청은 서버에 도달하지 못했지만 클라이언트는 모름
  await tab.deliverSignal(confirmedSignal(world, tab, [{ trackId: 'trackA', liked: false, likeCount: 4 }]));
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), false);
  const click = await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 4);
  assert.equal(click.likeCount, 5, '확정 숫자 4 에서 +1');
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), true);
  await world.advance(31_000);
  const sent = world.posts[world.posts.length - 1].mutations[0];
  assert.notEqual(sent.operationId, parked.operationId);
  assert.equal(sent.baseLiked, false, '기준은 확정 관측(unlike)');
  assert.equal(sent.liked, true);
  assert.equal(world.server.get(UID, 'trackA').liked, true);
  assert.deepEqual(readOutbox(world), {});
});

test('이 문서가 전송 중인 행에는 신호가 관측을 기록하지 않는다(기존 ACK 경로가 정리)', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  let release; world.server.hold = new Promise((r) => { release = r; });
  await world.advance(31_000);
  await tab.deliverSignal(confirmedSignal(world, tab, [{ trackId: 'trackA', liked: false, likeCount: 4 }]));
  assert.equal(readOutbox(world).trackA.confirmedObservation431, undefined);
  world.server.hold = null; release(); await world.advance(1_000);
  assert.deepEqual(readOutbox(world), {}, '정상 ACK 는 그대로 행을 정리');
});

test('이전 버전이 남긴 전송 마커 행(phase 없음)은 모호로 간주해 재전송하지 않고 데이터는 보존', async () => {
  const world = makeWorld(); const a = makeTab(world); await a.signIn();
  await a.like.setExploreTrackLike(a.user, 'trackA', true, 5);
  const key = outboxKey(world); const env = JSON.parse(world.storage.rows.get(key));
  env.data.trackA = { ...env.data.trackA, canonicalInFlight416: true, retryCount: 0, attemptAt416: world.now };
  world.storage.rows.set(key, JSON.stringify(env)); // 구버전이 쓴 전송 마커(phase 없음)
  a.die();
  const b = makeTab(world); await b.signIn();
  await world.advance(2 * 60 * 60_000);
  await world.setOnline(true); await world.advance(5_000);
  assert.equal(world.posts.length, 0, '구버전 마커는 POST 0 을 증명하지 못하므로 자동 전송 없음');
  const row = readOutbox(world).trackA;
  assert.equal(row.desiredLiked, true);
  assert.equal(row.operationId, env.data.trackA.operationId, '데이터 보존');
});

// ----- canonical 읽기(app189 정산 증명, 기존 경로) 관측 -----
// A 를 한 번 확정 ACK(미정산 guard 생성) → 이어서 unlike 를 눌렀으나 응답 유실로 모호 보류 →
// 이후 큐가 빈 canonical 정산 증명(기존 읽기)이 A 가 아직 liked 라고 확정 → 보류된 unlike 가 확정 상태를 가리면 안 됨.
const likeAckedThenParkedUnlike = async (world, tab) => {
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  await world.advance(31_000); // 정상 ACK (guard: snapshotPending[trackA]=true)
  assert.deepEqual(readOutbox(world), {});
  await tab.like.setExploreTrackLike(tab.user, 'trackA', false, 6);
  world.server.failNext = 1; // unlike 요청은 응답을 받지 못함 → 모호 보류(실제 도달 여부는 클라이언트가 모름)
  await world.advance(31_000);
  const row = readOutbox(world).trackA;
  assert.equal(row.sendPhase431, 'ambiguous');
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), false, '미확정 동안은 사용자의 unlike');
  return row;
};

test('보류된 A unlike 뒤 queue-empty canonical 정산 증명이 A=liked 를 확정하면 하트가 확정 상태를 따르고 행은 유지', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const parked = await likeAckedThenParkedUnlike(world, tab);
  const postsBefore = world.posts.length;
  await world.advance(5_000);
  world.snapshot = { liked: ['trackA'], fresh: true };
  await tab.like.ensureExplorePersonalLikeBaseline127(tab.user, 'rev-1');
  assert.equal(world.snapshotReads, 1, '기존 canonical 읽기 1회(추가 읽기 없음)');
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), true, '확정 canonical 상태');
  assert.deepEqual(Array.from(tab.like.getExploreKnownLikeCandidateIds127(UID)), ['trackA']);
  const row = readOutbox(world).trackA;
  assert.equal(row.operationId, parked.operationId, '행 유지(삭제·ACK 아님)');
  assert.equal(row.confirmedObservation431.source, 'canonical');
  await world.advance(2 * 60 * 60_000);
  assert.equal(world.posts.length, postsBefore, '자동 재전송 없음');
});

test('canonical 정산 증명이 아닌 일반 R2 스냅샷(지연 가능)은 보류 행을 가리는 기존 UX 를 바꾸지 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const parked = await likeAckedThenParkedUnlike(world, tab);
  await world.advance(5_000);
  world.snapshot = { liked: ['trackA'], fresh: false };
  await tab.like.ensureExplorePersonalLikeBaseline127(tab.user, 'rev-1');
  assert.equal(readOutbox(world).trackA.confirmedObservation431, undefined, '신선한 정산 증명이 아니면 관측 아님');
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), false, '미확정 UX 유지');
  assert.equal(readOutbox(world).trackA.operationId, parked.operationId);
});

// ===== 9. 거부된 receipt 가 보류 행의 기존 관측을 바꾸지 않는다 (PR #1894 LEAD-2 반례) =====
const receiptSignal = (world, tab, result, version) => {
  const previous = signalChain.get(tab) || 0;
  const v = Math.max(version ?? world.now + 5_000, previous + 1);
  signalChain.set(tab, v);
  return { version: v, previousVersion: previous, results: [{ ownerUid: 'owner', ...result }] };
};
const dropDisplayLocks = (world) => {
  for (const k of [...world.storage.rows.keys()]) if (decodeURIComponent(k).includes('explore-like-display-lock-120')) world.storage.rows.delete(k);
};

test('이전 관측(liked=true,count 8)이 있을 때 더 새로운 publish version 이라도 stale receipt 는 관측·행·표시를 바꾸지 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const parked = await parkAmbiguousLike(world, tab);
  const clock1 = world.now + 1_000;
  await tab.deliverSignal(receiptSignal(world, tab, { trackId: 'trackA', liked: true, likeCount: 8,
    acceptedAtPublicClock420: clock1, basePublicLikeCount420: 5 }));
  const before = readOutbox(world).trackA;
  assert.equal(before.confirmedObservation431.liked, true);
  assert.equal(before.confirmedObservation431.likeCount, 8);
  dropDisplayLocks(world); // 표시 잠금이 정리된 뒤에도 보류 행의 관측이 receipt 순서를 지켜야 한다
  await world.advance(2_000);
  // 더 새로운 publish version, 그러나 receipt clock 은 이전 관측보다 오래됨(지연 도착한 stale receipt)
  await tab.deliverSignal(receiptSignal(world, tab, { trackId: 'trackA', liked: false, likeCount: 0,
    acceptedAtPublicClock420: clock1 - 500, basePublicLikeCount420: 5 }, world.now + 10_000));
  const after = readOutbox(world).trackA;
  assert.equal(JSON.stringify(after), JSON.stringify(before), '거부된 receipt 는 행을 한 바이트도 바꾸지 않는다');
  assert.equal(after.operationId, parked.operationId);
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), true, '하트 불변');
  assert.deepEqual(Array.from(tab.like.getExploreKnownLikeCandidateIds127(UID)), ['trackA'], '내 좋아요 불변');
  assert.equal(world.posts.length, 1, '전송 없음');
  await world.advance(2 * 60 * 60_000);
  assert.equal(world.posts.length, 1);
  // 새 클릭의 baseline 은 보존된 관측(liked=true, count 8)을 사용한다
  const click = await tab.like.setExploreTrackLike(tab.user, 'trackA', false, 3);
  assert.equal(click.likeCount, 7, '보존된 관측 count 8 에서 -1');
  await world.advance(31_000);
  const sent = world.posts[world.posts.length - 1].mutations[0];
  assert.equal(sent.baseLiked, true, 'baseline = 보존된 관측');
  assert.equal(sent.liked, false);
  assert.notEqual(sent.operationId, parked.operationId);
});

test('만료된 receipt·미증명 provisional count 는 관측으로 쓰지 않거나(거부) count 를 exact 로 복사하지 않는다', async () => {
  // 만료된 receipt(25분 초과) = 거부
  const w1 = makeWorld(); const t1 = makeTab(w1); await t1.signIn();
  const p1 = await parkAmbiguousLike(w1, t1);
  await t1.deliverSignal(receiptSignal(w1, t1, { trackId: 'trackA', liked: false, likeCount: 4,
    acceptedAtPublicClock420: w1.now - 26 * 60_000, basePublicLikeCount420: 5 }));
  assert.equal(readOutbox(w1).trackA.confirmedObservation431, undefined, '만료 receipt 는 관측 아님');
  assert.equal(t1.like.readExploreTrackLikeMembership127(UID, 'trackA'), true);
  assert.equal(readOutbox(w1).trackA.operationId, p1.operationId);
  // 이미 공개 정산된 count(alreadyPublished) = 하트는 인정하되 count 는 복사하지 않음
  const w2 = makeWorld(); const t2 = makeTab(w2, { settledPublic: true }); await t2.signIn();
  await parkAmbiguousLike(w2, t2);
  await t2.deliverSignal(receiptSignal(w2, t2, { trackId: 'trackA', liked: false, likeCount: 4,
    acceptedAtPublicClock420: w2.now + 1_000, basePublicLikeCount420: 5 }));
  const obs = readOutbox(w2).trackA.confirmedObservation431;
  assert.equal(obs.liked, false);
  assert.equal(obs.likeCount, undefined, '정산된 공개 count 를 비공개 exact count 로 복사하지 않는다');
});

test('같은 operation 의 416 pending hint 와 오래된 R2 캐시가 admitted 관측을 다시 가리지 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const parked = await parkAmbiguousLike(world, tab);
  tab.hints.trackA = { liked: true, operationId: parked.operationId, at: world.now, version: 1, status: 'pending', optimisticLikeCount: 6 };
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), true, '관측 전: 보류 행의 하트');
  await tab.deliverSignal(receiptSignal(world, tab, { trackId: 'trackA', liked: false, likeCount: 4,
    acceptedAtPublicClock420: world.now + 1_000, basePublicLikeCount420: 5 }));
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), false, '같은 operation 힌트가 관측을 가리지 않음');
  assert.deepEqual(Array.from(tab.like.getExploreKnownLikeCandidateIds127(UID)), [], '내 좋아요에서도 제외');
  assert.equal(displayCount(tab, 5), 4, '힌트의 낙관 count(6)가 아니라 확정 count');
  // 일반(지연 가능) R2 스냅샷이 더 새로운 admitted 상태를 덮어쓰지 않는다
  world.snapshot = { liked: ['trackA'], fresh: false };
  await tab.like.ensureExplorePersonalLikeBaseline127(tab.user, 'rev-9');
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), false, '일반 스냅샷이 admitted unlike 를 덮지 않음');
  assert.equal(readOutbox(world).trackA.operationId, parked.operationId);
});

test('이미 기록된 신호 관측보다 먼저 시작된 canonical 정산 증명은 관측을 바꾸지 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  await world.advance(31_000); // 정상 ACK(미정산 guard)
  await tab.like.setExploreTrackLike(tab.user, 'trackA', false, 6);
  world.server.failNext = 1; await world.advance(31_000); // 모호 보류
  await world.advance(5_000);
  const startedBefore = world.now;
  // 증명 요청이 시작된 뒤(응답 전) 더 새로운 신호가 관측으로 기록된다 → 증명 결과는 그보다 오래된 상태
  let release; world.snapshotHold = new Promise((r) => { release = r; });
  world.snapshot = { liked: ['trackA'], fresh: true };
  const proof = tab.like.ensureExplorePersonalLikeBaseline127(tab.user, 'rev-2');
  await settle();
  await world.advance(1_000);
  await tab.deliverSignal(receiptSignal(world, tab, { trackId: 'trackA', liked: false, likeCount: 2,
    acceptedAtPublicClock420: world.now + 500, basePublicLikeCount420: 3 }));
  const observed = readOutbox(world).trackA.confirmedObservation431;
  assert.equal(observed.source, 'signal');
  world.snapshotHold = null; release(); await proof.catch(() => {}); await settle();
  void startedBefore;
  const after = readOutbox(world).trackA.confirmedObservation431;
  assert.equal(after.source, 'signal', '더 일찍 시작된 증명은 더 새로운 신호 관측을 대체하지 않는다');
  assert.equal(after.liked, false);
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), false);
});

test('같은 boolean 의 확정 관측이어도 같은 operation 416 hint 의 낙관 count 가 확정 count 를 가리지 않고, 원격 repaint 도 hint 에 막히지 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const parked = await parkAmbiguousLike(world, tab);
  tab.hints.trackA = { liked: true, operationId: parked.operationId, at: world.now, version: 1, status: 'pending', optimisticLikeCount: 6 };
  const repaints = [];
  tab.like.subscribeExploreLikeUiSync139(UID, (detail) => repaints.push(detail));
  await tab.deliverSignal(receiptSignal(world, tab, { trackId: 'trackA', liked: true, likeCount: 9,
    acceptedAtPublicClock420: world.now + 1_000, basePublicLikeCount420: 5 }));
  assert.equal(displayCount(tab, 5), 9, '확정 count 9 (hint 낙관 6 아님)');
  assert.ok(repaints.some((d) => d.trackId === 'trackA' && d.liked === true && d.likeCount === 9), '확정 관측이 UI 로 전달됨');
  assert.equal(readOutbox(world).trackA.operationId, parked.operationId);
});

test('canonical 정산 증명으로 얻은 관측을 이후의 일반(지연 가능) R2 스냅샷이 덮어쓰지 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const parked = await likeAckedThenParkedUnlike(world, tab);
  await world.advance(5_000);
  world.snapshot = { liked: ['trackA'], fresh: true };
  await tab.like.ensureExplorePersonalLikeBaseline127(tab.user, 'rev-1');
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), true);
  // 이후 일반 스냅샷이 (지연되어) A 를 liked 가 아니라고 말해도 admitted 관측이 우선
  tab.like.invalidateExplorePersonalLikeBaseline127(UID);
  world.snapshot = { liked: [], fresh: false };
  await tab.like.ensureExplorePersonalLikeBaseline127(tab.user, 'rev-2');
  assert.equal(world.snapshotReads >= 2, true, '일반 스냅샷 경로가 실제로 실행됨');
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), true, 'admitted 관측 유지');
  assert.deepEqual(Array.from(tab.like.getExploreKnownLikeCandidateIds127(UID)), ['trackA']);
  assert.equal(readOutbox(world).trackA.operationId, parked.operationId);
});

// ===== 10. 시계 없는/잘못된 늦은 신호가 더 강한 기존 관측을 교체하지 못한다 (PR #1894 CLOCKLESS 반례) =====
// 활성 069 가 시계 없는 행을 내보내는지는 증거가 없으므로 도달 가능성을 단정하지 않고 방어로 처리한다.
const unchangedAfter = async (world, tab, result, label, { ignoreObservedAt = false } = {}) => {
  const before = readOutbox(world).trackA;
  const membership = tab.like.readExploreTrackLikeMembership127(UID, 'trackA');
  const candidates = Array.from(tab.like.getExploreKnownLikeCandidateIds127(UID));
  await world.advance(2_000);
  await tab.deliverSignal(receiptSignal(world, tab, result, world.now + 10_000)); // 더 새로운 publish version
  const strip = (row) => (ignoreObservedAt ? { ...row, confirmedObservation431: { ...row.confirmedObservation431, observedAt: 0 } } : row);
  assert.equal(JSON.stringify(strip(readOutbox(world).trackA)), JSON.stringify(strip(before)), label + ': 행 불변');
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), membership, label + ': 하트 불변');
  assert.deepEqual(Array.from(tab.like.getExploreKnownLikeCandidateIds127(UID)), candidates, label + ': 내 좋아요 불변');
  return before;
};

test('prior clocked 관측(true/8) + 더 새로운 version 의 시계 누락/malformed false/0 → 행·하트·count·baseline 불변, 전송 없음', async () => {
  for (const [label, clockFields] of [
    ['시계 필드 없음', {}],
    ['clock 문자열(malformed)', { acceptedAtPublicClock420: 'x', basePublicLikeCount420: 5 }],
    ['base 누락(malformed)', { acceptedAtPublicClock420: 12345 }],
    ['clock 음수', { acceptedAtPublicClock420: -5, basePublicLikeCount420: 5 }],
  ]) {
    const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
    const parked = await parkAmbiguousLike(world, tab);
    await tab.deliverSignal(receiptSignal(world, tab, { trackId: 'trackA', liked: true, likeCount: 8,
      acceptedAtPublicClock420: world.now + 1_000, basePublicLikeCount420: 5 }));
    assert.equal(readOutbox(world).trackA.confirmedObservation431.likeCount, 8);
    dropDisplayLocks(world);
    const before = await unchangedAfter(world, tab, { trackId: 'trackA', liked: false, likeCount: 0, ...clockFields }, label);
    assert.equal(before.confirmedObservation431.liked, true, label);
    assert.equal(world.posts.length, 1, label + ': 전송 없음');
    const click = await tab.like.setExploreTrackLike(tab.user, 'trackA', false, 3);
    assert.equal(click.likeCount, 7, label + ': baseline = 보존된 관측 count 8');
    await world.advance(31_000);
    const sent = world.posts[world.posts.length - 1].mutations[0];
    assert.equal(sent.baseLiked, true, label);
    assert.notEqual(sent.operationId, parked.operationId);
  }
});

test('prior canonical 증명 관측(liked=true) + 더 새로운 version 의 시계 없는 false → 행·하트·내 좋아요 불변', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await likeAckedThenParkedUnlike(world, tab);
  await world.advance(5_000);
  world.snapshot = { liked: ['trackA'], fresh: true };
  await tab.like.ensureExplorePersonalLikeBaseline127(tab.user, 'rev-1');
  const before = readOutbox(world).trackA;
  assert.equal(before.confirmedObservation431.source, 'canonical');
  // 서명 신호의 gap 으로 기존 canonical 정산 증명이 한 번 더 같은 확정 상태를 재확인할 수 있다(observedAt 만 갱신)
  await unchangedAfter(world, tab, { trackId: 'trackA', liked: false, likeCount: 0 }, 'canonical prior', { ignoreObservedAt: true });
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), true);
  assert.equal(world.posts.length, 2, '추가 전송 없음(ACK 1회 + unlike 시도 1회)');
});

test('첫 관측은 시계가 없어도 허용되고, 순서가 증명된 더 새로운 관측은 기존 관측을 교체한다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await parkAmbiguousLike(world, tab);
  await tab.deliverSignal(receiptSignal(world, tab, { trackId: 'trackA', liked: false, likeCount: 4 })); // 첫 관측, 시계 없음
  assert.equal(readOutbox(world).trackA.confirmedObservation431.liked, false);
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), false);
  // 시계가 증명하는 더 새로운 관측은 (시계 없던) 기존 관측을 교체한다
  await world.advance(2_000);
  await tab.deliverSignal(receiptSignal(world, tab, { trackId: 'trackA', liked: true, likeCount: 9,
    acceptedAtPublicClock420: world.now + 1_000, basePublicLikeCount420: 5 }, world.now + 10_000));
  assert.equal(readOutbox(world).trackA.confirmedObservation431.liked, true);
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), true);
  // 그 위에 더 새로운 시계의 관측이 또 교체 가능
  await world.advance(2_000);
  await tab.deliverSignal(receiptSignal(world, tab, { trackId: 'trackA', liked: false, likeCount: 3,
    acceptedAtPublicClock420: world.now + 2_000, basePublicLikeCount420: 5 }, world.now + 20_000));
  assert.equal(readOutbox(world).trackA.confirmedObservation431.liked, false);
  assert.equal(readOutbox(world).trackA.confirmedObservation431.likeCount, 3);
});

test('전송 중(in-flight)인 문서에서는 canonical 정산 증명이 보류 행의 관측을 기록하지 않는다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const parked = await likeAckedThenParkedUnlike(world, tab);
  await tab.like.setExploreTrackLike(tab.user, 'trackB', true, 1);
  let release; world.server.hold = new Promise((r) => { release = r; });
  await world.advance(31_000); // B 전송 중(보류 A 는 포함되지 않음)
  world.snapshot = { liked: ['trackA'], fresh: true };
  await tab.like.ensureExplorePersonalLikeBaseline127(tab.user, 'rev-1');
  assert.equal(readOutbox(world).trackA.confirmedObservation431, undefined, '전송 중 증명은 관측이 아님');
  assert.equal(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), false, '미확정 UX 유지');
  world.server.hold = null; release(); await world.advance(2_000);
  await world.advance(5_000);
  await tab.like.ensureExplorePersonalLikeBaseline127(tab.user, 'rev-2'); // 전송 종료 후 새 증명은 관측 가능
  assert.equal(readOutbox(world).trackA.confirmedObservation431?.source, 'canonical');
  assert.equal(readOutbox(world).trackA.operationId, parked.operationId);
});

// ===== 다중 탭/저장 실패: 클릭이 durable 하지 않은데 성공으로 반환되면 안 된다 =====
const isOutboxKey = (k) => decodeURIComponent(k).includes('explore-like-outbox-120');

test('outbox 쓰기가 조용히 실패(용량 초과 등)하면 클릭은 성공 반환·하트 반영 없이 거절된다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const realSet = world.storage.setItem;
  world.storage.setItem = (k, v) => { if (isOutboxKey(k)) throw new Error('QuotaExceededError'); realSet(k, v); };
  await assert.rejects(() => tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5), /좋아요 대기 데이터/);
  assert.notEqual(tab.like.readExploreTrackLikeMembership127(UID, 'trackA'), true, '저장 안 된 클릭을 하트로 확정 표시하지 않는다');
  assert.deepEqual(readOutbox(world), {});
  world.storage.setItem = realSet;
  await world.advance(31_000);
  assert.equal(world.server.calls.length, 0, '저장 안 된 클릭은 전송하지 않는다');
});

test('다른 탭의 오래된 읽기 기반 쓰기가 내 클릭 행을 덮어쓰면 클릭은 성공 반환되지 않는다(다른 탭 행은 보존)', async () => {
  const world = makeWorld(); const tabA = makeTab(world); const tabB = makeTab(world);
  await tabA.signIn(); await tabB.signIn();
  await tabB.like.setExploreTrackLike(tabB.user, 'trackY', true, 5);
  const staleRaw = world.storage.rows.get(outboxKey(world)); // B 가 읽고 쓴 시점의 봉투
  const realSet = world.storage.setItem;
  let clobbered = 0;
  world.storage.setItem = (k, v) => {
    realSet(k, v);
    if (isOutboxKey(k) && !clobbered) { clobbered += 1; realSet(k, staleRaw); } // A 쓰기 직후 B 의 stale 쓰기가 도착
  };
  await assert.rejects(() => tabA.like.setExploreTrackLike(tabA.user, 'trackX', true, 5), /좋아요 대기 데이터/);
  world.storage.setItem = realSet;
  assert.deepEqual(Object.keys(readOutbox(world)), ['trackY'], '다른 탭의 행은 그대로');
  assert.notEqual(tabA.like.readExploreTrackLikeMembership127(UID, 'trackX'), true);
});

test('정상 쓰기·더 새로운 클릭이 같은 곡을 이미 대체한 경우에는 클릭이 거절되지 않는다', async () => {
  const world = makeWorld(); const tabA = makeTab(world); const tabB = makeTab(world);
  await tabA.signIn(); await tabB.signIn();
  await tabA.like.setExploreTrackLike(tabA.user, 'trackA', true, 5);
  await world.advance(1);
  await tabB.like.setExploreTrackLike(tabB.user, 'trackA', false, 6);
  assert.equal(readOutbox(world).trackA.desiredLiked, false);
});

test('같은 곡 두 번째 클릭의 쓰기가 실패해도 이미 저장된 첫 클릭 행은 보류되지 않고 30초 뒤 전송된다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  const r1 = readOutbox(world).trackA;
  await world.advance(1);
  const realSet = world.storage.setItem;
  world.storage.setItem = (k, v) => { if (isOutboxKey(k)) throw new Error('QuotaExceededError'); realSet(k, v); };
  await assert.rejects(() => tab.like.setExploreTrackLike(tab.user, 'trackA', false, 5), /좋아요 대기 데이터/);
  world.storage.setItem = realSet;
  assert.equal(readOutbox(world).trackA.operationId, r1.operationId, '첫 클릭 행 유지');
  await world.advance(31_000);
  assert.equal(world.server.calls.length, 1, '첫 클릭 행은 이 문서에서 계속 전송 대상');
  assert.equal(world.server.state.get(`${UID}|trackA`).liked, true);
  assert.deepEqual(readOutbox(world), {});
});

test('이전 행이 없는 곡의 쓰기 실패 뒤 저장소가 복구되면 다음 클릭은 거절되지 않고 30초 뒤 전송된다(보류 해제)', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  const realSet = world.storage.setItem;
  world.storage.setItem = (k, v) => { if (isOutboxKey(k)) throw new Error('QuotaExceededError'); realSet(k, v); };
  await assert.rejects(() => tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5), /좋아요 대기 데이터/);
  world.storage.setItem = realSet;
  await world.advance(1);
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  await world.advance(31_000);
  assert.equal(world.server.calls.length, 1);
  assert.equal(world.server.state.get(`${UID}|trackA`).liked, true);
});

test('다른 탭 stale 쓰기가 같은 곡의 이전 행(R1)으로 되돌려도 R1 은 보류되지 않고 전송된다', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5);
  const staleRaw = world.storage.rows.get(outboxKey(world)); // R1 만 있는 봉투
  await world.advance(1);
  const realSet = world.storage.setItem; let once = 0;
  world.storage.setItem = (k, v) => { realSet(k, v); if (isOutboxKey(k) && !once) { once += 1; realSet(k, staleRaw); } };
  await assert.rejects(() => tab.like.setExploreTrackLike(tab.user, 'trackA', false, 5), /좋아요 대기 데이터/);
  world.storage.setItem = realSet;
  await world.advance(31_000);
  assert.equal(world.server.calls.length, 1);
  assert.equal(world.server.state.get(`${UID}|trackA`).liked, true, '첫 클릭(좋아요)이 전송된다');
});

test('교차 탭의 더 새로운 반대 클릭이 저장 직후 나타나면 이전 클릭은 RTDB/UI에 발행되지 않고 새 행은 전송 가능', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await tab.like.setExploreTrackLike(tab.user, 'trackY', true, 5);
  const other = readOutbox(world).trackY;
  const realSet = world.storage.setItem;
  let successor;
  const events = [];
  tab.like.subscribeExploreLikeUiSync139(UID, (detail) => events.push(detail));
  world.storage.setItem = (k, v) => {
    realSet(k, v);
    if (isOutboxKey(k) && !successor) {
      const envelope = JSON.parse(v);
      const old = envelope.data.trackA;
      if (!old) return;
      successor = { ...old, operationId: globalThis.crypto.randomUUID(),
        updatedAt: old.updatedAt + 1, desiredLiked: false, baseLiked: true,
        baseLikeCount: 6, optimisticLikeCount: 5, canonicalBeforeIntent416: true };
      envelope.data.trackA = successor;
      realSet(k, JSON.stringify(envelope));
    }
  };
  world.server.state.set(`${UID}|trackA`, { liked: true, count: 6, revision: 0, op: '' });
  await assert.rejects(() => tab.like.setExploreTrackLike(tab.user, 'trackA', true, 5), /좋아요 대기 데이터/);
  world.storage.setItem = realSet;
  assert.ok(successor);
  assert.equal(readOutbox(world).trackA.operationId, successor.operationId);
  assert.equal(readOutbox(world).trackY.operationId, other.operationId);
  assert.ok(!(tab.publishedLikeIntents || []).some(x => x.trackId === 'trackA' && x.liked === true), 'superseded intent must not publish');
  assert.ok(!events.some(x => x.trackId === 'trackA' && x.liked === true), 'superseded UI event must not publish');
  await world.advance(31_000);
  assert.equal(world.posts.length, 1);
  assert.equal(world.posts[0].mutations.find(x => x.trackId === 'trackA')?.operationId, successor.operationId);
  assert.equal(world.server.state.get(`${UID}|trackA`).liked, false);
  assert.equal(world.server.state.get(`${UID}|trackY`).liked, true);
});

// ===== 8. Stage413: hidden/pagehide 종료 first-send + 낡은 captured POST 차단 =====
const mutateOutbox = (world, fn) => {
  const k = outboxKey(world); const env = JSON.parse(world.storage.rows.get(k));
  fn(env.data); world.storage.rows.set(k, JSON.stringify(env));
};
const postedOps = (world) => world.posts.flatMap((p) => p.mutations.map((m) => m.operationId));
const click2 = async (tab, ids = ['trackA', 'trackB']) => {
  for (const id of ids) await tab.like.setExploreTrackLike(tab.user, id, true, 5);
};

test('413 hidden: 명시 클릭만 30초 전에 keepalive 로 1회 전송, pagehide 가 이어져도 중복 없음, 30초 타이머는 추가 POST 없음', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await click2(tab);
  await world.advance(2_000);
  await tab.hide(); await tab.pagehide(); await tab.hide();
  assert.equal(world.posts.length, 1, '중복 없이 1회');
  assert.equal(world.posts[0].keepalive, true);
  assert.equal(world.posts[0].mutations.length, 2);
  assert.deepEqual(readOutbox(world), {});
  assert.equal(world.server.writes, 4);
  await world.advance(2 * 60_000);
  assert.equal(world.posts.length, 1);
});

test('413: visible 로 남아 있으면 30초 일반 경로 그대로(종료 전송 없음), hidden 이 없으면 keepalive 아님', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await click2(tab, ['trackA']);
  await world.advance(29_000);
  assert.equal(world.posts.length, 0);
  await world.advance(2_000);
  assert.equal(world.posts.length, 1);
  assert.equal(world.posts[0].keepalive, false);
  assert.equal(world.server.writes, 2);
});

test('413: 새로고침/새 문서에서 복원된 행(이 문서의 명시 클릭이 아님)은 hidden 에서 보내지 않고 30초 경로를 유지', async () => {
  const world = makeWorld(); const a = makeTab(world); await a.signIn();
  await click2(a, ['trackA']);
  a.die();
  const b = makeTab(world); await b.signIn();
  await b.hide(); await b.pagehide();
  assert.equal(world.posts.length, 0);
  await world.advance(31_000);
  assert.equal(world.posts.length, 1);
  assert.equal(world.posts[0].keepalive, false);
});

test('413: 이미 fetch 한 모호(ambiguous) 행은 종료 시 자동 재전송 0, 새 곡만 종료 first-send', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await click2(tab, ['trackA']);
  world.server.failNext = 1; // POST 는 나갔고 응답/전송 오류 = 모호
  await world.advance(31_000);
  assert.equal(world.posts.length, 1);
  assert.equal(readOutbox(world).trackA.sendPhase431, 'ambiguous');
  await tab.hide(); await tab.pagehide();
  assert.equal(world.posts.length, 1, '모호 행 재전송 0');
  await click2(tab, ['trackB']);
  await tab.hide();
  assert.equal(world.posts.length, 2);
  assert.deepEqual(world.posts[1].mutations.map((m) => m.trackId), ['trackB']);
  assert.ok(readOutbox(world).trackA, '모호 행 보존');
});

test('413: 인증 preflight 실패(POST 0) 뒤 prefetch 재전송 행은 종료 first-send 대상이 아니며 정상 1회 재전송 규칙 유지', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await click2(tab, ['trackA']);
  tab.authFail = 1;
  await world.advance(31_000);
  assert.equal(world.posts.length, 0);
  assert.equal(readOutbox(world).trackA.sendPhase431, 'prefetch');
  await tab.hide(); await tab.pagehide();
  assert.equal(world.posts.length, 0, '종료 시 prefetch 재전송 안 함');
  await world.advance(31_000);
  assert.equal(world.posts.length, 1, '기존 431 30초 1회 재전송');
});

test('413 auth await 중 곡 A 행이 삭제되면 낡은 A POST 0, 다른 곡 B 정상 전송', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await click2(tab);
  const a = readOutbox(world).trackA;
  let release; tab.hangAuth = new Promise((r) => { release = r; });
  await world.advance(31_000);
  mutateOutbox(world, (rows) => { delete rows.trackA; });
  release(); await settle(); await world.advance(1_000);
  assert.ok(!postedOps(world).includes(a.operationId));
  assert.deepEqual(world.posts[0].mutations.map((m) => m.trackId), ['trackB']);
  assert.equal(world.server.state.get(`${UID}|trackA`), undefined);
  assert.equal(world.server.state.get(`${UID}|trackB`).liked, true);
});

for (const [label, replace] of [
  ['더 새로운 op 로 교체', (row) => ({ ...row, operationId: globalThis.crypto.randomUUID(), updatedAt: row.updatedAt + 5, desiredLiked: false, baseLiked: true })],
  ['같은 시각의 다른 op 로 교체', (row) => ({ ...row, operationId: globalThis.crypto.randomUUID() })],
]) {
  test(`413 auth await 중 곡 A 가 ${label}되면 낡은 A POST 0, B 정상 전송, 새 A 의 retryCount 미소모(이후 정상 전송)`, async () => {
    const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
    await click2(tab);
    const oldA = readOutbox(world).trackA;
    let release; tab.hangAuth = new Promise((r) => { release = r; });
    await world.advance(31_000);
    let newA;
    mutateOutbox(world, (rows) => { newA = replace(oldA); rows.trackA = newA; });
    release(); await settle();
    assert.ok(!postedOps(world).includes(oldA.operationId), '낡은 A POST 0');
    assert.deepEqual(world.posts[0].mutations.map((m) => m.trackId), ['trackB'], '다른 곡은 유지');
    const rowA = readOutbox(world).trackA;
    assert.equal(rowA.operationId, newA.operationId);
    assert.equal(rowA.retryCount, 0, '새 행의 retryCount 미소모');
    assert.equal(rowA.baseLiked, newA.baseLiked, 'stale 로 rebase 하지 않음');
    await world.advance(31_000);
    assert.ok(postedOps(world).includes(newA.operationId), '새 A 는 자기 순서로 정상 전송');
    assert.equal(postedOps(world).filter((id) => id === oldA.operationId).length, 0);
  });
}

test('413 모든 captured 행이 교체되면 POST 0, 오류 알림/retry 소모 없이 새 행이 자기 순서로 전송', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await click2(tab, ['trackA']);
  const oldA = readOutbox(world).trackA;
  let release; tab.hangAuth = new Promise((r) => { release = r; });
  await world.advance(31_000);
  const newA = { ...oldA, operationId: globalThis.crypto.randomUUID(), updatedAt: oldA.updatedAt + 3, desiredLiked: false, baseLiked: true };
  mutateOutbox(world, (rows) => { rows.trackA = newA; });
  release(); await settle(); await settle();
  assert.ok(!postedOps(world).includes(oldA.operationId));
  assert.ok(!tab.window.__events.some((e) => e.type && /error/i.test(String(e.type)) && e.detail?.trackId === 'trackA'), '오류 알림 없음');
  await world.advance(31_000);
  assert.deepEqual(postedOps(world), [newA.operationId]);
});

test('413 종료 first-send 도 auth await 중 교체된 낡은 행은 보내지 않는다(keepalive 로 B 만)', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await click2(tab);
  const oldA = readOutbox(world).trackA;
  let release; tab.hangAuth = new Promise((r) => { release = r; });
  await tab.hide();
  mutateOutbox(world, (rows) => { rows.trackA = { ...oldA, operationId: globalThis.crypto.randomUUID(), updatedAt: oldA.updatedAt + 2 }; });
  release(); await settle();
  assert.equal(world.posts.length, 1);
  assert.equal(world.posts[0].keepalive, true);
  assert.deepEqual(world.posts[0].mutations.map((m) => m.trackId), ['trackB']);
  assert.ok(!postedOps(world).includes(oldA.operationId));
});

test('413 account 전환 중에는 종료 first-send POST 0', async () => {
  const world = makeWorld(); const tab = makeTab(world); await tab.signIn();
  await click2(tab, ['trackA']);
  let release; tab.hangAuth = new Promise((r) => { release = r; });
  await tab.hide();
  tab.auth.currentUser = { uid: 'other' };
  release(); await settle();
  assert.equal(world.posts.length, 0);
});
