import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { notificationCreationLink, notificationGenerationTime, notificationRecentKey, notificationRecentSnapshot } from '../src/services/notifications/notificationLocalLinks.mjs';

const source = (path) => readFileSync(path, 'utf8');
const transpile = (code) => ts.transpileModule(code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
// The Catalog delta slice uses this imported helper; run the real one.
const titleEvidence = source('src/lib/musicNoteTitleRevision.ts').replace(/^export /gm, '');

test('Library capture pointerdown preserves selection on load-more and the folder strip', () => {
  const library = source('src/pages/SunoLibraryPage.tsx');
  const start = library.indexOf('const handleOutsideSelection =');
  const end = library.indexOf("document.addEventListener('pointerdown', handleOutsideSelection, true)", start);
  assert.ok(start >= 0 && end > start);

  let clearCount = 0;
  class ElementFixture {
    constructor(matches = []) {
      this.matches = matches;
    }
    closest(selector) {
      return selector.split(', ').some(value => this.matches.includes(value)) ? this : null;
    }
  }
  const pointerDown = runInNewContext(transpile(library.slice(start, end)) + '\nhandleOutsideSelection;', {
    Element: ElementFixture,
    clearMultiSelect: () => { clearCount += 1; },
  });
  pointerDown({ target: new ElementFixture(['[data-selection-keep="true"]']) });
  pointerDown({ target: new ElementFixture(['.soridraw-library-mobile-playlist-region']) });
  assert.equal(clearCount, 0);
  pointerDown({ target: new ElementFixture() });
  assert.equal(clearCount, 1);
});

test('Music Note sync fences stale responses for manual and background reads', async () => {
  const engine = source('src/lib/userDataEngine.ts');
  const start = engine.indexOf('const readRemoteCatalogSnapshot =');
  const end = engine.indexOf('export const readCatalogSnapshotCacheFirst', start);
  assert.ok(start >= 0 && end > start);
  const auth = { currentUser: { uid: 'owner' } };
  const calls = [];
  let status = 200;
  let revision = 6;
  let knownRevision = 6;
  let localRevision = 5;
  let responseGate = null;
  const [getManual, getBackground] = runInNewContext(transpile(engine.slice(start, end).replace('export const', 'const'))
    + '\n[readMusicNoteCatalogForManualSync, readRemoteCatalogSnapshot];', {
    auth,
    console: { warn() {} },
    isPreviewCatalogEnabled: () => true,
    catalogKey: (kind, uid) => uid + ':' + kind,
    catalogMemory: new Map(),
    readKnownRemoteCatalogRevision: () => knownRevision,
    readCatalogSnapshotFromLocalCache: async () => ({ revision: localRevision }),
    authenticatedHeaders: async () => ({}),
    resolveCatalogEndpoint: () => 'https://fixture.invalid',
    markCatalogRuntimeDiagnostic() {},
    isValidSnapshot: () => true,
    applyMusicNoteMediaOverlaysToSnapshot: (_uid, snapshot) => snapshot,
    releaseRevivedMusicNoteRemovals: async () => {},
    noteServerMusicNoteCovers: () => {},
    writeCatalogSnapshotToLocalCache: () => assert.fail('manual check must not replace the durable Catalog'),
    fetch: async (url, init) => {
      calls.push({ url, init });
      if (responseGate) await responseGate;
      return { status, ok: status === 200, json: async () => ({ revision }), text: async () => '' };
    },
  });

  const [first, second] = await Promise.all([getManual('owner'), getManual('owner')]);
  assert.equal(first, second);
  assert.equal(first.revision, 6);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.headers['X-Soridraw-Require-Revision'], '6');
  assert.equal(calls[0].init.headers['X-Soridraw-Known-Revision'], undefined);

  localRevision = 7;
  assert.equal(await getManual('owner'), null, 'older content cannot replace a newer local view');
  localRevision = 5;
  status = 409;
  assert.equal(await getManual('owner'), null, 'repair-required must remain read-only');
  assert.equal(calls.length, 3, 'no retry or bootstrap POST');
  assert.equal(await getManual('another-owner'), null);
  assert.equal(calls.length, 3);

  let release;
  status = 200;
  responseGate = new Promise((resolve) => { release = resolve; });
  const inFlight = getManual('owner');
  await new Promise((resolve) => setImmediate(resolve));
  knownRevision = 7;
  release();
  assert.equal(await inFlight, null, 'a newer revision during the request fences its response');

  knownRevision = 6;
  responseGate = new Promise((resolve) => { release = resolve; });
  const staleBackground = getBackground('musicNote', 'owner', 6, { revision: 5 });
  await new Promise((resolve) => setImmediate(resolve));
  knownRevision = 7;
  release();
  assert.equal(await staleBackground, null, 'late background response must not commit or start a repair');
  assert.equal(calls.filter((call) => call.init.method !== 'GET').length, 0);
});

test('latest Explore cache inserts an older publication in time order and leaves popular membership alone', () => {
  const service = source('src/services/exploreSessionCache.ts');
  const start = service.indexOf('export const upsertExploreFeedSessionCacheRow');
  const end = service.indexOf('export const removeExploreFeedSessionCacheRow', start);
  assert.ok(start >= 0 && end > start);
  const newest = { id: 'newest', publishedAt: 300 };
  const middle = { id: 'middle', published_at: 200 };
  const oldest = { id: 'oldest', publishedAt: 100 };
  const latest = '/v1/feed?sort=latest';
  const popular = '/v1/feed?sort=popular';
  const caches = new Map([[latest, [newest, oldest]], [popular, [oldest, newest]]]);
  const upsert = runInNewContext(transpile(service.slice(start, end).replace('export const', 'const'))
    + '\nupsertExploreFeedSessionCacheRow;', {
    URL,
    window: { location: { origin: 'https://fixture.invalid' } },
    rewriteLoadedFeedRows075(transform) {
      for (const [url, rows] of caches) {
        const updated = transform(url, rows);
        if (updated) caches.set(url, updated);
      }
    },
  });
  upsert(middle.id, middle);
  assert.equal(caches.get(latest).map((row) => row.id).join(','), 'newest,middle');
  assert.deepEqual(caches.get(popular), [oldest, newest]);
  upsert(newest.id, { ...newest, title: 'Confirmed title' });
  assert.equal(caches.get(latest)[0].title, 'Confirmed title');
  assert.equal(caches.get(popular)[1].title, 'Confirmed title');
});

test('admin settings save handlers refuse to replace settings after a failed read', async () => {
  const settings = source('src/pages/AdminAppSettingsPage.tsx');
  const start = settings.indexOf('  const saveNavigationSettings = async');
  const cliche = settings.indexOf('  const saveClicheGuard = async', start);
  const boundary = /(?:^|\n)  (?:const |return )/g;
  boundary.lastIndex = cliche + '  const saveClicheGuard'.length;
  const end = boundary.exec(settings)?.index ?? -1;
  assert.ok(start >= 0 && cliche > start && end > cliche);
  const [saveNavigation, saveCliche] = runInNewContext(transpile(settings.slice(start, end))
    + '\n[saveNavigationSettings, saveClicheGuard];', {
    isLoading: false, navigationLoadFailed: true, hasUnsavedNavigationChanges: true,
    isClicheLoading: false, clicheLoadFailed: true,
    setIsSavingSettings: () => assert.fail('navigation write handler ran after load failure'),
    setIsSavingCliche: () => assert.fail('lyric setting write handler ran after load failure'),
  });
  await saveNavigation();
  await saveCliche();
});


test('Studio language selection invokes generation only on the explicit button', () => {
  const code = source('src/components/music/LyricLanguageAddCard.tsx')
    .replace(/^import .*;\r?$/gm, '')
    .replace('export default function', 'function');
  const generated = [];
  let selected = '';
  const Card = runInNewContext(ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  }).outputText + '\nLyricLanguageAddCard;', {
    React: { createElement: (type, props, ...children) => ({ type, props, children }) },
    useState: () => [selected, (value) => { selected = value; }],
    Languages: 'icon',
  });
  const props = {
    options: [{ value: 'en', label: '영어' }, { value: 'ja', label: '일본어' }],
    sourceLabel: '현재 곡', disabled: false, onGenerate: (lang) => generated.push(lang),
  };
  const tree = Card(props);
  tree.children[0].props.onChange({ target: { value: 'ja' } });
  assert.deepEqual(generated, []);
  Card({ ...props, disabled: true }).children[1].children[2].props.onClick();
  assert.deepEqual(generated, []);
  Card(props).children[1].children[2].props.onClick();
  assert.deepEqual(generated, ['ja']);
});


