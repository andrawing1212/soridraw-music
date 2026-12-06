// PREVIEW→정식 E2 (#1593): app424 앱 복귀 감지 이식 검증.
// - 실제 소스(exploreDormantResume424.ts, checkExplorePersonalLikeRevision127,
//   revision 요청 캐시 게이트)를 그대로 잘라 실행한다. 복사 구현이 아니다.
// - local-first-like-sync 동결 기준: 좋아요 쓰기 경로(클릭 핸들러, outbox, 묶음 전송,
//   같은 계정 수신)는 이식 전 main(45d52a440)과 바이트 단위로 같아야 한다.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const slice = (text, startMarker, endMarker) => {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, `block not found: ${startMarker}`);
  return text.slice(start, end);
};
const transpile = (code, module = ts.ModuleKind.None) => ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module },
}).outputText;

const dormantSource = source('src/services/exploreDormantResume424.ts');
const likeService = source('src/services/exploreLikeService.ts');
const page = source('src/pages/ExplorePage.tsx');
const revisionCache = source('src/services/exploreRevisionRequestCache.ts');

const memoryStorage = () => {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
};

// 실제 모듈을 가짜 시계·가짜 document/window로 실행한다. 이벤트 순서는 브라우저와 같이
// main.tsx의 시계 리스너가 Explore 리스너보다 먼저 실행된다.
const loadDormantModule = ({ localStorage, sessionStorage, clock }) => {
  const listeners = { document: [], window: [] };
  const document = {
    visibilityState: 'visible',
    addEventListener: (type, fn) => listeners.document.push([type, fn]),
  };
  const window = {
    localStorage,
    sessionStorage,
    addEventListener: (type, fn) => listeners.window.push([type, fn]),
  };
  const exports = {};
  runInNewContext(transpile(dormantSource, ts.ModuleKind.CommonJS), {
    exports, window, document, Number, String, Map, Math,
    Date: { now: () => clock.t },
  });
  const fire = (target, type) => listeners[target].filter(([t]) => t === type).forEach(([, fn]) => fn());
  const env = {
    ...exports,
    listeners,
    hide: () => { document.visibilityState = 'hidden'; fire('document', 'visibilitychange'); },
    show: () => { document.visibilityState = 'visible'; fire('document', 'visibilitychange'); },
    pagehide: () => fire('window', 'pagehide'),
    pageshow: () => fire('window', 'pageshow'),
    take: (channel) => exports.takeExploreDormantResume424(channel, clock.t),
  };
  return env;
};

const HIDDEN_KEY = 'soridraw:explore:last-hidden-at:424';

