// 팔로우 PC↔모바일 동일 계정 동기화: 놓친 RTDB 신호(10분 라이브 창 밖) 후 만료 없는 로컬 팔로우
// 캐시가 영구히 오래된 채 남는 문제 회귀 테스트. 실제 소스 파일(exploreFollowSyncService.ts,
// exploreSocialService.ts)을 그대로 transpile 해 실행한다(복사 구현 아님). 서버/RTDB 실호출 없음.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const load = (path, stubs, globals = {}) => {
  const code = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const module = { exports: {} };
  runInNewContext(code, {
    module, exports: module.exports, console, Date, Map, Set, Promise, Number, String,
    Boolean, Object, Array, JSON, Math, URLSearchParams, Error, CustomEvent: class {},
    require: (name) => {
      if (!(name in stubs)) throw new Error(`unexpected import: ${name}`);
      return stubs[name];
    },
    ...globals,
  });
  return module.exports;
};

const memoryStorage = ({ broken = false } = {}) => {
  const rows = new Map();
  return {
    rows,
    getItem: (k) => (rows.has(k) ? rows.get(k) : null),
    setItem: (k, v) => { if (broken) throw new Error('quota'); rows.set(k, String(v)); },
    removeItem: (k) => { rows.delete(k); },
  };
};

const NOW = 2_000_000_000_000;
const TEN_MIN = 10 * 60_000;
const uid = 'viewer';

// ---- sync service harness: onValue captured so tests can deliver snapshots ----
const makeSync = ({ storage = memoryStorage(), resync = () => true, now = NOW } = {}) => {
  const calls = { resync: [], listener: [], handlers: [] };
  const stubs = {
    'firebase/database': {
      ref: (_db, path) => path,
      runTransaction: async (_ref, update) => {
        const value = update(null);
        return { snapshot: { val: () => value } };
      },
      onValue: (_ref, ok) => { calls.handlers.push(ok); return () => {}; },
    },
    '../firebase': { realtimeDb: {} },
    './exploreSocialService': {
      resyncExploreFollowCachesAfterMissedSignal: (...args) => {
        calls.resync.push(args);
        return resync(...args);
      },
    },
  };
  const fixedDate = class extends Date { static now() { return now; } };
  const sync = load('src/services/exploreFollowSyncService.ts', stubs, {
    window: { localStorage: storage, crypto: { randomUUID: () => 'page-a' }, dispatchEvent: () => {} },
    Date: fixedDate,
  });
  const subscribe = () => sync.subscribeExploreFollowSync377(uid, (s) => calls.listener.push(s));
  const deliver = (raw, index = calls.handlers.length - 1) =>
    calls.handlers[index]({ val: () => raw });
  return { sync, calls, subscribe, deliver, storage };
};
const signal = (over = {}) => ({
  version: NOW - TEN_MIN - 5_000, at: NOW - TEN_MIN - 5_000, originDeviceId: 'follow_phone',
  targetUid: 'artist', following: true, actorFollowingCount: 3, targetFollowerCount: 9, ...over,
});
const seenKey = `soridraw:explore:follow-signal-seen:377:${uid}`;

test('놓친 신호(10분 초과, 처음 보는 버전)는 팔로우 캐시 재동기화를 1회 요청하고 버전을 기억한다', () => {
  const h = makeSync();
  h.subscribe();
  h.deliver(signal());
  assert.deepEqual(h.calls.resync, [[uid, 'artist']]);
  assert.equal(h.storage.getItem(seenKey), String(signal().version));
  assert.equal(h.calls.listener.length, 0, '오래된 신호를 현재 권위로 재적용하지 않는다(기존 동작 유지)');
});

test('같은 신호가 다시 구독돼도(새로고침) 재동기화를 반복하지 않는다 — 추가 요청 증가 방지', () => {
  const storage = memoryStorage();
  const first = makeSync({ storage });
  first.subscribe();
  first.deliver(signal());
  const second = makeSync({ storage });
  second.subscribe();
  second.deliver(signal());
  assert.equal(first.calls.resync.length, 1);
  assert.equal(second.calls.resync.length, 0);
});

test('10분 이내 최근 신호는 재동기화 없이 기존 리스너가 그대로 적용한다', () => {
  const h = makeSync();
  h.subscribe();
  h.deliver(signal({ version: NOW - 30_000, at: NOW - 30_000 }));
  assert.equal(h.calls.resync.length, 0);
  assert.equal(h.calls.listener.length, 1);
  assert.equal(h.storage.getItem(seenKey), String(NOW - 30_000));
});

