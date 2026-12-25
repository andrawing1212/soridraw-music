import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

// #1603 APP498 Studio 하트 '부모 가사 묶음 독립 저장' (합성 데이터만, 네트워크·Firestore 없음).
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

// ── 합성 곡: 원본 + 추가 1·2 + 원본-A, 2-A, 2-B, 영어 추가 1 ─────────────────────────────────────────────
let clock = 1_700_000_000_000;
const tick = () => (clock += 60_000);
const realNow = Date.now;
const baseSong = () => ({
  id: 'task-1', title: '제목', koreanTitle: '제목', englishTitle: 'Title', prompt: 'p', soridrawSongId: 'sd_' + 'a'.repeat(32), createdAt: 1_699_000_000_000,
  lyrics: { korean: '원본 가사', english: 'origin lyric' }, favoriteFirestoreId: 'rs_origin',
  appliedKeywords: { generationBatchId: 'batch1', generationIndex: 1, lyricLanguages: ['ko', 'en'], lyricsByLanguage: { ko: '원본 가사', en: 'origin lyric' } },
});
const op = (song, slot, o) => versions.applyLyricVersionPatchToSong(song, versions.buildLyricVersionPatch(song, slot, o, { inlineOrigin: true }), Date.now());
const build = () => {
  Date.now = () => tick();
  try {
    let s = baseSong();
    for (const n of [1, 2]) s = op(s, 'korean', { type: 'generate', n, text: `생성${n}` });
    s = op(s, 'korean', { type: 'edit', parent: 2, letter: 'A', text: '2-A' });
    s = op(s, 'korean', { type: 'edit', parent: 2, letter: 'B', text: '2-B' });
    s = op(s, 'korean', { type: 'edit', parent: 0, letter: 'A', text: '원본-A' });
    s = op(s, 'english', { type: 'generate', n: 1, text: 'gen en 1' });
    return s;
  } finally { Date.now = realNow; }
};
const song = build();
const opts = { sourceKey: 'generation:batch1:1', docIdFor: (key) => 'doc:' + key, songCreatedAtMs: song.createdAt };
const project = (cursors, s = song) => bundle.projectStudioHeartBundle(s, { english: 'o', ...cursors }, opts);
const view = (s, slot) => versions.resolveSongLyricVersionView(s, slot);

test('원본·1·2-B: 원본은 기존 신원·문서 ID, 생성본 부모는 서로 다른 별도 신원', () => {
  const origin = project({ korean: 'o' }), one = project({ korean: 'g1' }), two = project({ korean: 'e2B' });
  assert.equal(origin.independent, false);
  assert.equal(origin.song.favoriteFirestoreId, 'rs_origin');
  assert.equal(origin.song.soridrawSongId, song.soridrawSongId);
  assert.equal(origin.song.appliedKeywords.generationBatchId, 'batch1');
  assert.ok(one.independent && two.independent);
  assert.equal(new Set([origin.song.favoriteFirestoreId, one.song.favoriteFirestoreId, two.song.favoriteFirestoreId]).size, 3);
  assert.equal(new Set([origin.song.soridrawSongId, one.song.soridrawSongId, two.song.soridrawSongId]).size, 3);
  assert.notEqual(one.song.appliedKeywords.generationBatchId, two.song.appliedKeywords.generationBatchId);
});

test('같은 부모의 2 / 2-A / 2-B 는 같은 신원(같은 하트 상태), 다른 부모는 다름', () => {
  const ids = ['g2', 'e2A', 'e2B'].map((k) => project({ korean: k }).identityKey);
  assert.equal(new Set(ids).size, 1);
  assert.notEqual(project({ korean: 'g1' }).identityKey, ids[0]);
});

test('2 묶음: 부모가 불변 원본, A/B 귀속·시각 보존, 선택 2-B 표시, 타 부모 가사 미포함', () => {
  const two = project({ korean: 'e2B' });
  const got = view(two.song, 'korean').versions, src = view(song, 'korean').versions;
  assert.equal(got.originStatus, 'confirmed');
  assert.equal(got.origin.text, '생성2');
  assert.equal(got.origin.at, src.gens[2].at);
  assert.deepEqual([got.edits[0].A.text, got.edits[0].B.text], ['2-A', '2-B']);
  assert.deepEqual([got.edits[0].A.at, got.edits[0].B.at], [src.edits[2].A.at, src.edits[2].B.at]);
  assert.deepEqual(Object.keys(got.gens), []);
  assert.equal(got.currentKey, 'e0B');
  assert.equal(two.song.lyrics.korean, '2-B');
  assert.equal(two.song.appliedKeywords.lyricsByLanguage.ko, '2-B');
  assert.equal(got.hiddenCount, 0);
  const all = JSON.stringify(two.song.lyricGenerationHistoryV1);
  for (const text of ['생성1', '원본-A', 'gen en 1', '"원본 가사"']) assert.ok(!all.includes(text), text);
  assert.equal(base.readLyricOriginIds(two.song.lyricOriginIdsV1).ko.ko, got.origin.id);
});

