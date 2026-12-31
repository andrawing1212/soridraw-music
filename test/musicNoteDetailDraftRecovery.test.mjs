import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const transpile = (code) => ts.transpileModule(code, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

// #1603: flush/queue/updateFavorite 가 새로 쓰는 제목 revision 도우미. 기존 영수증·fence 시나리오는 서버 revision 과 무관하므로
// 서버 확인은 항상 "시작값 그대로·revision 0" 으로 응답하는 스텁을 쓴다(revision 동작 자체는 별도 Rules·단위 테스트에서 검증).
const titleRevisionDeps = (() => {
  const lib = {};
  runInNewContext(transpile(source('src/lib/musicNoteTitleRevision.ts')), { exports: lib, Object, Number, String });
  return {
    ...lib,
    musicNoteTitleBaseCompatible: () => true,
    readOwnedServerSongForTitle: async () => ({ uid: 'owner', titleRevision: 0 }),
    settleRejectedTitleRevisionWrite: async (_uid, _id, _draft, _sent, _base, original) => { throw original; },
    adoptServerTitleStateIntoBaseline: () => {},
    titleCasConflictRef: { current: new Map() },
    titleCasRetriggerRef: { current: new Set() },
    titleRevisionProvenInflatedRef: { current: new Map() },
  };
})();

function extractFunction(page, name, indent = '  ', declaration = 'const') {
  const start = page.indexOf(`${indent}${declaration} ${name} =`);
  assert.notEqual(start, -1, name);
  const lineEnd = page.indexOf('\n', start);
  if (page.slice(start, lineEnd).endsWith(';')) return page.slice(start, lineEnd);
  const closing = `\n${indent}};`;
  const end = page.indexOf(closing, start);
  assert.notEqual(end, -1, name);
  return page.slice(start, end + closing.length);
}

function createDraftStorage({ locks = { request: async (_key, _options, work) => work() }, records = new Map() } = {}) {
  const keyFor = (key) => JSON.stringify(key);
  const database = {
    transaction() {
      const transaction = {
        objectStore: () => ({
          get: (key) => request(() => records.get(keyFor(key))),
          getAll: () => request(() => [...records.values()]),
          put: (record) => request(() => { records.set(keyFor(record.key), structuredClone(record)); }),
          delete: (key) => request(() => records.delete(keyFor(key))),
        }),
      };
      function request(value) {
        const result = {};
        queueMicrotask(() => {
          result.result = structuredClone(value());
          result.onsuccess?.();
        });
        return result;
      }
      // IndexedDB completes after the request callbacks and their continuations.
      setImmediate(() => transaction.oncomplete?.());
      return transaction;
    },
  };
  const indexedDB = {
    open() {
      const request = { result: database };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
  const exports = {};
  runInNewContext(transpile(source('src/lib/musicNoteGuardedDraft.ts')), {
    exports, indexedDB, crypto: { randomUUID },
    navigator: { locks },
  });
  return exports;
}

test('a pruned recovered detail draft is retired after save and never replayed on page exit', async () => {
  const drafts = createDraftStorage();
  const user = { uid: 'account' };
  const song = { id: 'note', updatedAtMs: 100, prompt: 'already saved', lyrics: { korean: 'original' } };
  await drafts.writeMusicNoteDetailDraft(user.uid, song.id, 100, {
    prompt: 'already saved',
    lyrics: { korean: 'edited' },
  });

  const writes = [];
  const exports = {};
  const noop = () => {};
  const emptyRef = () => ({ current: null });
  const page = source('src/pages/FavoritesPage.tsx');
  const names = [
    'pruneFavoriteDetailPatchAgainstBaseline',
    'draftConflictKey',
    'markDetailDraftStorageConflict',
    'requireDraftRefreshAfterMissing',
    'openFavoriteDetail',
    'flushFavoriteDetailPendingPatch',
    'flushAllMusicNoteLocalChangesForPageExit',
  ];
  const functions = names.map((name) => extractFunction(page, name)).join('\n');
  runInNewContext(transpile(`${functions}\nObject.assign(exports, { ${names.join(', ')} });`), {
    ...drafts, ...titleRevisionDeps,
    MUSIC_NOTE_FENCE_ENABLED: false,
    exports,
    user,
    auth: { currentUser: user },
    console,
    favoriteDetailOpenRequestRef: { current: 0 },
    favoriteDetailServerBaselineRef: emptyRef(),
    favoriteDetailPendingPatchRef: { current: new drafts.MusicNoteSongWorkIndex() },
    favoriteDetailDraftPersistInFlightRef: { current: new drafts.MusicNoteSongWorkIndex() },
    favoriteDetailFlushInFlightRef: { current: new drafts.MusicNoteSongWorkIndex() },
    detailDraftStorageConflictsRef: { current: new Set() },
    detailDraftRefreshNeededRef: { current: new Set() },
    noteLyricEditorRef: emptyRef(),
    noteLyricRemotePendingRef: emptyRef(),
    noteLyricConflictRef: emptyRef(),
    showFavoriteToast: noop,
    setNoteLyricPicker: noop,
    refreshExploreMusicNotePublicationContent428AfterSettlement: (_uid, _id, _attempt, needed, ack) => {
      assert.equal(needed, false, 'legacy draft should not create a publication obligation');
      drafts.requireMusicNoteDraftStored(ack);
    },
    popupOpenedSongIdRef: emptyRef(),
    activeFavoriteEditorSongIdRef: emptyRef(),
    favoriteEditorReadySongIdRef: emptyRef(),
    isMusicNoteSharedView: false,
    isSharedMusicNoteItem: () => false,
    isMusicNoteCardStateDirty: () => false,
    hydrateCatalogFavorite: async (value) => value,
    getFavoriteDocumentId: (value) => value?.id ?? '',
    getMusicNoteDetailSourceVersion: (value) => value?.updatedAtMs,
    mergeMusicNoteDetailPatch: drafts.mergeMusicNoteDetailDraft,
    normalizeFavoritePromptForDisplay: String,
    normalizeFavoriteLyricsForDisplay: String,
    setSelectedSong: noop,
    setIsFavoriteDetailOpening: noop,
    setFavoriteDetailSaveStatus: noop,
    rememberMusicNoteMediaPreview: noop,
    syncFavoriteSunoCardMedia: noop,
    patchMusicNoteDetailCache: noop,
    closeSelectedSong: noop,
    isMusicNoteTitleDraftHeld: () => false, holdMusicNoteTitleDraft: () => {}, releaseMusicNoteTitleDraftHold: () => {}, favoritesStore: { getFavorites: () => [song], getMusicNoteTitleSource: value => value, rememberConfirmedMusicNoteTitle: () => {}, getConfirmedMusicNoteTitleRow: () => null, applyRemoteMusicNoteTitlePreview: value => value, supersededLocalTitleKeys: () => [], supersededTitleSettled: () => false, clearMusicNoteTitleDraft: noop },
    updateFavorite: async (id, updates) => writes.push({ id, updates: structuredClone(updates) }),
  });

  await exports.openFavoriteDetail(song);
  await exports.flushFavoriteDetailPendingPatch('manual', song.id);
  assert.deepEqual(writes, [{ id: song.id, updates: { lyrics: { korean: 'edited' } } }]);

  song.prompt = 'changed on another device';
  await exports.flushAllMusicNoteLocalChangesForPageExit();
  assert.equal(writes.length, 1, 'must not replay the original draft after the recovered patch settles');
  assert.equal(await drafts.readMusicNoteDetailDraft(user.uid, song.id), null);
});

test('list refresh cannot turn hydrated detail back into a catalog summary', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const start = page.indexOf('    setSelectedSong((prev: any) => {\n      if (!prev || prev.id !== latestSong.id) return prev;');
  assert.notEqual(start, -1);
  const end = page.indexOf('\n    });', start);
  assert.notEqual(end, -1);
  const updater = page.slice(start, end + '\n    });'.length);
  const apply = (prev, latestSong) => {
    let result;
    runInNewContext(transpile(updater), {
      latestSong,
      favoriteDetailPendingPatchRef: { current: { get: () => undefined } },
      user: { uid: 'account' },
      getFavoriteDocumentId: (song) => song.id,
      setSelectedSong: update => { result = update(prev); },
    });
    return result;
  };
  const summary = { id: 'note', __catalogSummary: true, prompt: '' };
  const hydrated = { id: 'note', __catalogSummary: false, prompt: 'original' };
  assert.equal(apply(hydrated, summary).__catalogSummary, false);
  assert.equal(apply(hydrated, summary).prompt, 'original');
  assert.equal(apply(summary, summary).__catalogSummary, true);
  assert.equal(apply(summary, hydrated).__catalogSummary, false);
});

test('guarded lyrics never settle a different account or song and cannot replay after an uncertain save', async () => {
  const drafts = createDraftStorage();
  const lyric = { lyrics: { korean: 'draft' }, lyricGenerationHistoryV1: { ko: { entries: [] } } };
  await drafts.writeMusicNoteDetailDraft('owner', 'song-a', 100, { noteMemo: 'legacy' });
  const legacy = await drafts.readMusicNoteDetailDraft('owner', 'song-a');
  const updates = { ...legacy.updates, ...lyric };
  assert.equal(await drafts.writeMusicNoteDetailDraft('owner', 'song-a', 100, updates, 'server baseline', legacy), 'stored');
  await drafts.writeMusicNoteDetailDraft('owner', 'song-b', 200, { lyrics: { english: 'another song' } }, 'other baseline');
  assert.equal(await drafts.readMusicNoteDetailDraft('other-account', 'song-a'), null);
  const stored = await drafts.readMusicNoteDetailDraft('owner', 'song-a');
  assert.equal(stored.lyricExpectedFingerprint, 'server baseline');
  assert.equal(stored.updates.noteMemo, 'legacy');

  const attempt = await drafts.beginMusicNoteDraftSettlement('owner', 'song-a', stored, updates);
  await assert.rejects(drafts.requireCurrentMusicNoteDraft('owner', 'song-a', stored), /draft-storage-conflict/);
  assert.equal((await drafts.readMusicNoteDetailDraft('owner', 'song-b')).updates.lyrics.english, 'another song');
  assert.equal(await drafts.acknowledgeMusicNoteDraftSettlement('owner', 'song-a', attempt), 'stored');
  assert.equal((await drafts.readMusicNoteDetailDraft('owner', 'song-a')).storageConflict, true, 'pending Explore receipt stays visible');
  assert.equal(await drafts.cleanupMusicNoteDraftSettlement('owner', 'song-a', attempt), 'stale');
  assert.equal(await drafts.beginMusicNoteDraftPublication('owner', 'song-a', attempt), 'stored');
  assert.equal(await drafts.confirmMusicNoteDraftPublication('owner', 'song-a', attempt), 'stored');
  assert.equal(await drafts.acknowledgeMusicNoteDraftSettlement('owner', 'song-a', attempt, 'ack', true), 'stored');
  assert.equal(await drafts.cleanupMusicNoteDraftSettlement('owner', 'song-a', attempt), 'cleared');
  assert.equal(await drafts.readMusicNoteDetailDraft('owner', 'song-a'), null);
});

test('adding a foreign language archives the previous version and navigation stays local', () => {
  const lyrics = {};
  runInNewContext(transpile(source('src/lib/recentUnconfirmedRecovery436.ts')), { exports: lyrics, TextEncoder });
  const original = { lyrics: { korean: 'Korean baseline', english: 'English baseline' },
    koreanTitle: 'Korean title', englishTitle: 'English title', appliedKeywords: { lyricLanguages: ['ko', 'en'] } };
  const next = { id: 'foreign-ja', at: 101, lang: 'ja', text: 'Japanese version', title: 'Japanese title' };
  const patch = lyrics.buildMusicNoteLyricVersionPatch(original, 'english', next);
  const saved = { ...original, ...patch };
  const lane = saved.lyricGenerationHistoryV1.foreign;
  const current = lyrics.musicNoteLyricSlots(saved).english;
  const view = lyrics.resolveRecentLyricLocalView(lane, current);
  const previous = lyrics.resolveRecentLyricLocalView(lane, current, lyrics.stepRecentLyricLocalView(view, 'prev').cursor);
  assert.equal(current.lang, 'ja');
  assert.equal(previous.entry.lang, 'en');
  assert.equal(previous.entry.text, 'English baseline');
  assert.equal(lyrics.stepRecentLyricLocalView(previous, 'next').cursor, null);
  assert.equal(lane.selectedId, next.id);
  assert.equal(saved.lyrics.korean, original.lyrics.korean);
  assert.equal(original.lyrics.english, 'English baseline');
  assert.notEqual(lyrics.musicNoteLyricFingerprint(original), lyrics.musicNoteLyricFingerprint(saved));
});

test('publication media selection waits for durable draft admission before any preview or public mutation', async () => {
  const fn = extractFunction(source('src/pages/FavoritesPage.tsx'), 'submitFavoriteExplorePublicationDialog');
  for (const fail of [true, false]) {
    const user = { uid: 'owner' };
    const song = { id: 'note', mainSunoIndex: 0, sunoLinks: [{url:'a'}, {url:'b'}] };
    const state = { status:'public', registered:true, trackId:'track', allowNextSongApply:false };
    const options = { allowNextSongApply:true };
    let visible = { note: state };
    const calls = [];
    let accept, reject;
    const admission = new Promise((resolve, rejectPromise) => { accept=resolve; reject=rejectPromise; });
    const exports = {};
    const noop = () => {};
    const inFlight = new Set();
    runInNewContext(transpile(fn + '\nexports.submit = submitFavoriteExplorePublicationDialog;'), {
      exports, user, auth:{currentUser:user}, selectedSong:song,
      explorePublicationDialog:{song,sourceId:'note',state,options,initialSunoIndex:0,selectedSunoIndex:1,titleDraft:null},
      explorePublicationBusyId:null, explorePublicationMutationInFlightRef:{current:inFlight},
      buildPublicationTitlePatch:()=>null, getFavoriteDocumentId:s=>s?.id,
      isMusicNoteTitleDraftHeld:()=>false,holdMusicNoteTitleDraft:()=>{},releaseMusicNoteTitleDraftHold:()=>{},favoritesStore:{getFavorites:()=>[song],getConfirmedMusicNoteTitleRow:()=>null,rememberConfirmedMusicNoteTitle:()=>{},applyRemoteMusicNoteTitlePreview:value=>value,supersededLocalTitleKeys:()=>[],supersededTitleSettled:()=>false,clearMusicNoteTitleDraft:()=>{}}, getFavoriteSunoLinks:s=>s.sunoLinks,
      getFavoriteSunoMainIndex:s=>s.mainSunoIndex, isConnectedFavoriteSunoLink:()=>true,
      buildFavoriteSunoMainSelectionUpdates:(_s,i)=>({mainSunoIndex:i}),
      queueFavoriteDetailPatch:()=>{calls.push('admission');return admission;},
      syncFavoriteSunoCardMedia:()=>calls.push('preview'),
      publishFavoriteSunoMediaDraft:async()=>{calls.push('signal');},
      setSelectedSong:()=>calls.push('detail'),
      refreshExploreMusicNotePublicationSource:async()=>{calls.push('publication');return {...state,...options};},
      setExplorePublicationStateBySongId:update=>{visible=update(visible);},
      setExplorePublicationDialog:noop,setExplorePublicationPrivateConfirm:noop,
      showFavoriteToast:noop,getExplorePublicationErrorMessage:String,console:{error:noop},
    });
    const work=exports.submit();
    assert.deepEqual(calls,['admission'],'no downstream effect while admission is pending');
    if(fail) reject(new Error('music-note-draft-storage-unavailable')); else accept();
    await work;
    if(fail){
      assert.deepEqual(calls,['admission']);
      assert.equal(visible.note,state,'restore exact previous public state');
    }else{
      assert.deepEqual(calls,['admission','preview','signal','detail','publication']);
      assert.equal(visible.note.allowNextSongApply,true);
    }
    assert.equal(inFlight.size,0);
  }
});

test('a remote lyric read that finishes during title editing waits for the editor to close', async () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const start = page.indexOf('  useEffect(()=>{\n    const pending=noteLyricRemotePendingRef.current;');
  const end = page.indexOf('  },[noteLyricRemoteTick', start);
  assert.ok(start >= 0 && end > start, 'find the remote lyric effect');
  const user = { uid: 'owner' };
  const song = { uid: user.uid, id: 'song', koreanTitle: 'Saved title', lyrics: { korean: 'Remote lyrics' }, updatedAtMs: 101 };
  const signal = { uid: user.uid, id: song.id, version: 101 };
  const pending = { current: signal };
  const isEditingRef = { current: false };
  const requests = [];
  const effects = [];
  const applied = [];
  const cached = [];
  const context = {
    user, auth: { currentUser: user }, selectedSong: song,
    isSelectedSongReadOnly: false, isFavoriteDetailOpening: false, isEditing: false, isEditingRef,
    noteLyricBusyRef: { current: false }, noteLyricEditorRef: { current: null },
    noteLyricRemotePendingRef: pending, noteLyricSelectedRef: { current: song },
    noteLyricRemoteSeenRef: { current: { 'owner:song': signal.version } },
    favoriteDetailPendingPatchRef: { current: new Map() }, favoriteDetailOpenRequestRef: { current: 1 },
    db: {}, doc: (_db, collection, id) => ({ collection, id }),
    getFavoriteDocumentId: value => value?.id,
    getDocFromServer: reference => new Promise(resolve => requests.push({ reference, resolve })),
    getMusicNoteDetailSourceVersion: value => value.updatedAtMs,
    applyCommittedNoteLyricFields: (id, patch) => applied.push({ id, patch }),
    patchMusicNoteDetailCache: patch => cached.push(patch),
    console, showFavoriteToast: assert.fail,
    useEffect: fn => effects.push(fn),
  };
  // Run the exact effect with a controllable Firestore response and an editor
  // that starts after the request, before the captured callback resumes.
  runInNewContext(transpile(page.slice(start, end) + '  });'), context);
  effects[0]();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].reference.id, song.id);
  isEditingRef.current = true;
  requests[0].resolve({ exists: () => true, data: () => song });
  await new Promise(setImmediate);
  assert.equal(applied.length, 0, 'remote title must not overwrite the active title editor');
  assert.equal(cached.length, 0);
  assert.equal(pending.current, signal);

  context.isEditing = true;
  effects[0]();
  assert.equal(requests.length, 1, 'active editing must not trigger another read');
  isEditingRef.current = false;
  context.isEditing = false;
  effects[0]();
  assert.equal(requests.length, 2);
  requests[1].resolve({ exists: () => true, data: () => song });
  await new Promise(setImmediate);
  assert.equal(applied.length, 1);
  assert.equal(applied[0].patch.koreanTitle, song.koreanTitle);
  assert.equal(cached.length, 1);
  assert.equal(pending.current, null);
});

