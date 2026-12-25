import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

// #1603 APP498 보완 — 독립 묶음 해제→재저장 시 삭제한 수정본 부활·선택 버전 덮어쓰기 방지, 새 문서 첫 저장 ABC 유지.
// 합성 데이터·네트워크 없음. 실제 App.tsx toggleFavorite 의 연결부(재저장 정확 읽기 + 묶음 쓰기 계획 호출) 소스를 잘라 그대로 실행한다
// (stub 은 Firestore/로컬 저장소 경계뿐). 문자열 존재만 확인하는 검사가 아니다.
const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const transpile = (code) => ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const base = {};
runInNewContext(transpile(source('src/lib/recentUnconfirmedRecovery436.ts')), { exports: base, TextEncoder, console });
const versions = {};
runInNewContext(transpile(source('src/lib/musicNoteLyricVersions1603.ts')), {
  exports: versions, TextEncoder, console, crypto: globalThis.crypto,
  require: (name) => { assert.equal(name, './recentUnconfirmedRecovery436'); return base; },
});
const bundle = {};
runInNewContext(transpile(source('src/lib/studioLyricBundle1603.ts')), {
  exports: bundle, TextEncoder, console,
  require: (name) => {
    if (name === './recentUnconfirmedRecovery436') return base;
    if (name === './musicNoteLyricVersions1603') return versions;
    if (name === '../data/v2LiveMutation') return { createSoridrawSongId: (factory) => 'sd_' + factory().toLowerCase().replace(/-/g, '') };
    throw new Error('unexpected import ' + name);
  },
});

// ── App.tsx 연결부 추출·실행 ─────────────────────────────────────────────────────────────────────────
const app = source('src/App.tsx');
const cut = (from, to) => {
  const a = app.indexOf(from); assert.ok(a >= 0, `App.tsx 에서 찾을 수 없음: ${from}`);
  const b = app.indexOf(to, a); assert.ok(b > a, `App.tsx 에서 찾을 수 없음: ${to}`);
  return app.slice(a, b);
};
const idSegment = cut('const buildRecentFavoriteDocumentId', 'const resolvedGenre');
const readSegment = cut('const buildRecentFavoriteDocumentId', 'const favoritePayload = sanitizeForFirestore({');
const localSegment = cut('const localFavorite = sanitizeForFirestore({', 'setFavorites((prev) => {\n        const merged');
const planSegment = cut('const deterministicRecentIdentity', 'if (favoriteDocRef) {\n        await runV1MutationBoundary(');
const makeRunner = () => {
  const out = {};
  runInNewContext(transpile(`exports.run = async (env) => {
    const { song, options, user, db, doc, getDocFromServer, mapFavoriteFirestoreDoc, readPreservedMusicNoteMedia, getResolvedGenre, recentSongSyncKey,
      buildRecentSongSyncKey, favoriteSoridrawSongId, canTrustRecentStudioLocalIdentity, isKnownNewStudioHeartDocument, musicNoteFullCatalogReadyUids,
      isMusicNoteInitialLiveReady, readMusicNoteSyncVersion, MUSIC_NOTE_LOCAL_SYNC_VERSION_STORAGE_BASE, MUSIC_NOTE_REMOTE_SYNC_VERSION_STORAGE_BASE,
      favoritesStore, isFavoriteDeletedTombstoned, planStudioHeartFavoriteWrite, arrayUnion, makeFavoritePayload } = env;
    ${readSegment}
    const favoritePayload = makeFavoritePayload(song, favoriteMediaPayload);
    ${planSegment}
    return { favoriteWritePayload, keptLyricFields, localRowIsSummary, favoritePayload, favoriteDocId: favoriteDocRef ? favoriteDocRef.id : '', preservedOriginal, resaveOriginalConfirmedMissing };
  };
  exports.local = (env) => { const { song, preservedOriginal, favoritePayload, keptLyricFields, localRowIsSummary, createdFavoriteDocRef, user, resolvedGenre, createdAtMs, sanitizeForFirestore } = env; ${localSegment} return localFavorite; };
  exports.docId = (uid, identity) => { ${idSegment.replace(/const buildRecentFavoriteDocumentId/, 'const build')}; return build(uid, identity); };`), { exports: out, console });
  return out;
};
const appCode = makeRunner();

