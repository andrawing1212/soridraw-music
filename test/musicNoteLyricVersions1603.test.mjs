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

// ── 기존 누적 이력 정리(#8043382742): 확실한 근거만, 삭제된 버전 재등장 방지 ─────────────────────────────────────
const fakeArrayUnion = (...items) => ({ __union: items });
// Firestore arrayUnion 의미: 기존 배열에 deep-equal 이 아닌 항목만 추가(같은 값이면 그대로). setDoc merge 가 lane 객체를 통째로 합치는 것까지 흉내.
const applyStudioHeart = (canonical, payload) => {
  const write = base.buildStudioHeartWritePayload(payload, true, fakeArrayUnion);
  const out = JSON.parse(JSON.stringify(canonical));
  for (const [lane, v] of Object.entries(write.lyricGenerationHistoryV1 || {})) {
    const cur = out.lyricGenerationHistoryV1[lane] || { entries: [], selectedId: '' };
    const have = new Set(cur.entries.map((x) => JSON.stringify(x)));
    for (const e of v.entries.__union) if (!have.has(JSON.stringify(e))) cur.entries.push(e);
    out.lyricGenerationHistoryV1[lane] = { entries: cur.entries, selectedId: v.selectedId };
  }
  return out;
};

test('확실히 대체된 중복(같은 슬롯·at 엄격히 오래됨)만 다음 승인 저장에서 정리되고, 동률·불확실 entry 는 보존', () => {
  let s = song('원본');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1' }));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 1, letter: 'A', text: '1-A' }));
  const v = view(s);
  const old = JSON.parse(JSON.stringify(s));
  const lane = old.lyricGenerationHistoryV1.ko;
  const staleGen = { ...v.gens[1], id: v.gens[1].id.replace(/.$/, 'x'), at: v.gens[1].at - 1000, text: '되살아난 옛 1' };
  const staleEdit = { ...v.edits[1].A, id: v.edits[1].A.id.replace(/.$/, 'y'), at: v.edits[1].A.at - 1000, text: '되살아난 옛 1-A' };
  const tie = { ...v.gens[1], id: v.gens[1].id.replace(/.$/, 'z'), text: '동률 중복' };
  lane.entries.push(staleGen, staleEdit, tie);
  const dirty = view(old);
  assert.ok(['g1', '동률 중복'].includes(dirty.gens[1].text), '동률이면 어느 쪽도 지우지 않고 하나만 보인다');
  same(dirty.duplicateIds.sort(), [staleGen.id, staleEdit.id].sort());
  assert.ok(dirty.hiddenCount >= 3);
  const after = apply(old, lib.buildLyricVersionPatch(old, 'korean', { type: 'edit', parent: 1, letter: 'B', text: '1-B' }));
  const t = texts(after);
  assert.ok(!t.includes('되살아난 옛 1') && !t.includes('되살아난 옛 1-A'), '확실한 중복 정리');
  assert.ok(t.includes('동률 중복') && t.includes('원본') && t.includes('g1') && t.includes('1-A') && t.includes('1-B'), '동률·원본·유효본 보존');
});

test('삭제/교체는 그 슬롯의 되살아난 가려진 중복과 연결 수정본 중복까지 함께 지워 다시 나타나지 않는다', () => {
  let s = song('원본');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 2, text: 'g2' }));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 2, letter: 'C', text: '2-C' }));
  const v = view(s);
  const dirty = JSON.parse(JSON.stringify(s));
  dirty.lyricGenerationHistoryV1.ko.entries.push({ ...v.gens[2], id: v.gens[2].id.replace(/.$/, 'q'), at: v.gens[2].at + 5, text: 'g2 중복(더 새로움)' },
    { ...v.edits[2].C, id: v.edits[2].C.id.replace(/.$/, 'q'), at: v.edits[2].C.at - 9, text: '2-C 중복' });
  const gone = apply(dirty, lib.buildLyricVersionPatch(dirty, 'korean', { type: 'deleteGeneration', n: 2 }));
  assert.equal(view(gone).gens[2], undefined);
  const t = texts(gone);
  for (const x of ['g2', '2-C', 'g2 중복(더 새로움)', '2-C 중복']) assert.ok(!t.includes(x), x + ' 삭제');
  assert.ok(t.includes('원본'));
  assert.equal(view(gone).hiddenCount, 0);
});