test('424 복귀 토큰: 실제 숨김→복귀가 15초 이상일 때만, 채널별 1회', () => {
  const localStorage = memoryStorage();
  const sessionStorage = memoryStorage();
  const clock = { t: 1_800_000_000_000 };
  const mod = loadDormantModule({ localStorage, sessionStorage, clock });

  // 설치 전이나 숨김 기록이 없으면(앱 업데이트·새로고침·SPA 이동) 절대 true가 아니다.
  assert.equal(mod.take('private'), false);
  mod.installExploreDormantResumeClock424();
  mod.installExploreDormantResumeClock424(); // 중복 설치 무시
  assert.deepEqual(mod.listeners.document.map(([type]) => type), ['visibilitychange']);
  assert.deepEqual(mod.listeners.window.map(([type]) => type), ['pagehide', 'pageshow']);
  clock.t += 60_000;
  assert.equal(mod.take('private'), false);
  assert.equal(mod.take('public'), false);

  // visible 상태의 visibilitychange는 숨김으로 기록하지 않는다.
  mod.show();
  assert.equal(localStorage.getItem(HIDDEN_KEY), null);

  // [리뷰 재현] 3초 전환 → 복귀 시 false → 20초 뒤 정렬/장르 변경·다른 라우트에서
  // Explore 진입(마운트 take)도 false. 이 epoch는 다음 실제 숨김 전까지 소비 불가.
  mod.hide();
  clock.t += 3_000;
  mod.show();
  assert.equal(mod.take('private'), false);
  assert.equal(mod.take('public'), false);
  clock.t += 17_000; // 숨김 시작 기준 20초
  assert.equal(mod.take('public'), false, 'filter/route change after a short switch is not a resume');
  assert.equal(mod.take('private'), false);
  clock.t += 600_000;
  assert.equal(mod.take('public'), false, 'short epoch stays ineligible no matter how late it is asked');

  // 아직 숨겨진 상태(복귀 미기록)에서는 시간이 지나도 false.
  mod.hide();
  clock.t += 60_000;
  assert.equal(mod.take('public'), false, 'no resume recorded yet');

  // 실제 1분 숨김 후 복귀: 채널별 정확히 1회.
  mod.show();
  assert.equal(mod.take('private'), true);
  assert.equal(mod.take('private'), false);
  clock.t += 180_000; // 같은 epoch 안에서 나중에 마운트돼도 public은 1회만
  assert.equal(mod.take('public'), true);
  assert.equal(mod.take('public'), false);

  // 같은 탭 세션의 새 모듈 인스턴스도 같은 epoch를 다시 쓰지 않는다(sessionStorage).
  const remount = loadDormantModule({ localStorage, sessionStorage, clock });
  remount.installExploreDormantResumeClock424();
  assert.equal(remount.take('private'), false);
  assert.equal(remount.take('public'), false);

  // 새 epoch: 4분 숨김 → 복귀 → 다시 1회씩. 14.999초 숨김은 false.
  remount.hide();
  clock.t += 14_999;
  remount.show();
  assert.equal(remount.take('public'), false);
  remount.hide();
  clock.t += 240_000;
  remount.show();
  assert.equal(remount.take('private'), true);
  assert.equal(remount.take('public'), true);
  assert.equal(remount.take('public'), false);

  // bfcache 복원(pageshow)도 복귀 시각이다.
  remount.pagehide();
  clock.t += 30_000;
  remount.pageshow();
  assert.equal(remount.take('public'), true);

  // 다른 탭이 이 탭의 복귀 이후 숨김을 기록하면(hiddenAt > resumedAt) false.
  clock.t += 1_000;
  localStorage.setItem(HIDDEN_KEY, String(clock.t));
  clock.t += 60_000;
  assert.equal(remount.take('private'), false);

  // 미래 시각·비정상 값은 거부.
  localStorage.setItem(HIDDEN_KEY, String(clock.t + 10_000_000));
  assert.equal(remount.take('private'), false);
  localStorage.setItem(HIDDEN_KEY, 'garbage');
  assert.equal(remount.take('public'), false);
});

test('424 재실행: 페이지 시작 시각이 복귀 시각, 빠른 새로고침은 복귀 아님', () => {
  const localStorage = memoryStorage();
  const clock = { t: 1_900_000_000_000 };
  // 앱 종료(pagehide) 후 5분 뒤 다시 실행된 새 탭.
  localStorage.setItem(HIDDEN_KEY, String(clock.t));
  clock.t += 300_000;
  const relaunch = loadDormantModule({ localStorage, sessionStorage: memoryStorage(), clock });
  relaunch.installExploreDormantResumeClock424();
  clock.t += 5_000; // Explore 마운트가 조금 늦어도 복귀 시각은 실행 시각
  assert.equal(relaunch.take('public'), true);
  assert.equal(relaunch.take('private'), true);

  // 새로고침: pagehide 2초 뒤 다시 실행 → false (마운트가 20초 뒤여도 false).
  relaunch.pagehide();
  clock.t += 2_000;
  const reload = loadDormantModule({ localStorage, sessionStorage: memoryStorage(), clock });
  reload.installExploreDormantResumeClock424();
  clock.t += 20_000;
  assert.equal(reload.take('public'), false);
  assert.equal(reload.take('private'), false);
});