// ── 합성 곡 ────────────────────────────────────────────────────────────────────────────────────────
let clock = 1_700_000_000_000;
const tick = () => (clock += 60_000);
const realNow = Date.now;
const baseSong = (extra = {}) => ({
  id: 'task-1', title: '제목', koreanTitle: '제목', englishTitle: 'Title', prompt: 'p', soridrawSongId: 'sd_' + 'a'.repeat(32), createdAt: 1_699_000_000_000,
  lyrics: { korean: '원본 가사', english: 'origin lyric' },
  appliedKeywords: { generationBatchId: 'batch1', generationIndex: 1, lyricLanguages: ['ko', 'en'], lyricsByLanguage: { ko: '원본 가사', en: 'origin lyric' } },
  ...extra,
});
const op = (song, slot, o) => versions.applyLyricVersionPatchToSong(song, versions.buildLyricVersionPatch(song, slot, o, { inlineOrigin: true }), Date.now());
const buildSong = (extra) => {
  Date.now = () => tick();
  try {
    let s = baseSong(extra);
    for (const n of [1, 2]) s = op(s, 'korean', { type: 'generate', n, text: `생성${n}` });
    for (const letter of ['A', 'B', 'C']) s = op(s, 'korean', { type: 'edit', parent: 2, letter, text: `2-${letter}` });
    return s;
  } finally { Date.now = realNow; }
};

// ── Firestore 흉내: setDoc(merge)+arrayUnion ─────────────────────────────────────────────────────────
const arrayUnion = (...items) => ({ __union: items });
const merge = (doc, patch) => {
  if (patch && patch.__union) { const out = [...(doc || [])]; for (const x of patch.__union) if (!out.some((y) => JSON.stringify(y) === JSON.stringify(x))) out.push(x); return out; }
  if (patch && typeof patch === 'object' && !Array.isArray(patch)) { const out = { ...(doc || {}) }; for (const k of Object.keys(patch)) out[k] = merge(out[k], patch[k]); return out; }
  return patch;
};
const UID = 'user-1';
const clone = (x) => JSON.parse(JSON.stringify(x));