test('Studio 하트 arrayUnion: Studio 가 가진 entry 만 합쳐지고 삭제한 Music Note 슬롯 entry 는 되살아나지 않는다(원본 보존)', () => {
  let s = song('원본');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1' }));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 2, text: 'g2' }));
  const deletedGen = view(s).gens[2];
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'deleteGeneration', n: 2 }));
  // Studio 행의 history 는 Studio 자신이 만든 entry 뿐이다(즐겨찾기 문서 history 가 Studio 행으로 들어오는 경로 없음).
  const studioEntry = entry('studio-1', 5, 'ko', 'Studio 가사');
  const payload = { lyrics: { korean: 'Studio 가사', english: '' }, lyricGenerationHistoryV1: { ko: { entries: [studioEntry], selectedId: 'studio-1' } } };
  const merged = applyStudioHeart(s, payload);
  const v = view({ ...merged, lyrics: payload.lyrics });
  assert.equal(v.gens[2], undefined, '삭제한 2번이 합집합으로 돌아오지 않는다');
  assert.ok(!texts(merged).includes(deletedGen.text));
  assert.equal(v.origin.text, '원본');
  assert.equal(v.gens[1].text, 'g1');
  assert.ok(texts(merged).includes('Studio 가사'), 'Studio entry 는 보존(숨김 레거시)');
  // 같은 payload 를 다시 보내도(재시도·중복) 결과가 늘어나지 않는다.
  assert.equal(JSON.stringify(applyStudioHeart(merged, payload)), JSON.stringify(merged));
});

test('stale 합집합이 같은 id 를 되살려도: 연결 수정본은 부모 참조로 오귀속되지 않고, 다음 저장에서 중복은 정리된다', () => {
  let s = song('원본');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1' }));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 1, letter: 'A', text: '1-A' }));
  const stale = JSON.parse(JSON.stringify(s.lyricGenerationHistoryV1));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'deleteGeneration', n: 1 }));
  assert.equal(view(s).gens[1], undefined);
  // 되살아나는 것이 연결 수정본뿐이면 부모가 없으므로 어디에도 붙지 않는다(보존만).
  const onlyEdit = JSON.parse(JSON.stringify(s));
  onlyEdit.lyricGenerationHistoryV1.ko.entries.push(stale.ko.entries.find((x) => x.text === '1-A'));
  assert.equal(view(onlyEdit).edits[1].A, undefined);
  assert.equal(view(onlyEdit).hiddenCount, 1);
  // 새 1번을 만들어도 옛 수정본은 귀속되지 않는다.
  const regen = apply(onlyEdit, lib.buildLyricVersionPatch(onlyEdit, 'korean', { type: 'generate', n: 1, text: '새 g1' }));
  assert.equal(view(regen).edits[1].A, undefined);
  assert.equal(view(regen).gens[1].text, '새 g1');
});

test('구버전 writer: 삭제 뒤 stale 상태의 저장은 지문 충돌로 거부되고, 최신 상태에서의 구버전 저장도 원본 id 를 잃지 않는다', () => {
  let s = song('원본');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1' }));
  const staleFingerprint = base.musicNoteLyricFingerprint(s);
  const deleted = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'deleteGeneration', n: 1 }));
  assert.notEqual(base.musicNoteLyricFingerprint(deleted), staleFingerprint, '삭제 뒤 옛 지문은 conditional transaction 에서 거부된다');
  // 구버전(setLatest) 이 최신 상태에서 저장하면 선택 entry 만 교체하며 원본 id/entry 는 보호된다.
  const legacyWriter = apply(s, base.buildMusicNoteLyricVersionPatch(s, 'korean', entry('old-writer', 99999999999999, 'ko', '구버전 수정')));
  const v = view(legacyWriter);
  assert.equal(v.origin.text, '원본');
  assert.ok(texts(legacyWriter).includes('원본'));
});

test('불확실 레거시(기기 시계 역전 포함)는 어떤 승인 저장·삭제·교체에서도 지워지지 않는다', () => {
  const legacy = { ko: { entries: [entry('a', 900, 'ko', 'L1'), entry('b', 100, 'ko', 'L2'), entry('c', 500, 'ko', 'L3'), entry('d', 50, 'ko', 'L4'), entry('cur', 700, 'ko', '현재')], selectedId: 'cur' } };
  let s = song('현재', legacy);
  for (const op of [{ type: 'generate', n: 1, text: 'g1' }, { type: 'generate', n: 2, text: 'g2' }, { type: 'generate', n: 3, text: 'g3' }, { type: 'generate', n: 2, text: 'g2b', replace: true },
    { type: 'edit', parent: 0, letter: 'A', text: 'a' }, { type: 'deleteGeneration', n: 3 }, { type: 'deleteEdit', parent: 0, letter: 'A' }]) {
    s = apply(s, lib.buildLyricVersionPatch(s, 'korean', op));
  }
  for (const t of ['L1', 'L2', 'L3', 'L4', '현재']) assert.ok(texts(s).includes(t), t + ' 보존');
  assert.equal(view(s).originStatus, 'unconfirmed');
});