const sliceBetween = (code, startMarker, endMarker) => {
  const start = code.indexOf(startMarker);
  const end = code.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, `missing ${startMarker}`);
  return code.slice(start, end);
};

const localLinks = {
  notificationCreationLink, notificationGenerationTime, notificationRecentKey, notificationRecentSnapshot,
};

const inboxFixture = ({ hostname = 'soridraw.com', api, fetch, auth = {}, Date: clock = Date } = {}) => {
  const hostCode = source('src/services/notifications/notificationPreviewHost022.ts').replace(/^export /gm, '');
  const inboxCode = source('src/services/notifications/notificationInbox004.ts');
  const localLog = source('src/services/notifications/notificationRecentLog016.ts')
    .replace(/^import .*\n/gm, '').replace(/^export /gm, '');
  return runInNewContext(transpile(
    hostCode + '\n' + inboxCode.slice(inboxCode.indexOf('// Stage022')).replace(/^export /gm, '') + '\n' + localLog
  ) + '\n({ enabled: NOTIFICATION_INBOX_ENABLED_004, projectCompletedExistingGenerations004, findNotificationRecentIndex, mergeCompletedGenerationNotices016, readOwnNotificationInbox004 });', {
    ...localLinks,
    Date: clock,
    window: { location: { hostname } },
    auth,
    fetch,
    EXPLORE_API_BASE: api ?? 'https://soridraw-explore-api.andrawing1212.workers.dev',
    getFirebaseAppCheckToken: async () => 'app-check',
    parseNotificationAccountSettings003: (value) => value,
  });
};