class Env {
  constructor() {
    this.server = new Map(); // docId → 문서
    this.catalog = []; // 로컬 카탈로그(favoritesStore)
    this.tombstones = new Set();
    this.mediaPreserved = {}; // docId → preserved media patch
    this.reads = 0; // getDocFromServer 호출 수(= 서버 읽기)
    this.writes = 0;
    this.cursors = {};
  }
  heart(song, opts = {}) {
    const cursors = { english: 'o', ...(opts.cursors || this.cursors) };
    return bundle.projectStudioHeartBundle(song, cursors, {
      sourceKey: opts.sourceKey || 'generation:batch1:1',
      docIdFor: (key) => appCode.docId(UID, key),
      songCreatedAtMs: song.createdAt,
    });
  }
}
// 하트 저장(예약 배치 flush 가 부르는 toggleFavorite 저장 경로)을 App.tsx 소스 그대로 실행한 뒤 setDoc(merge) 를 반영한다.
Env.prototype.save = async function save(projectedSong, extra = {}) {
  const self = this;
  let lastMode = 'unset';
  const song = { ...projectedSong, musicNoteFavoriteId: projectedSong.favoriteFirestoreId };
  const certain = extra.catalogCertain !== false;
  const env = {
    song, options: { trustedRecentStudio: true, intendedAction: 'save', canonicalBaseline: { saved: false, favorite: null } }, user: { uid: UID }, db: {},
    doc: (_db, _col, id) => ({ id }),
    getDocFromServer: async (ref) => { self.reads += 1; const data = self.server.get(ref.id); return { exists: () => Boolean(data), data: () => data, id: ref.id }; },
    mapFavoriteFirestoreDoc: (snap) => ({ ...clone(snap.data()), id: snap.id, uid: UID, isLocked: false }),
    readPreservedMusicNoteMedia: (_uid, id) => self.mediaPreserved[id] || {},
    getResolvedGenre: () => 'pop', recentSongSyncKey: song.recentSongSyncKey, buildRecentSongSyncKey: (s) => s.recentSongSyncKey || '',
    favoriteSoridrawSongId: song.soridrawSongId, canTrustRecentStudioLocalIdentity: true,
    isKnownNewStudioHeartDocument: base.isKnownNewStudioHeartDocument,
    musicNoteFullCatalogReadyUids: new Set(certain ? [UID] : []), isMusicNoteInitialLiveReady: () => certain,
    readMusicNoteSyncVersion: () => 5,
    MUSIC_NOTE_LOCAL_SYNC_VERSION_STORAGE_BASE: 'LOCAL', MUSIC_NOTE_REMOTE_SYNC_VERSION_STORAGE_BASE: 'REMOTE',
    favoritesStore: { getFavorites: () => self.catalog },
    isFavoriteDeletedTombstoned: (_uid, id) => self.tombstones.has(id),
    planStudioHeartFavoriteWrite: (input) => { const planned = bundle.planStudioHeartFavoriteWrite(input); lastMode = planned.mode; return planned; }, arrayUnion,
    makeFavoritePayload: (s) => ({
      uid: UID, title: s.title, lyrics: s.lyrics, lyricGenerationHistoryV1: s.lyricGenerationHistoryV1, lyricOriginIdsV1: s.lyricOriginIdsV1,
      appliedKeywords: s.appliedKeywords, saved: true, favoriteRemoved: false, favoriteRemovedAt: null, hidden: false, deletedAt: null,
    }),
  };
  const plan = { ...(await appCode.run(env)), mode: undefined };
  plan.mode = lastMode;
  this.writes += 1;
  this.server.set(plan.favoriteDocId, merge(this.server.get(plan.favoriteDocId), plan.favoriteWritePayload));
  // 로컬 카탈로그 반영(App 의 localFavorite 와 같은 규칙: 보호 시 기존 문서의 가사 칸 유지) + tombstone 해제.
  this.tombstones.delete(plan.favoriteDocId);
  // 이 기기 행: App.tsx localFavorite 조립 구간을 그대로 실행한다(sanitizeForFirestore 는 undefined 제거 동작 그대로).
  const sanitize = (x) => (Array.isArray(x) ? x.map(sanitize) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => [k, sanitize(v)])) : x);
  const row = appCode.local({ song, preservedOriginal: plan.preservedOriginal, favoritePayload: plan.favoritePayload, keptLyricFields: plan.keptLyricFields, localRowIsSummary: plan.localRowIsSummary,
    createdFavoriteDocRef: { id: plan.favoriteDocId }, user: { uid: UID }, resolvedGenre: 'pop', createdAtMs: 1, sanitizeForFirestore: sanitize });
  this.catalog = [row, ...this.catalog.filter((f) => f.id !== plan.favoriteDocId)];
  return plan;
};
// 해제(soft unsave): 서버 문서는 favoriteRemoved 표시만 하고 남는다. 로컬은 카탈로그에서 빼고 tombstone 을 기록한다(App.tsx unsave 경로와 같은 효과).
Env.prototype.unsave = function unsave(docId) {
  this.server.set(docId, { ...this.server.get(docId), favoriteRemoved: true, saved: false });
  this.catalog = this.catalog.filter((f) => f.id !== docId);
  this.tombstones.add(docId);
};
const entryIds = (doc) => Object.values(doc.lyricGenerationHistoryV1 || {}).flatMap((lane) => lane.entries.map((x) => x.id));
const selected = (doc) => Object.values(doc.lyricGenerationHistoryV1 || {}).map((lane) => lane.selectedId);
const letterOf = (id) => /lv1e0([ABC])\./.exec(id)?.[1];

test('새 문서 첫 저장(독립 묶음): 이력·tombstone 이 없으면 ABC 전체와 가사가 모두 저장된다', async () => {
  const env = new Env();
  const song = buildSong();
  const heart = env.heart(song, { cursors: { korean: 'e2B' } });
  assert.ok(heart.independent);
  const plan = await env.save(heart.song);
  assert.equal(plan.mode, 'union');
  const doc = env.server.get(plan.favoriteDocId);
  assert.deepEqual(entryIds(doc).map(letterOf).filter(Boolean).sort(), ['A', 'B', 'C']);
  assert.equal(doc.lyrics.korean, '2-B');
  assert.ok(entryIds(doc).some((id) => id.startsWith('lv1o.')), '부모(원본) entry 저장');
  assert.notEqual(env.catalog[0].__catalogSummary, true);
  assert.equal(env.catalog[0].lyrics.korean, '2-B');
  assert.equal(env.reads, 0, '추가 읽기 0');
});

