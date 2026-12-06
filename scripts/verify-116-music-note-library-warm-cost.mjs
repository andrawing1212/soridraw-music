import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync('src/App.tsx', 'utf8');
const library = readFileSync('src/pages/SunoLibraryPage.tsx', 'utf8');
const recentSongsGate = readFileSync('src/lib/recentSongsSyncGate.ts', 'utf8');
const version = JSON.parse(readFileSync('public/app-version.json', 'utf8'));

const fail = (message) => { throw new Error(`[116-AUDIT] ${message}`); };
const appVersion = Number(version.version);
if (!Number.isFinite(appVersion) || appVersion < 115) fail('audit requires app version 115 or newer');

const functionBlock = (source, signature, label) => {
  const start = source.indexOf(signature);
  if (start < 0) fail(`${label} missing: ${signature}`);
  const brace = source.indexOf('{', start);
  if (brace < 0) fail(`${label} body missing`);
  let depth = 0;
  let quote = '';
  let escaped = false;
  let comment = '';
  for (let i = brace; i < source.length; i += 1) {
    const c = source[i];
    const n = source[i + 1];
    if (comment === 'line') { if (c === '\n') comment = ''; continue; }
    if (comment === 'block') { if (c === '*' && n === '/') { comment = ''; i += 1; } continue; }
    if (quote) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '/' && n === '/') { comment = 'line'; i += 1; continue; }
    if (c === '/' && n === '*') { comment = 'block'; i += 1; continue; }
    if ('"\'`'.includes(c)) { quote = c; continue; }
    if (c === '{') depth += 1;
    if (c === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  fail(`${label} unterminated`);
};

// Music Note warm-entry protection. Check the current semantic contract instead of
// pinning this audit to one historical helper/wrapper name.
for (const marker of [
  'SORIDRAW_937_MUSIC_NOTE_REFRESH_VERSION_GATE',
  'SORIDRAW_935_RECENT_VERSION_SYNC_ONLY',
  'SORIDRAW_932_REFRESH_ROOT_WRITE_AND_SECTION_ROUTE_GATE',
  'SORIDRAW_927_MONOTONIC_SECTION_VERSION_AND_OP_TRACE',
  'SORIDRAW_921_FIRESTORE_COST_HARDENING',
  'SORIDRAW_MUSIC_NOTE_NORMALIZATION_STAGE1_1030',
  'SORIDRAW_MUSIC_NOTE_STAGE1_PAGE_SIZED_CACHE_REUSE_1030B',
]) {
  if (!app.includes(marker)) fail(`App protection marker missing: ${marker}`);
}
for (const required of [
  'musicNoteCacheNeedsBoundedVerification',
  'cachedFavoriteCount < FAVORITES_PAGE_SIZE',
  "markCacheDiagnostic('musicNote', 'CACHE', 0)",
]) assert.ok(app.includes(required), `Music Note warm-cache guard missing: ${required}`);

const musicVerifyStart = app.indexOf('const musicNoteCacheNeedsBoundedVerification =');
if (musicVerifyStart < 0) fail('Music Note bounded verification condition missing');
const musicVerifyEnd = app.indexOf(';', musicVerifyStart);
if (musicVerifyEnd <= musicVerifyStart) fail('Music Note bounded verification condition unterminated');
const musicVerifyCondition = app.slice(musicVerifyStart, musicVerifyEnd + 1);
assert.ok(
  musicVerifyCondition.includes('cachedFavoriteCount < FAVORITES_PAGE_SIZE'),
  'Music Note small/partial cache no longer uses bounded verification',
);
for (const forbidden of [
  'knownFavoriteCount > cachedCount',
  'knownFavoriteCount > cachedFavoriteCount',
]) {
  assert.ok(!musicVerifyCondition.includes(forbidden), `Music Note page-sized cache would reread on reload: ${forbidden}`);
}
assert.ok(
  !app.includes("scheduleListBundleWrite('musicNote', currentUser.uid, cachedFavs"),
  'Music Note normal entry can republish cached list to server',
);

// Recent Songs warm state is now guarded by a pure predicate that also honors
// unacknowledged RTDB invalidation signals. Preserve the same zero-read warm path
// without pinning this audit to the older inline hasLocalState implementation.
const recent = functionBlock(app, 'const runRecentSongsServerSyncIfNeeded = () =>', 'Recent Songs version gate');
for (const required of [
  'const latestCache = loadRecentSongsCache(user.uid)',
  'const remoteVersion = Number((cachedProfile as any)?.syncVersions?.recentSongs || 0)',
  'const localVersion = readRecentSongsLocalVersion(user.uid)',
  'const pendingSignalVersion = readRecentSongsPendingSignalVersion(user.uid)',
  'const acknowledgedSignalVersion = readRecentSongsAcknowledgedSignalVersion(user.uid)',
  // #1588: the recovery fence / one-time retained-draft gap can force ONE read;
  // an unchanged warm cache still resolves to zero reads.
  'const needsServerRead = hasRecentSongsCacheRecoveryFence(user.uid) || unverifiedRetainedGap || needsRecentSongsServerRead({',
  'Boolean(latestCache?.history?.length)',
  'hasLocalCache: hasVerifiedVisibleCache',
  'profileVersion: remoteVersion',
  'localDocumentVersion: localVersion',
  'pendingSignalVersion',
  'acknowledgedSignalVersion',
  'if (!needsServerRead)',
  "markCacheDiagnostic('recentSongs', 'CACHE', 0, 0)",
  'void getDocFromServer(ref)',
]) assert.ok(recent.includes(required), `Recent Songs warm guard missing: ${required}`);
assert.ok(recent.indexOf('if (!needsServerRead)') < recent.indexOf('void getDocFromServer(ref)'), 'Recent Songs server read precedes cache escape');
for (const required of [
  '!gate.hasLocalCache',
  // #1588: a profile/doc pair already checked against Firestore is not reread.
  'gate.profileVersion > Math.max(gate.localDocumentVersion, gate.verifiedProfileVersion || 0)',
  'gate.pendingSignalVersion > gate.acknowledgedSignalVersion',
]) assert.ok(recentSongsGate.includes(required), `Recent Songs pure gate missing: ${required}`);

const recentPersist = functionBlock(app, 'const persistRecentSongsDocument = async', 'Recent Songs mutation helper');
assert.ok(recentPersist.includes("'syncVersions.recentSongs': syncVersion"), 'Recent Songs mutation no longer publishes version signal');
assert.ok(recentPersist.includes('await setDoc(ref'), 'Recent Songs mutation helper no longer persists content');

// user_structures / section custom is monotonic: equal/older signal cannot re-read.
for (const required of [
  'const cacheVersionMatches = localVersion > 0 && (remoteVersion <= 0 || localVersion >= remoteVersion)',
  'sessionVerifiedVersion >= remoteVersion',
  'cachedProfileSectionVersion',
  'refreshIfVersionChanged(cachedProfileSectionVersion)',
]) assert.ok(app.includes(required), `user_structures monotonic guard missing: ${required}`);
for (const forbidden of [
  'localVersion === remoteVersion',
  'sessionVerifiedVersion === remoteVersion',
  'localVersion === version) || sessionVerifiedVersion === version',
]) assert.ok(!app.includes(forbidden), `stale equality refetch guard returned: ${forbidden}`);

// App refresh itself cannot mutate users/{uid}; presence remains RTDB-owned.
const rootSessionSync = functionBlock(app, 'const syncSessionFieldsOnce = async () =>', 'root refresh users guard');
for (const forbidden of ['updateDoc(', 'setDoc(', 'addDoc(', 'deleteDoc(']) {
  assert.ok(!rootSessionSync.includes(forbidden), `refresh root users guard writes Firestore: ${forbidden}`);
}
assert.ok(app.includes('void syncSessionFieldsOnce();'), 'root users listener guard call missing');
assert.ok(app.includes('unsubUserDoc = onSnapshot(userRef'), 'root users authority listener missing');
assert.ok(app.includes('startUserPresence'), 'RTDB presence path missing');

// Library warm durable cache + same-SPA session re-entry.
for (const marker of [
  'SORIDRAW_030_LIBRARY_WARM_CACHE_ZERO_REMOTE',
  'SORIDRAW_900_LIBRARY_SESSION_CACHE',
  'SORIDRAW_921_FIRESTORE_COST_HARDENING',
  'SORIDRAW_LIBRARY_FULL_CATALOG_AUTHORITY_1051',
]) assert.ok(library.includes(marker), `Library protection marker missing: ${marker}`);

const librarySession = functionBlock(library, 'const startLibraryWorkspaceSession = (uid: string)', 'Library workspace session');
for (const required of [
  'if (libraryWorkspaceSession?.uid === uid && libraryWorkspaceSession.started)',
  'return libraryWorkspaceSession',
  'const durableTracks = await readLibraryWorkspaceTrackCacheFromIndexedDb(uid)',
  'if (durableTracks !== null)',
  "markCacheDiagnostic('library', 'CACHE', 0)",
  'const localVersion = readLibraryBundleLocalSyncVersion(uid)',
  'const remoteVersion = readRemoteLibraryVersion()',
  'const warmCacheIsCurrent = localVersion > 0 && (remoteVersion <= 0 || localVersion >= remoteVersion)',
  'if (warmCacheIsCurrent) return',
  'if (readRemoteLibraryVersion() > readLibraryBundleLocalSyncVersion(uid))',
]) assert.ok(librarySession.includes(required), `Library warm guard missing: ${required}`);
assert.ok(!librarySession.includes('onSnapshot(pageQuery'), 'Library reintroduced Firestore page listener');
assert.ok(!librarySession.includes('getDocs(tracksRef)'), 'Library reintroduced unbounded cold bootstrap');
assert.ok(!librarySession.includes('query(tracksRef)'), 'Library reintroduced unbounded fallback query');

const librarySubscribe = functionBlock(library, 'const subscribeLibraryWorkspaceSession = (', 'Library page subscribe');
assert.ok(librarySubscribe.includes('const session = startLibraryWorkspaceSession(uid)'), 'Library page no longer reuses module session');

console.log('116_MUSIC_NOTE_LIBRARY_WARM_COST_AUDIT=PASS');
console.log('MUSIC_NOTE_WARM_REENTRY=PAGE_SIZED_CACHE_REUSED_AND_NORMAL_ENTRY_NO_SERVER_REPUBLISH');
console.log('RECENT_SONGS_WARM_GETDOC_FROM_SERVER=0_BY_VERSION_GUARD');
console.log('USER_STRUCTURES_WARM_GETDOC=0_UNLESS_NEWER_PROFILE_VERSION');
console.log('LIBRARY_WARM_REENTRY_SERVER_READ=0_BY_DURABLE_AND_SESSION_GUARDS');
console.log('ROOT_REFRESH_USERS_WRITE=0_BY_CODE_GUARD');
console.log('RUNTIME_CACHE_LIVE=REQUIRES_PREVIEW_DEPLOY_AND_USER_TEST');
console.log('NO_PRODUCT_CODE_CHANGE=true');
console.log('NO_DEPLOYMENT=true');