test('one notification panel owns generation notices and opens the exact account-local Recent row', () => {
  const app = source('src/App.tsx');
  const rail = source('src/components/studio/StudioLeftRail.tsx');
  const shell = source('src/components/explore/ExploreShell.tsx');
  const panel = source('src/components/studio/NotificationPanel.tsx');
  assert.equal((rail.match(/<NotificationPanel\b/g) ?? []).length, 1);
  assert.doesNotMatch(app + rail + shell + panel, /StudioCreationNotifications|readCreationNotices|notificationExploreAdapter/);
  assert.match(shell, /onOpenRecentSong=\{onOpenRecentSong\}/);
  assert.match(panel, /onOpenRecentSong\?\.\(row\.id\)/);
  assert.match(panel, /mergeCompletedGenerationNotices016\(/);
  assert.match(panel, /disabled=\{!NOTIFICATION_INBOX_ENABLED_004 && !visualExample && section!=='creation'\}/);

  const fixture = inboxFixture({ hostname: 'test.soridraw.com' });
  const createdAt = Date.now() - 5000;
  const songs = [
    { id: 'first', createdAt, title: 'First', uid: 'account', soridrawSongId: 'first' },
    { id: 'other', createdAt, title: 'Other account', ownerUid: 'another', soridrawSongId: 'other' },
    { id: 'second', createdAt, title: 'Second', soridrawSongId: 'second' },
  ];
  const reads = [];
  const storage = { getItem: key => { reads.push(key); return JSON.stringify({ history: songs }); } };
  const recent = notificationRecentSnapshot('account', [], storage, true);
  const projected = fixture.projectCompletedExistingGenerations004(recent);
  const rows = fixture.mergeCompletedGenerationNotices016(projected, [
    { ...projected[0], id: 'generated:older-alias' },
  ]);
  assert.equal(fixture.enabled, false);
  assert.deepEqual(Array.from(rows, notice => notice.id), ['generated:first', 'generated:second']);
  assert.equal(fixture.findNotificationRecentIndex(recent, 'generated:second'), 2);

  const auth = { currentUser: { uid: 'account' } };
  const navigations = [];
  const opened = [];
  const open = runInNewContext(transpile(sliceBetween(app, '  const openNotificationRecentSong =', '\n  return ('))
    + '\nopenNotificationRecentSong;', {
    auth,
    user: { uid: 'account' },
    window: { localStorage: storage },
    largeCacheAwareStorage: storage,
    historyRef: { current: [] },
    notificationRecentSelectionRef: { current: null },
    notificationRecentSnapshot,
    findNotificationRecentIndex: fixture.findNotificationRecentIndex,
    canAccessNavigationMenu: () => true,
    location: { pathname: '/explore' },
    selectStudioWorkspaceView: () => {},
    navigate: (path) => navigations.push(path),
    openStudioDashboardSong: (song, index) => opened.push([song.id, index]),
  });
  assert.deepEqual(reads, ['soridraw_recent_songs_cache_account']);
  assert.equal(open('generated:second'), true);
  assert.deepEqual(opened, [['second', 2]]);
  assert.deepEqual(navigations, ['/studio?view=recent']);
  assert.equal(open('generated:other'), false);
  auth.currentUser = { uid: 'another' };
  assert.equal(open('generated:second'), false);
  assert.equal(reads.length, 3);
});

test('inbox checks release host, only GETs on open, reuses rapid reopen and isolates login sessions', async () => {
  const previewApi = 'https://soridraw-explore-preview.andrawing1212.workers.dev';
  assert.equal(inboxFixture({ hostname: 'preview.soridraw.com', api: previewApi }).enabled, true);
  assert.equal(inboxFixture({ hostname: 'soridraw.web.app' }).enabled, true);
  for (const hostname of ['localhost', 'test.soridraw.com', 'soridraw-test.web.app', 'preview.soridraw.com']) {
    assert.equal(inboxFixture({ hostname }).enabled, false, hostname);
  }
  assert.equal(inboxFixture({ api: previewApi }).enabled, false);
  assert.match(source('src/services/notifications/notificationAccountSyncCore003.ts'), /NOTIFICATION_ACCOUNT_SYNC_ENABLED_003 = false/);

  const panel = source('src/components/studio/NotificationPanel.tsx');
  const effect = sliceBetween(panel, '  // One account-scoped GET only on explicit inbox open', '  useLayoutEffect(() =>');
  assert.match(effect, /if \(!open \|\| !NOTIFICATION_INBOX_ENABLED_004\) return/);
  assert.match(effect, /\[open, uid, remoteRefreshKey\]/);
  assert.equal((panel.match(/readOwnNotificationInbox004\(current\)/g) ?? []).length, 1);
  assert.doesNotMatch(panel + source('src/services/notifications/useNotificationDots017.ts'), /setInterval|setTimeout/);

  const owner = { getIdToken: async () => 'owner' };
  const auth = { currentUser: owner };
  const calls = [];
  let now = 1000;
  let status = 200;
  const fixture = inboxFixture({
    auth,
    Date: { now: () => now },
    fetch: async (url, init) => {
      calls.push([url, init.method, init.headers.Authorization]);
      return { status, ok: status === 200, json: async () => ({ ok: true, data: { items: [], preferences: {} } }) };
    },
  });
  assert.equal(calls.length, 0);
  const first = fixture.readOwnNotificationInbox004(owner);
  assert.equal(fixture.readOwnNotificationInbox004(owner), first);
  await first;
  now += 14_999;
  assert.equal(fixture.readOwnNotificationInbox004(owner), first);
  assert.equal(calls.length, 1);
  now += 1;
  status = 503;
  await assert.rejects(fixture.readOwnNotificationInbox004(owner), /HTTP_503/);
  status = 200;
  await fixture.readOwnNotificationInbox004(owner);
  const nextLogin = { getIdToken: async () => 'next' };
  auth.currentUser = nextLogin;
  await assert.rejects(fixture.readOwnNotificationInbox004(owner), /AUTH_UNAVAILABLE/);
  await fixture.readOwnNotificationInbox004(nextLogin);
  assert.equal(calls.length, 4);
  assert.ok(calls.every(([url, method]) => method === 'GET' && url.endsWith('/v1/me/notifications/inbox')));
  assert.equal(calls[3][2], 'Bearer next');
});

test('notification focus stays on the panel and returns to its trigger on close', () => {
  const panel = source('src/components/studio/NotificationPanel.tsx');
  assert.match(panel, /if \(open\) closeButtonRef\.current\?\.focus\(\)/);
  assert.match(panel, /if \(selectedMessage\) detailCloseRef\.current\?\.focus\(\)/);
  const escape = sliceBetween(panel, '    const onKeyDown =', "    document.addEventListener('mousedown'");
  assert.match(escape, /onClose\(\);\s*anchorRef\.current\?\.focus\(\)/);
  assert.match(panel, /ref=\{closeButtonRef\} onClick=\{\(\) => \{ onClose\(\); anchorRef\.current\?\.focus\(\); \}\}/);
  const css = source('src/components/studio/notificationPanel.css');
  assert.match(css, /\.soridraw-notification-tab:disabled\{/);
  assert.match(css, /\.soridraw-notification-tab:hover:not\(\.is-active\):not\(:disabled\)\{/);
});

test('notification follow uses a known local base or existing intent before falling back to a direct write', async () => {
  const panel = source('src/components/studio/NotificationPanel.tsx');
  const handler = sliceBetween(panel, '  const follow =', '  const playSong =');
  const batch = source('src/services/exploreFollowBatchService380.ts').replace(/^export /gm, '');
  const explore = sliceBetween(source('src/pages/ExplorePage.tsx'),
    'const computeFollowTargetDisplay525 =', '\nconst safeCount =');
  const user = { uid: 'viewer' };
  const auth = { currentUser: user };
  const timers = new Map();
  const stored = new Map();
  const sends = [];
  const reads = [];
  let now = 1000;
  let timerId = 0;
  const [follow, readPending, readDisplayCount, queueFollow] = runInNewContext(
    transpile([batch, handler, explore].join('\n')) +
    '\n[follow, readPendingExploreFollowIntents380, readPendingTargetFollowerCount525, queueExploreFollowFinalState380];', {
    auth,
    uid: user.uid,
    followBusy: null,
    followed: {},
    isPreviewSample: () => false,
    readCachedExplorePublicProfileFirstView684: target => target.startsWith('cold') ? null
      : { profile: { uid: target, followerCount: 10, followingCount: 6 } },
    readExploreFollowMembership379: (_viewer, target) => target === 'already' || target === 'cold-pending' ? true
      : target === 'unknown-membership' ? null : false,
    readExploreFollowingExactCount379: () => null,
    readExploreProfileConnectionExactCount379: () => null,
    getExploreFollowState: async (actor, target, forceServer) => {
      reads.push([actor.uid, target, forceServer]);
      return { isFollowing: target === 'already', followerCount: 67, followingCount: 4,
        countVerified661: target !== 'unverified' };
    },
    setFollowBusy: () => {},
    setFollowed: () => {},
    setNotice: () => {},
    setExploreFollow: async (actor, target, following) => {
      sends.push([actor.uid, target, following]);
      return { isFollowing: following, followerCount: 1, followingCount: 0 };
    },
    Date: { now: () => now },
    localStorage: {
      getItem: key => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
      removeItem: key => stored.delete(key),
    },
    setTimeout: (callback, delay) => {
      timers.set(++timerId, { callback, due: now + delay });
      return timerId;
    },
    clearTimeout: id => timers.delete(id),
  });
  const tick = async (ms) => {
    now += ms;
    for (const [id, timer] of timers) {
      if (timer.due > now) continue;
      timers.delete(id);
      timer.callback();
    }
    await new Promise(resolve => setImmediate(resolve));
  };
  await follow({ actorUid: 'cold', actorName: 'No profile cache' });
  assert.equal(readPending('viewer').length, 0, 'cold click cannot project a count over Explore');
  assert.equal(readDisplayCount('viewer', 'cold'), null);
  assert.deepEqual(sends, [['viewer', 'cold', true]]);
  await follow({ actorUid: 'unknown-membership', actorName: 'Unknown membership' });
  assert.equal(readPending('viewer').length, 0);
  assert.deepEqual(sends[1], ['viewer', 'unknown-membership', true]);
  assert.equal(reads.length, 0);
  await follow({ actorUid: 'already', actorName: 'Already followed' });
  assert.equal(readPending('viewer').length, 0);
  assert.equal(sends.length, 2);

  await follow({ actorUid: 'warm', actorName: 'Cached' });
  assert.equal(readPending('viewer')[0].baseTargetFollowerCount, 10);
  assert.equal(readDisplayCount('viewer', 'warm'), 11);
  await tick(4999);
  assert.equal(sends.length, 2);
  await tick(1);
  assert.deepEqual(sends[2], ['viewer', 'warm', true]);
  assert.equal(sends.length, 3);

  queueFollow({
    viewerUid: 'viewer', targetUid: 'cold-pending', desiredFollowing: false, baseFollowing: true,
    baseTargetFollowerCount: 27, baseTargetFollowingCount: 9, baseActorFollowingCount: 12,
    targetProfile: { uid: 'cold-pending', nickname: 'Artist', avatarUrl: '', handle: '' },
    commit: async following => {
      sends.push(['viewer', 'cold-pending', following]);
      return { isFollowing: following, followerCount: 26, followingCount: 9 };
    },
    onSettled: () => {},
    onError: () => {},
  });
  assert.equal(readDisplayCount('viewer', 'cold-pending'), 26);
  await follow({ actorUid: 'cold-pending', actorName: 'Artist' });
  assert.equal(sends.length, 3, 'cold click with a pending unfollow must not write directly');
  assert.equal(readPending('viewer')[0].desiredFollowing, true);
  assert.equal(readDisplayCount('viewer', 'cold-pending'), 27);
  await tick(5000);
  assert.equal(sends.length, 3, 'opposite pending intents must settle without either write');
  assert.equal(readPending('viewer').length, 0);

  await follow({ actorUid: 'switch-account', actorName: 'Cached' });
  auth.currentUser = { uid: 'different' };
  await tick(5000);
  assert.equal(sends.length, 3);
});

test('Studio split uses 50/50 when no split preference is stored', () => {
  const code = source('src/components/studio/LiteStudioSplitWorkspace.tsx');
  const consts = sliceBetween(code, 'const WIDE_STORAGE_KEY', '\nconst getSplitProfile');
  const fns = sliceBetween(code, 'const getStorageKey =', '\nconst getSplitBounds')
    + sliceBetween(code, 'const clampToBounds =', '\nconst readStoredCollapse');
  const store = new Map();
  const window = { localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null) } };
  const read = runInNewContext(`${transpile(consts + fns)}\nreadStoredPercent;`, { window });
  assert.equal(read('wide'), 50);
  store.set('soridraw_lite_studio_split_percent_v2', '60');
  assert.equal(read('wide'), 60);
});

test('Music Note validates a warm Catalog once per tab session, Library stays cache-first', async () => {
  const engine = source('src/lib/userDataEngine.ts');
  const helpers = sliceBetween(engine, 'const MUSIC_NOTE_SESSION_VERIFY_TTL_MS', '\nconst readRemoteCatalogSnapshot');
  const cacheFirst = sliceBetween(engine, 'export const readCatalogSnapshotCacheFirst', '\nconst stableItemHash')
    .replace('export const', 'const');
  const policy = source('src/lib/catalogWarmCachePolicy.ts').replace(/^export /gm, '');
  const store = new Map();
  const sessionStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  // Real failure state: stale local Catalog revision above an old profile hint.
  const local = { revision: 1791243318076, items: [] };
  const remote = { revision: 1796472063465, items: [] };
  const calls = [];
  const validated = new Set();
  const context = {
    sessionStorage, Date,
    catalogKey: (kind, uid) => `${uid}:${kind}`,
    catalogReadInFlight: new Map(),
    catalogLastReadSources: new Map(),
    catalogRemoteValidatedSessionKeys: validated,
    auth: { currentUser: { uid: 'owner' } },
    readCatalogSnapshotFromLocalCache: async () => local,
    readKnownRemoteCatalogRevision: () => 1790812720087,
    readRemoteCatalogSnapshot: async (kind, uid, minimum, localSnapshot, manual, verifyOnly) => {
      calls.push({ kind, minimum, manual, verifyOnly });
      validated.add(`${uid}:${kind}`);
      context.markMusicNoteCatalogSessionVerified(`${uid}:${kind}`, remote.revision);
      return remote;
    },
  };
  runInNewContext(`${transpile(policy + helpers + cacheFirst)}
    this.readCatalogSnapshotCacheFirst = readCatalogSnapshotCacheFirst;
    this.markMusicNoteCatalogSessionVerified = markMusicNoteCatalogSessionVerified;`, context);
  const read = context.readCatalogSnapshotCacheFirst;

  assert.equal(await read('musicNote', 'owner'), remote, 'stale warm cache must be validated on first entry');
  assert.deepEqual(calls, [{ kind: 'musicNote', minimum: 0, manual: false, verifyOnly: true }]);
  assert.equal(await read('library', 'owner'), local, 'Library keeps warm cache without a request');
  assert.equal(calls.length, 1);

  // A new tab within 5 minutes reuses the validated revision with zero reads.
  validated.clear();
  local.revision = remote.revision;
  assert.equal(await read('musicNote', 'owner'), local);
  assert.equal(calls.length, 1);
});

test('PR1563 review fixes: no revival on Sync, first load on empty devices, curated without revision', () => {
  const app = source('src/App.tsx');
  const sync = app.slice(app.indexOf('const refreshFavoritesFromServerFirstPage'), app.indexOf('const refreshFavoritesFromServerFirstPage') + 6000);
  assert.ok(!/!incomingIds\.has\(/.test(sync), 'Sync must not keep every row missing from the Catalog');
  assert.match(sync, /favoriteVersion > bundleVersion/);
  assert.match(source('src/lib/userDataEngine.ts'), /const verifyOnly = kind === 'musicNote' && !sessionValidated && !!local;/);
  const curated = source('src/services/exploreCurationService.ts');
  assert.ok(!curated.includes("throw new Error('Curated body revision unavailable.')"));
  assert.match(curated, /expectedRevision && revision && revision !== expectedRevision/);
});

test('My Note folders read multi-folder membership like PREVIEW', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const fn = sliceBetween(page, 'const getMyNoteFolderIdsFromSong =', '\nconst isFavoriteSoftRemoved');
  const read = runInNewContext(`${transpile(fn)}\ngetMyNoteFolderIdsFromSong;`, {});
  // Real PREVIEW shape: catalog keeps only the alias, primary is the first folder.
  assert.deepEqual(Array.from(read({ noteFolderId: '3', musicNoteFolderIds: ['3', 'ain'] })), ['3', 'ain']);
  assert.deepEqual(Array.from(read({ noteFolderIds: ['a'], noteFolderId: 'b' })), ['a', 'b']);
  assert.deepEqual(Array.from(read({ noteFolderIds: [] })), []);
  assert.deepEqual(Array.from(read({ noteFolderId: 'legacy' })), ['legacy']);
  assert.deepEqual(Array.from(read({})), []);
  assert.match(page, /getMyNoteFolderIdsFromSong\(song\)\.includes\(selectedMyNoteFolderId\)/);
  assert.match(source('src/lib/userDataEngine.ts'), /'musicNoteFolderIds', 'noteFolderIds'/);
});

test('committed folder changes publish exact Catalog rows with PREVIEW retry path', async () => {
  const engine = source('src/lib/userDataEngine.ts');
  const consts = sliceBetween(engine, 'const catalogPublishTimers =', '\nlet catalogDbPromise');
  const delta = sliceBetween(engine, 'const stableItemHash', '\nconst publishRemoteCatalogDelta');
  const queue = sliceBetween(engine, 'const flushCatalogPendingPublishOnce521', '\nexport const getPendingCatalogPublishCount')
    .replace(/export const/g, 'const');
  const timers = [];
  let dirty = 1;
  let local = { revision: 10, itemCount: 2, items: [
    { id: 'A', createdAtMs: 2, noteFolderIds: ['default'] },
    { id: 'B', createdAtMs: 1, noteFolderIds: ['x'] },
  ] };
  const published = [];
  const replies = [];
  const remoteReads = [];
  const context = {
    console: { warn() {} },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    Date,
    CATALOG_MAX_ITEMS: 5000, CATALOG_DELTA_MAX_CHANGES: 5000, CATALOG_SCHEMA_VERSION: 4,
    normalizeCatalogItems: (_kind, items) => items.map((item) => ({ ...item })),
    isValidSnapshot: () => true,
    makeCatalogMutationId: () => 'm',
    isPreviewCatalogEnabled: () => true,
    catalogKey: (kind, uid) => `${uid}:${kind}`,
    catalogPendingPublishes: new Map(),
    catalogPublishTimers: new Map(),
    readAdaptiveListIndexDirtyRevision: () => dirty,
    clearAdaptiveListIndexDirtyRevision: (_kind, revision) => { if (dirty === revision) dirty = 0; },
    readCatalogSnapshotFromLocalCache: async () => local,
    readKnownRemoteCatalogRevision: () => 0,
    readRemoteCatalogSnapshot: async () => { remoteReads.push(1); local = { ...local, revision: 20 }; return local; },
    publishRemoteCatalogDelta: async (_uid, body) => { published.push(body); return replies.shift(); },
    writeCatalogSnapshotToLocalCache: async (_k, _u, snap) => { local = snap; },
    noteServerMusicNoteCovers: () => {},
  };
  runInNewContext(`${transpile(titleEvidence + consts + delta + queue)}
    this.schedule = scheduleCatalogSnapshotPublishIfDirty;
    this.pending = catalogPendingPublishes;`, context);
  const runTimer = async () => { const t = timers.shift(); t.fn(); for (let i = 0; i < 20; i++) await null; return t.ms; };

  // Local IndexedDB already shows A in 'default' while shared R2 missed it.
  context.schedule('musicNote', 'u', [{ id: 'A', createdAtMs: 2, noteFolderIds: ['default'] }], { confirmedChangedIds: ['A'] });
  // A later App full-list write merges instead of overwriting the committed row.
  context.schedule('musicNote', 'u', [{ id: 'B', createdAtMs: 1, noteFolderIds: ['x'] }], { deletedIds: [] });
  assert.equal(timers.length, 1, 'only the committed stage starts automatic delivery');
  assert.deepEqual([...context.pending.get('u:musicNote').confirmedChangedIds], ['A']);

  replies.push({ conflict: true, revision: 20, itemCount: 2 });
  assert.equal(await runTimer(), 1200);
  assert.equal(published.length, 1);
  assert.deepEqual([...published[0].upserts.map((item) => item.id)], ['A'], 'unchanged-looking committed row is still sent');
  assert.equal(remoteReads.length, 1, '409 refreshes the shared revision');
  assert.ok(context.pending.has('u:musicNote'), 'conflict keeps the intent');

  replies.push({ revision: 21, itemCount: 2 });
  assert.equal(await runTimer(), 3000, 'bounded PREVIEW retry delay');
  assert.equal(published[1].baseRevision, 20);
  assert.equal(context.pending.has('u:musicNote'), false, 'ACK clears the intent');
  assert.equal(timers.length, 0);
});

test('folder commit hook stages only confirmed rows; shared folder delete patches locally', () => {
  const sync = source('src/services/userDomainSyncService.ts');
  const stage = sliceBetween(sync, 'export const stageCommittedMusicNoteMembershipDelta', '\naddV1MutationPostSuccessHook')
    .replace('export const', 'const');
  const calls = [];
  const context = {
    projectCatalogItemForSync: (_kind, item) => item,
    scheduleCatalogSnapshotPublishIfDirty: (...args) => calls.push(args),
  };
  runInNewContext(`${transpile(stage)}\nthis.stage = stageCommittedMusicNoteMembershipDelta;`, context);
  context.stage({ domain: 'musicNote', operation: 'folder-update', uid: 'u', documentIds: ['A'],
    syncItems: [{ id: 'A', uid: 'u' }, { id: 'Z', uid: 'u' }, { id: 'B', uid: 'other' }] });
  context.stage({ domain: 'musicNote', operation: 'save', uid: 'u', documentIds: ['C'], syncItems: [{ id: 'C' }] });
  assert.equal(calls.length, 1);
  assert.deepEqual([...calls[0][3].confirmedChangedIds], ['A']);

  const page = source('src/pages/FavoritesPage.tsx');
  assert.match(page, /commitMusicNoteFolderUpdates\(affectedIds, fallbackUpdates, 'folder-delete'\);\s*\/\/[^\n]*\n\s*patchMusicNoteFolderMoveLocally\(affectedIds, fallbackUpdates\);/);
  assert.doesNotMatch(page, /const syncItems = chunk\.slice\(0, 10\)/);
});

test('committed Music Note Catalog pending intent survives reload until server ACK', async () => {
  const engine = source('src/lib/userDataEngine.ts');
  const state = sliceBetween(engine, 'const catalogPublishTimers =', '\nlet catalogDbPromise');
  const delta = sliceBetween(engine, 'const stableItemHash', '\nconst publishRemoteCatalogDelta');
  const queue = sliceBetween(engine, 'const flushCatalogPendingPublishOnce521', '\nexport const getCatalogRenderBatchSize')
    .replace(/export const/g, 'const');
  const storage = new Map();
  const published = [];
  const makeContext = (dirty) => {
    let local = {
      schemaVersion: 4, authority: 'server', kind: 'musicNote', revision: 10,
      items: [{ id: 'A', firestoreId: 'A', createdAtMs: 2, noteFolderIds: ['old'] }],
      itemCount: 1, complete: true, generatedAtMs: 10,
    };
    const context = {
      console: { warn() {} }, Date, TextEncoder,
      setTimeout: () => 1,
      clearTimeout: () => {},
      localStorage: {
        getItem: (key) => storage.has(key) ? storage.get(key) : null,
        setItem: (key, value) => storage.set(key, String(value)),
        removeItem: (key) => storage.delete(key),
      },
      utf8Size: (value) => new TextEncoder().encode(value).length,
      CATALOG_MAX_ITEMS: 5000, CATALOG_DELTA_MAX_CHANGES: 5000, CATALOG_SCHEMA_VERSION: 4,
      normalizeCatalogItems: (_kind, items) => items.map((item) => ({
        id: item.id, firestoreId: item.firestoreId || item.id, createdAtMs: item.createdAtMs || 1,
        ...(item.noteFolderIds ? { noteFolderIds: [...item.noteFolderIds] } : {}),
      })),
      isValidSnapshot: (_kind, snapshot) => snapshot.itemCount === snapshot.items.length,
      makeCatalogMutationId: () => 'pending-recovery-test',
      isPreviewCatalogEnabled: () => true,
      catalogKey: (kind, uid) => `${uid}:${kind}`,
      readAdaptiveListIndexDirtyRevision: () => dirty,
      clearAdaptiveListIndexDirtyRevision: (_kind, revision) => { if (dirty === revision) dirty = 0; },
      readCatalogSnapshotFromLocalCache: async () => local,
      readKnownRemoteCatalogRevision: () => 0,
      readRemoteCatalogSnapshot: async () => local,
      publishRemoteCatalogDelta: async (_uid, body) => {
        published.push(body);
        return { revision: body.revision, itemCount: body.nextItemCount };
      },
      writeCatalogSnapshotToLocalCache: async (_kind, _uid, snapshot) => { local = snapshot; },
      noteServerMusicNoteCovers: () => {},
    };
    runInNewContext(`${transpile(titleEvidence + state + delta + queue)}
      this.schedule = scheduleCatalogSnapshotPublishIfDirty;
      this.pendingCount = getPendingCatalogPublishCount;
      this.flush = flushPendingCatalogPublishes;`, context);
    return context;
  };

  const firstTab = makeContext(1);
  firstTab.schedule('musicNote', 'owner', [
    { id: 'A', createdAtMs: 2, noteFolderIds: ['new'], rawLyrics: 'must-not-be-persisted' },
  ], { confirmedChangedIds: ['A'] });
  assert.equal(storage.size, 1, 'one compact pending record is persisted for the account/catalog');
  const [storageKey, raw] = [...storage.entries()][0];
  assert.equal(storageKey, 'soridraw_catalog_pending_v1:owner:musicNote');
  const saved = JSON.parse(raw);
  assert.equal(saved.dirtyRevision, 1);
  assert.deepEqual(Array.from(saved.confirmedChangedIds), ['A']);
  assert.equal(saved.sourceItems[0].rawLyrics, undefined, 'raw lyric content is not persisted');

  // Simulate a browser reload: in-memory maps and Firestore dirty counter reset,
  // while localStorage remains available to the new tab.
  const reloadedTab = makeContext(0);
  assert.equal(reloadedTab.pendingCount('owner'), 1, 'startup restores the durable intent');
  await reloadedTab.flush('owner');
  assert.equal(published.length, 1, 'restored intent publishes exactly one delta');
  assert.deepEqual(Array.from(published[0].upserts, (item) => item.id), ['A']);
  assert.deepEqual(Array.from(published[0].upserts[0].noteFolderIds), ['new']);
  assert.equal(storage.size, 0, 'successful ACK removes the persisted pending record');
  assert.equal(reloadedTab.pendingCount('owner'), 0);
});

// Fields this branch adds to the soridraw-media Worker projection. Removing them
// reproduces the currently deployed (pre-B) Worker until it is redeployed.
const B_BATCH_WORKER_FIELDS = ['noteFolderIds', 'noteFolderUpdatedAt', 'sharedNoteFolderUpdatedAt'];
const readWorkerMusicNoteFields = () => {
  const worker = source('cloudflare/media-worker/src/index.js');
  const list = sliceBetween(worker, 'const MUSIC_NOTE_CATALOG_FIELDS = [', '\n];');
  return [...list.matchAll(/'([^']+)'/g)].map((match) => match[1]);
};
// Same rule as the Worker's projectCatalogItem and its Firestore bootstrap select.
const projectLikeWorker = (fields, row) => Object.fromEntries(fields
  .filter((key) => row[key] !== undefined).map((key) => [key, row[key]]));

test('old soridraw-media Worker projection keeps My Note multi-folder membership and legacy single folders', () => {
  const newFields = readWorkerMusicNoteFields();
  for (const key of B_BATCH_WORKER_FIELDS) assert.ok(newFields.includes(key), `new Worker keeps ${key}`);
  const oldFields = newFields.filter((key) => !B_BATCH_WORKER_FIELDS.includes(key));
  assert.ok(oldFields.includes('musicNoteFolderIds') && oldFields.includes('noteFolderId'));

  const page = source('src/pages/FavoritesPage.tsx');
  const read = runInNewContext(`${transpile(sliceBetween(page, 'const getMyNoteFolderIdsFromSong =', '\nconst isFavoriteSoftRemoved'))}
    getMyNoteFolderIdsFromSong;`, {});
  const buildPatch = runInNewContext(`${transpile(sliceBetween(page, 'const buildMyNoteFolderMembershipPatch =', '\n  // Adds one My Note'))}
    buildMyNoteFolderMembershipPatch;`, { Date });
  const folders = [{ id: 'legacy', title: 'Legacy' }, { id: 'x', title: 'X' }];
  const ids = (row) => Array.from(read(row));

  // Existing single-folder song: adding a shortcut keeps the original folder as
  // primary, so app379 single-folder clients still show it where it was.
  const legacy = { id: 'A', uid: 'u', title: 'kept', noteFolderId: 'legacy', noteFolderTitle: 'Legacy' };
  assert.deepEqual(ids(legacy), ['legacy']);
  const added = { ...legacy, ...buildPatch([...ids(legacy), 'x'], folders) };
  assert.equal(added.noteFolderId, 'legacy');
  assert.equal(added.noteFolderTitle, 'Legacy');
  assert.deepEqual(Array.from(added.musicNoteFolderIds), Array.from(added.noteFolderIds));
  assert.deepEqual(ids(projectLikeWorker(oldFields, added)), ['legacy', 'x'], 'old Worker row keeps both folders via the alias');
  assert.deepEqual(ids(projectLikeWorker(newFields, added)), ['legacy', 'x']);

  // Removing the last shortcut stays unassigned on the old Worker; the legacy
  // primary is cleared too, so it is not resurrected.
  const cleared = { ...added, ...buildPatch([], folders) };
  assert.equal(cleared.noteFolderId, null);
  assert.deepEqual(ids(projectLikeWorker(oldFields, cleared)), []);

  // Legacy Catalog rows written before this change keep their single folder.
  assert.deepEqual(ids(projectLikeWorker(oldFields, { id: 'L', noteFolderId: 'legacy' })), ['legacy']);
  // An app379 client that later moves only noteFolderId never loses membership.
  assert.deepEqual(ids(projectLikeWorker(oldFields, { ...added, noteFolderId: 'y' })), ['legacy', 'x', 'y']);
});

test('folder delete keeps songs: default fallback only when the last My Note shortcut is removed', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const block = sliceBetween(page, "await persistMusicNoteFolders(mode, nextFolders, { immediate: true });", "setMusicNoteFolderDeleteArgs(null);");
  assert.match(block, /const nextIds = remaining\.length > 0 \? remaining : \['default'\];/);
  assert.match(block, /if \(!existing\.includes\(folder\.id\)\) return \[\];/, 'unrelated songs are not rewritten');
  assert.doesNotMatch(block, /deleteDoc|batch\.delete/, 'folder delete never deletes songs');
});

