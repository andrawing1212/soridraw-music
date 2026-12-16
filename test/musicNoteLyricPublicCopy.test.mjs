import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

// P1: a saved lyric on a public Music Note song refreshes the Explore public copy
// through the SAME call/body as the existing public-settings title save, using the
// sharing options just read from the live track. Every unsafe or unknown case defers
// (Firestore lyric save stays committed, no retry, no public-setting change).

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const transpile = (code) => ts.transpileModule(code, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const page = source('src/pages/FavoritesPage.tsx');
const service = source('src/services/explorePublicationService.ts');

const sliceBlock = (text, marker, terminator = '\n  };') => {
  const start = text.indexOf(marker);
  assert.notEqual(start, -1, marker);
  const end = text.indexOf(terminator, start);
  assert.notEqual(end, -1, marker + ' end');
  return text.slice(start, end + terminator.length);
};

test('service: the reused publish call sends exactly sourceType/sourceId + the three sharing options it is given', async () => {
  const fn = sliceBlock(service, 'export const publishExploreMusicNoteTitleAndOptions428 = async', '\n};').replace(/^export /, '');
  const calls = [];
  const exports = {};
  runInNewContext(transpile(fn + '\nexports.publish = publishExploreMusicNoteTitleAndOptions428;'), {
    exports, String, Boolean, JSON, Object, Array,
    ExploreApiError: class extends Error {},
    requestExplore: async (_user, path, init) => { calls.push({ path, init }); return { data: { trackId: 'music_note_owner_song', allowNextSongApply: false, allowFollowerSave: true, profilePinned: true } }; },
    getMusicNoteTrackId: (uid, id) => `music_note_${uid}_${id}`,
    patchPublicationStateBySourceId: () => {}, upsertExploreFeedSessionCacheRow: () => {},
    upsertExplorePublicProfileFirstViewTrack: () => {}, publishPublicationSyncBestEffort: async () => {},
  });
  const live = { status: 'public', registered: true, trackId: 'music_note_owner_song', allowNextSongApply: false, allowFollowerSave: true, profilePinned: true };
  await exports.publish({ uid: 'owner' }, 'song', live);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, '/v1/publications');
  assert.equal(calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    sourceType: 'music_note', sourceId: 'song', allowNextSongApply: false, allowFollowerSave: true, profilePinned: true,
  }, 'no visibility, title or other publication field is sent');
  // A non-public state never sends anything.
  await exports.publish({ uid: 'owner' }, 'song', { ...live, status: 'private' });
  await exports.publish({ uid: 'owner' }, 'song', { ...live, registered: false });
  assert.equal(calls.length, 1);
});

