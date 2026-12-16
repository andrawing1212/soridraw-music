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
  const fn = sliceBlock(page, '  const refreshExploreMusicNotePublicationContent428AfterSettlement=async(');
  assert.match(fn, /publishExploreMusicNoteTitleAndOptions428\(user,sourceId,\{\.\.\.live,status:'public',registered:true\}\)/);
  assert.equal((fn.match(/publishExploreMusicNoteTitleAndOptions428\(/g) || []).length, 1);
  assert.doesNotMatch(fn, /setExploreTrackVisibility|setExploreTrackPublicationOptions|publishMusicNoteToExplore|refreshExploreMusicNotePublicationSource|music-note-publication-content/);
  assert.doesNotMatch(page, /refreshExploreMusicNotePublicationContent428\(/, 'the PREVIEW-only content route is not called in production code');
});

const createHarness = ({
  live = { status: 'public', registered: true, trackId: 'music_note_owner_song', allowNextSongApply: false, allowFollowerSave: true, profilePinned: true },
  liveError = null, publishError = null, stage = undefined, inFlight = false, outbox = false, localState,
  onRead = null, authUid = 'owner',
} = {}) => {
  const log = [];
  const toasts = [];
  const published = [];
  const inFlightSet = new Set(inFlight ? ['song'] : []);
  const auth = { currentUser: { uid: authUid } };
  const stateBySong = localState === undefined ? {} : { song: localState };
  const blocked = sliceBlock(page, '  const musicNoteLyricPublicCopyBlockedLocally=', ';\n');
  const fn = sliceBlock(page, '  const refreshExploreMusicNotePublicationContent428AfterSettlement=async(');
  const exports = {};
  runInNewContext(transpile(`${blocked}\n${fn}\nexports.run = refreshExploreMusicNotePublicationContent428AfterSettlement;`), {
    exports, Error, console: { warn: () => {} },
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
  return { run: () => exports.run('owner', 'song', 'a1', true, 'stored'), log, toasts, published, stateBySong };
};
const kinds = (log) => log.map(([kind]) => kind);

test('public + published live track: one read, one publish with exactly the live sharing options', async () => {
  const h = createHarness();
  await h.run();
  assert.deepEqual(h.published, [{ uid: 'owner', id: 'song', state: {
    status: 'public', registered: true, trackId: 'music_note_owner_song', allowNextSongApply: false, allowFollowerSave: true, profilePinned: true,
  } }], 'sharing options are the ones just read; nothing else changes');
  assert.deepEqual(kinds(h.log), ['outbox', 'read', 'outbox', 'begin', 'publish', 'confirm', 'ack']);
  assert.deepEqual(h.toasts, []);
  assert.equal(h.stateBySong.song.status, 'public');
});

test('private live track (404): no publish, no notice, obligation closed', async () => {
  const h = createHarness({ live: { status: 'private', registered: false, trackId: 'music_note_owner_song', allowNextSongApply: true, allowFollowerSave: true, profilePinned: false } });
  await h.run();
  assert.equal(h.published.length, 0);
  assert.deepEqual(kinds(h.log), ['outbox', 'read', 'confirm', 'ack']);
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
    assert.ok(kinds(h.log).includes('confirm') && kinds(h.log).at(-1) === 'ack', 'lyric save settles; no retry obligation remains');
    assert.equal(h.toasts.length, 1);
    assert.match(h.toasts[0], /가사는 저장됐습니다\. 공개곡 반영은 대기 중/);
  });
}

test('publish failure or ambiguous outcome: no throw, no retry, lyric save stays committed', async () => {
  for (const error of [Object.assign(Error('timeout'), { status: 0 }), Object.assign(Error('PUBLICATION_FAILED'), { status: 500 })]) {
    const h = createHarness({ publishError: error });
    await assert.doesNotReject(h.run());
    assert.equal(h.published.length, 1, 'exactly one attempt');
    assert.deepEqual(kinds(h.log).slice(-3), ['publish', 'confirm', 'ack']);
    assert.equal(h.toasts.length, 1);
  }
});

test('already-projected and no-metadata settlements spend no read', async () => {
  const done = createHarness({ stage: 'done' });
  await done.run();
  assert.deepEqual(kinds(done.log), ['ack']);
  const h = createHarness();
  const fn = sliceBlock(page, '  const refreshExploreMusicNotePublicationContent428AfterSettlement=async(');
  assert.match(fn, /if\(!needsPublication\)\{requireMusicNoteDraftStored\(ackResult\);return;\}/);
  assert.equal(h.log.length, 0);
});

test('owner change during the live read stops before any publish', async () => {
  const h = createHarness({ onRead: ({ auth }) => { auth.currentUser.uid = 'other'; } });
  await assert.rejects(h.run(), /music-note-draft-owner-changed/);
  assert.equal(h.published.length, 0);
});
