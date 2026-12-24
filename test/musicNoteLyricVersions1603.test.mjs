import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

// #1603 플로팅 버전 관리 데이터 모델(합성 데이터만, 네트워크·Firestore 없음).
const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const transpile = (code) => ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const base = {};
runInNewContext(transpile(source('src/lib/recentUnconfirmedRecovery436.ts')), { exports: base, TextEncoder, console });
const lib = {};
runInNewContext(transpile(source('src/lib/musicNoteLyricVersions1603.ts')), {
  exports: lib, TextEncoder, console, crypto: globalThis.crypto,
  require: (name) => { assert.equal(name, './recentUnconfirmedRecovery436'); return base; },
});
const entry = (id, at, lang, text, title = 'T') => ({ id, at, lang, text, title });
const song = (korean, history, origins) => ({ id: 'n1', title: 'T', koreanTitle: 'T', lyrics: { korean, english: '' }, appliedKeywords: {}, ...(history ? { lyricGenerationHistoryV1: history } : {}), ...(origins ? { lyricOriginIdsV1: origins } : {}) });
const apply = (s, patch) => ({ ...s, ...patch, lyrics: { ...s.lyrics, ...patch.lyrics }, appliedKeywords: { ...s.appliedKeywords, ...patch.appliedKeywords } });
const view = (s, slot = 'korean') => {
  const cur = base.musicNoteLyricSlots(s)[slot];
  const lane = base.lyricHistoryLaneForCurrent(s.lyricGenerationHistoryV1, cur, cur.lane);
  const archive = s.lyricGenerationHistoryV1 ? base.readRecentLyricHistory(s.lyricGenerationHistoryV1)[lane] : undefined;
  return lib.resolveLyricVersions(archive, cur.lang, base.readLyricOriginIds(s.lyricOriginIdsV1)[lane]?.[cur.lang], cur.text);
};
const same = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));
const texts = (s) => base.readRecentLyricHistory(s.lyricGenerationHistoryV1).ko.entries.map((x) => x.text);

test('기록 없는 곡: 첫 생성은 현재 가사를 최초 원본으로 보존하고 1번에 추가, 원본 id 기록', () => {
  let s = song('원본');
  assert.equal(view(s).originStatus, 'none');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: '생성1' }));
  const v = view(s);
  assert.equal(v.originStatus, 'confirmed');
  assert.equal(v.origin.text, '원본');
  assert.equal(v.gens[1].text, '생성1');
  assert.equal(v.currentKey, 'g1');
  assert.equal(lib.lyricVersionLabel(v, v.currentKey), '1');
  assert.equal(s.lyrics.korean, '생성1');
  assert.equal(base.readLyricOriginIds(s.lyricOriginIdsV1).ko.ko, v.origin.id);
});

test('추가 생성 1·2·3 만석 + 수정 슬롯 A·B·C 독립, 번호 재배치 없음', () => {
  let s = song('원본');
  for (const n of [1, 2, 3]) s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n, text: '생성' + n }));
  assert.equal(lib.firstFreeGeneration(view(s)), null);
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 2, letter: 'B', text: '2의 수정' }));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 0, letter: 'A', text: '원본의 수정' }));
  let v = view(s);
  assert.equal(lib.lyricVersionLabel(v, v.currentKey), '원본-A');
  assert.equal(v.edits[2].B.text, '2의 수정');
  // 2번 삭제: 1·3 번호 그대로, 2의 수정본도 함께 삭제(원본-A 는 유지)
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'deleteGeneration', n: 2 }));
  v = view(s);
  assert.equal(v.gens[2], undefined);
  assert.equal(v.gens[1].text, '생성1');
  assert.equal(v.gens[3].text, '생성3');
  assert.equal(v.edits[0].A.text, '원본의 수정');
  assert.equal(lib.firstFreeGeneration(v), 2, '빈 번호는 2 그대로(재배치 금지)');
  assert.ok(!texts(s).includes('2의 수정'));
  assert.ok(texts(s).includes('원본'));
});

test('A/B/C 이미 있으면 replace 없이는 거부, replace 는 그 슬롯만 교체', () => {
  let s = song('원본');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 0, letter: 'A', text: 'a1' }));
  assert.throws(() => lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 0, letter: 'A', text: 'a2' }), /slot-occupied/);
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 0, letter: 'B', text: 'b1' }));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 0, letter: 'A', text: 'a2', replace: true }));
  const v = view(s);
  assert.equal(v.edits[0].A.text, 'a2');
  assert.equal(v.edits[0].B.text, 'b1');
  same(texts(s).sort(), ['a2', 'b1', '원본']);
});

test('생성 교체: 연결 수정본이 함께 제거되고 새 가사에 옛 수정본이 귀속되지 않는다', () => {
  let s = song('원본');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1' }));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 1, letter: 'C', text: '1-C' }));
  same(lib.linkedEditLetters(view(s), 1), ['C']);
  const oldEdit = view(s).edits[1].C;
  const replaced = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1-new', replace: true }));
  assert.equal(view(replaced).gens[1].text, 'g1-new');
  assert.equal(view(replaced).edits[1].C, undefined);
  assert.ok(!texts(replaced).includes('1-C'));
  // 재접속 시 옛 수정본이 stale 로 다시 합쳐져도(구버전/arrayUnion 재등장) 새 1번에 붙지 않는다
  const resurrected = JSON.parse(JSON.stringify(replaced));
  resurrected.lyricGenerationHistoryV1.ko.entries.push(oldEdit);
  assert.equal(view(resurrected).edits[1].C, undefined);
  assert.equal(view(resurrected).hiddenCount, 1);
  assert.throws(() => lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'x' }), /slot-occupied/);
});