test('해제→재저장(독립 묶음): Music Note 에서 지운 수정본이 부활하지 않고 선택 버전·가사가 덮이지 않는다', async () => {
  const env = new Env();
  const song = buildSong();
  const heart = env.heart(song, { cursors: { korean: 'e2B' } });
  const first = await env.save(heart.song);
  const id = first.favoriteDocId;
  // Music Note 쪽 변경: 수정본 C 삭제 + 선택 버전을 A 로 변경, 가사도 그에 맞춤.
  const doc = clone(env.server.get(id));
  const lane = Object.keys(doc.lyricGenerationHistoryV1)[0];
  const A = doc.lyricGenerationHistoryV1[lane].entries.find((e) => letterOf(e.id) === 'A');
  doc.lyricGenerationHistoryV1[lane].entries = doc.lyricGenerationHistoryV1[lane].entries.filter((e) => letterOf(e.id) !== 'C');
  doc.lyricGenerationHistoryV1[lane].selectedId = A.id;
  doc.lyrics.korean = '2-A';
  env.server.set(id, doc);
  env.catalog = [{ id, firestoreId: id, ...clone(doc) }];
  env.unsave(id);
  const reads = env.reads;
  // 같은 Studio 화면(선택 2-B 그대로)에서 다시 하트.
  const again = env.heart(song, { cursors: { korean: 'e2B' } });
  assert.equal(again.song.favoriteFirestoreId, id, '같은 결정적 문서');
  const plan = await env.save(again.song);
  assert.equal(plan.mode, 'protect', 'tombstone 이력 → 기존 문서 보호');
  const after = env.server.get(id);
  assert.ok(!entryIds(after).some((x) => letterOf(x) === 'C'), '삭제한 수정본 C 미부활');
  assert.equal(after.lyricGenerationHistoryV1[lane].selectedId, A.id, 'Music Note 선택 버전 유지');
  assert.equal(after.lyrics.korean, '2-A', '선택 버전과 짝인 가사 유지');
  assert.deepEqual(entryIds(after).map(letterOf).filter(Boolean).sort(), ['A', 'B']);
  assert.equal(after.saved, true); assert.equal(after.favoriteRemoved, false, '하트 상태는 복구');
  assert.equal(env.reads, reads, '추가 읽기 0');
  assert.equal(env.catalog[0].lyrics, undefined, '이 기기 행에 Studio 사본 가사를 문서 값처럼 싣지 않는다(요약 행, 상세는 서버 문서)');
  assert.equal(env.catalog[0].lyricGenerationHistoryV1, undefined);
  // 가사 없는 행은 요약 행으로 표시 → FavoritesPage 의 기존 정확 문서 hydrate(__catalogSummary) 경로를 탄다(추가 읽기 아님: 사용자가 상세를 여는 기존 동작).
  assert.equal(env.catalog[0].__catalogSummary, true, '가사 없는 행은 __catalogSummary 표시');
});

test('해제→재저장을 반복해도 결과가 같다(멱등)', async () => {
  const env = new Env();
  const song = buildSong();
  const first = await env.save(env.heart(song, { cursors: { korean: 'g2' } }).song);
  const snapshot = JSON.stringify(env.server.get(first.favoriteDocId).lyricGenerationHistoryV1);
  for (let i = 0; i < 3; i += 1) {
    env.unsave(first.favoriteDocId);
    await env.save(env.heart(song, { cursors: { korean: 'g2' } }).song);
  }
  assert.equal(JSON.stringify(env.server.get(first.favoriteDocId).lyricGenerationHistoryV1), snapshot);
});

test('해제 이력이 있어도 기존 재저장 정확 읽기에서 문서가 없다고 확인되면 첫 저장처럼 ABC 전체를 저장한다', async () => {
  const env = new Env();
  const song = buildSong();
  const heart = env.heart(song, { cursors: { korean: 'e2B' } });
  const docId = heart.song.favoriteFirestoreId;
  env.tombstones.add(docId); // 영구 삭제 뒤 tombstone 만 남은 경우
  env.mediaPreserved[docId] = { imageUrl: 'x' }; // 기존 코드가 이미 정확 읽기 1회를 하는 조건(휴지통 미디어 보존)
  const plan = await env.save(heart.song);
  assert.equal(env.reads, 1, '기존 재저장 읽기 1회만(추가 읽기 아님)');
  assert.notEqual(env.catalog[0].__catalogSummary, true, '첫 저장 행은 전체 가사를 가진 행');
  assert.equal(plan.resaveOriginalConfirmedMissing, true);
  assert.equal(plan.mode, 'union');
  assert.deepEqual(entryIds(env.server.get(docId)).map(letterOf).filter(Boolean).sort(), ['A', 'B', 'C']);
});