test('wiring: lyric public copy reuses the exact function of the existing public-settings title save', () => {
  assert.match(page, /publishExploreMusicNoteTitleAndOptions428\(user,sourceId,\{\.\.\.state,\.\.\.options,status:'public',registered:true\}\)/,
    'existing public-settings title save call is unchanged');
  const once = sliceBlock(page, '  const publishMusicNoteLyricPublicCopyOnce=async(');
  const settle = sliceBlock(page, '  const refreshExploreMusicNotePublicationContent428AfterSettlement=async(');
  assert.match(once, /publishExploreMusicNoteTitleAndOptions428\(user,sourceId,\{\.\.\.live,status:'public',registered:true\}\)/);
  assert.equal((once.match(/publishExploreMusicNoteTitleAndOptions428\(/g) || []).length, 1);
  assert.equal((page.match(/publishExploreMusicNoteTitleAndOptions428\(/g) || []).length, 3, 'title save, guarded lyric helper and the marked options-only save only');
  const optionsBranch = sliceBlock(page, "      } else if (state.status === 'public') {", "showFavoriteToast('공개 설정을 저장했습니다.');");
  assert.match(optionsBranch, /setExploreTrackPublicationOptions\(user, state\.trackId, options\);[\s\S]*nextState = \{ \.\.\.state, \.\.\.savedOptions, status: 'public' \};[\s\S]*if \(nextState\.registered && hasMusicNoteLyricPublicCopyPending\(user\.uid, sourceId\)\) \{[\s\S]*publishExploreMusicNoteTitleAndOptions428\(user, sourceId, \{ \.\.\.nextState, status: 'public', registered: true \}\);\s*clearMusicNoteLyricPublicCopyPending\(user\.uid, sourceId\);[\s\S]*catch/,
    'options-only save re-projects only a marked song, with the dialog state just saved (title-save shape), and keeps the marker on failure');
  assert.doesNotMatch(settle, /publishExploreMusicNoteTitleAndOptions428\(/, 'settlement publishes only through the shared guarded helper');
  const fn = once + settle;
  assert.doesNotMatch(fn, /setExploreTrackVisibility|setExploreTrackPublicationOptions|publishMusicNoteToExplore|refreshExploreMusicNotePublicationSource|music-note-publication-content/);
  assert.doesNotMatch(page, /refreshExploreMusicNotePublicationContent428\(/, 'the PREVIEW-only content route is not called in production code');
});

const createHarness = ({
  live = { status: 'public', registered: true, trackId: 'music_note_owner_song', allowNextSongApply: false, allowFollowerSave: true, profilePinned: true },
  liveError = null, publishError = null, stage = undefined, inFlight = false, outbox = false, localState,
  onRead = null, authUid = 'owner', pendingIds = [],
} = {}) => {
  const log = [];
  const toasts = [];
  const published = [];
  const inFlightSet = new Set(inFlight ? ['song'] : []);
  const auth = { currentUser: { uid: authUid } };
  const stateBySong = localState === undefined ? {} : { song: localState };
  const blocked = sliceBlock(page, '  const musicNoteLyricPublicCopyBlockedLocally=', ';\n');
  const once = sliceBlock(page, '  const publishMusicNoteLyricPublicCopyOnce=async(');
  const fn = sliceBlock(page, '  const refreshExploreMusicNotePublicationContent428AfterSettlement=async(');
  const retry = sliceBlock(page, '  const retryMusicNoteLyricPublicCopyOnce=async(');
  const exports = {};
  const pending = new Set(pendingIds);
  runInNewContext(transpile(`${blocked}\n${once}\n${fn}\n${retry}\nexports.run = refreshExploreMusicNotePublicationContent428AfterSettlement; exports.once = publishMusicNoteLyricPublicCopyOnce;`), {
    exports, Error, console: { warn: () => {} },
    markMusicNoteLyricPublicCopyPending: (uid, id) => { log.push(['mark']); pending.add(uid + ':' + id); },
    clearMusicNoteLyricPublicCopyPending: (uid, id) => { log.push(['clear']); pending.delete(uid + ':' + id); },
    hasMusicNoteLyricPublicCopyPending: (uid, id) => pending.has(uid + ':' + id),
    user: { uid: 'owner' }, auth,
    explorePublicationMutationInFlightRef: { current: inFlightSet },
    explorePublicationStateBySongId: stateBySong,
    hasPendingExplorePublicationMutation: (uid, id) => { log.push(['outbox', uid, id]); return outbox; },
    inspectMusicNoteDetailDraft: async () => ({ status: 'ready', settlement: { attemptId: 'a1', publicationStage: stage } }),
    requireMusicNoteDraftStored: (value) => { if (value !== 'stored') throw Error('music-note-draft-storage-conflict'); },
    beginMusicNoteDraftPublication: async () => { log.push(['begin']); return 'stored'; },
    confirmMusicNoteDraftPublication: async () => { log.push(['confirm']); return 'stored'; },
    acknowledgeMusicNoteDraftSettlement: async (...args) => { log.push(['ack', ...args.slice(3)]); return 'stored'; },
    getExploreMusicNotePublicationStateForSettlement: async (u, id) => {
      log.push(['read', u.uid, id]);
      if (onRead) onRead({ inFlightSet, auth });
      if (liveError) throw liveError;
      return structuredClone(live);
    },
    publishExploreMusicNoteTitleAndOptions428: async (u, id, state) => {
      log.push(['publish']);
      published.push({ uid: u.uid, id, state: structuredClone(state) });
      if (publishError) throw publishError;
      return { ...state };
    },
    setExplorePublicationStateBySongId: (update) => { Object.assign(stateBySong, update(stateBySong)); },
    showFavoriteToast: (message) => toasts.push(message),
  });
  return { run: (needsPublication = true) => exports.run('owner', 'song', 'a1', needsPublication, 'stored'), once: () => exports.once('owner', 'song'), log, toasts, published, stateBySong, pending };
};
const kinds = (log) => log.map(([kind]) => kind);

test('public + published live track: one read, one publish with exactly the live sharing options', async () => {
  const h = createHarness();
  await h.run();
  assert.deepEqual(h.published, [{ uid: 'owner', id: 'song', state: {
    status: 'public', registered: true, trackId: 'music_note_owner_song', allowNextSongApply: false, allowFollowerSave: true, profilePinned: true,
  } }], 'sharing options are the ones just read; nothing else changes');
  assert.deepEqual(kinds(h.log), ['outbox', 'read', 'outbox', 'begin', 'publish', 'clear', 'confirm', 'ack']);
  assert.deepEqual(h.toasts, []);
  assert.equal(h.stateBySong.song.status, 'public');
});

test('private live track (404): no publish, no notice, obligation closed', async () => {
  const h = createHarness({ live: { status: 'private', registered: false, trackId: 'music_note_owner_song', allowNextSongApply: true, allowFollowerSave: true, profilePinned: false } });
  await h.run();
  assert.equal(h.published.length, 0);
  assert.deepEqual(kinds(h.log), ['outbox', 'read', 'clear', 'confirm', 'ack']);
  assert.deepEqual(h.toasts, []);
});

for (const [name, options, expectRead] of [
  ['transition in flight on this device', { inFlight: true }, false],
  ['unsent outbox transition for this song', { outbox: true }, false],
  ['local view is private (unsettled transition)', { localState: { status: 'private', registered: true } }, false],
  ['live read fails / unverified', { liveError: Object.assign(Error('PUBLICATION_STATE_UNVERIFIED'), { status: 503 }) }, true],
  ['a transition starts during the live read', { onRead: ({ inFlightSet }) => inFlightSet.add('song') }, true],
  ['interrupted earlier send (recovery) is never repeated', { stage: 'started' }, false],
]) {
  test(`defer without publish: ${name}`, async () => {
    const h = createHarness(options);
    await h.run();
    assert.equal(h.published.length, 0, 'no POST');
    assert.equal(kinds(h.log).filter((kind) => kind === 'read').length, expectRead ? 1 : 0);
    assert.ok(kinds(h.log).includes('confirm') && kinds(h.log).at(-1) === 'ack', 'lyric save settles; no retry loop in this settlement');
    assert.ok(kinds(h.log).indexOf('mark') >= 0 && kinds(h.log).indexOf('mark') < kinds(h.log).indexOf('confirm'), 'stale public copy is remembered before the journal closes');
    assert.ok(h.pending.has('owner:song'));
    assert.equal(h.toasts.length, 1);
    assert.match(h.toasts[0], /가사는 저장됐습니다\. 공개곡 반영은 대기 중/);
  });
}

test('publish failure or ambiguous outcome: no throw, no retry, lyric save stays committed', async () => {
  for (const error of [Object.assign(Error('timeout'), { status: 0 }), Object.assign(Error('PUBLICATION_FAILED'), { status: 500 })]) {
    const h = createHarness({ publishError: error });
    await assert.doesNotReject(h.run());
    assert.equal(h.published.length, 1, 'exactly one attempt');
    assert.deepEqual(kinds(h.log).slice(-4), ['publish', 'mark', 'confirm', 'ack']);
    assert.ok(h.pending.has('owner:song'));
    assert.equal(h.toasts.length, 1);
  }
});

test('already-projected and no-metadata settlements spend no read', async () => {
  const done = createHarness({ stage: 'done' });
  await done.run();
  assert.deepEqual(kinds(done.log), ['ack']);
  const plain = createHarness();
  await plain.run(false);
  assert.deepEqual(plain.log, [], 'an ordinary detail save of an unmarked song spends nothing');
});

test('follow-up: the next ordinary detail save of a marked song retries once (GET 1 + POST 1) and clears', async () => {
  const marked = createHarness({ pendingIds: ['owner:song'] });
  await marked.run(false);
  assert.deepEqual(kinds(marked.log), ['outbox', 'read', 'outbox', 'publish', 'clear'], 'no journal stage is touched for an ordinary save');
  assert.equal(marked.pending.has('owner:song'), false);
  const stillFailing = createHarness({ pendingIds: ['owner:song'], publishError: Error('offline') });
  await assert.doesNotReject(stillFailing.run(false));
  assert.equal(stillFailing.published.length, 1, 'exactly one attempt per save, no loop');
  assert.equal(stillFailing.pending.has('owner:song'), true, 'still pending for the next trigger');
  const privateNow = createHarness({ pendingIds: ['owner:song'], live: { status: 'private', registered: false, trackId: 'music_note_owner_song', allowNextSongApply: true, allowFollowerSave: true, profilePinned: false } });
  await privateNow.run(false);
  assert.equal(privateNow.published.length, 0);
  assert.equal(privateNow.pending.has('owner:song'), false, 'confirmed private clears the marker');
});

test('owner change during the live read stops before any publish', async () => {
  const h = createHarness({ onRead: ({ auth }) => { auth.currentUser.uid = 'other'; } });
  await assert.rejects(h.run(), /music-note-draft-owner-changed/);
  assert.equal(h.published.length, 0);
});

test('a confirmed publish or a confirmed private track clears an earlier pending marker', async () => {
  const ok = createHarness({ pendingIds: ['owner:song'] });
  await ok.run();
  assert.equal(ok.pending.has('owner:song'), false);
  const priv = createHarness({ pendingIds: ['owner:song'], live: { status: 'private', registered: false, trackId: 'music_note_owner_song', allowNextSongApply: true, allowFollowerSave: true, profilePinned: false } });
  await priv.run();
  assert.equal(priv.pending.has('owner:song'), false);
  assert.equal(priv.published.length, 0);
});

// ---- follow-up path pinned: the next open of a marked song retries once ----
const createRetry = ({ marked = true, readOnly = false, busy = false } = {}) => {
  const effect = sliceBlock(page, '  const retryMusicNoteLyricPublicCopyOnce=async(') + '\n' +
    sliceBlock(page, '  const musicNoteLyricPublicCopyRetriedRef=', '},[user?.uid,musicNoteLyricPublicCopyRetryId,isSelectedSongReadOnly]);');
  const markers = new Set(marked ? ['owner:song'] : []);
  const retried = { current: new Set() };
  const calls = [];
  const cleared = [];
  let outcomes = [];
  const open = async () => {
    runInNewContext(transpile(effect), {
      useRef: () => retried, useEffect: (fn) => fn(), Set, String,
      user: { uid: 'owner' }, selectedSong: { id: 'song' }, getFavoriteDocumentId: (song) => song?.id || '',
      isSelectedSongReadOnly: readOnly,
      hasMusicNoteLyricPublicCopyPending: (uid, id) => markers.has(uid + ':' + id),
      favoriteDetailPendingPatchRef: { current: { get: () => busy ? {} : undefined } },
      favoriteDetailFlushInFlightRef: { current: { get: () => undefined } },
      favoriteDetailDraftPersistInFlightRef: { current: { get: () => undefined } },
      publishMusicNoteLyricPublicCopyOnce: async (uid, id) => { calls.push([uid, id]); return outcomes.shift() ?? 'deferred'; },
      clearMusicNoteLyricPublicCopyPending: (uid, id) => { cleared.push([uid, id]); markers.delete(uid + ':' + id); },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { open, calls, cleared, setOutcomes: (list) => { outcomes = [...list]; } };
};

test('follow-up: a marked song retries the same guarded publish on its next open and clears on success', async () => {
  const r = createRetry();
  r.setOutcomes(['deferred', 'published']);
  await r.open();
  assert.deepEqual(r.calls, [['owner', 'song']]);
  assert.deepEqual(r.cleared, [], 'still deferred: marker kept');
  await r.open();
  assert.equal(r.calls.length, 2, 'next open tries again (no loop inside one open)');
  assert.deepEqual(r.cleared, [['owner', 'song']]);
});

test('follow-up: a confirmed private song clears its marker; unmarked, read-only or settling songs spend nothing', async () => {
  const notPublic = createRetry();
  notPublic.setOutcomes(['not-public']);
  await notPublic.open();
  assert.deepEqual(notPublic.cleared, [['owner', 'song']]);
  await notPublic.open();
  assert.equal(notPublic.calls.length, 1, 'cleared marker: no further read');
  const failing = createRetry();
  failing.setOutcomes(['deferred']);
  await failing.open();
  assert.equal(failing.calls.length, 1, 'one attempt per open, no loop');
  assert.deepEqual(failing.cleared, []);
  for (const options of [{ marked: false }, { readOnly: true }, { busy: true }]) {
    const r = createRetry(options);
    await r.open();
    assert.equal(r.calls.length, 0, JSON.stringify(options));
  }
});

test('pending marker storage is per account and song, bounded, and tolerant of broken storage', () => {
  const store = new Map();
  const localStorage = { getItem: (k) => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const exports = {};
  runInNewContext(transpile(source('src/lib/musicNoteLyricPublicCopyPending.ts')), { exports, localStorage, JSON, Array, Boolean });
  exports.markMusicNoteLyricPublicCopyPending('owner', 'song');
  assert.equal(exports.hasMusicNoteLyricPublicCopyPending('owner', 'song'), true);
  assert.equal(exports.hasMusicNoteLyricPublicCopyPending('other', 'song'), false);
  assert.equal(exports.hasMusicNoteLyricPublicCopyPending('owner', 'another'), false);
  exports.clearMusicNoteLyricPublicCopyPending('owner', 'song');
  assert.equal(exports.hasMusicNoteLyricPublicCopyPending('owner', 'song'), false);
  assert.equal(store.size, 0);
  for (let i = 0; i < 230; i++) exports.markMusicNoteLyricPublicCopyPending('owner', 's' + i);
  assert.equal(JSON.parse([...store.values()][0]).length, 200);
  assert.equal(exports.hasMusicNoteLyricPublicCopyPending('owner', 's229'), true);
  const broken = {};
  runInNewContext(transpile(source('src/lib/musicNoteLyricPublicCopyPending.ts')), { exports: broken, JSON, Array, Boolean,
    localStorage: { getItem: () => { throw Error('denied'); }, setItem: () => { throw Error('denied'); }, removeItem: () => { throw Error('denied'); } } });
  assert.doesNotThrow(() => broken.markMusicNoteLyricPublicCopyPending('owner', 'song'));
  assert.equal(broken.hasMusicNoteLyricPublicCopyPending('owner', 'song'), false);
});