test('원본은 삭제·교체 연산이 없고, 어떤 연산도 최초 원본 entry 를 지우지 않는다', () => {
  let s = song('원본');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 3, text: 'g3' }));
  const originId = view(s).origin.id;
  for (const op of [{ type: 'deleteGeneration', n: 3 }, { type: 'edit', parent: 0, letter: 'A', text: 'x' }, { type: 'generate', n: 1, text: 'y' }]) {
    s = apply(s, lib.buildLyricVersionPatch(s, 'korean', op));
    assert.equal(view(s).origin.id, originId);
    assert.ok(texts(s).includes('원본'));
  }
  assert.throws(() => lib.buildLyricVersionPatch(s, 'korean', { type: 'deleteGeneration', n: 2 }), /slot-missing/);
});

test('현재 저장본(선택)을 삭제하면 가까운 남은 버전으로 현재가 이동하고 제목은 건드리지 않는다', () => {
  let s = song('원본');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1' }));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 1, letter: 'A', text: '1-A' }));
  const patch = lib.buildLyricVersionPatch(s, 'korean', { type: 'deleteEdit', parent: 1, letter: 'A' });
  assert.equal(patch.lyrics.korean, 'g1');
  assert.equal('koreanTitle' in patch, false);
  s = apply(s, patch);
  assert.equal(view(s).currentKey, 'g1');
});

test('불확실 레거시(같은 언어 2개 이상, 기록 id 없음): 확정 원본으로 오표시하지 않고 현재 가사를 임시 기준으로 이용', () => {
  const legacy = { ko: { entries: [entry('a', 5, 'ko', 'V1'), entry('b', 9, 'ko', 'V2'), entry('c', 7, 'ko', 'V3')], selectedId: 'c' } };
  let s = song('V3', legacy);
  let v = view(s);
  assert.equal(v.originStatus, 'unconfirmed');
  assert.equal(v.origin, null);
  assert.equal(v.base.text, 'V3', '선택된 기존 entry 가 임시 기준');
  assert.equal(lib.lyricVersionLabel(v, v.currentKey), '현재');
  // 이용 가능: 생성·수정·삭제 모두 가능하고 기존 entry 는 전부 보존
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'new' }));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 0, letter: 'A', text: 'prov-A' }));
  v = view(s);
  assert.equal(v.originStatus, 'unconfirmed');
  assert.equal(v.origin, null);
  assert.equal(v.edits[0].A.text, 'prov-A');
  for (const t of ['V1', 'V2', 'V3']) assert.ok(texts(s).includes(t));
  assert.equal(base.readLyricOriginIds(s.lyricOriginIdsV1).ko.ko, '', '미확정 표식만 기록(추측 확정 없음)');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'deleteGeneration', n: 1 }));
  for (const t of ['V1', 'V2', 'V3']) assert.ok(texts(s).includes(t));
});

test('레거시 단일 entry 는 근거가 확실해 자동 원본, 기존 APP495 원본 id 도 그대로 활용', () => {
  const s0 = song('한 개', { ko: { entries: [entry('only', 1, 'ko', '한 개')], selectedId: 'only' } });
  assert.equal(view(s0).originStatus, 'confirmed');
  const s1 = song('수정', { ko: { entries: [entry('o1', 1, 'ko', '원'), entry('m1', 2, 'ko', '수정')], selectedId: 'm1' } }, { ko: { ko: 'o1' } });
  const v = view(s1);
  assert.equal(v.origin.text, '원');
  assert.equal(v.currentKey, null, '구버전 수정본은 현재(가사)로만 표시, 삭제·변경 없음');
  assert.equal(v.hiddenCount, 1);
  const s2 = apply(s1, lib.buildLyricVersionPatch(s1, 'korean', { type: 'generate', n: 1, text: 'n' }));
  assert.ok(texts(s2).includes('수정'), '구 수정본 보존');
});

test('용량: 48KB 를 넘기면 저장 거부(임의 삭제 없음), 사전 판단 helper 는 AI 호출 전 사용', () => {
  const big = 'ㄱ'.repeat(6000);
  let s = song(big);
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: big + '1' }));
  assert.throws(() => { for (const n of [2, 3]) s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n, text: big + n })); }, /capacity/);
  assert.equal(lib.lyricVersionWouldExceedCapacity(s, big), true);
  assert.equal(lib.lyricVersionWouldExceedCapacity(song('작음'), '짧은 가사'), false);
});

test('두 언어는 독립: 다른 언어 entry 와 슬롯을 건드리지 않는다', () => {
  const history = { ko: { entries: [entry('ko1', 1, 'ko', '한글')], selectedId: 'ko1' }, foreign: { entries: [entry('en1', 2, 'en', 'english')], selectedId: 'en1' } };
  let s = { ...song('한글', history), lyrics: { korean: '한글', english: 'english' }, appliedKeywords: { lyricLanguages: ['ko', 'en'], secondaryLanguage: 'en' } };
  s = apply(s, lib.buildLyricVersionPatch(s, 'english', { type: 'generate', n: 1, text: 'english 2' }));
  const h = base.readRecentLyricHistory(s.lyricGenerationHistoryV1);
  same(h.ko.entries.map((x) => x.text), ['한글']);
  assert.equal(h.foreign.entries.length, 2);
  assert.equal(s.lyrics.korean, '한글');
  assert.equal(s.lyrics.english, 'english 2');
});

test('입력 song 을 변경하지 않는다(취소·실패 시 기존 데이터 유지)', () => {
  const s = song('원본');
  const copy = JSON.stringify(s);
  lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g' });
  assert.equal(JSON.stringify(s), copy);
  assert.throws(() => lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 2, letter: 'A', text: 'x' }), /parent-missing/);
  assert.throws(() => lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: '  ' }), /empty-text/);
});