test('changing the only foreign lyric uses the visible lyric as the translation source', async () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const start = page.indexOf('  const generateNoteLyric=async');
  const end = page.indexOf('  const startNoteLyricEdit=', start);
  assert.ok(start >= 0 && end > start);
  const fn = page.slice(start, end);
  const lyrics = {};
  runInNewContext(transpile(source('src/lib/recentUnconfirmedRecovery436.ts')), { exports: lyrics, TextEncoder });
  const song = {
    id: 'note', koreanTitle: 'Japanese title', lyrics: { korean: 'Canonical Japanese text' },
    appliedKeywords: { lyricLanguages: ['ja'] },
    lyricGenerationHistoryV1: {
      foreign: { selectedId: 'current', entries: [
        { id: 'prior', at: 1, lang: 'ja', text: 'Visible Japanese text', title: 'Visible title' },
        { id: 'current', at: 2, lang: 'ja', text: 'Canonical Japanese text', title: 'Japanese title' },
      ] },
    },
  };
  const exports = {};
  const requests = [];
  const saved = [];
  const noop = () => {};
  runInNewContext(transpile(fn + '\nexports.generate = generateNoteLyric;'), {
    ...lyrics, exports, user: { uid: 'owner' }, noteLyricSelectedRef: { current: song },
    isSelectedSongReadOnly: false, isFavoriteDetailOpening: false, isEditing: false,
    notePrivateLyricVerified: true, // Verified private state in this existing translation fixture.
    requireCurrentPrivateLyric: async () => {},
    noteLyricBusyRef: { current: false }, favoriteDetailOpenRequestRef: { current: 1 },
    noteLyricConflictRef: { current: null }, detailDraftStorageConflictsRef: { current: new Set() },
    detailDraftRefreshNeededRef: { current: new Set() }, draftConflictKey: (uid, id) => uid + ':' + id,
    getFavoriteDocumentId: value => value.id, noteLyricCursorsRef: { current: { foreign: 'prior' } },
    readNoteLyricView: (value, slot) => {
      const current = lyrics.musicNoteLyricSlots(value)[slot];
      const history = lyrics.readRecentLyricHistory(value.lyricGenerationHistoryV1)[current.lane];
      return { key: current.lane, current, ...lyrics.resolveRecentLyricLocalView(history, current, slot === 'korean' ? 'prior' : undefined) };
    },
    noteKoreanSource: () => null, noteLyricRequest: promise => promise,
    noteLanguageLabels: { ja: { api: 'Japanese' }, fr: { api: 'French' } },
    translateTitleAndLyrics: async (title, text, language) => {
      requests.push({ title, text, language });
      return { title: 'French title', lyrics: 'French text' };
    },
    noteLyricEntry: (lang, text, title) => ({ id: 'fr', at: 3, lang, text, title }),
    commitNoteLyricPatch: async (_song, patch) => { saved.push(patch); },
    setNoteLyricPicker: noop, setNoteLyricBusy: noop, setNoteLyricCursor: noop, setNoteLyricFailure: noop,
    auth: { currentUser: { uid: 'owner' } },
    console, showFavoriteToast: assert.fail,
  });
  await exports.generate('korean', 'fr');
  assert.deepEqual(requests, [{ title: 'Visible title', text: 'Visible Japanese text', language: 'French' }]);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].lyrics.korean, 'French text');
  assert.equal(saved[0].lyricGenerationHistoryV1.foreign.entries.length, 3);
  assert.equal(song.lyrics.korean, 'Canonical Japanese text');
});

test('title editing waits for in-flight lyric generation before accepting input', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const titleHover = page.indexOf("onMouseEnter={() => onHover({ id: 'detail-title-edit'");
  const titleButton = page.slice(page.lastIndexOf('<button', titleHover), titleHover);
  const click = titleButton.match(/onClick=\{(\(\) => \{[\s\S]*?\})\}/);
  assert.ok(click, 'find the title edit button handler');

  const noteLyricBusyRef = { current: true };
  const edits = [];
  const startTitleEdit = runInNewContext(click[1], {
    noteLyricBusyRef,
    setIsEditing: editing => edits.push(editing),
    setActiveEditSection: section => edits.push(section),
  });
  startTitleEdit();
  assert.deepEqual(edits, [], 'pending lyric generation must not open a title editor');
  assert.match(titleButton, /disabled=\{!!noteLyricBusy\}/);

  noteLyricBusyRef.current = false;
  startTitleEdit();
  assert.deepEqual(edits, [true, 'title']);
});