test('folder Catalog commit resolves rows from server-search/page sources outside favoritesStore', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const commit = sliceBetween(page, 'const commitMusicNoteIndividualFolderPatches =', '\n  // Adds one My Note');
  assert.match(commit, /exactById\.get\(id\)/);
  assert.match(commit, /activeFavoriteSource\.find/);
  assert.match(commit, /favorites\.find/);
});
test('committed Catalog intent survives Worker failure and settles on an old-Worker ACK', async () => {
  const engine = source('src/lib/userDataEngine.ts');
  const state = sliceBetween(engine, 'const catalogPublishTimers =', '\nlet catalogDbPromise');
  const delta = sliceBetween(engine, 'const stableItemHash', '\nconst publishRemoteCatalogDelta');
  const queue = sliceBetween(engine, 'const flushCatalogPendingPublishOnce521', '\nexport const getCatalogRenderBatchSize')
    .replace(/export const/g, 'const');
  const storage = new Map();
  let failures = 1;
  const published = [];
  let local = {
    schemaVersion: 4, authority: 'server', kind: 'musicNote', revision: 10,
    items: [{ id: 'A', firestoreId: 'A', createdAtMs: 2, musicNoteFolderIds: ['old'] }],
    itemCount: 1, complete: true, generatedAtMs: 10,
  };
  const context = {
    console: { warn() {} }, Date, TextEncoder,
    setTimeout: () => 1, clearTimeout: () => {},
    localStorage: {
      getItem: (key) => storage.has(key) ? storage.get(key) : null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
    utf8Size: (value) => new TextEncoder().encode(value).length,
    CATALOG_MAX_ITEMS: 5000, CATALOG_DELTA_MAX_CHANGES: 5000, CATALOG_SCHEMA_VERSION: 4,
    normalizeCatalogItems: (_kind, items) => items.map((item) => ({ ...item })),
    isValidSnapshot: (_kind, snapshot) => snapshot.itemCount === snapshot.items.length,
    makeCatalogMutationId: () => 'old-worker-ack',
    isPreviewCatalogEnabled: () => true,
    catalogKey: (kind, uid) => `${uid}:${kind}`,
    readAdaptiveListIndexDirtyRevision: () => 0,
    clearAdaptiveListIndexDirtyRevision: () => {},
    readCatalogSnapshotFromLocalCache: async () => local,
    readKnownRemoteCatalogRevision: () => 0,
    readRemoteCatalogSnapshot: async () => local,
    publishRemoteCatalogDelta: async (_uid, body) => {
      published.push(body);
      if (failures-- > 0) throw new Error('worker unavailable');
      // The deployed Worker's ACK shape is unchanged: revision + itemCount.
      return { revision: body.revision, itemCount: body.nextItemCount, duplicate: false };
    },
    writeCatalogSnapshotToLocalCache: async (_kind, _uid, snapshot) => { local = snapshot; },
    noteServerMusicNoteCovers: () => {},
  };
  runInNewContext(`${transpile(titleEvidence + state + delta + queue)}
    this.schedule = scheduleCatalogSnapshotPublishIfDirty;
    this.pendingCount = getPendingCatalogPublishCount;
    this.flush = flushPendingCatalogPublishes;`, context);

  // Dirty counter is 0 (memory reset); stage through the persisted path directly.
  storage.set('soridraw_catalog_pending_v1:owner:musicNote', JSON.stringify({
    kind: 'musicNote', uid: 'owner', dirtyRevision: 3, confirmedChangedIds: ['A'],
    sourceItems: [{ id: 'A', firestoreId: 'A', createdAtMs: 2, noteFolderIds: ['new', 'x'], musicNoteFolderIds: ['new', 'x'] }],
    options: { deletedIds: [] },
  }));
  await context.flush('owner').catch(() => {});
  assert.equal(published.length, 1);
  assert.equal(storage.size, 1, 'a failed Worker call keeps the committed local change');
  assert.equal(context.pendingCount('owner'), 1);

  await context.flush('owner');
  assert.equal(published.length, 2);
  assert.deepEqual(Array.from(published[1].upserts[0].musicNoteFolderIds), ['new', 'x']);
  assert.equal(storage.size, 0, 'ACK clears the persisted intent');
  assert.deepEqual(Array.from(local.items[0].musicNoteFolderIds), ['new', 'x']);
});

test('Color outbox and receipts preserve reset, account scope and the newest click', () => {
  const saved = new Map();
  const localStorage = {
    get length() { return saved.size; },
    key: (i) => [...saved.keys()][i] ?? null,
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, String(value)),
    removeItem: (key) => saved.delete(key),
  };
  const load = (name, extra = {}) => {
    const exports = {};
    const script = ts.transpileModule(source('src/lib/' + name + '.ts'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText;
    runInNewContext(script, { exports, localStorage, console, ...extra });
    return exports;
  };

  const outbox = load('colorPendingOutbox');
  const first = outbox.stageColorPending('owner', 'musicNote', 'note-a', 'red');
  const reset = outbox.stageColorPending('owner', 'musicNote', 'note-a', 'gray');
  const newest = outbox.stageColorPending('owner', 'musicNote', 'note-a', 'red');
  assert.equal(outbox.acknowledgeColorPending('owner', 'musicNote', first), false);
  assert.equal(outbox.acknowledgeColorPending('owner', 'musicNote', reset), false);
  assert.equal(load('colorPendingOutbox').readColorPending('owner', 'musicNote', 'note-a').token, newest.token);
  assert.equal(outbox.readColorPending('other', 'musicNote', 'note-a'), null);
  assert.equal(outbox.acknowledgeColorPending('owner', 'musicNote', newest), true);
  assert.equal(outbox.listColorPending('owner', 'musicNote').length, 0);

  const receipts = load('libraryColorReceipts');
  const key = 'workspace:colorTags:track-a:0';
  receipts.rememberLibraryColorReceipts('owner', 20, [{ key, scope: 'workspace', color: 'gray' }], 'remote');
  receipts.rememberLibraryColorReceipts('owner', 19, [{ key, scope: 'workspace', color: 'red' }], 'remote');
  assert.equal(receipts.confirmMatchingLibraryWorkspaceReceipts('owner', [{ id: 'track-a' }]).length, 0);
  assert.equal(receipts.readLibraryColorReceipts('owner')[key].color, 'gray');
  assert.equal(receipts.readLibraryColorReceipts('other')[key], undefined);
  assert.equal(receipts.confirmMatchingLibraryWorkspaceReceipts('owner', [{ id: 'track-a', colorTags: { 0: null } }])[0], key);
  assert.equal(receipts.readLibraryColorReceipts('owner')[key], undefined);


  const playlistKey = 'playlist:folder-a:item-a';
  receipts.rememberLibraryColorReceipts('owner', 100, [
    { key, scope: 'workspace', color: 'red' },
    { key: playlistKey, scope: 'playlist', color: 'red' },
  ], 'local');
  assert.equal(receipts.confirmMatchingLibraryWorkspaceReceipts('owner', [
    { id: 'track-a', colorTags: { 0: 'blue' }, updatedAt: 99 },
  ]).length, 0);
  assert.equal(receipts.confirmMatchingLibraryWorkspaceReceipts('owner', [
    { id: 'track-a', updatedAt: 101 },
  ]).length, 0);
  assert.equal(receipts.confirmMatchingLibraryWorkspaceReceipts('owner', [
    { id: 'track-a', colorTags: { 0: 'blue' }, updatedAt: 101 },
  ], new Set([key])).length, 0);
  assert.equal(receipts.confirmMatchingLibraryWorkspaceReceipts('owner', [
    { id: 'track-a', colorTags: { 0: 'blue' }, updatedAt: { toMillis: () => 101 } },
  ])[0], key);
  assert.equal(receipts.confirmMatchingLibraryPlaylistReceipts('owner', 'folder-b', [
    { id: 'item-a', colorTag: 'blue', updatedAt: 101 },
  ]).length, 0);
  assert.equal(receipts.confirmMatchingLibraryPlaylistReceipts('owner', 'folder-a', [
    { id: 'item-a', updatedAt: 101 },
  ]).length, 0);
  assert.equal(receipts.confirmMatchingLibraryPlaylistReceipts('owner', 'folder-a', [
    { id: 'item-a', colorTag: 'blue', colorUpdatedAtMs: 101 },
  ], new Set([playlistKey])).length, 0);
  assert.equal(receipts.confirmMatchingLibraryPlaylistReceipts('owner', 'folder-a', [
    { id: 'item-a', colorTag: 'blue', colorUpdatedAtMs: 101 },
  ])[0], playlistKey);
  receipts.rememberLibraryColorReceipts('owner', 102, [
    { key: playlistKey, scope: 'playlist', color: 'gray' },
  ], 'remote');
  assert.equal(receipts.confirmMatchingLibraryPlaylistReceipts('owner', 'folder-a', [
    { id: 'item-a', colorTag: null },
  ])[0], playlistKey);

  const events = [];
  const recovery = load('colorLocalRecovery', {
    window: { dispatchEvent: (event) => events.push(event) },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init.detail; } },
  });
  localStorage.setItem('soridraw.favoriteColorTags.owner', JSON.stringify({ 'note-a': 'gray' }));
  assert.equal(recovery.applyInspectedColorsToDevice('owner', 'soridraw.favoriteColorTags', {
    'note-a': 'red', 'note-b': 'blue', rejected: 'invalid',
  }), 1);
  assert.deepEqual(JSON.parse(localStorage.getItem('soridraw.favoriteColorTags.owner')), {
    'note-a': 'gray', 'note-b': 'blue',
  });
  assert.equal(events[0].detail.uid, 'owner');
  assert.equal(localStorage.getItem('soridraw.favoriteColorTags.other'), null);
});