test('원본 묶음: 원본과 그 수정본만, 생성본·그 수정본 제외, 입력 곡은 변하지 않는다', () => {
  const before = JSON.stringify(song);
  const origin = project({ korean: 'o' });
  const got = view(origin.song, 'korean').versions;
  assert.equal(got.origin.text, '원본 가사');
  assert.equal(got.edits[0].A.text, '원본-A');
  assert.deepEqual(Object.keys(got.gens), []);
  assert.equal(JSON.stringify(song), before);
});

test('다국어: 언어별 선택 묶음·lyrics·원본이 일치하고 조합마다 신원이 다르다', () => {
  const two = project({ korean: 'g2' });
  assert.equal(two.song.lyrics.english, 'origin lyric');
  assert.deepEqual(Object.keys(view(two.song, 'english').versions.gens), []);
  const both = project({ korean: 'g2', english: 'g1' });
  assert.equal(both.song.lyrics.korean, '생성2');
  assert.equal(both.song.lyrics.english, 'gen en 1');
  assert.equal(view(both.song, 'english').versions.origin.text, 'gen en 1');
  assert.equal(both.song.appliedKeywords.lyricsByLanguage.en, 'gen en 1');
  assert.notEqual(both.identityKey, two.identityKey);
});

test('번호 재사용(2번 삭제·교체)은 불변 생성 ID 가 달라 다른 신원', () => {
  Date.now = () => tick();
  let replaced;
  try { replaced = op(song, 'korean', { type: 'generate', n: 2, text: '새 2번', replace: true }); } finally { Date.now = realNow; }
  assert.notEqual(project({ korean: 'g2' }, replaced).identityKey, project({ korean: 'g2' }).identityKey);
});

test('같은 입력은 기기·재접속과 무관하게 같은 신원·같은 entry id(2기기 동시 저장 수렴)', () => {
  const again = project({ korean: 'e2B' }, JSON.parse(JSON.stringify(song)));
  const first = project({ korean: 'e2B' });
  assert.equal(again.identityKey, first.identityKey);
  assert.equal(JSON.stringify(again.song.lyricGenerationHistoryV1), JSON.stringify(first.song.lyricGenerationHistoryV1));
});

test('이력 없는 곡은 투영하지 않고 입력 그대로(회귀 0)', () => {
  const plain = baseSong();
  const result = bundle.projectStudioHeartBundle(plain, {}, opts);
  assert.equal(result.active, false);
  assert.equal(result.song, plain);
});

// ── Firestore 쓰기: setDoc(merge)+arrayUnion 흉내 ────────────────────────────────────────────────────
const arrayUnion = (...items) => ({ __union: items });
const merge = (doc, patch) => {
  if (patch && patch.__union) { const out = [...(doc || [])]; for (const x of patch.__union) if (!out.some((y) => JSON.stringify(y) === JSON.stringify(x))) out.push(x); return out; }
  if (patch && typeof patch === 'object' && !Array.isArray(patch)) { const out = { ...(doc || {}) }; for (const k of Object.keys(patch)) out[k] = merge(out[k], patch[k]); return out; }
  return patch;
};
const payloadOf = (s) => ({ lyrics: s.lyrics, lyricGenerationHistoryV1: s.lyricGenerationHistoryV1, lyricOriginIdsV1: s.lyricOriginIdsV1, appliedKeywords: s.appliedKeywords, saved: true });
const write = (s, mode) => base.buildStudioHeartWritePayload(payloadOf(s), true, arrayUnion, { knownNewDocument: false, lyricBundle: mode });
const asSaved = (doc) => {
  const history = base.readRecentLyricHistory(doc.lyricGenerationHistoryV1); // 중복 id 면 throw
  const origins = base.readLyricOriginIds(doc.lyricOriginIdsV1);
  return versions.resolveLyricVersions(history.ko, 'ko', origins.ko?.ko, doc.lyrics.korean);
};