test('private live Worker guard rejects public state and ownership drift', async () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const start = page.indexOf('  const requireCurrentPrivateLyric=async');
  const end = page.indexOf('\n  };', start);
  assert.ok(start >= 0 && end > start, 'private guard source exists');
  const guardSource = page.slice(start, end + '\n  };'.length);
  const makeGuard = (state, overrides = {}) => {
    const exports = {};
    const context = {
      exports,
      user: { uid: 'owner' },
      auth: { currentUser: { uid: 'owner' } },
      getExploreMusicNotePublicationStateForSettlement: async () => state,
      MUSIC_NOTE_FENCE_ENABLED: false,
      createMusicNoteFenceApplicationTransport: () => { throw Error('disabled fence must not construct a transport'); },
      readPrivateMusicNoteFenceEpoch: async () => { throw Error('disabled fence must not be called'); },
      Error,
      ...overrides,
    };
    runInNewContext(transpile(guardSource + '\nexports.guard = requireCurrentPrivateLyric;'), context);
    return exports.guard;
  };
  // Fence OFF (production): PREVIEW parity — owner check only, zero Worker reads,
  // private and public owned songs both proceed to the canonical draft path.
  let offReads = 0;
  const countingRead = { getExploreMusicNotePublicationStateForSettlement: async () => { offReads++; throw Error('fence OFF must not read'); } };
  assert.equal(await makeGuard(null, countingRead)('owner','song'), undefined);
  assert.equal(await makeGuard({status:'public',registered:true}, countingRead)('owner','song'), undefined);
  assert.equal(offReads, 0, 'fence OFF spends no Worker read before AI work or receipts');
  await assert.rejects(makeGuard({status:'private',registered:false})('stranger','song'), /music-note-private-owner-unverified/);
  await assert.rejects(makeGuard({status:'private',registered:false},{auth:{currentUser:{uid:'someone-else'}}})('owner','song'), /music-note-private-owner-unverified/);
  await assert.rejects(makeGuard({status:'private',registered:false})('owner',''), /music-note-private-owner-unverified/);
  assert.equal(offReads, 0);
  assert.match(page, /await requireCurrentPrivateLyric\(uid,pending\.songId\):undefined;[\s\S]*?await updateFavorite\(pending\.songId/);
  assert.match(page, /await requireCurrentPrivateLyric\(uid,current\.sourceId\):undefined;[\s\S]*?await updateFavorite\(current\.sourceId/);
  assert.match(page, /notePublicLyricVerified[\s\S]*?setActiveEditSection\('lyrics-ko'\)/);
  let reads=0;
  const enabled={MUSIC_NOTE_FENCE_ENABLED:true,createMusicNoteFenceApplicationTransport:()=>({}),readPrivateMusicNoteFenceEpoch:async (user,id)=>{reads++;assert.equal(user.uid,'owner');assert.equal(id,'song');return 42;}};
  assert.equal(await makeGuard({status:'private',registered:false},enabled)('owner','song'),42);
  await assert.rejects(makeGuard({status:'public',registered:true},enabled)('owner','song'),/music-note-private-state-unverified/);
  await assert.rejects(makeGuard({status:'private',registered:true},enabled)('owner','song'),/music-note-private-state-unverified/);
  await assert.rejects(makeGuard(null,{...enabled,getExploreMusicNotePublicationStateForSettlement:async()=>{throw Error('offline')}})('owner','song'),/offline/);
  assert.equal(reads,1,'public state must not invoke fence');
  await assert.rejects(makeGuard({status:'private',registered:false},{...enabled,readPrivateMusicNoteFenceEpoch:async()=>{throw Error('fence offline')}})('owner','song'),/fence offline/);
});


test('private preflight occurs before AI spend and before durable sending receipts', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const flushStart = page.indexOf('  const flushFavoriteDetailPendingPatch = async');
  const flushEnd = page.indexOf('  const queueFavoriteDetailPatch = async',flushStart);
  assert.ok(flushStart >= 0 && flushEnd > flushStart, 'flush contract exists');
  const flush = page.slice(flushStart, flushEnd);
  const primaryPrivate = flush.indexOf('await requireCurrentPrivateLyric(uid,pending.songId):undefined;');
  const primaryReceipt = flush.indexOf('attemptId=await beginMusicNoteDraftSettlement(uid,id,stored,sendUpdates,expectedEpoch');
  const primaryWrite = flush.indexOf('const committed=await updateFavorite(pending.songId,sendUpdates,pending.lyricExpectedFingerprint,undefined,expectedEpoch===undefined?undefined:{operationId:attemptId,expectedEpoch});');
  assert.ok(primaryPrivate >= 0 && primaryPrivate < primaryReceipt && primaryReceipt < primaryWrite,
    'no local sending receipt or canonical write before live privacy preflight');
  assert.match(flush, /canonicalWriteAttempted=true;\s*const committed=await updateFavorite\(pending\.songId/);
  assert.match(flush, /\(!canonicalWriteAttempted\|\|rejected\)/, 'provably unsent attempts must restore their recovery draft');
  assert.match(flush, /!canonicalCommitted&&\(!canonicalWriteAttempted\|\|rejected\)/,
    'ambiguous canonical outcomes must retain their journal rather than auto-replay');
  const recoveryStart = page.indexOf('  const flushAllMusicNoteLocalChangesForPageExit = async');
  const recoveryEnd = page.indexOf('  const musicNoteExitFlushInFlightRef',recoveryStart);
  assert.ok(recoveryStart >= 0 && recoveryEnd > recoveryStart, 'page exit recovery exists');
  const recovery = page.slice(recoveryStart,recoveryEnd);
  const recoveryPrivate=recovery.indexOf('await requireCurrentPrivateLyric(uid,current.sourceId):undefined;');
  const recoveryReceipt=recovery.indexOf('const attemptId=await beginMusicNoteDraftSettlement(uid,current.sourceId,stored,current.updates,expectedEpoch);');
  const recoveryWrite=recovery.indexOf('const committed=await updateFavorite(current.sourceId,current.updates,current.lyricExpectedFingerprint,undefined,expectedEpoch===undefined?undefined:{operationId:attemptId,expectedEpoch});');
  assert.ok(recoveryPrivate>=0 && recoveryPrivate<recoveryReceipt && recoveryReceipt<recoveryWrite,
    'page exit recovery must read current privacy before sending receipt');
  assert.match(recovery, /!canonicalCommitted&&\(!canonicalWriteAttempted\|\|/);
  const generation = page.slice(page.indexOf('  const generateNoteLyric=async'),page.indexOf('  const startNoteLyricEdit=',page.indexOf('  const generateNoteLyric=async')));
  const aiPreflight = generation.indexOf('await requireCurrentPrivateLyric(uid,id);');
  assert.ok(aiPreflight >= 0 && aiPreflight < generation.indexOf('translateTitleAndLyrics(') &&
    aiPreflight < generation.indexOf('regenerateLyricsOnly('),
    'do not request paid AI work with stale private state');
});


test('linked manual lyric edit spends zero AI credits on public, offline, owner, source or request drift', async () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const start = page.indexOf('  const confirmNoteVersionSave=async(dialog');
  const end = page.indexOf('\n  };', start);
  assert.ok(start >= 0 && end > start, 'exact linked edit function found');
  const fn = page.slice(start, end + '\n  };'.length);
  const runScenario = async ({ status = 'private', authUid = 'owner', selectedId = 'song', request = 7, driftAfterRead = false, linked = true } = {}) => {
    const editor = { source: { id: 'song' }, slot: 'korean', visible: { lang: 'ko', title: 'Title' },
      initialText: 'old', key: 'korean:history', request: 7 };
    const editRef = { current: editor };
    const auth = { currentUser: { uid: authUid } };
    const expenses = [];
    const committed = [];
    const statuses = [];
    const exports = {};
    let privateReads = 0;
    const context = {
      exports,
      user: { uid: 'owner' },
      auth,
      noteLyricEditorRef: editRef,
      noteLyricSelectedRef: { current: { id: selectedId } },
      favoriteDetailOpenRequestRef: { current: request },
      noteLyricBusyRef: { current: false },
      isSelectedSongReadOnly: false,
      isSyncEnabled: linked,
      editedKoreanLyrics: 'new Korean text',
      editedEnglishLyrics: '',
      foreignTargetLanguage: 'English',
      noteLanguageLabels: { en: { api: 'English' } },
      getFavoriteDocumentId: song => song?.id || '',
      buildMusicNoteLyricVersionPatch: (_source, slot, entry) => ({ [slot]: entry.text }),
      buildLyricVersionPatch: () => ({ korean: 'new Korean text' }),
      noteVersionSubmitRef: { current: false },
      noteVersionDialogValid: (d) => auth.currentUser?.uid === d.uid && (selectedId === d.id),
      noteLyricDirtyRef: { current: true },
      setNoteEditLetter: () => {}, setNoteVersionDialog: () => {},
      noteLyricParentOfKey: () => 0,
      noteLyricEntry: (lang, text, title) => ({ lang, text, title }),
      readNoteLyricView: () => ({ entry: { lang: 'en', title: 'English title' }, current: { text: '' }, viewKey: null, versions: { edits: {} } }),
      buildLyricContentOnlyTranslationTarget: lang => lang,
      translateLyrics: async (_text, lang) => { expenses.push(lang); return 'Translated text'; },
      noteLyricRequest: promise => promise,
      requireCurrentPrivateLyric: async (uid, sourceId) => {
        privateReads++;
        assert.equal(uid, 'owner');
        assert.equal(sourceId, 'song');
        if (status === 'offline') throw Error('offline');
        if (status !== 'private') throw Error('music-note-private-state-unverified');
        if (driftAfterRead) auth.currentUser.uid = 'other';
      },
      mergeMusicNoteDetailDraft: (a, b) => ({ ...a, ...b }),
      commitNoteLyricPatch: async (...args) => committed.push(args),
      setNoteLyricCursor: () => {},
      setIsEditing: () => {},
      setActiveEditSection: () => {},
      setIsSyncEnabled: () => {},
      setIsTranslating: () => {},
      showFavoriteToast: message => statuses.push(message),
      noteLyricError: error => String(error?.message || error),
      cancelModalEditing: () => {},
      console: { error: () => {} },
      Error, String, Object,
    };
    runInNewContext(transpile(fn + '\nexports.save = confirmNoteVersionSave;'), context);
    await exports.save({ kind: 'save', uid: 'owner', id: 'song', fingerprint: 'f', slot: 'korean', parent: 0, letter: 'A', replace: false });
    return { expenses, committed, statuses, privateReads };
  };
  const success = await runScenario();
  assert.equal(success.privateReads, 1);
  assert.equal(success.expenses.length, 1, 'verified private edit may request linked translation');
  assert.equal(success.committed.length, 1, 'verified private edit still saves');

  for (const [name, options] of [
    ['public transition', {status:'public'}],
    ['network offline', {status:'offline'}],
    ['auth drift', {authUid:'other'}],
    ['source switch', {selectedId:'another-song'}],
    ['request switch', {request:8}],
    ['auth changed while reading', {driftAfterRead:true}],
  ]) {
    const attempt = await runScenario(options);
    assert.equal(attempt.expenses.length, 0, name + ': AI must not start');
    assert.equal(attempt.committed.length, 0, name + ': draft must not be committed');
  }
  const unlinked = await runScenario({linked:false});
  assert.equal(unlinked.expenses.length, 0, 'manual unlinked edit must stay free');
  assert.equal(unlinked.committed.length, 1, 'manual unlinked edit must keep existing save path');
});


// ---- Fence ON path (flag injected by the test only; production flag stays false) ----
const loadFenceClient = () => {
  const exports = {};
  runInNewContext(transpile(source('src/services/musicNoteFenceCandidate.ts')), {
    exports, Error, URL, JSON, Object, Number, Math, Promise, String, setTimeout, clearTimeout, AbortController,
  });
  return exports;
};

// In-memory stand-in for the existing server contract: per-song epoch, private/public
// visibility, and an operationId replay cache. It never talks to a real service.
const createFenceServer = ({ epoch = 5, visibility = 'private', fingerprint = 'fp-1', loseAck = false } = {}) => {
  const state = { epoch, visibility, fingerprint, commits: [], requests: [], lastLyric: null, loseAck };
  const reject = (code) => Object.assign(Error('music-note-fence-ack-unknown'), { fenceCode: code });
  state.transport = async (user, body) => {
    state.requests.push(structuredClone(body));
    assert.equal(Object.hasOwn(body, 'uid'), false, 'uid must come from the verified token only');
    if (body.action === 'eligibility') return { uid: user.uid, sourceId: body.sourceId, epoch: state.epoch };
    if (state.lastLyric?.operationId === body.operationId) return { ...state.lastLyric.ack, replayed: true };
    if (state.visibility !== 'private') throw Object.assign(Error('music-note-private-state-unverified'), { fenceCode: 'FENCE_NOT_PRIVATE', musicNoteFenceDefiniteRejection: true, musicNoteCanonicalWriteRejected: true });
    if (body.expectedEpoch !== state.epoch || body.expectedFingerprint !== state.fingerprint)
      throw Object.assign(Error('music-note-lyric-concurrent-change'), { fenceCode: 'FENCE_LYRIC_CONFLICT', musicNoteFenceDefiniteRejection: true, musicNoteCanonicalWriteRejected: true });
    state.epoch += 1;
    const ack = { ok: true, uid: user.uid, sourceId: body.sourceId, operationId: body.operationId, epoch: state.epoch, outcome: 'committed',
      committedUpdates: { ...structuredClone(body.patch), updatedAtMs: 1000 + state.commits.length, searchTokens: ['t'] } };
    state.commits.push(structuredClone(body));
    state.lastLyric = { operationId: body.operationId, ack };
    if (state.loseAck) throw reject('FENCE_ACK_UNKNOWN');
    return ack;
  };
  return state;
};

const createFenceTab = ({ ordinary = { writes: [], fail: null }, drafts, server, status = () => ({ status: 'private', registered: false }), song, tabLabel = 'tab' }) => {
  const client = loadFenceClient();
  const user = { uid: 'owner', getIdToken: async () => 'token' };
  const exports = {};
  const noop = () => {};
  const emptyRef = () => ({ current: null });
  const toasts = [];
  const page = source('src/pages/FavoritesPage.tsx');
  const names = ['pruneFavoriteDetailPatchAgainstBaseline', 'draftConflictKey', 'markDetailDraftStorageConflict', 'requireDraftRefreshAfterMissing',
    'restoreDefinitelyRejectedDetailDraft', 'requireCurrentPrivateLyric', 'settleNonLyricPartFirst', 'queueFavoriteDetailPatch', 'flushFavoriteDetailPendingPatch', 'flushAllMusicNoteLocalChangesForPageExit'];
  const slice = (marker) => {
    const start = page.indexOf(marker);
    assert.notEqual(start, -1, marker);
    const end = page.indexOf('\n  };', start) + '\n  };'.length;
    return page.slice(start, end);
  };
  const functions = names.map((name) => ['requireCurrentPrivateLyric', 'restoreDefinitelyRejectedDetailDraft'].includes(name) ? slice('  const ' + name + '=async')
    : name === 'queueFavoriteDetailPatch' ? slice('  const queueFavoriteDetailPatch = async') : extractFunction(page, name)).join('\n');
  const calls = { updateFavorite: [], ackLost: 0 };
  runInNewContext(transpile(`${functions}\nObject.assign(exports, { ${names.join(', ')} });`), {
    ...drafts, ...titleRevisionDeps, exports, user, auth: { currentUser: user }, console: { ...console, error: noop, warn: noop }, Error, String, Object, JSON, Set,
    window: { addEventListener: noop, removeEventListener: noop },
    MUSIC_NOTE_FENCE_ENABLED: true,
    isMusicNoteTitleDraftHeld: () => false, holdMusicNoteTitleDraft: () => {}, releaseMusicNoteTitleDraftHold: () => {}, MUSIC_NOTE_TITLE_PATCH_KEYS: ['title', 'koreanTitle', 'englishTitle', 'displayGenre'],
    createMusicNoteFenceApplicationTransport: () => server.transport,
    splitMusicNoteFencePatch: client.splitMusicNoteFencePatch,
    readPrivateMusicNoteFenceEpoch: (u, id, transport) => client.readPrivateMusicNoteFenceEpoch(u, id, transport),
    getExploreMusicNotePublicationStateForSettlement: async () => status(),
    favoriteDetailOpenRequestRef: { current: 0 },
    favoriteDetailServerBaselineRef: emptyRef(),
    favoriteDetailPendingPatchRef: { current: new drafts.MusicNoteSongWorkIndex() },
    favoriteDetailDraftPersistInFlightRef: { current: new drafts.MusicNoteSongWorkIndex() },
    favoriteDetailFlushInFlightRef: { current: new drafts.MusicNoteSongWorkIndex() },
    detailDraftStorageConflictsRef: { current: new Set() },
    detailDraftRefreshNeededRef: { current: new Set() },
    detailDraftVerifiedSettlementRef: { current: new drafts.MusicNoteSongWorkIndex() },
    noteLyricEditorRef: emptyRef(), noteLyricRemotePendingRef: emptyRef(), noteLyricConflictRef: emptyRef(),
    showFavoriteToast: (message) => toasts.push(message),
    refreshExploreMusicNotePublicationContent428AfterSettlement: async (uid, id, attempt, needed, ack) => {
      drafts.requireMusicNoteDraftStored(ack);
      if (needed) {
        assert.equal(await drafts.beginMusicNoteDraftPublication(uid, id, attempt), 'stored');
        assert.equal(await drafts.confirmMusicNoteDraftPublication(uid, id, attempt), 'stored');
        assert.equal(await drafts.acknowledgeMusicNoteDraftSettlement(uid, id, attempt, 'ack', true), 'stored');
      }
    },
    activeFavoriteEditorSongIdRef: { current: song.id }, favoriteEditorReadySongIdRef: emptyRef(), popupOpenedSongIdRef: emptyRef(),
    selectedSong: song, setSelectedSong: noop, setFavoriteDetailSaveStatus: noop, setIsFavoriteDetailOpening: noop,
    isMusicNoteCardStateDirty: () => false, patchMusicNoteDetailCache: noop, syncFavoriteSunoCardMedia: noop,
    getFavoriteDocumentId: (value) => value?.id ?? '',
    getMusicNoteDetailSourceVersion: (value) => value?.updatedAtMs,
    mergeMusicNoteDetailPatch: drafts.mergeMusicNoteDetailDraft,
    favoritesStore: {
      getFavorites: () => [song], rememberMusicNoteTitleDraft: noop, clearMusicNoteTitleDraft: noop, supersededLocalTitleKeys: () => [], supersededTitleSettled: () => false,
    },
    hasMusicNoteTitlePatch: (patch) => ['title', 'koreanTitle', 'englishTitle', 'displayGenre'].some(key => Object.hasOwn(patch, key)),
    // Same call App.updateFavorite makes on its fence ON branch; no Firestore fallback exists here.
    updateFavorite: async (id, updates, fingerprint, _title, attempt) => {
      if (fingerprint === undefined) {
        assert.equal(Object.keys(updates).some((key) => ['lyrics', 'koreanTitle', 'englishTitle', 'appliedKeywords', 'lyricGenerationHistoryV1'].includes(key)), false, 'ordinary path never carries lyric keys');
        if (ordinary.fail) throw ordinary.fail;
        ordinary.writes.push({ id, updates: structuredClone(updates) });
        return;
      }
      calls.updateFavorite.push({ id, updates: structuredClone(updates), fingerprint, attempt });
      return client.savePrivateMusicNoteFence(user, id, fingerprint, updates, attempt, server.transport);
    },
  });
  return { exports, toasts, calls, label: tabLabel };
};

const lyricPatch = { lyrics: { korean: 'new lyric' }, koreanTitle: '새 제목' };

test('fence ON: private lyric save carries the persisted operation, epoch and fingerprint and settles once', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer();
  const song = { id: 'song', updatedAtMs: 100 };
  const tab = createFenceTab({ drafts, server, song });
  await tab.exports.queueFavoriteDetailPatch('song', lyricPatch, 'fp-1');
  const stored = await drafts.readMusicNoteDetailDraft('owner', 'song');
  assert.equal(stored.lyricExpectedFingerprint, 'fp-1');
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  const save = server.requests.filter((request) => request.action === 'save');
  assert.equal(save.length, 1);
  assert.deepEqual(Object.keys(save[0]).sort(), ['action', 'expectedEpoch', 'expectedFingerprint', 'operationId', 'patch', 'sourceId']);
  assert.equal(save[0].expectedEpoch, 5);
  assert.equal(save[0].expectedFingerprint, 'fp-1');
  assert.equal(tab.calls.updateFavorite[0].attempt.operationId, save[0].operationId);
  assert.equal(await drafts.readMusicNoteDetailDraft('owner', 'song'), null, 'exact ACK clears the local draft');
  await tab.exports.flushAllMusicNoteLocalChangesForPageExit();
  assert.equal(server.requests.filter((request) => request.action === 'save').length, 1, 'no second save after ACK');
});

test('fence ON: a song that turned public never reaches the server and keeps its local draft', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer();
  let state = { status: 'private', registered: false };
  const tab = createFenceTab({ drafts, server, song: { id: 'song', updatedAtMs: 100 }, status: () => state });
  await tab.exports.queueFavoriteDetailPatch('song', lyricPatch, 'fp-1');
  state = { status: 'public', registered: true };
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  await assert.rejects(tab.exports.flushAllMusicNoteLocalChangesForPageExit(), /still pending/, 'retained draft is reported, not sent');
  assert.equal(server.requests.length, 0, 'public state stops before eligibility, receipt and save');
  const kept = await drafts.readMusicNoteDetailDraft('owner', 'song');
  assert.equal(kept.updates.lyrics.korean, 'new lyric');
  assert.equal(kept.storageConflict, undefined, 'unsent draft stays a normal retryable draft');
});

test('fence ON: publication that wins the race is a definite rejection and is not repeated', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer();
  const tab = createFenceTab({ drafts, server, song: { id: 'song', updatedAtMs: 100 } });
  await tab.exports.queueFavoriteDetailPatch('song', lyricPatch, 'fp-1');
  server.visibility = 'public';
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  assert.equal(server.requests.filter((request) => request.action === 'save').length, 1);
  assert.equal(server.commits.length, 0);
  const restored = await drafts.readMusicNoteDetailDraft('owner', 'song');
  assert.equal(restored.updates.lyrics.korean, 'new lyric', 'rejected attempt restores its exact draft');
  assert.equal(restored.storageConflict, undefined);
});

test('fence ON: an epoch/fingerprint conflict restores the draft, shows the Korean conflict notice, and stops auto retry', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer({ fingerprint: 'changed-on-another-device' });
  const tab = createFenceTab({ drafts, server, song: { id: 'song', updatedAtMs: 100 } });
  await tab.exports.queueFavoriteDetailPatch('song', lyricPatch, 'fp-1');
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  await tab.exports.flushAllMusicNoteLocalChangesForPageExit().catch(() => {});
  assert.equal(server.requests.filter((request) => request.action === 'save').length, 1, 'no automatic resend after a conflict');
  assert.ok(tab.toasts.some((message) => message.includes('다른 기기의 가사와 임시 저장본이 겹칩니다')), tab.toasts.join('|'));
  assert.equal((await drafts.readMusicNoteDetailDraft('owner', 'song')).updates.lyrics.korean, 'new lyric');
});

test('fence ON: a lost ACK keeps the sending receipt, is never resent, and creates no second commit', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer({ loseAck: true });
  const tab = createFenceTab({ drafts, server, song: { id: 'song', updatedAtMs: 100 } });
  await tab.exports.queueFavoriteDetailPatch('song', lyricPatch, 'fp-1');
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  await tab.exports.flushAllMusicNoteLocalChangesForPageExit().catch(() => {});
  assert.equal(server.requests.filter((request) => request.action === 'save').length, 1, 'unknown outcome is not replayed');
  assert.equal(server.commits.length, 1);
  const inspected = await drafts.inspectMusicNoteDetailDraft('owner', 'song');
  assert.equal(inspected.settlement.state, 'sending');
  assert.equal(inspected.settlement.fenceAttempt.operationId, inspected.settlement.attemptId, 'persisted operationId is kept until exact ACK');
  assert.equal(inspected.draft.storageConflict, true);
});

test('fence ON: two tabs on one song send one operation (exclusive UID/song lock + durable receipt)', async () => {
  let tail = Promise.resolve();
  const locks = { request: (_key, _options, work) => { const run = tail.then(work); tail = run.catch(() => {}); return run; } };
  const records = new Map();
  const drafts = createDraftStorage({ locks, records });
  const server = createFenceServer();
  const song = { id: 'song', updatedAtMs: 100 };
  const tabA = createFenceTab({ drafts, server, song, tabLabel: 'A' });
  await tabA.exports.queueFavoriteDetailPatch('song', lyricPatch, 'fp-1');
  // Tab B loads the same stored draft into its own memory after a reload.
  const tabB = createFenceTab({ drafts, server, song, tabLabel: 'B' });
  await tabB.exports.queueFavoriteDetailPatch('song', lyricPatch, 'fp-1');
  await Promise.all([
    tabA.exports.flushFavoriteDetailPendingPatch('manual', 'song'),
    tabB.exports.flushFavoriteDetailPendingPatch('manual', 'song'),
  ]);
  assert.equal(server.commits.length, 1, 'exactly one canonical commit');
  assert.equal(server.requests.filter((request) => request.action === 'save').length, 1);
  assert.equal(new Set(server.commits.map((commit) => commit.operationId)).size, 1);
});

const mixedPatch = { ...lyricPatch, noteMemo: '메모 수정', prompt: '프롬프트 수정' };
const lyricKeys = ['lyrics', 'koreanTitle'];

test('split save: lyric + memo/prompt edited together are saved by two independent paths and nothing is lost', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer();
  const ordinary = { writes: [], fail: null };
  const tab = createFenceTab({ drafts, server, ordinary, song: { id: 'song', updatedAtMs: 100 } });
  await tab.exports.queueFavoriteDetailPatch('song', mixedPatch, 'fp-1');
  assert.equal((await drafts.readMusicNoteDetailDraft('owner', 'song')).updates.noteMemo, '메모 수정', 'mixed edits are admitted, not refused');
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  assert.deepEqual(ordinary.writes, [{ id: 'song', updates: { noteMemo: '메모 수정', prompt: '프롬프트 수정' } }]);
  assert.equal(server.commits.length, 1);
  assert.deepEqual(Object.keys(server.commits[0].patch).sort(), lyricKeys.sort(), 'fence carries lyric keys only');
  assert.equal(await drafts.readMusicNoteDetailDraft('owner', 'song'), null);
  await tab.exports.flushAllMusicNoteLocalChangesForPageExit();
  assert.equal(ordinary.writes.length, 1);
  assert.equal(server.commits.length, 1, 'no duplicate after both ACKs');
});