test('Music Note and Library preserve device colors when an old Catalog omits color fields', () => {
  const favorite = source('src/pages/FavoritesPage.tsx');
  const library = source('src/pages/SunoLibraryPage.tsx');
  const getNote = runInNewContext(transpile(favorite.slice(
    favorite.indexOf('  const hasConfirmedFavoriteColor'),
    favorite.indexOf('  const getFavoriteColorHex'),
  )) + '\ngetFavoriteColorValue;', {
    favoriteColorMap: { 'note-a': 'blue' },
    FAVORITE_COLOR_OPTIONS: ['gray', 'blue', 'red'].map((value) => ({ value })),
    favoriteLocalColorHoldRef: { current: new Map() },
    favoriteRemoteColorRef: { current: new Map() },
    pendingFavoriteColorIdsRef: { current: new Set() },
  });
  assert.equal(getNote({ id: 'note-a' }), 'blue');
  assert.equal(getNote({ id: 'note-a', favoriteColorTag: null, colorTag: 'red' }), 'gray');
  assert.equal(getNote({ id: 'note-a', colorTag: 'red' }), 'red');

  const getWorkspace = runInNewContext(transpile(library.slice(
    library.indexOf('  const getWorkspaceItemColor'),
    library.indexOf('  const isWorkspaceItemVisible'),
  )) + '\ngetWorkspaceItemColor;', {
    getWorkspaceColorField: () => 'colorTags',
    getWorkspaceColorKey: () => 'workspace:colorTags:track-a:0',
    workspaceLocalColorMap: { 'workspace:colorTags:track-a:0': 'blue' },
    workspaceLocalColorHoldRef: { current: new Map() },
    remoteWorkspaceColorRef: { current: new Map() },
    pendingWorkspaceColorKeysRef: { current: new Set() },
  });
  assert.equal(getWorkspace({ id: 'track-a' }, 0), 'blue');
  assert.equal(getWorkspace({ id: 'track-a', colorTags: { 0: null } }, 0), 'gray');
  assert.equal(getWorkspace({ id: 'track-a', colorTags: { 0: 'red' } }, 0), 'red');
});