test('실시간으로 이어서 도착한 신호(첫 스냅샷 이후)는 재동기화 대상이 아니다', () => {
  const h = makeSync();
  h.subscribe();
  h.deliver(null); // 첫 스냅샷: 아직 변경 없음
  h.deliver(signal({ version: NOW - TEN_MIN - 1, at: NOW - TEN_MIN - 1 }));
  assert.equal(h.calls.resync.length, 0);
});

test('이 브라우저가 이미 본/발행한 버전은 오래돼도 재동기화하지 않는다', async () => {
  const h = makeSync();
  h.subscribe();
  h.storage.setItem(seenKey, String(signal().version));
  h.deliver(signal());
  assert.equal(h.calls.resync.length, 0);
  // 자기 자신이 발행한 신호는 기억돼 다음 새로고침에서 놓친 신호로 오인되지 않는다.
  const published = await h.sync.publishExploreFollowSync377(uid, {
    targetUid: 'artist', following: true, actorFollowingCount: 1, targetFollowerCount: 2,
  });
  assert.equal(h.storage.getItem(seenKey), String(published.version));
});

test('localStorage를 쓸 수 없으면(기준선 저장 불가) 매 로드 반복을 막기 위해 아무것도 하지 않는다', () => {
  const h = makeSync({ storage: memoryStorage({ broken: true }) });
  h.subscribe();
  h.deliver(signal());
  assert.equal(h.calls.resync.length, 0);
});

test('로컬 대기 클릭 등으로 재동기화가 보류되면 버전을 기억하지 않아 다음 기회에 다시 시도한다', () => {
  const h = makeSync({ resync: () => false });
  h.subscribe();
  h.deliver(signal());
  assert.equal(h.calls.resync.length, 1);
  assert.equal(h.storage.getItem(seenKey), null);
});

// ---- exploreSocialService.resync: 실제 함수가 정확히 팔로우 캐시만 비우는지 ----
const makeSocial = ({ pending = [] } = {}) => {
  const removed = [];
  const stubs = {
    '../config/exploreEnvironment': { EXPLORE_API_BASE: '' },
    '../firebase': { getFirebaseAppCheckToken: async () => '' },
    '../lib/cloudflareDiagnostics': { recordCloudflareLocalCacheHit() {}, recordCloudflareResponse() {} },
    '../lib/soridrawPersistentCache': {
      readSoridrawPersistentCache: () => null,
      writeSoridrawPersistentCache() {},
      removeSoridrawPersistentCache: (key, owner) => removed.push(['cache', key, owner ?? null]),
    },
    './exploreFollowOrdering354': {},
    './exploreFollowingPopupConsistency682': {},
    './exploreFollowBatchService380': { readPendingExploreFollowIntents380: () => pending },
    './exploreSocialSnapshotService': {
      clearExplorePersonalSocialSnapshot: (owner) => removed.push(['snapshot', owner]),
      getExplorePersonalSocialSnapshot: async () => ({}),
      patchExplorePersonalSocialFollow() {},
    },
  };
  const service = load('src/services/exploreSocialService.ts', stubs, {
    window: { localStorage: memoryStorage() },
  });
  return { service, removed };
};

test('resync는 본인 팔로우 묶음·소셜 스냅샷·내 팔로잉 목록·상대 팔로워 목록만 비운다', () => {
  const { service, removed } = makeSocial();
  assert.equal(service.resyncExploreFollowCachesAfterMissedSignal(uid, 'artist'), true);
  const keys = removed.map((row) => row.join('|'));
  assert.ok(keys.includes('snapshot|viewer'));
  assert.ok(keys.includes('cache|explore-follow-state|viewer'));
  assert.ok(removed.some((row) => row[0] === 'cache' && String(row[1]).includes('viewer') && String(row[1]).includes('following')),
    '내 팔로잉 목록 캐시 포함');
  assert.ok(removed.some((row) => row[0] === 'cache' && String(row[1]).includes('artist')),
    '상대 팔로워 목록 캐시 포함');
  assert.equal(removed.some((row) => String(row[1]).includes('like')), false, '좋아요 캐시는 건드리지 않는다');
});

test('resync는 같은 계정의 로컬 대기 팔로우 클릭이 있으면 아무것도 지우지 않는다', () => {
  const { service, removed } = makeSocial({ pending: [{ targetUid: 'artist' }] });
  assert.equal(service.resyncExploreFollowCachesAfterMissedSignal(uid, 'artist'), false);
  assert.equal(removed.length, 0);
});