test('424 복귀 시계 자체는 서버·DB 호출·타이머가 없다', () => {
  assert.doesNotMatch(dormantSource, /fetch\(|requestExploreLike|firebase|firestore|\.prepare\(|setInterval\(|setTimeout\(/);
  assert.doesNotMatch(dormantSource, /^import /m, 'no dependency on like/write services');
});

test('좋아요 쓰기 경로 동결: 이식 전 main과 바이트 동일', () => {
  // exploreLikeService.ts 전체 중 읽기 전용 revision 확인 함수 하나만 바뀌었다.
  // (클릭 상태 계산, outbox, 20초/페이지 이탈 묶음 전송, RTDB 신호, 캐시 모두 포함)
  const revisionFnStart = likeService.indexOf('export const checkExplorePersonalLikeRevision127');
  const revisionFnEnd = likeService.indexOf('\n};\n', revisionFnStart) + 4;
  assert.ok(revisionFnStart > 0 && revisionFnEnd > revisionFnStart);
  const restOfService = likeService.slice(0, revisionFnStart) + likeService.slice(revisionFnEnd);
  assert.equal(sha256(restOfService),
    '147c42e28805c4a01c4de268c77be6429d744f929e72944902b8ec47e052b68d',
    'exploreLikeService.ts outside checkExplorePersonalLikeRevision127 must stay identical to main 45d52a440');

  // Explore 하트 클릭 핸들러(로컬 우선 표시 → setExploreTrackLike) 불변.
  const toggleLike = slice(page, '  const toggleLike = async (track: ExploreTrack) => {', '\n  const selectLatestPublicScope312');
  assert.equal(sha256(toggleLike),
    '0deb9c5ad996fd72b2106f5d805d83cca654a45510ec42e175479e62b757e3bd',
    'toggleLike must stay identical to main 45d52a440');
  assert.doesNotMatch(toggleLike, /Dormant|424/);

  // 같은 계정 다른 기기 수신(onRemote)·재조정(onGap) 불변.
  const receiver = slice(page, '    const onRemote = ', '    const onResume = ');
  assert.equal(sha256(receiver),
    'cddd78532720b8fae87a9040937a4e3552701be6deca4372f495e8ebfb62b6ee',
    'same-account like receiver must stay identical to main 45d52a440');

  // 복귀 토큰은 정확히 세 곳(개인 revision 1, 공개 Feed 2)에서만 소비된다.
  const takes = [...page.matchAll(/takeExploreDormantResume424\('(private|public)'\)/g)].map((m) => m[1]);
  assert.deepEqual(takes, ['private', 'public', 'public']);
  const onResume = slice(page, '    const onResume = ', '    const unsubscribeLikeUi139');
  assert.match(onResume, /checkExplorePersonalLikeRevision127\(user, takeExploreDormantResume424\('private'\)\)/);
  assert.match(page, /document\.addEventListener\('visibilitychange', onResume\)/);
  assert.doesNotMatch(onResume, /setExploreTrackLike|likeHydrationKeyRef\.current = ''/);
});

const loadRevisionCheck = (state) => {
  const fn = slice(likeService, 'export const checkExplorePersonalLikeRevision127', '\nconst readSignalRetry127')
    .replace('export const', 'const');
  const calls = state.calls;
  // 의도적으로 필요한 이름만 제공한다. 쓰기 함수(setExploreTrackLike, outbox,
  // 묶음 전송 등)를 부르면 ReferenceError로 테스트가 실패한다.
  const context = {
    Date: { now: () => state.now },
    auth: { currentUser: { uid: 'u1' } },
    EXPLORE_LIKE_LEGACY_CHECK_MS_127: 5 * 60_000,
    EXPLORE_LIKE_R2_REVISION_127: 'r2rev',
    EXPLORE_LIKE_ACCOUNT_INVALIDATION_EVENT: 'inv',
    revisionCheckInFlight127: new Map(),
    readExploreLikeRevisionCheckAt334: () => state.checkedAt,
    writeExploreLikeRevisionCheckAt334: (_uid, at) => { state.checkedAt = at; calls.localWrites++; },
    requestPersonalLikeRevision127: async () => { calls.revisionGet++; return state.serverRevision; },
    scopedLikeKey127: (key, uid) => `${key}:${uid}`,
    readLikeLocal127: () => state.localRevision,
    writeLikeLocal127: (_key, value) => { state.localRevision = value; calls.localWrites++; },
    hasLocalLikeCatalog135: () => state.hasLocalCatalog,
    invalidateExplorePersonalLikeBaseline127: () => { calls.localInvalidate++; },
    ensurePersonalLikeBaseline127: async () => { calls.baselineGet++; },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    window: { dispatchEvent: (event) => { calls.events.push(event.detail.reason); } },
  };
  return runInNewContext(`${transpile(fn)}\ncheckExplorePersonalLikeRevision127;`, context);
};

test('개인 좋아요 revision: 평상시 5분 게이트 유지, 실제 복귀만 1회 우회 · 서버 쓰기 0', async () => {
  const newState = (over = {}) => ({
    now: 10_000_000,
    checkedAt: 10_000_000 - 60_000, // 1분 전에 확인함(핫 탭)
    serverRevision: 'rev-A',
    localRevision: 'rev-A',
    hasLocalCatalog: true,
    calls: { revisionGet: 0, baselineGet: 0, localWrites: 0, localInvalidate: 0, events: [] },
    ...over,
  });

  // 1) 일반 진입/짧은 전환(복귀 아님): main과 같이 읽기 0.
  let state = newState();
  await loadRevisionCheck(state)({ uid: 'u1' });
  assert.deepEqual([state.calls.revisionGet, state.calls.baselineGet], [0, 0]);

  // 2) 실제 복귀, revision 동일: revision GET 1회만, 스냅샷 0.
  state = newState();
  await loadRevisionCheck(state)({ uid: 'u1' }, true);
  assert.deepEqual([state.calls.revisionGet, state.calls.baselineGet, state.calls.events.length], [1, 0, 0]);

  // 3) 실제 복귀, 다른 기기에서 변경됨: revision 1 + 스냅샷 1 + 기존 재조정 이벤트 1.
  state = newState({ serverRevision: 'rev-B' });
  await loadRevisionCheck(state)({ uid: 'u1' }, true);
  assert.deepEqual([state.calls.revisionGet, state.calls.baselineGet], [1, 1]);
  assert.deepEqual(state.calls.events, ['personal-r2-revision-changed']);
  assert.equal(state.localRevision, 'rev-B');

  // 4) 로컬 revision 표식은 없지만 로컬 카탈로그가 있으면 화면 재조정 이벤트를 보낸다(424).
  state = newState({ serverRevision: 'rev-B', localRevision: '' });
  await loadRevisionCheck(state)({ uid: 'u1' }, true);
  assert.deepEqual(state.calls.events, ['personal-r2-revision-changed']);
  state = newState({ serverRevision: 'rev-B', localRevision: '', hasLocalCatalog: false });
  await loadRevisionCheck(state)({ uid: 'u1' }, true);
  assert.deepEqual(state.calls.events, []);

  // 5) 5분 지난 일반 resume은 main과 동일하게 1회 확인.
  state = newState({ checkedAt: 10_000_000 - 5 * 60_000 });
  await loadRevisionCheck(state)({ uid: 'u1' });
  assert.equal(state.calls.revisionGet, 1);
});

test('공개 Feed: 복귀 1회만 2분 게이트·1분 캐시 우회, 일반 이동은 기존 캐시 유지', () => {
  const requestBlock = slice(page, '    const requestRevisionCheck = (actualDormantResume424 = false) => {', '\n    };\n');
  assert.match(requestBlock, /!actualDormantResume424 && lastCheckedAt > 0/);
  assert.match(requestBlock, /!actualDormantResume424 &&\s*now - feedRevisionEventAtRef\.current/);
  assert.match(requestBlock, /if \(actualDormantResume424\) \{\s*dormantFeedRevisionUrlRef424\.current = requestUrl;\s*dormantPopularRevisionRef424\.current = true;/);
  assert.match(page, /if \(dormantForcedFeed424\) dormantFeedRevisionUrlRef424\.current = ''/);
  assert.match(page, /if \(dormantForcedPopular424\) dormantPopularRevisionRef424\.current = false/);
  assert.match(page, /const shouldRevalidate = dormantForcedFeed424 \|\| shouldRevalidateExploreFeedOnEntry126/);
  assert.match(page, /if \(!dormantForcedPopular424 &&\s*!shouldRevalidateExploreFeedOnEntry126/);
  assert.equal((page.match(/revisionUrl424\.searchParams\.set\('__soridraw_dormant_resume', '1'\)/g) || []).length, 2);
  // 이미 visible로 다시 열린 모바일 브라우저: 마운트 시 1회 복구.
  assert.match(page, /if \(document\.visibilityState === 'visible' &&\s*takeExploreDormantResume424\('public'\)\) requestRevisionCheck\(true\);/);

  // 실제 revision 요청 캐시 게이트를 실행한다.
  const cacheSource = slice(revisionCache, 'const revisionUrl = revisionTarget.toString();', 'const sort = revisionTarget.searchParams.get');
  const resolve = new Function('revisionTarget', 'readEntry', 'rememberDeltaFromBody', 'cachedResponse',
    `${cacheSource}\nreturn { dormantReopen424, cached };`);
  let cacheReads = 0;
  const entry = { body: '{"ok":true,"data":{"revision":"stale"}}' };
  const readEntry = () => { cacheReads++; return entry; };
  const dormant = resolve(new URL('https://w.example/v1/feed-revision?sort=latest&__soridraw_dormant_resume=1'), readEntry, () => {}, () => entry);
  assert.equal(dormant.dormantReopen424, true);
  assert.equal(dormant.cached, null);
  assert.equal(cacheReads, 0);
  const ordinary = resolve(new URL('https://w.example/v1/feed-revision?sort=latest'), readEntry, () => {}, () => entry);
  assert.equal(ordinary, entry, 'ordinary navigation keeps the 1-minute revision cache');
  assert.match(revisionCache, /!dormantReopen424 && cachedFeedRevision && hasRecentExploreAccountLikePatch/);
});

test('Popular 복귀 표식은 검색/프로필 early return 전에 소비(늦은 강제 읽기 없음)', () => {
  const popularStart = page.indexOf('const dormantForcedPopular424 = dormantPopularRevisionRef424.current;');
  const earlyReturn = page.indexOf('if (profileUid || submittedQuery.trim()) return;', popularStart - 600);
  assert.ok(popularStart > 0 && earlyReturn > popularStart,
    'dormant Popular flag must be consumed before the search/profile early return');
  assert.match(page.slice(popularStart, earlyReturn),
    /if \(dormantForcedPopular424\) dormantPopularRevisionRef424\.current = false;/);
});

test('복귀 응답은 일반 캐시 키로 저장, 서버 요청에만 표식 유지', async () => {
  const block = slice(revisionCache, 'const serverUrl = new URL(revisionUrl);', '      return response;\n');
  const run = new Function('revisionUrl', 'cachedFeedRevision', 'originalFetch', 'inputWithUrl', 'input', 'init',
    'rememberDeltaFromBody', 'revisionTarget', 'writeEntry',
    `return (async () => { ${block} return { serverUrl: serverUrl.toString() }; })();`);
  const writes = [];
  const fetched = [];
  const response = new Response('{"ok":true,"data":{"revision":"fresh"}}', { status: 200 });
  const result = await run(
    'https://w.example/v1/feed-revision?sort=latest&__soridraw_dormant_resume=1', 'old',
    async (url) => { fetched.push(url); return response; }, (_input, url) => url, null, undefined,
    () => {}, null, (key) => writes.push(key));
  assert.deepEqual(fetched, ['https://w.example/v1/feed-revision?sort=latest&__soridraw_dormant_resume=1&knownRevision=old']);
  assert.deepEqual(writes, ['https://w.example/v1/feed-revision?sort=latest'],
    'fresh dormant answer must refresh the ordinary 1-minute cache key');
  assert.ok(result.serverUrl.includes('__soridraw_dormant_resume=1'));
});

test('appUpdateNotice: 420 강제 업데이트 분기는 이식하지 않음', () => {
  const notice = source('src/services/appUpdateNotice.ts');
  assert.doesNotMatch(notice, /420|likeUpgrade|LIKE_UPGRADE/);
});