test('Music Note retires confirmed previews and shows newer colors without remounting', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const getterStart = page.indexOf('  const hasConfirmedFavoriteColor');
  const getter = page.slice(getterStart < 0 ? page.indexOf('  const getFavoriteColorValue') : getterStart,
    page.indexOf('  const getFavoriteColorHex'));
  const effectBody = page.indexOf('    // Absence of a color field in a legacy/R2 Catalog summary');
  const effect = page.slice(page.lastIndexOf('  useEffect(', effectBody),
    page.indexOf('\n\n  useEffect(', effectBody));
  const remote = new Map([['note-a', { color: 'red', version: 10 }]]);
  const pending = new Set();
  const ctx = {
    favorites: [], useEffect: (effect) => effect(),
    user: { uid: 'owner' }, favoriteColorHydratedUid: 'owner', favoriteColorSyncTick: 0,
    favoriteRemoteColorRef: { current: remote }, favoriteLocalColorHoldRef: { current: new Map() },
    pendingFavoriteColorIdsRef: { current: pending }, favoriteColorDirtyRef: { current: false },
    favoriteColorMap: { 'note-a': 'red' },
    FAVORITE_COLOR_OPTIONS: ['gray', 'red', 'blue', 'green'].map(value => ({ value })),
    setFavoriteColorMap: (update) => { ctx.favoriteColorMap = update(ctx.favoriteColorMap); },
  };
  const [getColor, merge] = runInNewContext(transpile(getter + '\nconst merge = () => {\n' + effect + '\n};')
    + '\n[getFavoriteColorValue, merge];', ctx);
  const row = (favoriteColorTag, updatedAtMs) => ({ id: 'note-a', favoriteColorTag, updatedAtMs });
  const stale = row('blue', 9);
  ctx.favorites = [stale];
  merge();
  assert.equal(getColor(stale), 'red');
  ctx.favorites = [{ id: 'note-a', updatedAtMs: 11 }];
  merge();
  assert.equal(remote.has('note-a'), true, 'old Catalog omissions do not retire a preview');

  pending.add('note-a');
  ctx.favoriteColorMap['note-a'] = 'red';
  const newer = row('blue', 12);
  ctx.favorites = [newer];
  merge();
  assert.equal(getColor(newer), 'red', 'a click awaiting its own ACK stays visible');
  assert.equal(remote.has('note-a'), true);
  pending.delete('note-a');

  merge();
  assert.equal(remote.has('note-a'), false, 'a newer committed color retires a missed preview');
  assert.equal(getColor(newer), 'blue');
  remote.set('note-a', { color: 'gray', version: 20 });
  ctx.favorites = [row(null, 20)];
  merge();
  assert.equal(remote.has('note-a'), false, 'an explicit matching reset retires the preview');
  assert.equal(getColor(row('green', 21)), 'green', 'subsequent committed colors appear without remounting');
});