test('기존 재저장 정확 읽기에서 문서가 있으면 그 문서를 보호하고 화면도 그 문서의 가사를 유지한다', async () => {
  const env = new Env();
  const song = buildSong();
  const heart = env.heart(song, { cursors: { korean: 'e2B' } });
  const docId = heart.song.favoriteFirestoreId;
  const existing = { uid: UID, lyrics: { korean: 'MUSIC-NOTE' }, lyricGenerationHistoryV1: { ko: { entries: [], selectedId: '' } }, favoriteRemoved: true };
  env.server.set(docId, existing);
  env.mediaPreserved[docId] = { imageUrl: 'x' };
  const plan = await env.save(heart.song);
  assert.equal(plan.mode, 'protect');
  assert.equal(env.server.get(docId).lyrics.korean, 'MUSIC-NOTE');
  assert.equal(plan.keptLyricFields.lyrics.korean, 'MUSIC-NOTE');
  assert.notEqual(env.catalog[0].__catalogSummary, true, '기존 문서 내용을 아는 보호 저장은 문서 값 그대로의 행');
  assert.equal(env.catalog[0].lyrics.korean, 'MUSIC-NOTE');
});

test('독립 묶음 2개는 서로 다른 문서이며 한쪽 해제·재저장이 다른 쪽·원본 부모 문서를 건드리지 않는다', async () => {
  const env = new Env();
  const song = buildSong({ favoriteFirestoreId: 'rs_origin' });
  const one = await env.save(env.heart(song, { cursors: { korean: 'g1' } }).song);
  const two = await env.save(env.heart(song, { cursors: { korean: 'g2' } }).song);
  assert.notEqual(one.favoriteDocId, two.favoriteDocId);
  const beforeOne = JSON.stringify(env.server.get(one.favoriteDocId));
  env.unsave(two.favoriteDocId);
  await env.save(env.heart(song, { cursors: { korean: 'g2' } }).song);
  assert.equal(JSON.stringify(env.server.get(one.favoriteDocId)), beforeOne, '다른 독립 묶음 문서 불변');
  // 원본 부모(비독립)는 기존 신원·문서 ID 를 쓰고 독립 문서와 분리된다.
  const originHeart = env.heart(song, { cursors: { korean: 'o' } });
  assert.equal(originHeart.independent, false);
  assert.equal(originHeart.song.favoriteFirestoreId, 'rs_origin');
});

test('동시 저장(2기기 동시 첫 저장)은 같은 문서·같은 entry 로 수렴한다(중복 entry 없음)', async () => {
  const a = new Env(); const b = new Env();
  const song = buildSong();
  const first = await a.save(a.heart(song, { cursors: { korean: 'e2B' } }).song);
  const second = await b.save(b.heart(song, { cursors: { korean: 'e2B' }, sourceKey: 'legacy:other-device' }).song);
  assert.equal(first.favoriteDocId, second.favoriteDocId, '같은 결정적 문서');
  // 한 서버 문서에 두 기기의 쓰기가 연달아 도착한 상태를 만든다.
  const shared = new Env();
  const h1 = shared.heart(song, { cursors: { korean: 'e2B' } });
  const h2 = shared.heart(song, { cursors: { korean: 'e2B' }, sourceKey: 'legacy:other-device' });
  await shared.save(h1.song); await shared.save(h2.song);
  const ids = entryIds(shared.server.get(first.favoriteDocId));
  assert.equal(new Set(ids).size, ids.length, 'entry 중복 없음');
  assert.deepEqual(ids.map(letterOf).filter(Boolean).sort(), ['A', 'B', 'C']);
});

test('구형 곡(생성 batch ID 없음)은 기기마다 sourceKey 가 달라도 같은 신원·문서·soridrawSongId', () => {
  const legacy = buildSong();
  delete legacy.appliedKeywords.generationBatchId; delete legacy.appliedKeywords.generationIndex;
  const env = new Env();
  const dev1 = env.heart(legacy, { cursors: { korean: 'g2' }, sourceKey: 'legacy:aaaa' });
  const dev2 = env.heart(legacy, { cursors: { korean: 'g2' }, sourceKey: 'sid:bbbb' });
  assert.ok(dev1.independent && dev2.independent);
  assert.equal(dev1.identityKey, dev2.identityKey);
  assert.equal(dev1.song.favoriteFirestoreId, dev2.song.favoriteFirestoreId);
  assert.equal(dev1.song.soridrawSongId, dev2.song.soridrawSongId);
  // 다른 부모는 다른 신원
  assert.notEqual(env.heart(legacy, { cursors: { korean: 'g1' }, sourceKey: 'legacy:aaaa' }).song.soridrawSongId, dev1.song.soridrawSongId);
});