test('split save: a rejected ordinary write restores the WHOLE draft (lyric included) and sends nothing to the fence', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer();
  const ordinary = { writes: [], fail: Object.assign(Error('permission-denied'), { musicNoteCanonicalWriteRejected: true }) };
  const tab = createFenceTab({ drafts, server, ordinary, song: { id: 'song', updatedAtMs: 100 } });
  await tab.exports.queueFavoriteDetailPatch('song', mixedPatch, 'fp-1');
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  assert.equal(server.requests.length, 0);
  const kept = await drafts.readMusicNoteDetailDraft('owner', 'song');
  assert.equal(kept.updates.lyrics.korean, 'new lyric');
  assert.equal(kept.updates.noteMemo, '메모 수정');
  // The user can still keep editing and a later flush succeeds for both parts.
  ordinary.fail = null;
  await tab.exports.queueFavoriteDetailPatch('song', { noteMemo: '메모 재수정' });
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  assert.equal(ordinary.writes.at(-1).updates.noteMemo, '메모 재수정');
  assert.equal(server.commits.length, 1);
});

test('split save: a fence rejection after the ordinary ACK keeps the lyric draft and never repeats the memo write', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer({ fingerprint: 'changed-on-another-device' });
  const ordinary = { writes: [], fail: null };
  const tab = createFenceTab({ drafts, server, ordinary, song: { id: 'song', updatedAtMs: 100 } });
  await tab.exports.queueFavoriteDetailPatch('song', mixedPatch, 'fp-1');
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  await tab.exports.flushAllMusicNoteLocalChangesForPageExit().catch(() => {});
  assert.equal(ordinary.writes.length, 1, 'ordinary part ACKed once and not repeated');
  const kept = await drafts.readMusicNoteDetailDraft('owner', 'song');
  assert.equal(kept.updates.lyrics.korean, 'new lyric', 'lyric draft preserved');
  assert.equal(Object.hasOwn(kept.updates, 'noteMemo'), false, 'ACKed memo is not carried again');
});

test('split save: a lost fence ACK after the ordinary ACK is not resent and the memo is not rewritten', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer({ loseAck: true });
  const ordinary = { writes: [], fail: null };
  const tab = createFenceTab({ drafts, server, ordinary, song: { id: 'song', updatedAtMs: 100 } });
  await tab.exports.queueFavoriteDetailPatch('song', mixedPatch, 'fp-1');
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  await tab.exports.flushAllMusicNoteLocalChangesForPageExit().catch(() => {});
  assert.equal(ordinary.writes.length, 1);
  assert.equal(server.commits.length, 1);
  assert.equal(server.requests.filter((request) => request.action === 'save').length, 1);
});

test('split save: a lost ordinary ACK keeps the whole draft in the receipt and restores the lyric part on observed effect', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer();
  const ordinary = { writes: [], fail: Object.assign(Error('network'), {}) };
  const tab = createFenceTab({ drafts, server, ordinary, song: { id: 'song', updatedAtMs: 100 } });
  await tab.exports.queueFavoriteDetailPatch('song', mixedPatch, 'fp-1');
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  await tab.exports.flushAllMusicNoteLocalChangesForPageExit().catch(() => {});
  assert.equal(server.requests.length, 0, 'ambiguous ordinary outcome stops everything; no lyric send');
  const inspected = await drafts.inspectMusicNoteDetailDraft('owner', 'song');
  assert.equal(inspected.settlement.state, 'sending');
  assert.equal(inspected.settlement.snapshot.updates.lyrics.korean, 'new lyric', 'whole draft retained');
  assert.equal(inspected.settlement.residual.updates.lyrics.korean, 'new lyric');
  // Recovery observed the memo on the canonical doc: ACK restores the lyric draft atomically.
  assert.equal(await drafts.acknowledgeMusicNoteDraftSettlement('owner', 'song', inspected.settlement.attemptId, 'observed'), 'stored');
  assert.equal(await drafts.cleanupMusicNoteDraftSettlement('owner', 'song', inspected.settlement.attemptId), 'cleared');
  const restored = await drafts.readMusicNoteDetailDraft('owner', 'song');
  assert.deepEqual(Object.keys(restored.updates).sort(), lyricKeys.sort());
  assert.equal(restored.lyricExpectedFingerprint, 'fp-1');
  assert.equal(restored.storageConflict, undefined);
});

test('split save: a guarded draft whose lyric keys were pruned away is saved on the ordinary path only', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer();
  const ordinary = { writes: [], fail: null };
  const tab = createFenceTab({ drafts, server, ordinary, song: { id: 'song', updatedAtMs: 100 } });
  await tab.exports.queueFavoriteDetailPatch('song', { noteMemo: '메모만' }, 'fp-1');
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  assert.equal(server.requests.length, 0, 'no fence call, no epoch read');
  assert.equal(ordinary.writes.length, 1);
  assert.equal(await drafts.readMusicNoteDetailDraft('owner', 'song'), null);
});

test('split save: a pre-existing mixed draft written while the flag was OFF is split after activation', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer();
  const ordinary = { writes: [], fail: null };
  assert.equal(await drafts.writeMusicNoteDetailDraft('owner', 'song', 100, mixedPatch, 'fp-1'), 'stored');
  const tab = createFenceTab({ drafts, server, ordinary, song: { id: 'song', updatedAtMs: 100 } });
  await tab.exports.flushAllMusicNoteLocalChangesForPageExit();
  assert.equal(ordinary.writes.length, 1);
  assert.equal(server.commits.length, 1);
  assert.equal(await drafts.readMusicNoteDetailDraft('owner', 'song'), null);
});

test('split save: public transition after the ordinary ACK keeps only the lyric draft and sends nothing', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer();
  const ordinary = { writes: [], fail: null };
  let state = { status: 'private', registered: false };
  const tab = createFenceTab({ drafts, server, ordinary, song: { id: 'song', updatedAtMs: 100 }, status: () => state });
  await tab.exports.queueFavoriteDetailPatch('song', mixedPatch, 'fp-1');
  // First private read happens at the lyric phase, after the ordinary ACK.
  const original = ordinary.writes.push.bind(ordinary.writes);
  ordinary.writes.push = (...args) => { state = { status: 'public', registered: true }; return original(...args); };
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  assert.equal(ordinary.writes.length, 1);
  assert.equal(server.requests.length, 0);
  const kept = await drafts.readMusicNoteDetailDraft('owner', 'song');
  assert.equal(kept.updates.lyrics.korean, 'new lyric');
  assert.equal(Object.hasOwn(kept.updates, 'noteMemo'), false);
});

const PINNED_FENCE_ENDPOINT = 'https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/saveMusicNotePrivateLyricP0';

const listSourceFiles = (dir) => readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true, recursive: true })
  .filter((entry) => entry.isFile() && /\.(ts|tsx|js|mjs)$/.test(entry.name))
  .map((entry) => `${relative(fileURLToPath(new URL('../', import.meta.url)), join(entry.parentPath ?? entry.path, entry.name)).replace(/\\/g, '/')}`);