test('Music Note ACK releases the local color before an older client commits a different color', async () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const helper = page.indexOf('  const hasConfirmedFavoriteColor');
  const getter = page.slice(helper < 0 ? page.indexOf('  const getFavoriteColorValue') : helper,
    page.indexOf('  const getFavoriteColorHex'));
  const saveStart = page.indexOf('  const syncFavoriteColorsOnExit =');
  const save = page.slice(saveStart, page.indexOf('\n\n  useEffect(', saveStart));
  const uid = 'owner';
  const intent = { key: 'note-a', color: 'red', token: 'click-red' };
  const selected = { 'note-a': 'red' };
  const durable = new Map([['note-a', intent]]);
  const pending = new Set(['note-a']);
  const requests = [];
  const [getColor, flush] = runInNewContext(transpile(getter + '\n' + save)
    + '\n[getFavoriteColorValue, syncFavoriteColorsOnExit];', {
    FAVORITE_COLOR_OPTIONS: ['gray', 'red', 'blue'].map(value => ({ value })),
    favoriteColorMap: selected, favoriteColorMapRef: { current: selected },
    favoriteLocalColorHoldRef: { current: new Map([['note-a', 'red']]) },
    favoriteRemoteColorRef: { current: new Map() },
    pendingFavoriteColorIdsRef: { current: pending }, favoriteColorDirtyRef: { current: true },
    favoriteColorsAutoSyncingRef: { current: false }, favoriteColorAutoRetryRef: { current: 0 },
    auth: { currentUser: { uid } }, favoriteUserRef: { current: { uid } },
    favoritesRef: { current: [{ id: 'note-a' }] }, favoriteColorBaselineRef: { current: '' },
    serializeColorMap: JSON.stringify, setFavoriteColorSyncTick: () => {},
    updateFavorite: async (id, fields) => requests.push([id, fields.favoriteColorTag]),
    readColorPending: (_uid, _scope, key) => durable.get(key),
    acknowledgeColorPending: (_uid, _scope, entry) => durable.delete(entry.key),
  });
  assert.equal(getColor({ id: 'note-a', favoriteColorTag: null }), 'red');
  await flush();
  assert.deepEqual(requests, [['note-a', 'red']]);
  assert.equal(durable.has('note-a'), false);
  assert.equal(pending.has('note-a'), false);

  // An older client sends only the canonical update, without a color preview.
  assert.equal(getColor({ id: 'note-a', favoriteColorTag: 'blue' }), 'blue',
    'a committed color from an older client replaces the acknowledged local click');
});