test('union: 불확실한 첫 저장에서 선택 묶음 전부 저장, 2기기 동시 저장은 멱등', () => {
  let doc = merge(undefined, write(project({ korean: 'e2B' }).song, 'union'));
  doc = merge(doc, write(project({ korean: 'e2A' }).song, 'union'));
  const got = asSaved(doc);
  assert.equal(got.origin.text, '생성2');
  assert.deepEqual([got.edits[0].A.text, got.edits[0].B.text], ['2-A', '2-B']);
  assert.equal(doc.lyrics.korean, '2-A');
});

test('protect: 이미 있는 문서에는 가사·이력·원본 id 를 보내지 않는다', () => {
  const sent = write(project({ korean: 'e2B' }).song, 'protect');
  for (const key of ['lyrics', 'lyricGenerationHistoryV1', 'lyricOriginIdsV1']) assert.ok(!(key in sent), key);
  assert.ok(!('lyricsByLanguage' in sent.appliedKeywords));
  assert.equal(sent.saved, true);
});

test('배치 경로 첫 저장(원본 부모): 연결 ID=결정적 문서 ID 여도 union 으로 korean·이력 누락이 없다', () => {
  const origin = project({ korean: 'o' });
  const detail = { hasBundleTag: true, hasDocRef: true, independent: false, docExists: false, linkedAuthorityId: 'rs_origin', deterministicDocId: 'rs_origin',
    explicitlyUnsaved: false, detached: false, tombstoned: false, catalogCertain: true };
  const mode = bundle.decideStudioHeartBundleWrite(detail);
  assert.equal(mode, 'union');
  // 기존 로직(수정 전): 배치 경로는 연결 ID 가 항상 있어 묶음 쓰기가 꺼지고 lv1 entry 와 lyrics 가 빠졌다.
  const before = write(origin.song, undefined);
  assert.ok(!before.lyricGenerationHistoryV1 || !JSON.stringify(before.lyricGenerationHistoryV1).includes('lv1'));
  // 수정 후
  const doc = merge(undefined, write(origin.song, mode));
  assert.equal(doc.lyrics.korean, '원본 가사');
  const got = asSaved(doc);
  assert.equal(got.origin.text, '원본 가사');
  assert.equal(got.edits[0].A.text, '원본-A');
});

test('쓰기 방식 결정: 기존 문서·해제 이력·다른 연결 ID·불확실한 카탈로그는 기존 보호 경로', () => {
  const ok = { hasBundleTag: true, hasDocRef: true, independent: false, docExists: false, linkedAuthorityId: 'rs_origin', deterministicDocId: 'rs_origin',
    explicitlyUnsaved: false, detached: false, tombstoned: false, catalogCertain: true };
  const decide = (patch) => bundle.decideStudioHeartBundleWrite({ ...ok, ...patch });
  assert.equal(decide({}), 'union');
  assert.equal(decide({ linkedAuthorityId: '' }), 'union');
  assert.equal(decide({ docExists: true }), 'protect');
  assert.equal(decide({ tombstoned: true }), undefined);
  assert.equal(decide({ explicitlyUnsaved: true }), undefined);
  assert.equal(decide({ detached: true }), undefined);
  assert.equal(decide({ linkedAuthorityId: 'rs_other' }), undefined, '과거 곡이 다른 문서에 연결되어 있으면 건드리지 않는다');
  assert.equal(decide({ catalogCertain: false }), undefined);
  assert.equal(decide({ hasBundleTag: false }), undefined);
  assert.equal(decide({ hasDocRef: false }), undefined);
  // 독립 묶음: 문서가 없거나 불확실하면 union, 있으면 protect
  assert.equal(decide({ independent: true, catalogCertain: false, linkedAuthorityId: 'doc:x', deterministicDocId: 'rs_origin' }), 'union');
  assert.equal(decide({ independent: true, docExists: true }), 'protect');
});

test('기존 경로(묶음 아님)는 그대로: lv1 슬롯 entry 는 Studio 쓰기에서 제외', () => {
  const sent = base.buildStudioHeartWritePayload(payloadOf(song), true, arrayUnion, {});
  assert.ok(!JSON.stringify(sent.lyricGenerationHistoryV1 || {}).includes('lv1g'));
});