test('wiring: the only app endpoint is the pinned constant in createMusicNoteFenceApplicationTransport', () => {
  const candidate = source('src/services/musicNoteFenceCandidate.ts');
  assert.match(candidate, /export const MUSIC_NOTE_FENCE_ENABLED: boolean = false;/);
  // Exactly one URL literal in the candidate, and it lives inside the application factory.
  assert.deepEqual(candidate.match(/https?:\/\/[^'"\s]+/g), [PINNED_FENCE_ENDPOINT], 'only the pinned endpoint is permitted');
  const factoryStart = candidate.indexOf('export function createMusicNoteFenceApplicationTransport(');
  const factoryEnd = candidate.indexOf('\n}\n', factoryStart);
  assert.ok(factoryStart >= 0 && factoryEnd > factoryStart);
  const factory = candidate.slice(factoryStart, factoryEnd);
  assert.ok(factory.includes(`endpoint: '${PINNED_FENCE_ENDPOINT}'`), 'pinned endpoint is a literal inside the factory');
  assert.match(factory, /if \(!options.enabled\) return unavailable;\s*return createMusicNoteFenceHttpTransport\(/, 'disabled transport returns before constructing HTTP transport');
  assert.doesNotMatch(factory.slice(0, factory.indexOf('{\n')), /endpoint/, 'factory options expose no endpoint parameter');
  assert.doesNotMatch(factory, /options\.endpoint|\.\.\.options/, 'factory never forwards a caller-supplied endpoint');
  // No other app source carries the function name or URL, and none constructs the raw HTTP transport.
  for (const file of listSourceFiles('src')) {
    if (file === 'src/services/musicNoteFenceCandidate.ts') continue;
    const text = source(file);
    // Other features legitimately call their own Firebase functions; only the fence function is pinned here.
    assert.doesNotMatch(text, /saveMusicNotePrivateLyricP0/, `${file} must not carry a fence endpoint`);
    assert.doesNotMatch(text, /createMusicNoteFenceHttpTransport/, `${file} must not construct the raw HTTP transport`);
  }
  // Every app construction is gated by the compile-time flag and passes no endpoint.
  const callsites = ['src/App.tsx', 'src/pages/FavoritesPage.tsx']
    .flatMap((file) => source(file).match(/createMusicNoteFenceApplicationTransport\(\{[^}]*\}\)/g) || []);
  assert.equal(callsites.length, 2, 'exactly the save (App) and eligibility (FavoritesPage) callers');
  for (const call of callsites) {
    assert.match(call, /^createMusicNoteFenceApplicationTransport\(\{enabled:MUSIC_NOTE_FENCE_ENABLED,currentUid:\(\)=>auth\.currentUser\?\.uid,fetchImpl:\(url,init\)=>fetch\(url,init\)\}\)$/);
  }
});

test('runtime: flag OFF sends 0 fetches; ON ignores any injected URL and uses only the pinned endpoint', async () => {
  const candidate = source('src/services/musicNoteFenceCandidate.ts');
  const fence = {};
  runInNewContext(transpile(candidate), { exports: fence, Error, URL, JSON, Object, Number, Math, Promise, String, setTimeout, clearTimeout, AbortController });
  assert.equal(fence.MUSIC_NOTE_FENCE_ENABLED, false);
  const urls = [];
  const fetchImpl = async (url) => { urls.push(url); return { status: 200, ok: true, json: async () => ({ uid: 'owner', sourceId: 'song', epoch: 3 }) }; };
  const user = { uid: 'owner', getIdToken: async () => 'token' };
  const injected = { endpoint: 'https://attacker.example/steal', url: 'https://attacker.example/x' };
  const off = fence.createMusicNoteFenceApplicationTransport({ enabled: fence.MUSIC_NOTE_FENCE_ENABLED, currentUid: () => 'owner', fetchImpl, ...injected });
  await assert.rejects(fence.readPrivateMusicNoteFenceEpoch(user, 'song', off), /music-note-fence-unavailable/);
  const saveError = await fence.savePrivateMusicNoteFence(user, 'song', 'fp', { lyrics: {} }, { operationId: 'op', expectedEpoch: 3 }, off).catch((e) => e);
  assert.equal(saveError.message, 'music-note-fence-unavailable');
  assert.equal(fence.isMusicNoteFenceDefiniteRejection(saveError), true, 'OFF is provably unsent');
  assert.equal(urls.length, 0, 'flag OFF performs zero fetches');
  const on = fence.createMusicNoteFenceApplicationTransport({ enabled: true, currentUid: () => 'owner', fetchImpl, ...injected });
  assert.equal(await fence.readPrivateMusicNoteFenceEpoch(user, 'song', on), 3);
  assert.deepEqual(urls, [PINNED_FENCE_ENDPOINT], 'injected URLs are ignored');
});

test('wiring: App uses the fence only behind the OFF flag, binds the caller, never falls back to Firestore, and classifies definite rejections', () => {
  const app = source('src/App.tsx');
  const fenceBranch = app.slice(app.indexOf('const writeFavorite = lyricExpectedFingerprint !== undefined && MUSIC_NOTE_FENCE_ENABLED'));
  const branch = fenceBranch.slice(0, fenceBranch.indexOf(': lyricExpectedFingerprint !== undefined'));
  assert.match(branch, /if\(!user\?\.uid\|\|auth\.currentUser\?\.uid!==user\.uid\|\|!fenceAttempt\)throw musicNoteFenceUnavailableError\(\);[\s\S]*?knownOwner&&knownOwner!==user\.uid\)throw new Error\('music-note-lyric-target-unavailable'\);[\s\S]*?savePrivateMusicNoteFence\(user,id,lyricExpectedFingerprint,updates,fenceAttempt,createMusicNoteFenceApplicationTransport\(/,
    'signed-in uid and known song owner are bound before the fence call');
  assert.doesNotMatch(branch, /updateDoc|runTransaction|setDoc/, 'no direct Firestore fallback inside the fence branch');
  assert.match(app, /isMusicNoteFenceDefiniteRejection\(error\)\|\|\['permission-denied'/);
  // OFF keeps the pre-existing exact-document transaction, which re-checks the canonical owner.
  const offBranch = fenceBranch.slice(fenceBranch.indexOf(': lyricExpectedFingerprint !== undefined'), fenceBranch.indexOf(': () => updateDoc(favoriteRef,sanitizedUpdates)'));
  assert.match(offBranch, /canonical\.uid!==user\.uid/);
  assert.match(offBranch, /musicNoteLyricFingerprint\(canonical\)!==lyricExpectedFingerprint/);
});

test('caller binding: App fence branch rejects a known foreign owner before any network call', async () => {
  const app = source('src/App.tsx');
  const start = app.indexOf('        ? async () => {\n          if(!user?.uid||auth.currentUser?.uid!==user.uid||!fenceAttempt)');
  const end = app.indexOf('\n        }\n        : lyricExpectedFingerprint !== undefined', start);
  assert.ok(start >= 0 && end > start, 'fence branch body exists');
  const body = app.slice(start + '        ? '.length, end + '\n        }'.length);
  const run = (currentFavorite, overrides = {}) => {
    let sends = 0;
    const exports = {};
    runInNewContext(transpile(`exports.write = ${body};`), {
      exports, Error, Object, String,
      user: { uid: 'owner' }, auth: { currentUser: { uid: 'owner' } }, id: 'song', lyricExpectedFingerprint: 'fp',
      updates: { lyrics: {} }, fenceAttempt: { operationId: 'op', expectedEpoch: 1 }, currentFavorite,
      musicNoteFenceUnavailableError: () => Error('music-note-fence-unavailable'),
      MUSIC_NOTE_FENCE_ENABLED: true, fetch: () => { throw Error('real fetch must not be reached'); },
      createMusicNoteFenceApplicationTransport: () => 'transport',
      savePrivateMusicNoteFence: async () => { sends++; return { updatedAtMs: 5 }; },
      sanitizeForFirestore: (x) => x, syncItem: {}, sanitizedUpdates: {}, favoriteUpdatedAtMs: 0,
      ...overrides,
    });
    return { promise: exports.write(), sends: () => sends };
  };
  const foreign = run({ uid: 'stranger' });
  await assert.rejects(foreign.promise, /music-note-lyric-target-unavailable/);
  assert.equal(foreign.sends(), 0);
  const foreignLegacy = run({ ownerUid: 'stranger' });
  await assert.rejects(foreignLegacy.promise, /music-note-lyric-target-unavailable/);
  assert.equal(foreignLegacy.sends(), 0);
  const switched = run({ uid: 'owner' }, { auth: { currentUser: { uid: 'other' } } });
  await assert.rejects(switched.promise, /music-note-fence-unavailable/);
  assert.equal(switched.sends(), 0);
  const noAttempt = run({ uid: 'owner' }, { fenceAttempt: undefined });
  await assert.rejects(noAttempt.promise, /music-note-fence-unavailable/);
  assert.equal(noAttempt.sends(), 0);
  const own = run({ uid: 'owner' });
  await own.promise;
  assert.equal(own.sends(), 1);
});

test('reopen after a lost ordinary ACK of a split draft applies the observed effect and restores the lyric draft without an error', async () => {
  const drafts = createDraftStorage();
  const server = createFenceServer();
  const ordinary = { writes: [], fail: Object.assign(Error('network'), {}) };
  const song = { id: 'song', uid: 'owner', updatedAtMs: 100, lyrics: { korean: 'old lyric' }, noteMemo: '' };
  const tab = createFenceTab({ drafts, server, ordinary, song });
  await tab.exports.queueFavoriteDetailPatch('song', mixedPatch, 'fp-1');
  await tab.exports.flushFavoriteDetailPendingPatch('manual', 'song');
  assert.equal((await drafts.inspectMusicNoteDetailDraft('owner', 'song')).settlement.state, 'sending');

  // The memo write actually reached the server; the response was lost. Reopen the song.
  const canonical = { ...song, noteMemo: '메모 수정', prompt: '프롬프트 수정', updatedAtMs: 200 };
  const user = { uid: 'owner' };
  const noop = () => {};
  const emptyRef = () => ({ current: null });
  const toasts = [];
  const selected = [];
  const pending = new drafts.MusicNoteSongWorkIndex();
  const exports = {};
  const page = source('src/pages/FavoritesPage.tsx');
  const names = ['draftConflictKey', 'markDetailDraftStorageConflict', 'requireDraftRefreshAfterMissing', 'openFavoriteDetail'];
  const functions = names.map((name) => extractFunction(page, name)).join('\n');
  runInNewContext(transpile(`${functions}\nObject.assign(exports, { ${names.join(', ')} });`), {
    ...drafts, ...titleRevisionDeps, exports, user, auth: { currentUser: user }, console: { ...console, warn: noop, error: noop },
    db: {}, doc: (_db, _collection, id) => ({ id }),
    getDocFromServer: async () => ({ metadata: { fromCache: false, hasPendingWrites: false }, exists: () => true, data: () => structuredClone(canonical) }),
    musicNoteLyricFingerprint: () => 'fp-1',
    favoriteDetailOpenRequestRef: { current: 0 }, favoriteDetailServerBaselineRef: emptyRef(),
    favoriteDetailPendingPatchRef: { current: pending },
    favoriteDetailDraftPersistInFlightRef: { current: new drafts.MusicNoteSongWorkIndex() },
    favoriteDetailFlushInFlightRef: { current: new drafts.MusicNoteSongWorkIndex() },
    detailDraftStorageConflictsRef: { current: new Set() }, detailDraftRefreshNeededRef: { current: new Set() },
    detailDraftVerifiedSettlementRef: { current: new drafts.MusicNoteSongWorkIndex() },
    noteLyricEditorRef: emptyRef(), noteLyricRemotePendingRef: emptyRef(), noteLyricConflictRef: emptyRef(),
    showFavoriteToast: (message) => toasts.push(message), setNoteLyricPicker: noop,
    refreshExploreMusicNotePublicationContent428AfterSettlement: async (_u, _i, _a, needed) => assert.equal(needed, false),
    popupOpenedSongIdRef: emptyRef(), activeFavoriteEditorSongIdRef: emptyRef(), favoriteEditorReadySongIdRef: emptyRef(),
    isMusicNoteSharedView: false, isSharedMusicNoteItem: () => false, isMusicNoteCardStateDirty: () => false,
    hydrateCatalogFavorite: async (value) => value,
    getFavoriteDocumentId: (value) => value?.id ?? '', getMusicNoteDetailSourceVersion: (value) => value?.updatedAtMs,
    mergeMusicNoteDetailPatch: drafts.mergeMusicNoteDetailDraft,
    normalizeFavoritePromptForDisplay: String, normalizeFavoriteLyricsForDisplay: String,
    setSelectedSong: (value) => selected.push(value), setIsFavoriteDetailOpening: noop, setFavoriteDetailSaveStatus: noop,
    rememberMusicNoteMediaPreview: noop, syncFavoriteSunoCardMedia: noop, patchMusicNoteDetailCache: noop, closeSelectedSong: noop,
    isMusicNoteTitleDraftHeld: () => false, holdMusicNoteTitleDraft: () => {}, releaseMusicNoteTitleDraftHold: () => {}, favoritesStore: { getFavorites: () => [song], getMusicNoteTitleSource: value => value, rememberConfirmedMusicNoteTitle: () => {}, getConfirmedMusicNoteTitleRow: () => null, applyRemoteMusicNoteTitlePreview: value => value, supersededLocalTitleKeys: () => [], supersededTitleSettled: () => false, clearMusicNoteTitleDraft: noop },
  });
  await exports.openFavoriteDetail(song);
  assert.deepEqual(toasts.filter((message) => message.includes('저장 결과를 확인하지 못했습니다')), [], toasts.join('|'));
  const restored = pending.get('owner', 'song');
  assert.ok(restored, 'lyric remainder becomes the active pending patch');
  assert.equal(restored.updates.lyrics.korean, 'new lyric');
  assert.equal(Object.hasOwn(restored.updates, 'noteMemo'), false, 'ACKed memo is not carried again');
  assert.equal(restored.lyricExpectedFingerprint, 'fp-1');
  const stored = await drafts.inspectMusicNoteDetailDraft('owner', 'song');
  assert.equal(stored.settlement, undefined, 'receipt cleaned up');
  assert.equal(stored.draft.updates.lyrics.korean, 'new lyric');
  assert.equal(stored.draft.storageConflict, undefined);
  assert.equal(selected.at(-1).noteMemo, '메모 수정', 'screen shows the fresh canonical memo plus the pending lyric');
  assert.equal(selected.at(-1).lyrics.korean, 'new lyric');
});


test('foreign-only Music Note additions preserve original language, title and history in both legacy slot layouts', () => {
  const lyrics={};
  runInNewContext(transpile(source('src/lib/recentUnconfirmedRecovery436.ts')),{exports:lyrics,TextEncoder});
  for(const originalSlot of ['korean','english']){
    for(const target of ['ko','ja','zh','es','fr','de','ru','th']){
      const original={lyrics:{korean:'',english:'',[originalSlot]:'English original'},koreanTitle:originalSlot==='korean'?'Original title':'',englishTitle:originalSlot==='english'?'Original title':'',appliedKeywords:{lyricLanguages:['en'],secondaryLanguage:'en'},lyricGenerationHistoryV1:{foreign:{selectedId:'original',entries:[{id:'original',at:1,lang:'en',text:'English original',title:'Original title'}]}}};
      const empty=originalSlot==='korean'?'english':'korean';
      const patch=lyrics.buildMusicNoteLyricVersionPatch(original,empty,{id:'new',at:2,lang:target,text:'Translated text',title:'Translated title'});
      const saved={...original,...patch};
      const slots=lyrics.musicNoteLyricSlots(saved);
      const old=target==='ko'?slots.english:slots.korean;
      const added=target==='ko'?slots.korean:slots.english;
      assert.equal(old.lang,'en');assert.equal(old.text,'English original');assert.equal(old.title,'Original title');
      assert.equal(added.lang,target);assert.equal(added.text,'Translated text');assert.equal(added.title,'Translated title');
      assert.equal(saved.lyricGenerationHistoryV1.foreign.selectedId,'original');
      assert.equal(saved.lyricGenerationHistoryV1[target==='ko'?'ko':'secondForeign'].selectedId,'new');
      const display=lyrics.musicNoteLyricDisplaySlots(saved);
      assert.equal(slots[display[0]].lang,'en');
      assert.equal(slots[display[1]].lang,target);
      assert.deepEqual(Array.from(saved.appliedKeywords.lyricLanguages),['en',target]);
    }
  }
});


test('Music Note foreign-only add: bundle success, empty bundle fallback, timeout and save failure',async()=>{
  const page=source('src/pages/FavoritesPage.tsx');
  const fn=page.slice(page.indexOf('  const generateNoteLyric=async'),page.indexOf('  const startNoteLyricEdit='));
  const lyrics={};
  runInNewContext(transpile(source('src/lib/recentUnconfirmedRecovery436.ts')),{exports:lyrics,TextEncoder});
  // Exercise the real service error normalization before the UI handler.
  const service=source('src/services/geminiService.ts');
  const errorStart=service.indexOf('function handleGeminiError(');
  const errorEnd=service.indexOf('\n}',errorStart)+2;
  assert.ok(errorStart>=0&&errorEnd>errorStart);
  const normalized={};
  runInNewContext(transpile(service.slice(errorStart,errorEnd)+'\nexports.normalize=handleGeminiError;'),{exports:normalized,console:{error:()=>{}}});
  const upstreamErrors={
    'auth-401':{code:401,status:'UNAUTHENTICATED'},
    'permission-403':{code:403,status:'PERMISSION_DENIED'},
    'deadline-408':{code:408,status:'DEADLINE_EXCEEDED'},
    'upstream-503':{code:503,status:'GEMINI_UPSTREAM_UNAVAILABLE'},
    'quota-429':{code:429,status:'RESOURCE_EXHAUSTED'},
  };
  for(const scenario of ['ko','ja','fallback','timeout','save-failure',...Object.keys(upstreamErrors),'unknown-rejection']){
    const song={id:'note',englishTitle:'Original title',lyrics:{korean:'',english:'Original English lyric'},appliedKeywords:{lyricLanguages:['en'],secondaryLanguage:'en'}};
    const calls=[],saved=[],failures=[],busy=[];
    const exports={},noop=()=>{};
    const target=scenario==='ja'?'ja':'ko';
    runInNewContext(transpile(fn+'\nexports.generate=generateNoteLyric;'),{
      ...lyrics,exports,user:{uid:'owner'},auth:{currentUser:{uid:'owner'}},
      noteLyricSelectedRef:{current:song},isSelectedSongReadOnly:false,isFavoriteDetailOpening:false,isEditing:false,
      notePrivateLyricVerified:true,requireCurrentPrivateLyric:async()=>{},
      noteLyricBusyRef:{current:false},favoriteDetailOpenRequestRef:{current:1},
      noteLyricConflictRef:{current:null},detailDraftStorageConflictsRef:{current:new Set()},
      detailDraftRefreshNeededRef:{current:new Set()},draftConflictKey:(u,id)=>u+':'+id,
      getFavoriteDocumentId:value=>value.id,noteLyricCursorsRef:{current:{}},
      readNoteLyricView:(value,slot)=>{const current=lyrics.musicNoteLyricSlots(value)[slot];return {key:current.lane,index:0,current,entry:current};},
      noteKoreanSource:()=>null,noteLyricRequest:promise=>promise,preserveTranslatedLyricCues:(_source,text)=>text,
      noteLanguageLabels:{ko:{api:'Korean'},ja:{api:'Japanese'}},
      translateTitleAndLyrics:async(title,text,lang)=>{calls.push(['bundle',title,text,lang]);if(scenario==='timeout')throw Error('music-note-lyric-timeout');if(upstreamErrors[scenario])normalized.normalize(upstreamErrors[scenario],'translateTitleAndLyrics');if(scenario==='unknown-rejection')throw Error('unknown service failure');return {title:'New title',lyrics:scenario==='fallback'?'':'New lyrics'};},
      translateLyrics:async(text,lang)=>{calls.push(['fallback',text,lang]);return text==='Original English lyric'?'New lyrics':'New title';},
      noteLyricEntry:(lang,text,title)=>({id:'added',at:2,lang,text,title}),
      commitNoteLyricPatch:async(_song,patch)=>{if(scenario==='save-failure')throw Error('storage');saved.push(patch);},
      setNoteLyricPicker:noop,setNoteLyricBusy:v=>busy.push(v),setNoteLyricCursor:noop,setNoteLyricFailure:v=>{if(v)failures.push(v);},
      noteLyricError:e=>e.message,showFavoriteToast:noop,console:{error:noop,warn:noop},
    });
    await exports.generate('korean',target);
    assert.equal(calls[0][2],'Original English lyric');
    assert.equal(busy.at(-1),null);
    if(scenario==='timeout'||scenario==='save-failure'||upstreamErrors[scenario]||scenario==='unknown-rejection'){
      assert.equal(saved.length,0);assert.equal(calls.length,1);
      assert.match(failures[0].message,scenario==='save-failure'?/가사 저장 실패/:/가사 생성 실패/);
      assert.equal(song.lyrics.english,'Original English lyric');
      assert.equal(song.lyrics.korean,'');
    }else{
      assert.equal(saved.length,1);assert.equal(failures.length,0);
      const slots=lyrics.musicNoteLyricSlots({...song,...saved[0]});
      const added=target==='ko'?slots.korean:slots.english;
      const original=target==='ko'?slots.english:slots.korean;
      assert.equal(added.lang,target);assert.equal(added.text,'New lyrics');
      assert.equal(original.lang,'en');assert.equal(original.text,'Original English lyric');
      assert.equal(calls.length,scenario==='fallback'?3:1);
    }
  }
});

test('Music Note addition exposes every missing language and both slots reuse guarded card',()=>{
  const page=source('src/pages/FavoritesPage.tsx');
  const body=page.slice(page.indexOf('  const renderNoteLyricBody='),page.indexOf('  // Existing UID-scoped signal'));
  assert.match(body,/Object\.keys\(noteLanguageLabels\)\.filter\(lang=>!otherLanguages\.includes\(lang\)\)/);
  assert.match(body,/onGenerate=\{lang=>void generateNoteLyric\(slot,lang\)\}/);
  assert.match(page,/renderNoteLyricBody\('english'\)/);
  assert.match(page,/renderNoteLyricBody\('korean'\)/);
  assert.match(body,/role="alert"/);
});

test('Studio missing-language header uses the identical responsive action group as a lyric card',()=>{
  const app=source('src/App.tsx');
  const card=app.slice(app.indexOf('const renderAddLyricsLanguageCard ='),app.indexOf('const renderLyricsCard =',app.indexOf('const renderAddLyricsLanguageCard =')));
  assert.match(card,/가사 언어 추가/);
  assert.match(card,/className="soridraw-lyric-card-actions flex items-center gap-2"/);
  assert.match(card,/disabled tabIndex=\{-1\} className="invisible pointer-events-none flex h-11 w-11/);
});

test('primary card order is stable across Korean and foreign language changes in legacy layouts',()=>{
  const api={};
  runInNewContext(transpile(source('src/lib/recentUnconfirmedRecovery436.ts')),{exports:api,TextEncoder});
  for(const initialSlot of ['korean','english']){
    let song={lyrics:{korean:'',english:'',[initialSlot]:'Base lyric'},koreanTitle:initialSlot==='korean'?'Base title':'',englishTitle:initialSlot==='english'?'Base title':'',appliedKeywords:{lyricLanguages:['en'],secondaryLanguage:'en'}};
    assert.equal(api.musicNoteLyricDisplaySlots(song)[0],initialSlot);
    for(const [i,lang] of ['ja','ko','fr','ko'].entries()){
      const slot=api.musicNoteLyricDisplaySlots(song)[1];
      const patch=api.buildMusicNoteLyricVersionPatch(song,slot,{id:'new'+i,at:100+i,lang,text:'Translation '+i,title:'Title '+i});
      song={...song,...patch};
      const slots=api.musicNoteLyricSlots(song),display=api.musicNoteLyricDisplaySlots(song);
      assert.equal(slots[display[0]].lang,'en');assert.equal(slots[display[0]].text,'Base lyric');
      assert.equal(slots[display[1]].lang,lang);assert.equal(slots[display[1]].text,'Translation '+i);
      assert.deepEqual(Array.from(song.appliedKeywords.lyricLanguages),['en',lang]);
      const added=slots[display[1]];
      const lane=api.lyricHistoryLaneForCurrent(song.lyricGenerationHistoryV1,added,added.lane);
      assert.equal(song.lyricGenerationHistoryV1[lane].selectedId,'new'+i);
      assert.equal(song.lyricGenerationHistoryV1[lane].entries.filter(x=>/^new/.test(x.id)&&!x.id.endsWith('-previous')).length,i+1);
      if(lang==='ko')assert.equal(song.lyrics.korean,'Translation '+i);
    }
  }
});
test('translated vocal and instrument cues are preserved without new AI',()=>{
  const api={};
  runInNewContext(transpile(source('src/lib/lyricCueProjection.ts')),{exports:api,TextEncoder});
  const src='[Verse 1: soft breath, Male A]\n[Guitar: clean arpeggio]\nOne line\nTwo lines\n\n[Chorus: full voice]\nThree lines';
  const expected='[Verse 1: soft breath, Male A]\n[Guitar: clean arpeggio]\n한 줄\n두 줄\n\n[Chorus: full voice]\n세 줄';
  assert.equal(api.preserveTranslatedLyricCues(src,'한 줄\n두 줄\n세 줄'),expected);
  assert.equal(api.preserveTranslatedLyricCues(src,expected),expected);
  // Identical cue names are insufficient: their sung-line boundaries must match.
  const shifted='[Verse 1: soft breath, Male A]\n[Guitar: clean arpeggio]\n한 줄\n[Chorus: full voice]\n두 줄\n세 줄';
  assert.equal(api.preserveTranslatedLyricCues(src,shifted),expected);
  assert.throws(()=>api.preserveTranslatedLyricCues(src,'[Verse 1: soft breath, Male A]\n[Guitar: clean arpeggio]\n한 줄\n[Chorus: full voice]\n세 줄'),/lyric-translation-cue-structure/);
  assert.throws(()=>api.preserveTranslatedLyricCues(src,expected+'\n네 줄'),/lyric-translation-cue-structure/);
  assert.throws(()=>api.preserveTranslatedLyricCues(src,'한 줄\n두 줄'),/lyric-translation-cue-structure/);
  assert.equal(api.preserveTranslatedLyricCues('No cues','가사'),'가사');
});
test('Studio and Music Note render primary then added card and include Korean in added-language picker',()=>{
  const app=source('src/App.tsx'),page=source('src/pages/FavoritesPage.tsx'),loading=source('src/components/music/MusicNoteLoadingState.tsx');
  const display=app.slice(app.indexOf('  const getDisplayLyricLanguages ='),app.indexOf('  const getSecondaryLyricLanguageLabel ='));
  const exports={};
  runInNewContext(transpile(display+'\nexports.display=getDisplayLyricLanguages;'),{exports,result:null,getGeneratedLyricLanguages:s=>s.appliedKeywords.lyricLanguages});
  assert.deepEqual(Array.from(exports.display({appliedKeywords:{lyricLanguages:['en','ko']}})),['en','ko']);
  assert.match(app,/displayLyricLanguages\[1\] === lang && <button/);
  assert.match(app,/options=\{\(\['ko','en','ja','zh','es','fr','de','ru','th'\]/);
  assert.match(page,/musicNoteLyricDisplaySlots\(selectedSong\)\[1\]===slot/);
  assert.match(page,/options=\{Object\.keys\(noteLanguageLabels\)\.map/);
  assert.match(page,/musicNoteLyricDisplaySlots\(selectedSong\)\[0\]==='english'\?'order-1':'order-2'/);
  assert.match(loading,/animate-spin text-\[#FF7A72\]/);
});

test('confirmed Music Note title is durable and visible before navigation and after offline restart', async () => {
  const uid = 'account';
  const song = { id: 'note', uid, updatedAtMs: 100, title: 'Old title', prompt: 'old prompt' };
  const other = { ...song, id: 'other' };
  const updates = { title: 'New title', koreanTitle: '새 제목', englishTitle: '', displayGenre: 'Jazz', prompt: 'new prompt' };
  const records = new Map();
  const writes = [];
  const signals = [];
  const makePage = (online = true) => {
    const drafts = createDraftStorage({ records });
    const storeModule = {};
    runInNewContext(transpile(source('src/hooks/useFavoritesStore.ts')), {
      exports: storeModule,
      require: (name) => name === 'react' ? {} : name.includes('musicNoteDetailCache')
        ? { getMusicNoteDetailSourceVersion: (value) => value?.updatedAtMs || 0 }
        : { isMusicNoteItemRemoved: () => false },
    });
    const { favoritesStore, hasMusicNoteTitlePatch } = storeModule;
    favoritesStore.setFavorites([song, other]);
    const exports = {};
    const user = { uid };
    const workIndex = () => ({ current: new drafts.MusicNoteSongWorkIndex() });
    const names = ['restoreDefinitelyRejectedDetailDraft', 'queueFavoriteDetailPatch', 'commitFavoriteDraftIfNeeded', 'handleSave', 'cancelModalEditing', 'closeSelectedSong',
      'musicNoteSongIsPublicForFlush', 'musicNotePendingNeedsImmediateFlush', 'flushLyricMemoPendingNow', 'flushFavoriteDetailPendingPatch', 'flushAllMusicNoteLocalChangesForPageExit'];
    const page = source('src/pages/FavoritesPage.tsx');
    const noop = () => {};
    const ref = (current = null) => ({ current });
    let selected = song;
    const boundary = {};
    runInNewContext(transpile(source('src/data/v1MutationBoundary.ts')), { exports: boundary, console });
    const sync = source('src/services/userDomainSyncService.ts');
    const hookStart = sync.indexOf('addV1MutationPostSuccessHook(async (context, result) => {');
    assert.notEqual(hookStart, -1);
    const hookEnd = sync.indexOf('\n});', hookStart);
    assert.notEqual(hookEnd, -1);
    const functions = [extractFunction(source('src/App.tsx'), 'updateFavorite'),
      extractFunction(sync, 'publishSignal', ''),
      extractFunction(sync, 'publishMusicNoteDetailPreviewDelta', '', 'export const'),
      sync.slice(hookStart, hookEnd + '\n});'.length),
      ...names.map((name) => {
        if (!['restoreDefinitelyRejectedDetailDraft'].includes(name)) return extractFunction(page, name);
        const start = page.indexOf('  const ' + name + '=async');
        assert.notEqual(start, -1, name);
        return page.slice(start, page.indexOf('\n  };', start) + '\n  };'.length);
      })].join('\n');
    runInNewContext(transpile(`${functions}\nObject.assign(exports, { ${names.join(', ')} });`), {
      ...drafts, ...titleRevisionDeps,
      isMusicNoteTitleDraftHeld: () => false, holdMusicNoteTitleDraft: () => {}, releaseMusicNoteTitleDraftHold: () => {}, MUSIC_NOTE_TITLE_PATCH_KEYS: ['title', 'koreanTitle', 'englishTitle', 'displayGenre'], showFavoriteToast: () => {},
      settleStudioHeartSaveBeforeNoteWrite: async () => {}, // 이 곡에는 대기 중인 하트 저장이 없다.
      exports, user, auth: { currentUser: user }, Date, console, navigator: { onLine: online },
      window: { addEventListener: noop, removeEventListener: noop },
      selectedSong: song, favoritesStore, hasMusicNoteTitlePatch, isSelectedSongReadOnly: false,
      favoriteDetailPendingPatchRef: workIndex(),
      favoriteDetailDraftPersistInFlightRef: workIndex(),
      favoriteDetailFlushInFlightRef: workIndex(),
      favoriteDraftCommitRef: ref(false),
      favoriteDetailOpenRequestRef: ref(1),
      favoriteDetailServerBaselineRef: { current: { songId: song.id, data: song } },
      activeFavoriteEditorSongIdRef: { current: song.id },
      popupOpenedSongIdRef: ref(song.id), favoriteEditorReadySongIdRef: ref(song.id),
      explorePublicationStateRef: { current: {} },
      noteLyricEditorRef: ref(), noteLyricDirtyRef: ref(false), setNoteVersionDialog: noop, noteLyricRemotePendingRef: ref(), detailHistoryPushedRef: ref(false),
      detailDraftRefreshNeededRef: { current: new Set() },
      detailDraftStorageConflictsRef: { current: new Set() },
      draftConflictKey: (account, id) => account + ':' + id,
      getFavoriteDocumentId: (item) => item?.id || '',
      getMusicNoteDetailSourceVersion: (item) => item?.updatedAtMs || 0,
      mergeMusicNoteDetailPatch: drafts.mergeMusicNoteDetailDraft,
      pruneFavoriteDetailPatchAgainstBaseline: (_id, patch) => patch,
      syncFavoriteSunoCardMedia: noop,
      setFavoriteDetailSaveStatus: noop,
      setSelectedSong: (update) => { selected = typeof update === 'function' ? update(selected) : update; },
      buildFavoriteDraftPayload: async () => ({
        targetSongId: song.id, updates, nextSong: { ...song, ...updates }, hasChanges: true,
      }),
      ...boundary,
      realtimeDb: {},
      ref: (_db, path) => path,
      buildSignal: (context) => ({
        operation: context.operation, documentIds: Array.from(context.documentIds),
      }),
      runTransaction: (path, update) => {
        const signal = update(null);
        signals.push({ path, operation: signal.operation, documentIds: signal.documentIds });
        // When offline, model an SDK write queued until the connection returns.
        return online ? Promise.resolve({ snapshot: { val: () => signal } }) : new Promise(() => {});
      },
      set: () => assert.fail('Music Note must use its versioned RTDB transaction'),
      stageCommittedMusicNoteMembershipDelta: noop,
      stageCommittedMusicNoteColor: noop,
      stageCommittedMusicNoteExactItem: noop,
      getEditableFavoriteTitleGenre: (value) => value.displayGenre,
      cleanTitlePart: String,
      getNormalizedTitles: value => ({ korean: value.title, english: '' }),
      normalizeFavoriteLyricsForDisplay: String, normalizeFavoritePromptForDisplay: String,
      buildFavoriteSunoEditorState: () => ({ inputs: ['', ''], mainIndex: 0 }),
      setOriginalTitle: noop, setOriginalTitleGenre: noop, setOriginalKoreanTitle: noop, setOriginalEnglishTitle: noop,
      setEditedTitle: noop, setEditedTitleGenre: noop, setEditedKoreanTitle: noop, setEditedEnglishTitle: noop,
      setOriginalLyricsKo: noop, setOriginalLyricsEn: noop, setOriginalPrompt: noop,
      setEditedKoreanLyrics: noop, setEditedEnglishLyrics: noop, setEditedPrompt: noop, setDrafts: noop, setIsEditing: noop,
      setActiveEditSection: noop, setIsSyncEnabled: noop, setNoteLyricPicker: noop, setIsFavoriteDetailOpening: noop,
      clearFavoriteSunoSaveTimer: noop, setDetailSunoUrlSaveStatus: noop, setConfirmToggleLock: noop,
      setDetailSunoUrlInputs: noop, setDetailSunoUrlMainIndex: noop, setDetailSunoUrlError: noop,
      MUSIC_NOTE_FENCE_ENABLED: false, isMusicNoteCardStateDirty: () => false,
      patchMusicNoteDetailCache: noop, refreshExploreMusicNotePublicationContent428AfterSettlement: noop,
      sanitizeForFirestore: value => value, shouldRefreshFavoriteSearchTokens: () => true,
      buildFavoriteIdentityKey: () => 'identity', buildFavoriteSearchTokens: () => ['new-title'],
      isFavoriteDeletedTombstoned: () => false,
      db: {}, doc: (_db, collection, id) => [collection, id],
      updateDoc: async (document, fields) => writes.push({ document, fields: structuredClone(fields) }),
      setFavorites: updater => favoritesStore.setFavorites(updater(favoritesStore.getFavorites()
        .map(item => favoritesStore.getMusicNoteTitleSource(item)))),
      writeFavoritesCache: noop, patchFavoriteCacheImmediately: noop, sortFavoriteList: value => value,
      showToast: noop, isMusicNoteFenceDefiniteRejection: () => false,
      handleFirestoreError: (error) => { throw error; }, OperationType: { UPDATE: 'update' },
    });
    return { drafts, favoritesStore, ...exports, selected: () => selected };
  };
  const page = makePage(false);
  page.cancelModalEditing();
  assert.equal(await page.drafts.readMusicNoteDetailDraft(uid, song.id), null);
  assert.equal(page.favoritesStore.getFavorites()[0].title, song.title);
  assert.equal(signals.length, 0);
  await Promise.all([page.handleSave(), page.handleSave()]);
  assert.equal(page.selected().prompt, updates.prompt);
  assert.equal(signals.length, 0, 'offline title confirmation must not enqueue an RTDB write');
  assert.equal((await page.drafts.readMusicNoteDetailDraft(uid, song.id)).updates.title, updates.title);
  assert.equal(page.favoritesStore.getFavorites()[0].title, updates.title);
  assert.equal(page.favoritesStore.getFavorites()[1], other);
  assert.equal(page.favoritesStore.getMusicNoteTitleSource(page.favoritesStore.getFavorites()[0]), song);
  await page.closeSelectedSong();
  assert.equal(page.selected(), null);
  await assert.rejects(page.flushAllMusicNoteLocalChangesForPageExit(), /music-note-draft-offline/);
  assert.equal(writes.length, 0);
  assert.equal(signals.length, 0);

  // A late Catalog result may land before the dialog closes.
  page.favoritesStore.setFavorites([song, other]);
  assert.equal(page.favoritesStore.getFavorites()[0].title, updates.title);

  // A new JS context simulates an offline process restart. Only the IDB records survive.
  const restarted = makePage();
  for (const draft of await restarted.drafts.listMusicNoteDetailDrafts(uid)) {
    restarted.favoritesStore.rememberMusicNoteTitleDraft(uid, draft.sourceId, draft.updatedAtMs, draft.updates);
  }
  assert.equal(restarted.favoritesStore.getFavorites()[0].title, updates.title);
  restarted.favoritesStore.setFavorites([{ ...song, uid: 'different' }, other]);
  assert.equal(restarted.favoritesStore.getFavorites()[0].title, song.title);
  restarted.favoritesStore.setFavorites([song, other]);
  await restarted.flushAllMusicNoteLocalChangesForPageExit();
  await restarted.flushAllMusicNoteLocalChangesForPageExit();
  assert.equal(writes.length, 1, 'one actual App updateDoc invocation for the recovered confirmation');
  assert.deepEqual(writes[0].document, ['favorites', song.id]);
  assert.equal(writes[0].fields.title, updates.title);
  assert.equal(writes[0].fields.prompt, updates.prompt);
  assert.deepEqual(signals, [{ path: `userSync/${uid}/musicNote`, operation: 'update', documentIds: [song.id] }]);
  assert.equal(await restarted.drafts.readMusicNoteDetailDraft(uid, song.id), null);
});

test('a sending receipt is journaled with its send time and only a quiet, untouched original may release it', async () => {
  const drafts = createDraftStorage();
  await drafts.writeMusicNoteDetailDraft('account', 'note', 100, { title: 'edited' });
  const draft = (await drafts.inspectMusicNoteDetailDraft('account', 'note')).draft;
  const attemptId = await drafts.beginMusicNoteDraftSettlement('account', 'note', draft, draft.updates);
  const receipt = (await drafts.inspectMusicNoteDetailDraft('account', 'note')).settlement;
  assert.equal(typeof receipt.sentAtMs, 'number');
  assert.equal(drafts.musicNoteSendingQuietElapsed(receipt, receipt.sentAtMs + 1000), false);
  assert.equal(drafts.musicNoteSendingQuietElapsed(receipt, receipt.sentAtMs + 120000), true);
  assert.equal(drafts.musicNoteSendingQuietElapsed({ ...receipt, sentAtMs: undefined }, Date.now()), true);
  assert.equal(drafts.musicNoteSettlementEffectPresent(receipt, { uid: 'account', updatedAtMs: 100, title: 'old' }), false);
  assert.equal(drafts.musicNoteSettlementEffectPresent(receipt, { uid: 'account', updatedAtMs: 200, title: 'edited' }), true);
  // Released only through the existing rejected->restore transaction; the exact edit returns.
  assert.equal(await drafts.recordRejectedMusicNoteDraftSettlement('account', 'note', attemptId), 'stored');
  assert.equal(await drafts.restoreRejectedMusicNoteDraftSettlement('account', 'note', attemptId), 'stored');
  const restored = await drafts.inspectMusicNoteDetailDraft('account', 'note');
  assert.equal(restored.draft.updates.title, 'edited');
  assert.equal(restored.settlement, undefined);
});

test('a newer title edit is stored next to an unanswered title receipt and is never removed by that receipt', async () => {
  const drafts = createDraftStorage();
  await drafts.writeMusicNoteDetailDraft('account', 'note', 100, { title: 'A' });
  const first = (await drafts.inspectMusicNoteDetailDraft('account', 'note')).draft;
  const attemptId = await drafts.beginMusicNoteDraftSettlement('account', 'note', first, first.updates);
  const receipt = (await drafts.inspectMusicNoteDetailDraft('account', 'note')).settlement;
  assert.equal(drafts.isDetachableMusicNoteReceipt(receipt), true);
  // B is durable immediately, without waiting for the request, with the values the user started from.
  assert.equal(await drafts.writeMusicNoteDetailDraft('account', 'note', 100, { title: 'B' }, undefined, undefined, { title: ['A', 'orig'] }), 'stored');
  let state = await drafts.inspectMusicNoteDetailDraft('account', 'note');
  assert.equal(state.hasActiveDraft, true);
  assert.equal(state.draft.storageConflict, undefined);
  assert.deepEqual(state.draft.baseValues, { title: ['A', 'orig'] });
  // The unanswered request may still land: the newer draft cannot be sent over it yet.
  const second = state.draft;
  await assert.rejects(drafts.beginMusicNoteDraftSettlement('account', 'note', second, second.updates));
  // Late ACK / cleanup of the old attempt never deletes B.
  assert.equal(await drafts.acknowledgeMusicNoteDraftSettlement('account', 'note', attemptId), 'stored');
  assert.equal(await drafts.cleanupMusicNoteDraftSettlement('account', 'note', attemptId), 'cleared');
  state = await drafts.inspectMusicNoteDetailDraft('account', 'note');
  assert.equal(state.draft.updates.title, 'B');
  assert.equal(state.settlement, undefined);
  // A lyric (guarded) or non-title receipt keeps the old protection.
  assert.equal(drafts.isDetachableMusicNoteReceipt({ ...receipt, snapshot: { ...receipt.snapshot, updates: { prompt: 'x' } } }), false);
  assert.equal(drafts.isDetachableMusicNoteReceipt({ ...receipt, snapshot: { ...receipt.snapshot, lyricExpectedFingerprint: 'fp' } }), false);
});

test('title draft compatibility treats an unset key and an empty key as the same start value, and only for a real base', () => {
  const drafts = createDraftStorage();
  const draft = { updates: { title: 'B', englishTitle: 'English B' }, baseValues: { title: ['A'], englishTitle: [''] } };
  // Server unchanged (englishTitle never existed): compatible.
  assert.equal(drafts.musicNoteTitleBaseCompatible({ title: 'A' }, draft), true);
  assert.equal(drafts.musicNoteTitleBaseCompatible({ title: 'A', englishTitle: '' }, draft), true);
  // Server already shows the draft values: compatible.
  assert.equal(drafts.musicNoteTitleBaseCompatible({ title: 'B', englishTitle: 'English B' }, draft), true);
  // Another device changed a title key to something that is neither start nor draft value: incompatible.
  assert.equal(drafts.musicNoteTitleBaseCompatible({ title: 'Other', englishTitle: '' }, draft), false);
  assert.equal(drafts.musicNoteTitleBaseCompatible({ title: 'A', englishTitle: 'Other device' }, draft), false);
  // No recorded base, or a lyric-fenced draft, never counts as title-compatible.
  assert.equal(drafts.musicNoteTitleBaseCompatible({ title: 'A' }, { updates: draft.updates }), false);
  assert.equal(drafts.musicNoteTitleBaseCompatible({ title: 'A' }, { ...draft, lyricExpectedFingerprint: 'fp' }), false);
  // A non-title key is outside this rule.
  assert.equal(drafts.musicNoteTitleBaseCompatible({ title: 'A' }, { ...draft, updates: { ...draft.updates, prompt: 'x' } }), false);
});

test('title keys of a discarded receipt or held draft that the new edit lacks are reported, never merged back', () => {
  const drafts = createDraftStorage();
  const old = { title: 'old', englishTitle: 'Old English', koreanTitle: 'old', prompt: 'p' };
  assert.deepEqual(Array.from(drafts.droppedMusicNoteTitleKeys(old, { title: 'new', koreanTitle: 'new' })), ['englishTitle']);
  // Keys the new edit touched take the new value and are not reported; non-title keys are ignored.
  assert.deepEqual(Array.from(drafts.droppedMusicNoteTitleKeys(old, { title: 'new', koreanTitle: 'new', englishTitle: '' })), []);
  assert.deepEqual(Array.from(drafts.droppedMusicNoteTitleKeys(undefined, { title: 'new' })), []);
});

test('a title preview received from another device is not painted over by older canonical rows, and yields to newer ones', () => {
  const uid = 'account';
  const storeModule = {};
  runInNewContext(transpile(source('src/hooks/useFavoritesStore.ts')), {
    exports: storeModule,
    require: (name) => name === 'react' ? {} : name.includes('musicNoteDetailCache')
      ? { getMusicNoteDetailSourceVersion: (value) => value?.updatedAtMs || 0 }
      : { isMusicNoteItemRemoved: () => false },
  });
  const { favoritesStore } = storeModule;
  const oldRow = { id: 'note', uid, updatedAtMs: 100, title: 'Old title', koreanTitle: '옛 제목', englishTitle: '', displayGenre: '' };
  favoritesStore.setFavorites([oldRow]);
  // PC confirmed a title: the signal item still carries the old updatedAtMs, the signal version is newer.
  favoritesStore.rememberMusicNoteTitleDraft(uid, 'note', 5000, { title: 'New title', koreanTitle: '새 제목', englishTitle: '', displayGenre: '' });
  assert.equal(favoritesStore.getFavorites()[0].title, 'New title');
  // Catalog catch-up / cached snapshot with the old canonical row must not bring the old title back.
  favoritesStore.setFavorites([{ ...oldRow }]);
  assert.equal(favoritesStore.getFavorites()[0].title, 'New title');
  favoritesStore.setFavorites([{ ...oldRow, updatedAtMs: 4999 }]);
  assert.equal(favoritesStore.getFavorites()[0].title, 'New title');
  // The sender's own later write (or another device's later edit) is canonical and takes over.
  favoritesStore.setFavorites([{ ...oldRow, updatedAtMs: 6000, title: 'Other device title' }]);
  assert.equal(favoritesStore.getFavorites()[0].title, 'Other device title');
  // A different song is never touched.
  favoritesStore.setFavorites([{ ...oldRow, id: 'other' }]);
  assert.equal(favoritesStore.getFavorites()[0].title, 'Old title');
});

test('a title receipt is judged untouched by its title values, not only by the document version', () => {
  const drafts = createDraftStorage();
  const snapshot = { baseVersion: 100, updates: { title: 'B', englishTitle: 'E' }, baseValues: { title: ['A'], englishTitle: [''] } };
  // Same version: untouched (existing proof).
  assert.equal(drafts.musicNoteCanonicalUntouchedForTitleReceipt({ title: 'A' }, snapshot, 100), true);
  // Version moved by an unrelated field or a list-row/canonical version mismatch, titles unchanged: still untouched.
  assert.equal(drafts.musicNoteCanonicalUntouchedForTitleReceipt({ title: 'A', englishTitle: '' }, snapshot, 250), true);
  // A real title change by another device is never untouched.
  assert.equal(drafts.musicNoteCanonicalUntouchedForTitleReceipt({ title: 'Other', englishTitle: '' }, snapshot, 250), false);
  // No recorded start values (older drafts), or any non-title key: only the version proves it.
  assert.equal(drafts.musicNoteCanonicalUntouchedForTitleReceipt({ title: 'A' }, { ...snapshot, baseValues: undefined }, 250), false);
  assert.equal(drafts.musicNoteCanonicalUntouchedForTitleReceipt({ title: 'A' }, { ...snapshot, updates: { ...snapshot.updates, prompt: 'x' } }, 250), false);
});

test('a received title preview shows only changed keys and yields by revision lineage and values, not by device clocks', () => {
  const uid = 'account';
  let monotonic = 1000;
  const makeStore = () => {
    const storeModule = {};
    runInNewContext(transpile(source('src/hooks/useFavoritesStore.ts')), {
      exports: storeModule,
      performance: { now: () => monotonic },
      require: (name) => name === 'react' ? {} : name.includes('musicNoteDetailCache')
        ? { getMusicNoteDetailSourceVersion: (value) => value?.updatedAtMs || 0 }
        : { isMusicNoteItemRemoved: () => false },
    });
    return storeModule;
  };
  const row = { id: 'note', uid, updatedAtMs: 1000, title: 'Old', koreanTitle: '옛', englishTitle: 'Eng', displayGenre: 'Pop' };
  const shown = (store) => store.favoritesStore.getFavorites()[0];

  // Only the changed key is previewed: the receiver's own englishTitle is never painted over.
  let store = makeStore();
  store.favoritesStore.setFavorites([row]);
  store.favoritesStore.rememberRemoteMusicNoteTitlePreview(uid, 'note', 5000, { title: 'New' }, 1000, { title: 'Old' });
  assert.equal(shown(store).title, 'New');
  assert.equal(shown(store).englishTitle, 'Eng');
  assert.equal(store.favoritesStore.applyRemoteMusicNoteTitlePreview({ ...row }).title, 'New');

  // Same revision as the sender's base (also an equal version) and older rows keep the preview.
  store.favoritesStore.setFavorites([{ ...row }]);
  assert.equal(shown(store).title, 'New');
  store.favoritesStore.setFavorites([{ ...row, updatedAtMs: 900 }]);
  assert.equal(shown(store).title, 'New');
  // A canonical row newer than the sender's base (the sender's own write or anyone else's) takes over.
  store.favoritesStore.setFavorites([{ ...row, updatedAtMs: 1001, title: 'Written' }]);
  assert.equal(shown(store).title, 'Written');
  assert.equal(store.favoritesStore.applyRemoteMusicNoteTitlePreview({ ...row, updatedAtMs: 1001, title: 'Written' }).title, 'Written');

  // A third writer with a slow clock (older updatedAtMs than the base) that changed a previewed key is not hidden.
  store = makeStore();
  store.favoritesStore.setFavorites([row]);
  store.favoritesStore.rememberRemoteMusicNoteTitlePreview(uid, 'note', 5000, { title: 'New' }, 1000, { title: 'Old' });
  store.favoritesStore.setFavorites([{ ...row, updatedAtMs: 400, title: 'Third device' }]);
  assert.equal(shown(store).title, 'Third device');

  // Without verified starting values only the revision lineage decides (an unknown older row stays covered).
  store = makeStore();
  store.favoritesStore.setFavorites([row]);
  store.favoritesStore.rememberRemoteMusicNoteTitlePreview(uid, 'note', 5000, { title: 'New' }, 1000);
  store.favoritesStore.setFavorites([{ ...row, updatedAtMs: 400, title: 'Stale cache' }]);
  assert.equal(shown(store).title, 'New');

  // No time limit: a sender that is still on the page (it writes when it leaves) must not be mistaken for a gone one.
  store = makeStore();
  store.favoritesStore.setFavorites([row]);
  store.favoritesStore.rememberRemoteMusicNoteTitlePreview(uid, 'note', 5000, { title: 'New' }, 1000, { title: 'Old' });
  monotonic += 60 * 60_000;
  store.favoritesStore.setFavorites([{ ...row }]);
  assert.equal(shown(store).title, 'New');

  // An unrelated field change (heart, folder, memo...) moves the canonical revision but not the title: the preview stays.
  store.favoritesStore.setFavorites([{ ...row, updatedAtMs: 5000, memo: 'x' }]);
  assert.equal(shown(store).title, 'New');
  // Without starting values (older sender) the revision lineage still protects against another device's change.
  store = makeStore();
  store.favoritesStore.setFavorites([row]);
  store.favoritesStore.rememberRemoteMusicNoteTitlePreview(uid, 'note', 5000, { title: 'New' }, 1000);
  store.favoritesStore.setFavorites([{ ...row, updatedAtMs: 5000 }]);
  assert.equal(shown(store).title, 'Old');

  // Settled: a newer canonical row that shows the preview value ends the preview for good, so a later legitimate
  // change back to the old value is not hidden.
  store = makeStore();
  store.favoritesStore.setFavorites([row]);
  store.favoritesStore.rememberRemoteMusicNoteTitlePreview(uid, 'note', 5000, { title: 'New' }, 1000, { title: 'Old' });
  store.favoritesStore.setFavorites([{ ...row, updatedAtMs: 2000, title: 'New' }]);
  assert.equal(shown(store).title, 'New');
  store.favoritesStore.setFavorites([{ ...row, updatedAtMs: 3000, title: 'Old' }]);
  assert.equal(shown(store).title, 'Old');

  // An older signal never replaces a newer preview, and another account/song is untouched.
  store = makeStore();
  store.favoritesStore.setFavorites([row, { ...row, id: 'other' }]);
  store.favoritesStore.rememberRemoteMusicNoteTitlePreview(uid, 'note', 5000, { title: 'New' }, 1000, { title: 'Old' });
  store.favoritesStore.rememberRemoteMusicNoteTitlePreview(uid, 'note', 4000, { title: 'Older' }, 1000, { title: 'Old' });
  assert.equal(shown(store).title, 'New');
  assert.equal(store.favoritesStore.getFavorites()[1].title, 'Old');
});

test('consecutive received previews continue the earlier one even though the first preview was merged into the local row', () => {
  const uid = 'account';
  const storeModule = {};
  runInNewContext(transpile(source('src/hooks/useFavoritesStore.ts')), {
    exports: storeModule,
    performance: { now: () => 1 },
    require: (name) => name === 'react' ? {} : name.includes('musicNoteDetailCache')
      ? { getMusicNoteDetailSourceVersion: (value) => value?.updatedAtMs || 0 }
      : { isMusicNoteItemRemoved: () => false },
  });
  const { favoritesStore } = storeModule;
  const canonical = { id: 'note', uid, updatedAtMs: 1000, title: 'Old', koreanTitle: '옛', englishTitle: 'Eng' };
  favoritesStore.setFavorites([canonical]);
  favoritesStore.rememberRemoteMusicNoteTitlePreview(uid, 'note', 5000, { title: 'B', englishTitle: 'EB' }, 1000, { title: 'Old', englishTitle: 'Eng' });
  // The receiver merged preview B into its own row (same revision), then preview C arrives for the title only.
  const mergedRow = { ...canonical, title: 'B', englishTitle: 'EB' };
  favoritesStore.setFavorites([mergedRow]);
  favoritesStore.rememberRemoteMusicNoteTitlePreview(uid, 'note', 6000, { title: 'C' }, 1000, { title: 'B' });
  assert.equal(favoritesStore.getFavorites()[0].title, 'C');
  // Earlier previewed keys stay previewed.
  assert.equal(favoritesStore.getFavorites()[0].englishTitle, 'EB');
  // The stale canonical row from the Catalog (old values) does not count as another device's change.
  favoritesStore.setFavorites([{ ...canonical }]);
  assert.equal(favoritesStore.getFavorites()[0].title, 'C');
  assert.equal(favoritesStore.getFavorites()[0].englishTitle, 'EB');
  // A value nobody previewed or started from is another writer's change and takes over.
  favoritesStore.setFavorites([{ ...canonical, title: 'Somebody else' }]);
  assert.equal(favoritesStore.getFavorites()[0].title, 'Somebody else');
});

test('two devices that confirm the same title are ordered by RTDB version: the later confirmation is kept, display and storage never mix', () => {
  const uid = 'account';
  const makeStore = () => {
    const storeModule = {};
    runInNewContext(transpile(source('src/hooks/useFavoritesStore.ts')), {
      exports: storeModule,
      performance: { now: () => 1 },
      require: (name) => name === 'react' ? {} : name.includes('musicNoteDetailCache')
        ? { getMusicNoteDetailSourceVersion: (value) => value?.updatedAtMs || 0 }
        : { isMusicNoteItemRemoved: () => false },
    });
    return storeModule.favoritesStore;
  };
  const row = { id: 'note', uid, updatedAtMs: 1000, title: 'Old', koreanTitle: 'Old' };
  // The other device confirmed AFTER this device (higher RTDB version): its title wins, this device's keys are superseded.
  let store = makeStore();
  store.setFavorites([row]);
  store.rememberMusicNoteTitleDraft(uid, 'note', 1500, { title: 'Mine' });
  assert.deepEqual(Array.from(store.noteLocalMusicNoteTitleSignal(uid, 'note', 100)), []);
  assert.equal(store.getFavorites()[0].title, 'Mine');
  const superseded = store.rememberRemoteMusicNoteTitlePreview(uid, 'note', 200, { title: 'Theirs' }, 1000, { title: ['Old'] });
  assert.deepEqual(Array.from(superseded), ['title']);
  assert.equal(store.getFavorites()[0].title, 'Theirs');
  assert.deepEqual(Array.from(store.supersededLocalTitleKeys(uid, 'note', { title: 'Mine', prompt: 'x' })), ['title']);
  // It is remembered even after the other device's own write ends its preview (the row then shows its value).
  store.setFavorites([{ ...row, updatedAtMs: 2000, title: 'Theirs' }]);
  assert.deepEqual(Array.from(store.supersededLocalTitleKeys(uid, 'note', { title: 'Mine' })), ['title']);
  // A new edit on this device is a new confirmation and starts over.
  store.rememberMusicNoteTitleDraft(uid, 'note', 3000, { title: 'Again' });
  assert.deepEqual(Array.from(store.supersededLocalTitleKeys(uid, 'note', { title: 'Again' })), []);
  // The other device confirmed BEFORE this device: this device's own unsaved edit stays shown and is written.
  store = makeStore();
  store.setFavorites([row]);
  store.rememberMusicNoteTitleDraft(uid, 'note', 1500, { title: 'Mine' });
  store.rememberRemoteMusicNoteTitlePreview(uid, 'note', 50, { title: 'Theirs' }, 1000, { title: ['Old'] });
  assert.equal(store.getFavorites()[0].title, 'Mine');
  assert.deepEqual(Array.from(store.noteLocalMusicNoteTitleSignal(uid, 'note', 100)), []);
  assert.equal(store.getFavorites()[0].title, 'Mine');
  assert.deepEqual(Array.from(store.supersededLocalTitleKeys(uid, 'note', { title: 'Mine' })), []);
  // The other device's preview arrived before this device's own signal version was known: it is resolved when it arrives.
  store = makeStore();
  store.setFavorites([row]);
  store.rememberMusicNoteTitleDraft(uid, 'note', 1500, { title: 'Mine' });
  store.rememberRemoteMusicNoteTitlePreview(uid, 'note', 300, { title: 'Theirs' }, 1000, { title: ['Old'] });
  assert.equal(store.getFavorites()[0].title, 'Mine');
  assert.deepEqual(Array.from(store.noteLocalMusicNoteTitleSignal(uid, 'note', 100)), ['title']);
});

test('an earlier local title is released only when the canonical row proves the other device really saved its title', () => {
  const uid = 'account';
  const makeStore = () => {
    const storeModule = {};
    runInNewContext(transpile(source('src/hooks/useFavoritesStore.ts')), {
      exports: storeModule,
      performance: { now: () => 1 },
      require: (name) => name === 'react' ? {} : name.includes('musicNoteDetailCache')
        ? { getMusicNoteDetailSourceVersion: (value) => value?.updatedAtMs || 0 }
        : { isMusicNoteItemRemoved: () => false },
    });
    return storeModule.favoritesStore;
  };
  const row = { id: 'note', uid, updatedAtMs: 1000, title: 'Old', koreanTitle: 'Old' };
  const superseded = () => {
    const store = makeStore();
    store.setFavorites([row]);
    store.rememberMusicNoteTitleDraft(uid, 'note', 1500, { title: 'Mine', koreanTitle: 'Mine' });
    store.noteLocalMusicNoteTitleSignal(uid, 'note', 100);
    store.rememberRemoteMusicNoteTitlePreview(uid, 'note', 200, { title: 'Theirs', koreanTitle: 'Theirs' }, 1000, { title: ['Old'], koreanTitle: ['Old'] });
    assert.deepEqual(Array.from(store.supersededLocalTitleKeys(uid, 'note', { title: 'Mine', koreanTitle: 'Mine' })), ['title', 'koreanTitle']);
    return store;
  };
  // The preview alone proves nothing.
  let store = superseded();
  assert.equal(store.supersededTitleSettled(uid, 'note'), false);
  // An unrelated change (heart, folder, memo) moves the revision but not the title: no proof.
  store.setFavorites([{ ...row, updatedAtMs: 5000, memo: 'x' }]);
  assert.equal(store.supersededTitleSettled(uid, 'note'), false);
  // A third writer's different title is not the other device's save either.
  store.setFavorites([{ ...row, updatedAtMs: 6000, title: 'Third', koreanTitle: 'Third' }]);
  assert.equal(store.supersededTitleSettled(uid, 'note'), false);
  // Only part of the title bundle confirmed: still held.
  store.setFavorites([{ ...row, updatedAtMs: 7000, title: 'Theirs', koreanTitle: 'Old' }]);
  assert.equal(store.supersededTitleSettled(uid, 'note'), false);
  // The canonical row (newer revision) shows the other device's values: proof.
  store = superseded();
  store.setFavorites([{ ...row, updatedAtMs: 8000, title: 'Theirs', koreanTitle: 'Theirs' }]);
  assert.equal(store.supersededTitleSettled(uid, 'note'), true);
});

test('a held title marker survives a restart, matches only that exact draft and never touches another song', () => {
  const memory = new Map();
  const localStorage = { getItem: (key) => memory.has(key) ? memory.get(key) : null, setItem: (key, value) => memory.set(key, String(value)), removeItem: (key) => memory.delete(key) };
  const held = {};
  runInNewContext(transpile(source('src/lib/musicNoteHeldTitle.ts')), { exports: held, localStorage, Date, JSON, Number, Math });
  assert.equal(held.isMusicNoteTitleDraftHeld('u', 's1', 100), false);
  held.holdMusicNoteTitleDraft('u', 's1', 100);
  assert.equal(held.isMusicNoteTitleDraftHeld('u', 's1', 100), true);
  // A new, explicitly confirmed edit is a different draft and is never held by the old marker.
  assert.equal(held.isMusicNoteTitleDraftHeld('u', 's1', 101), false);
  assert.equal(held.isMusicNoteTitleDraftHeld('u', 's2', 100), false);
  assert.equal(held.isMusicNoteTitleDraftHeld('other', 's1', 100), false);
  held.releaseMusicNoteTitleDraftHold('u', 's1');
  assert.equal(held.isMusicNoteTitleDraftHeld('u', 's1', 100), false);
  // Without usable storage nothing throws.
  const none = {};
  runInNewContext(transpile(source('src/lib/musicNoteHeldTitle.ts')), { exports: none, localStorage: undefined, Date, JSON, Number, Math });
  none.holdMusicNoteTitleDraft('u', 's1', 1);
  assert.equal(none.isMusicNoteTitleDraftHeld('u', 's1', 1), false);
});

test('the page-exit recovery, the pending count, the list overlay and the restore never send or show a held title', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const held = 'isMusicNoteTitleDraftHeld(uid, draft.sourceId, draft.updatedAtMs)';
  assert.ok(page.includes('if (' + held + ') { detailDraftStorageConflictsRef.current.add(draftConflictKey(uid, draft.sourceId)); continue; }'), 'exit recovery skips held drafts');
  assert.ok(page.includes('drafts.filter((draft) => !' + held + ')'), 'pending count skips held drafts');
  assert.ok(page.includes('if (' + held + ') continue;'), 'list overlay skips held drafts');
  assert.ok(page.includes('compatibleWithServer && lyricCompatible && !heldByMarker'), 'restore keeps held drafts out of auto-send');
  // The hold is only released by the explicit settlement proof or by the user's new confirmation.
  assert.ok(page.includes('const holdTitle=supersededTitleKeys.length>0&&!supersededSettled'));
  assert.ok(page.includes('if(heldTitleDraft)releaseMusicNoteTitleDraftHold(uid,safeSongId)'));
});

test('1603 확정 직후 종료: 숨김 시 즉시 단일 flush, 강제 종료 후 재실행은 서버 1회 확인 뒤 한 번만 전송한다', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  // 정상 종료(모바일 pagehide 미수신 포함): 같은 single-flight 경로, 미전송 확정 제목이 있을 때만.
  assert.ok(page.includes("document.addEventListener('visibilitychange', flushOnHidden)"), 'hidden flush registered');
  assert.ok(page.includes("document.removeEventListener('visibilitychange', flushOnHidden)"), 'hidden flush removed');
  assert.ok(page.includes("if (document.visibilityState !== 'hidden') return;"));
  assert.ok(page.includes('if (hasTitle) flushOnPageHide();'), 'hidden uses the same single-flight exit flush');
  assert.ok(page.includes('const flushOnPageHide = () => {\n      // Direct best-effort exit attempt'));
  // 강제 종료 재실행: 영수증 없는 title-only durable draft만, 서버 확인(캐시 불가) + base 호환일 때만 보내고 아니면 보류.
  const recovery = page.slice(page.indexOf('let recoveryCancelled = false;'), page.indexOf('recoveryCancelled = true;'));
  assert.ok(recovery.includes('const receipt = state.settlement'), 'a receipt is only settled by server read-back');
  assert.ok(recovery.includes('getDocFromServer(doc(db, \'favorites\', id))'));
  assert.ok(recovery.includes('snap.metadata.fromCache'), 'cache is no proof');
  assert.ok(recovery.includes('!musicNoteTitleBaseCompatible(data, state.draft!)'));
  assert.ok(recovery.includes('holdMusicNoteTitleDraft(uid, id, state.draft!.updatedAtMs)'), 'another device newer title keeps the draft held');
  assert.ok(recovery.includes("flushFavoriteDetailPendingPatch('page-exit', id)"), 'existing send path, once');
  assert.ok(recovery.includes('draft.lyricExpectedFingerprint !== undefined'), 'lyric drafts are not part of this path');
  assert.ok(!/setInterval|onSnapshot/.test(recovery), 'no polling or listener');
});

test('1603 재실행: 끊긴 sending 영수증은 서버 1회 확인으로만 정산(반영=ack, 미반영=복원 후 1회 전송, 타기기 변경=보존), 종료 flush는 이를 충돌로 취급하지 않는다', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const recovery = page.slice(page.indexOf('let recoveryCancelled = false;'), page.indexOf('recoveryCancelled = true;'));
  assert.ok(recovery.includes('isDetachableMusicNoteReceipt(receipt)') && recovery.includes("receipt.state !== 'sending'") && recovery.includes('state.hasActiveDraft'));
  assert.ok(recovery.includes('musicNoteSettlementEffectPresent(receipt, data)'), 'landed request is acknowledged, never resent');
  assert.ok(recovery.includes("acknowledgeMusicNoteDraftSettlement(uid, id, receipt.attemptId, 'observed')"));
  assert.ok(recovery.includes('musicNoteCanonicalUntouchedForTitleReceipt(data, receipt.snapshot'), 'only an untouched canonical allows restore');
  assert.ok(recovery.includes('recordRejectedMusicNoteDraftSettlement') && recovery.includes('restoreRejectedMusicNoteDraftSettlement'));
  assert.ok(recovery.indexOf('musicNoteSettlementEffectPresent') < recovery.indexOf('musicNoteCanonicalUntouchedForTitleReceipt'), 'effect is checked before untouched');
  // 종료 flush: 영수증만 남은 곡(활성 draft 없음)은 저장소 충돌 표식·안내를 만들지 않는다.
  assert.ok(page.includes("probe.settlement?.state === 'sending' && isDetachableMusicNoteReceipt(probe.settlement)) continue;"));
});

test('1603 지연 도착 요청 경합: 미반영 read-back만으로 재전송하지 않고 quiet 종료 후 단일 타이머로만 재평가한다', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const recovery = page.slice(page.indexOf('let recoveryCancelled = false;'), page.indexOf('recoveryTimers.clear();'));
  const effect = recovery.indexOf('musicNoteSettlementEffectPresent(receipt, data)');
  const untouched = recovery.indexOf('musicNoteCanonicalUntouchedForTitleReceipt(data, receipt.snapshot');
  const quiet = recovery.indexOf('!musicNoteSendingQuietElapsed(receipt, Date.now())');
  const reject = recovery.indexOf('recordRejectedMusicNoteDraftSettlement(uid, id, receipt.attemptId)');
  assert.ok(effect > -1 && effect < untouched && untouched < quiet && quiet < reject, 'effect -> untouched -> quiet gate -> restore');
  assert.ok(recovery.includes('MUSIC_NOTE_SENDING_QUIET_MS'), 'remaining quiet time drives a single-shot timer');
  assert.ok(recovery.includes('window.setTimeout') && !/setInterval|onSnapshot/.test(recovery), 'no polling, no listener');
  assert.ok(page.includes('recoveryTimers.forEach((timer) => window.clearTimeout(timer));'), 'timer cleared with the page');
});


// #1603 재검토: 편집 중 용량 부족으로 정리 팝업을 쓴 뒤에도 입력 중인 가사·제목 편집은 성공·취소·실패 모두 보존된다.
test('capacity cleanup during editing keeps the unsaved lyric edit on success, cancel and failure', async () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const cut = (name) => {
    const start = page.indexOf(`  const ${name}=`);
    assert.notEqual(start, -1, name);
    const lineEnd = page.indexOf('\n', start);
    if (page.slice(start, lineEnd).endsWith(';')) return page.slice(start, lineEnd);
    const end = page.indexOf('\n  };', start);
    assert.ok(end > start, name);
    return page.slice(start, end + '\n  };'.length);
  };
  const run = async ({ fail = false } = {}) => {
    const calls = [];
    const track = (name) => (...args) => { calls.push([name, ...args]); };
    const saved = { id: 'song', lyrics: { korean: 'saved lyric', english: '' }, koreanTitle: 'Saved', englishTitle: '' };
    const editor = { source: { id: 'song', rev: 'before-cleanup' }, slot: 'korean', initialText: 'saved lyric', request: 1 };
    const selected = { current: saved };
    const exports = {};
    const context = {
      exports, Boolean, String, Error, Object, console: { error: () => {} },
      user: { uid: 'owner' }, auth: { currentUser: { uid: 'owner' } },
      noteLyricEditorRef: { current: editor }, noteLyricSelectedRef: selected,
      favoriteDetailOpenRequestRef: { current: 1 }, noteLyricConflictRef: { current: null },
      detailDraftStorageConflictsRef: { current: new Set() }, draftConflictKey: (uid, id) => uid + ':' + id,
      favoriteDetailFlushInFlightRef: { current: { get: () => null } }, favoriteDetailDraftPersistInFlightRef: { current: { get: () => null } },
      favoriteDetailServerBaselineRef: { current: null }, favoriteDetailPendingPatchRef: { current: { get: () => null } },
      noteVersionSubmitRef: { current: false }, noteLyricBusyRef: { current: false },
      getFavoriteDocumentId: (song) => String(song?.id || ''),
      musicNoteLyricFingerprint: (song) => JSON.stringify(song?.lyrics || {}),
      noteVersionDialogValid: () => true,
      buildLyricVersionPatch: () => { calls.push(['build']); return { lyrics: { korean: 'saved lyric' }, lyricGenerationHistoryV1: { ko: { entries: [], selectedId: 'x' } } }; },
      requireCurrentPrivateLyric: async () => {},
      queueFavoriteDetailPatch: async () => { calls.push(['queue']); if (fail) throw new Error('storage'); },
      mergeMusicNoteDetailDraft: (a, b) => ({ ...a, ...b, lyrics: { ...a.lyrics, ...b.lyrics } }),
      normalizeFavoriteLyricsForDisplay: (x) => String(x || ''), cleanTitlePart: (x) => String(x || ''),
      setSelectedSong: track('setSelectedSong'),
      setOriginalLyricsKo: track('setOriginalLyricsKo'), setOriginalLyricsEn: track('setOriginalLyricsEn'),
      setEditedKoreanLyrics: track('setEditedKoreanLyrics'), setEditedEnglishLyrics: track('setEditedEnglishLyrics'),
      setOriginalKoreanTitle: track('setOriginalKoreanTitle'), setEditedKoreanTitle: track('setEditedKoreanTitle'),
      setOriginalEnglishTitle: track('setOriginalEnglishTitle'), setEditedEnglishTitle: track('setEditedEnglishTitle'),
      showFavoriteToast: track('toast'), flushLyricMemoPendingNow: track('flush'),
      setNoteVersionDialog: (value) => { calls.push(['dialog', value]); },
      noteLyricError: (error) => String(error?.message || error),
    };
    runInNewContext(transpile([cut('applyCommittedNoteLyricFields'), cut('commitNoteLyricPatch'), cut('confirmNoteCleanup'), cut('closeNoteVersionDialog')].join('\n')
      + '\nObject.assign(exports,{confirmNoteCleanup,closeNoteVersionDialog});'), context);
    return { exports, calls, editor, selected, saved };
  };
  const editedWrites = (calls) => calls.filter(([name]) => /^setEdited/.test(name));

  const ok = await run();
  await ok.exports.confirmNoteCleanup({ kind: 'cleanup', uid: 'owner', id: 'song', slot: 'korean', fingerprint: 'f', stage: 'confirm', picked: ['x'] });
  assert.equal(ok.calls.some(([name]) => name === 'queue'), true, 'cleanup saves through the existing queue once: ' + JSON.stringify(ok.calls));
  assert.deepEqual(editedWrites(ok.calls), [], 'success must not reset the typed lyric/title edits');
  assert.ok(ok.calls.some(([name]) => name === 'setOriginalLyricsKo'), 'saved baseline still updates');
  assert.equal(ok.editor.source, ok.selected.current, 'editor source follows the cleaned song so the next save is not rejected as stale');

  const failed = await run({ fail: true });
  await failed.exports.confirmNoteCleanup({ kind: 'cleanup', uid: 'owner', id: 'song', slot: 'korean', fingerprint: 'f', stage: 'confirm', picked: ['x'] });
  assert.deepEqual(editedWrites(failed.calls), [], 'failure keeps edits');
  assert.equal(failed.editor.source.rev, 'before-cleanup');

  const cancelled = await run();
  cancelled.exports.closeNoteVersionDialog();
  assert.deepEqual(editedWrites(cancelled.calls), [], 'cancel keeps edits');
  assert.equal(cancelled.calls.some(([name]) => name === 'queue'), false, 'cancel writes nothing');
});