test('원본 부모 첫 저장은 기존대로 union, 해제 이력이 있으면 기존 보호 경로(변경 없음)', async () => {
  const env = new Env();
  const song = buildSong({ favoriteFirestoreId: 'rs_origin', recentSongSyncKey: undefined });
  const heart = env.heart(song, { cursors: { korean: 'o' } });
  assert.equal(heart.independent, false);
  const docId = appCode.docId(UID, 'generation:batch1:1');
  const origin = { ...heart.song, recentSongSyncKey: 'generation:batch1:1', favoriteFirestoreId: docId, musicNoteFavoriteId: docId };
  const plan = await env.save(origin);
  assert.equal(plan.mode, 'union');
  env.unsave(plan.favoriteDocId);
  const again = await env.save(origin);
  assert.equal(again.mode, undefined, '원본 부모 해제 뒤는 기존 경로(unchanged)');
});

test('쓰기 방식 결정표: 독립 묶음의 해제 이력·확인된 부재', () => {
  const ok = { hasBundleTag: true, hasDocRef: true, independent: true, docExists: false, linkedAuthorityId: 'doc:x', deterministicDocId: 'doc:x',
    explicitlyUnsaved: false, detached: false, tombstoned: false, catalogCertain: true };
  const decide = (patch) => bundle.decideStudioHeartBundleWrite({ ...ok, ...patch });
  assert.equal(decide({}), 'union');
  assert.equal(decide({ catalogCertain: false }), 'union', '이력 없는 독립 묶음은 카탈로그가 불확실해도 첫 저장(기존 동작)');
  assert.equal(decide({ tombstoned: true }), 'protect');
  assert.equal(decide({ explicitlyUnsaved: true }), 'protect');
  assert.equal(decide({ detached: true }), 'protect');
  assert.equal(decide({ tombstoned: true, docConfirmedMissing: true }), 'union');
  assert.equal(decide({ docExists: true, docConfirmedMissing: true }), 'protect');
});

test('App.tsx 연결: 재저장 읽기 조건은 그대로(추가 읽기 없음)이고 setDoc/addDoc 경계는 변하지 않는다', () => {
  assert.ok(app.includes('planStudioHeartFavoriteWrite({'));
  assert.ok(app.includes('setDoc(favoriteDocRef, favoriteWritePayload, { merge: true })'));
  assert.ok(app.includes("addDoc(collection(db, 'favorites'), favoritePayload)"));
  const readCond = cut('const exactResaveId', 'const favoritePayload = sanitizeForFirestore({');
  assert.equal((readCond.match(/getDocFromServer/g) || []).length, 1, '정확 문서 읽기 1곳(기존)');
  assert.ok(readCond.includes('options?.intendedAction === \'save\''));
  assert.ok(!planSegment.includes('getDoc'), '쓰기 계획 구간에 서버 읽기 없음');
  assert.ok(!planSegment.includes('onSnapshot') && !planSegment.includes('getDocs'), 'listener·전체 조회 없음');
});

test('가사 없는 보호 저장 행의 __catalogSummary 는 FavoritesPage 의 기존 정확 문서 hydrate 조건과 맞물리고 sync 항목에는 싣지 않는다', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  // hydrate 는 __catalogSummary 일 때만 서버 문서를 읽는다(사용자가 상세를 여는 기존 동작). 표시가 없으면 읽지 않고 행 그대로 반환한다.
  assert.ok(page.includes('(!requireStoredRecipe && !song?.__catalogSummary && !legacySharedNoteNeedsHydration273)'));
  assert.ok(page.includes('__catalogSummary: false'), 'hydrate 후 요약 표시 해제');
  const syncItem = cut("operation: 'save', uid: user.uid, documentIds: [favoriteDocRef.id]", 'setDoc(favoriteDocRef');
  assert.ok(!syncItem.includes('__catalogSummary') && !syncItem.includes('localRowIsSummary'), 'sync 항목에는 요약 표시를 싣지 않는다');
});