test('Library color previews retain the preceding Music Note save for a reconnecting device', async () => {
  const service = source('src/services/userDomainSyncService.ts');
  const publisher = service.slice(service.indexOf('export const COLOR_SELECTION_SYNC_EVENT'),
    service.indexOf('const RECENT_SONGS_SYNC_EVENT')).replaceAll('export ', '');
  const receiver = service.slice(service.indexOf('const normalizeSignal ='),
    service.indexOf("  // 'edit-preview' is a live draft")) + '};';
  const signals = [];
  const events = [];
  const versions = new Map();
  const pending = new Map();
  const auth = { currentUser: { uid: 'owner' } };
  let device = 'pc';
  const [publish, dispatch] = runInNewContext(transpile(publisher + '\n' + receiver)
    + '\n[publishColorSelectionPreview, dispatchSignal];', {
    auth, realtimeDb: {}, MAX_SYNC_ITEM_JSON_CHARS: 24_000, MAX_DOCUMENT_IDS: 10,
    // Same semantics as src/lib/studioHeartConflictRecovery.ts.
    isUnconfirmedStudioHeartPreview: (op) => op === 'heart-preview-save' || op === 'heart-preview-unsave',
    shouldApplyStudioHeartSignalOnAttach: (op, retained) => !(retained && (op === 'heart-preview-save' || op === 'heart-preview-unsave')),
    MUSIC_NOTE_SYNC_EVENT: 'music-note', MUSIC_NOTE_REMOTE_VERSION_BASE: 'remote',
    MUSIC_NOTE_LOCAL_VERSION_BASE: 'local',
    ref: (_db, path) => path,
    getDeviceId: () => device,
    runTransaction: async (path, mutate) => {
      assert.equal(path, 'userSync/owner/musicNote');
      signals.push(mutate(signals.at(-1)));
    },
    scopedVersionKey: (base, uid) => base + ':' + uid,
    readLocalNumber: (key) => versions.get(key) || 0,
    writeLocalNumberMax: (key, version) => versions.set(key, Math.max(versions.get(key) || 0, version)),
    rememberMusicNotePendingSignal: (uid, signal) => pending.set(uid, signal),
    readColorPending: () => null,
    readCatalogSnapshotFromLocalCache: async () => null,
    rememberLibraryColorReceipts: (_uid, _version, changes) => changes,
    window: { dispatchEvent: (event) => events.push(event) },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init.detail; } },
  });
  const v1 = {
    at: 10, version: 10, originDeviceId: 'pc', operation: 'save',
    affectedCount: 1, documentIds: ['note-a'], truncated: false,
    itemJson: JSON.stringify({ id: 'note-a', title: 'Saved song' }),
  };
  signals.push(v1);
  const changes = Array.from({ length: 32 }, (_, i) => ({ scope: 'workspace', key: 'track-' + i, color: 'purple' }));
  await publish('other', changes);
  assert.equal(signals.length, 1);
  await publish('owner', [...changes, { scope: 'invalid', key: 'bad', color: 'red' }]);
  const previews = signals.slice(1);
  assert.deepEqual(previews.map((signal) => signal.affectedCount), [30, 2]);
  assert.ok(previews[1].version > previews[0].version);
  assert.deepEqual(previews.flatMap((signal) => JSON.parse(signal.itemJson).changes), changes);

  device = 'phone';
  dispatch('owner', 'musicNote', previews[1], true);
  assert.equal(events[0]?.type, 'music-note', 'replay the saved note before showing a retained color');
  assert.equal(events[0].detail.version, v1.version);
  assert.equal(events[0].detail.documentIds[0], 'note-a');
  assert.deepEqual(JSON.parse(events[0].detail.itemJson), { id: 'note-a', title: 'Saved song' });
  assert.equal(pending.get('owner').version, v1.version, 'recover even when the App listener mounts after RTDB');
  assert.equal(versions.get('remote:owner'), v1.version, 'the preview must not move the canonical watermark');
  assert.equal(versions.has('local:owner'), false);
  dispatch('owner', 'musicNote', previews[1], true);
  assert.equal(events.filter((event) => event.type === 'music-note').length, 1);

  const oldPreview = {
    ...previews[1], itemJson: JSON.stringify({ __colorSelectionPreviewV1: true, changes: changes.slice(0, 1) }),
  };
  device = oldPreview.originDeviceId;
  dispatch('legacy', 'musicNote', oldPreview, true);
  const gap = pending.get('legacy');
  assert.equal(gap.operation, 'color-preview-gap');
  assert.equal(gap.documentIds.length, 0);
  assert.equal(gap.truncated, true);
  assert.equal(versions.has('local:legacy'), false);

  signals.length = 0;
  await publish('owner', changes.slice(0, 1));
  dispatch('no-predecessor', 'musicNote', signals[0], true);
  assert.equal(pending.has('no-predecessor'), false, 'no catch-up when the publisher saw an empty path');

  signals.length = 0;
  signals.push({ ...v1, itemJson: JSON.stringify({ title: 'x'.repeat(23_950) }) });
  await publish('owner', changes);
  const bounded = JSON.parse(signals.at(-1).itemJson).musicNoteSignal;
  assert.equal(bounded.operation, 'color-preview-gap');
  assert.equal(bounded.version, v1.version, 'oversized rows keep the actual predecessor watermark');
  assert.equal(bounded.itemJson, undefined);
  assert.ok(signals.every((signal) => signal.itemJson.length <= 24_000));
});
