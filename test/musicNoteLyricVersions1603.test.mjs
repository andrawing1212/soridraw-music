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
  assert.equal(lib.lyricVersionLabel(v, v.currentKey), '원본', '미확정 레거시도 화면 문구는 원본(실제 원본 ID 는 확정하지 않는다)');
  assert.equal(v.origin, null);
  assert.equal(lib.lyricVersionLabel(v, 'e0A'), '원본-A');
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
    out.lyricGenerationHistoryV1[lane] = { entries: cur.entries, selectedId: v.selectedId ?? cur.selectedId };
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

// ── 재검토 보완(#1603 8044119124) ────────────────────────────────────────────────────────────────────────────
test('임시 기준 고정: V1 at5·V2 at9·V3 at7, 선택 V3 → 0-A 저장·생성·재저장 뒤에도 기준은 V3 이고 재생성 기준 본문도 V3', () => {
  const legacy = { ko: { entries: [entry('a', 5, 'ko', 'V1'), entry('b', 9, 'ko', 'V2'), entry('c', 7, 'ko', 'V3')], selectedId: 'c' } };
  let s = song('V3', legacy);
  assert.equal(view(s).base.text, 'V3');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 0, letter: 'A', text: 'prov-A' }));
  let v = view(s);
  assert.equal(v.originStatus, 'unconfirmed');
  assert.equal(v.base.text, 'V3', '선택이 0-A 토큰 entry 로 옮겨져도 기준은 V2(최신 at)로 흐르지 않는다');
  assert.equal(v.edits[0].A.text, 'prov-A');
  // 재생성 기준 본문(앱은 view.base.text 를 AI 에 보낸다) = 사용자가 보던 V3
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1' }));
  v = view(s);
  assert.equal(v.base.text, 'V3');
  assert.equal(v.edits[0].A.text, 'prov-A', '0-A 는 계속 같은 기준에 붙어 있다');
  // 생성본만 있고 0-A 가 없는 경우(0-A 삭제)에도 생성본의 pin 이 기준을 붙든다.
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'deleteEdit', parent: 0, letter: 'A' }));
  assert.equal(view(s).base.text, 'V3');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 1, letter: 'B', text: '1-B' }));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 0, letter: 'C', text: 'prov-C' }));
  v = view(s);
  assert.equal(v.base.text, 'V3');
  assert.equal(v.edits[0].C.text, 'prov-C');
  for (const t of ['V1', 'V2', 'V3']) assert.ok(texts(s).includes(t), t + ' 보존');
});

test('임시 기준: 새 레거시 entry 가 나중에 생겨도(최신 at) 이미 붙은 수정·생성은 처음 기준을 유지', () => {
  const legacy = { ko: { entries: [entry('a', 5, 'ko', 'V1'), entry('b', 9, 'ko', 'V2'), entry('c', 7, 'ko', 'V3')], selectedId: 'c' } };
  let s = song('V3', legacy);
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1' }));
  const next = JSON.parse(JSON.stringify(s));
  next.lyricGenerationHistoryV1.ko.entries.push(entry('late', 99999999999999, 'ko', '늦게 생긴 레거시'));
  assert.equal(view(next).base.text, 'V3');
});

test('Studio 하트: Music Note 슬롯 entry(부모+수정본)는 합집합에서 제외되어 삭제 뒤 함께 되살아나지 않는다', () => {
  let s = song('원본');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1' }));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 1, letter: 'B', text: '1-B' }));
  // Studio 행이 canonical 을 합집합으로 받아 이 상태(원본·1·1-B, 선택=1-B)를 로컬에 들고 있다(App.tsx canonical→Studio mergeRecentLyricHistory).
  const studioLocal = JSON.parse(JSON.stringify(s));
  const studioHistory = base.mergeRecentLyricHistory({ ko: { entries: [entry('studio-1', 5, 'ko', 'Studio 가사')], selectedId: 'studio-1' } }, studioLocal.lyricGenerationHistoryV1);
  // 그 뒤 Music Note 에서 1번 삭제(연결 1-B 도 함께 삭제)
  const deleted = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'deleteGeneration', n: 1 }));
  assert.equal(view(deleted).gens[1], undefined);
  const payload = { lyrics: { korean: deleted.lyrics.korean, english: '' }, lyricGenerationHistoryV1: studioHistory };
  const write = base.buildStudioHeartWritePayload(payload, true, fakeArrayUnion);
  const unioned = write.lyricGenerationHistoryV1.ko.entries.__union;
  assert.ok(unioned.every((x) => !/^lv1[geo]/.test(x.id)), '슬롯 entry 는 쓰지 않는다');
  assert.equal('selectedId' in write.lyricGenerationHistoryV1.ko, false, '슬롯 entry 를 가리키는 selectedId 는 쓰지 않는다(서버 값 유지)');
  const merged = applyStudioHeart(deleted, payload);
  const v = view({ ...merged, lyrics: deleted.lyrics });
  assert.equal(v.gens[1], undefined);
  assert.equal(v.edits[1].B, undefined);
  assert.equal(v.hiddenCount, 1, 'Studio 자신의 entry 만 더 보존');
  assert.ok(!texts(merged).includes('g1') && !texts(merged).includes('1-B'));
  assert.equal(v.origin.text, '원본');
  assert.equal(merged.lyricGenerationHistoryV1.ko.selectedId, deleted.lyricGenerationHistoryV1.ko.selectedId);
  // Studio 소유 entry 가 하나도 없고 슬롯뿐이면 그 lane 은 아예 쓰지 않는다.
  const onlySlots = base.buildStudioHeartWritePayload({ lyricGenerationHistoryV1: studioLocal.lyricGenerationHistoryV1 }, true, fakeArrayUnion);
  assert.equal(onlySlots.lyricGenerationHistoryV1, undefined);
});

test('구버전 writer(전체 이력 교체)는 삭제 뒤 stale 지문이면 조건부 쓰기에서 거부되어 되살리지 못한다', () => {
  let s = song('원본');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1' }));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 1, letter: 'A', text: '1-A' }));
  const staleSnapshot = JSON.parse(JSON.stringify(s));
  // 서버 문서 = canonical. 지문 일치 때만 patch 를 적용하는 App.tsx updateFavorite transaction 과 같은 규칙.
  let canonical = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'deleteGeneration', n: 1 }));
  const conditionalWrite = (expectedFingerprint, patch) => {
    if (base.musicNoteLyricFingerprint(canonical) !== expectedFingerprint) throw new Error('music-note-lyric-concurrent-change');
    canonical = apply(canonical, patch);
  };
  const oldWriterPatch = { lyricGenerationHistoryV1: staleSnapshot.lyricGenerationHistoryV1, lyrics: staleSnapshot.lyrics };
  assert.throws(() => conditionalWrite(base.musicNoteLyricFingerprint(staleSnapshot), oldWriterPatch), /concurrent/);
  assert.equal(view(canonical).gens[1], undefined);
  assert.ok(!texts(canonical).includes('1-A'));
});

test('정리: 사용자가 고른 보이지 않는 기록만 삭제되고 원본·임시 기준·현재 선택·표시 중 버전은 거부된다(대상은 항목으로 식별)', () => {
  const legacy = { ko: { entries: [entry('a', 5, 'ko', 'V1'), entry('b', 9, 'ko', 'V2'), entry('c', 7, 'ko', 'V3')], selectedId: 'c' } };
  let s = song('V3', legacy);
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1' }));
  const v = view(s);
  same(v.hidden.map((h) => h.entry.text).sort(), ['V1', 'V2']);
  assert.ok(v.hidden.every((h) => h.kind === 'legacy'));
  assert.ok(v.hidden.every((h) => lib.lyricHiddenEntryLabel(v, h) === '이전 기록'));
  const ids = Object.fromEntries(v.hidden.map((h) => [h.entry.text, h.entry.id]));
  for (const protectedId of [v.base.id, v.gens[1].id]) assert.throws(() => lib.buildLyricVersionPatch(s, 'korean', { type: 'cleanup', ids: [protectedId] }), /cleanup-not-allowed/);
  assert.throws(() => lib.buildLyricVersionPatch(s, 'korean', { type: 'cleanup', ids: [] }), /cleanup-empty/);
  const after = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'cleanup', ids: [ids.V1] }));
  assert.ok(!texts(after).includes('V1'));
  for (const t of ['V2', 'V3', 'g1']) assert.ok(texts(after).includes(t), t + ' 유지');
  assert.equal(after.lyrics.korean, s.lyrics.korean, '현재 가사는 바뀌지 않는다');
  assert.equal(view(after).base.text, 'V3');
  // 확정 원본(레거시 APP495 id)도 거부
  const confirmed = song('수정', { ko: { entries: [entry('o1', 1, 'ko', '원'), entry('m1', 3, 'ko', '수정'), entry('m0', 2, 'ko', '중간')], selectedId: 'm1' } }, { ko: { ko: 'o1' } });
  assert.throws(() => lib.buildLyricVersionPatch(confirmed, 'korean', { type: 'cleanup', ids: ['o1'] }), /cleanup-not-allowed/);
});

test('정리: 확실한 중복과 귀속 불명(orphan) 수정본은 종류별로 분류되고, 중복은 정리 저장에 자동 포함된다', () => {
  let s = song('원본');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1' }));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'edit', parent: 1, letter: 'A', text: '1-A' }));
  const staleEdit = JSON.parse(JSON.stringify(view(s).edits[1].A));
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'deleteGeneration', n: 1 }));
  const dirty = JSON.parse(JSON.stringify(s));
  dirty.lyricGenerationHistoryV1.ko.entries.push(staleEdit); // 부모 없이 되살아난 수정본
  const v = view(dirty);
  same(v.hidden.map((h) => h.kind), ['orphan']);
  assert.equal(lib.lyricHiddenEntryLabel(v, v.hidden[0]), '1-A · 연결이 끊긴 수정본');
  const cleaned = apply(dirty, lib.buildLyricVersionPatch(dirty, 'korean', { type: 'cleanup', ids: [staleEdit.id] }));
  assert.equal(view(cleaned).hidden.length, 0);
  assert.ok(texts(cleaned).includes('원본'));
});

test('48KB 가득 찬 레거시: 생성은 용량 거부되고, 사용자가 고른 기록을 정리하면 같은 저장 경로로 다시 생성할 수 있다', () => {
  const big = 'ㄱ'.repeat(1500);
  const entries = Array.from({ length: 11 }, (_, i) => entry('leg' + i, 10 + i, 'ko', big + i));
  const legacy = { ko: { entries, selectedId: 'leg10' } };
  let s = song(big + 10, legacy);
  assert.equal(view(s).originStatus, 'unconfirmed');
  assert.equal(lib.lyricVersionWouldExceedCapacity(s, big, 0), true);
  assert.throws(() => lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: big + 'g' }), /capacity/);
  const hidden = view(s).hidden;
  assert.equal(hidden.length, 10);
  const picked = hidden.slice(0, 6).map((h) => h.entry.id);
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'cleanup', ids: picked }));
  assert.equal(base.readRecentLyricHistory(s.lyricGenerationHistoryV1).ko.entries.length, 5);
  assert.equal(lib.lyricVersionWouldExceedCapacity(s, big, 0), false);
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: big + 'g' }));
  assert.equal(view(s).gens[1].text, big + 'g');
  assert.equal(view(s).base.text, big + 10, '기준은 보던 가사 그대로');
});

test('Studio 하트: 선택이 Music Note 슬롯이면 selectedId 와 짝인 lyrics 도 쓰지 않아 문서 선택·본문이 어긋나지 않는다(정상 Studio 선택·첫 저장은 그대로)', () => {
  let s = song('원본');
  s = apply(s, lib.buildLyricVersionPatch(s, 'korean', { type: 'generate', n: 1, text: 'g1' }));
  const own = entry('studio-1', 5, 'ko', 'Studio 가사');
  const staleHistory = (selectedId) => base.mergeRecentLyricHistory({ ko: { entries: [own], selectedId: 'studio-1' } }, s.lyricGenerationHistoryV1, true);
  const lane = base.readRecentLyricHistory(staleHistory()).ko;
  assert.equal(lane.selectedId, s.lyricGenerationHistoryV1.ko.selectedId, '전제: Studio 사본이 슬롯 entry 를 선택 중');
  const payload = { title: 'T', lyrics: { korean: '오래된 Studio 본문', english: '' }, appliedKeywords: { lyricsByLanguage: { ko: '오래된 Studio 본문' }, other: 1 }, lyricGenerationHistoryV1: staleHistory() };
  const before = JSON.stringify(payload);
  const write = base.buildStudioHeartWritePayload(payload, true, fakeArrayUnion);
  assert.equal(JSON.stringify(payload), before, '입력 payload 는 바뀌지 않는다(로컬 상태 유지)');
  assert.equal('korean' in (write.lyrics || {}), false, '슬롯을 선택 중인 칸의 lyrics 는 쓰지 않는다');
  assert.equal('lyricsByLanguage' in write.appliedKeywords, false);
  assert.equal(write.appliedKeywords.other, 1, '다른 필드는 유지');
  assert.equal(write.title, 'T');
  assert.equal('selectedId' in write.lyricGenerationHistoryV1.ko, false);
  assert.deepEqual(write.lyricGenerationHistoryV1.ko.entries.__union.map((x) => x.id), ['studio-1']);
  // 문서(서버)에는 Music Note 의 lyrics/selectedId 가 그대로 남아 서로 일치한다.
  const merged = applyStudioHeart(s, payload);
  const docLyrics = { ...s.lyrics, ...(write.lyrics || {}) };
  assert.equal(docLyrics.korean, 'g1');
  assert.equal(merged.lyricGenerationHistoryV1.ko.selectedId, s.lyricGenerationHistoryV1.ko.selectedId);
  assert.equal(view({ ...merged, lyrics: docLyrics }).currentKey, 'g1');
  // 슬롯 entry 뿐인 Studio 사본(소유 entry 0)도 lyrics 를 덮지 않는다.
  const onlySlots = base.buildStudioHeartWritePayload({ lyrics: { korean: '오래된' }, lyricGenerationHistoryV1: s.lyricGenerationHistoryV1 }, true, fakeArrayUnion);
  assert.equal('lyrics' in onlySlots, false);
  assert.equal('lyricGenerationHistoryV1' in onlySlots, false);
  // 정상: Studio 가 선택한 Studio entry 는 lyrics·selectedId·history 모두 기존대로 기록
  const normal = { title: 'T', lyrics: { korean: 'Studio 가사', english: '' }, lyricGenerationHistoryV1: { ko: { entries: [own], selectedId: 'studio-1' } } };
  const normalWrite = base.buildStudioHeartWritePayload(normal, true, fakeArrayUnion);
  assert.equal(normalWrite.lyrics.korean, 'Studio 가사');
  assert.equal(normalWrite.lyricGenerationHistoryV1.ko.selectedId, 'studio-1');
  // 첫 저장(문서가 없을 때 merge 로 생성): Studio entry 만으로 lane 이 정상 생성된다.
  const first = applyStudioHeart({ lyricGenerationHistoryV1: {} }, normal);
  assert.equal(first.lyricGenerationHistoryV1.ko.selectedId, 'studio-1');
  assert.equal(first.lyricGenerationHistoryV1.ko.entries.length, 1);
  // 새 문서(addDoc, 기존 ref 아님)는 payload 그대로
  assert.equal(base.buildStudioHeartWritePayload(payload, false, fakeArrayUnion), payload);
});

test('Studio 하트 혼합 lane: 슬롯을 선택한 lane 의 본문·언어만 생략하고 Studio 소유 선택 lane 의 수정은 lyrics·lyricsByLanguage 에 정상 반영', () => {
  const slotOrigin = entry('lv1o.aaaaaaaa', 1, 'en', '원본 English');
  const slotGen = entry('lv1g1.bbbbbbbb', 2, 'en', 'Music Note English');
  const keywords = (ko, en) => ({ lyricLanguages: ['ko', 'en'], lyricsByLanguage: { ko, en }, other: 1 });
  const mixed = (koSelected, foreignSelected, koEntries, foreignEntries) => ({
    ko: { entries: koEntries, selectedId: koSelected },
    foreign: { entries: foreignEntries, selectedId: foreignSelected },
  });
  const own = entry('s1', 5, 'ko', 'Studio 한글 수정');
  // 한글=Studio 소유 선택, 외국어=Music Note 슬롯 선택(Studio 사본의 외국어 본문은 오래됨)
  const payload = {
    title: 'T', lyrics: { korean: 'Studio 한글 수정', english: '오래된 English' }, appliedKeywords: keywords('Studio 한글 수정', '오래된 English'),
    lyricGenerationHistoryV1: mixed('s1', slotGen.id, [own], [slotOrigin, slotGen]),
  };
  const before = JSON.stringify(payload);
  const write = base.buildStudioHeartWritePayload(payload, true, fakeArrayUnion);
  assert.equal(JSON.stringify(payload), before, '입력 payload 불변');
  assert.equal(write.lyrics.korean, 'Studio 한글 수정', 'Studio 한글 수정이 lyrics 에 반영된다');
  assert.equal('english' in write.lyrics, false, '슬롯을 선택 중인 외국어 칸만 생략');
  assert.equal(write.appliedKeywords.lyricsByLanguage.ko, 'Studio 한글 수정');
  assert.equal('en' in write.appliedKeywords.lyricsByLanguage, false);
  assert.equal(write.appliedKeywords.other, 1);
  assert.equal(write.lyricGenerationHistoryV1.ko.selectedId, 's1', 'Studio 소유 선택 lane 은 selectedId 도 기록');
  assert.equal(write.lyricGenerationHistoryV1.foreign, undefined, '슬롯 entry 뿐인 lane 은 아예 쓰지 않는다(selectedId 포함)');
  // 서버 문서에 반영한 결과: 문서 lyrics 의 한글은 Studio 수정, 외국어는 Music Note 값 유지, 슬롯 entry 는 되살아나지 않는다.
  const doc = {
    lyrics: { korean: '이전 한글', english: 'Music Note English' }, appliedKeywords: keywords('이전 한글', 'Music Note English'),
    lyricGenerationHistoryV1: mixed('lv1g1.bbbbbbbb', slotGen.id, [entry('k0', 1, 'ko', '이전 한글')], [slotOrigin, slotGen]),
  };
  doc.lyricGenerationHistoryV1.ko.selectedId = 'k0';
  const merged = applyStudioHeart(doc, payload);
  const mergedLyrics = { ...doc.lyrics, ...write.lyrics };
  assert.equal(mergedLyrics.korean, 'Studio 한글 수정');
  assert.equal(mergedLyrics.english, 'Music Note English');
  assert.equal(merged.lyricGenerationHistoryV1.ko.selectedId, 's1');
  assert.equal(merged.lyricGenerationHistoryV1.foreign.selectedId, slotGen.id, '서버 foreign lane 선택 유지');

  // 반대 혼합: 한글=슬롯 선택, 외국어=Studio 소유 선택 → 외국어 본문만 반영
  const ownEn = entry('s2', 6, 'en', 'Studio English 수정');
  const koGen = entry('lv1g2.cccccccc', 3, 'ko', 'Music Note 한글');
  const reverse = {
    lyrics: { korean: '오래된 한글', english: 'Studio English 수정' }, appliedKeywords: keywords('오래된 한글', 'Studio English 수정'),
    lyricGenerationHistoryV1: mixed(koGen.id, 's2', [entry('lv1o.dddddddd', 1, 'ko', '원본 한글'), koGen], [ownEn]),
  };
  const reverseWrite = base.buildStudioHeartWritePayload(reverse, true, fakeArrayUnion);
  assert.equal('korean' in reverseWrite.lyrics, false);
  assert.equal(reverseWrite.lyrics.english, 'Studio English 수정');
  assert.equal('ko' in reverseWrite.appliedKeywords.lyricsByLanguage, false);
  assert.equal(reverseWrite.appliedKeywords.lyricsByLanguage.en, 'Studio English 수정');
  assert.equal(reverseWrite.lyricGenerationHistoryV1.foreign.selectedId, 's2');
  assert.equal(reverseWrite.lyricGenerationHistoryV1.ko, undefined, '슬롯 entry 뿐인 lane 은 쓰지 않는다');

  // 두 lane 모두 Studio 소유 선택(정상)·첫 저장은 모두 기록
  const normal = {
    lyrics: { korean: 'Studio 한글 수정', english: 'Studio English 수정' }, appliedKeywords: keywords('Studio 한글 수정', 'Studio English 수정'),
    lyricGenerationHistoryV1: mixed('s1', 's2', [own], [ownEn]),
  };
  const normalWrite = base.buildStudioHeartWritePayload(normal, true, fakeArrayUnion);
  assert.equal(normalWrite.lyrics.korean, 'Studio 한글 수정');
  assert.equal(normalWrite.lyrics.english, 'Studio English 수정');
  assert.equal(normalWrite.appliedKeywords.lyricsByLanguage.en, 'Studio English 수정');
  const first = applyStudioHeart({ lyricGenerationHistoryV1: {} }, normal);
  assert.equal(first.lyricGenerationHistoryV1.ko.selectedId, 's1');
  assert.equal(first.lyricGenerationHistoryV1.foreign.selectedId, 's2');
});

// ── APP496 후속: Studio 최근곡 행(lyricOriginIdsV1 를 영속하지 않음) · 혼합 언어 · 하트 첫 저장 · 비동기 확인 ───────────────────────────
// Studio 행은 patch 의 lyricOriginIdsV1 를 저장하지 않으므로 매번 그 필드를 떼고 이어서 연산해도 같은 결과여야 한다.
const studioApply = (s, op, slot = 'korean') => {
  const patch = lib.buildLyricVersionPatch(s, slot, op, { inlineOrigin: true });
  return lib.applyLyricVersionPatchToSong(s, patch, Date.now() + 1);
};
const studioView = (s, slot = 'korean', key) => lib.resolveSongLyricVersionView(s, slot, key);

test('Studio(원본 id 미영속): 기록 없는 곡은 lv1o entry 만으로 원본이 복원되고 생성·수정·삭제가 이어진다', () => {
  let s = song('스튜디오 원본');
  s = studioApply(s, { type: 'generate', n: 1, text: '생성1' });
  assert.equal(s.lyricOriginIdsV1, undefined, '행에는 원본 id 필드를 쓰지 않는다');
  let v = studioView(s);
  assert.equal(v.versions.originStatus, 'confirmed');
  assert.equal(v.versions.origin.text, '스튜디오 원본');
  assert.equal(v.versions.currentKey, 'g1');
  s = studioApply(s, { type: 'edit', parent: 0, letter: 'A', text: '원본-A' });
  s = studioApply(s, { type: 'edit', parent: 1, letter: 'B', text: '1-B' });
  v = studioView(s);
  assert.equal(v.versions.edits[0].A.text, '원본-A');
  assert.equal(v.versions.edits[1].B.text, '1-B');
  assert.equal(lib.lyricVersionLabel(v.versions, v.versions.currentKey), '1-B');
  s = studioApply(s, { type: 'deleteGeneration', n: 1 });
  v = studioView(s);
  assert.equal(v.versions.gens[1], undefined);
  assert.equal(v.versions.edits[0].A.text, '원본-A', '원본 수정본은 부모가 그대로라 보존');
  assert.equal(v.versions.origin.text, '스튜디오 원본', '원본은 삭제되지 않는다');
});

test('Studio: 단일 기존 entry 곡은 inlineOrigin 으로 lv1o 사본을 남겨 id 없이도 원본이 확정 유지된다(기존 entry 보존)', () => {
  const legacy = { ko: { entries: [entry('only', 100, 'ko', '기존 한 개')], selectedId: 'only' } };
  let s = song('기존 한 개', legacy);
  s = studioApply(s, { type: 'generate', n: 1, text: 'g1' });
  s = studioApply(s, { type: 'edit', parent: 0, letter: 'A', text: 'o-A' });
  const v = studioView(s);
  assert.equal(v.versions.originStatus, 'confirmed');
  assert.equal(v.versions.origin.text, '기존 한 개');
  assert.equal(v.versions.edits[0].A.text, 'o-A', '원본 id 없이도 원본 수정본이 끊기지 않는다');
  assert.ok(texts(s).includes('기존 한 개') && base.readRecentLyricHistory(s.lyricGenerationHistoryV1).ko.entries.some((x) => x.id === 'only'), '기존 entry 보존');
});

test('Studio: 불확실 레거시(2개 이상)는 id 없이도 임시 기준 pin 으로 수정·생성이 끊기지 않는다', () => {
  const legacy = { ko: { entries: [entry('a', 5, 'ko', 'V1'), entry('b', 9, 'ko', 'V2')], selectedId: 'b' } };
  let s = song('V2', legacy);
  s = studioApply(s, { type: 'edit', parent: 0, letter: 'A', text: '기준-A' });
  s = studioApply(s, { type: 'generate', n: 1, text: 'g1' });
  const v = studioView(s);
  assert.equal(v.versions.originStatus, 'unconfirmed');
  assert.equal(v.versions.edits[0].A.text, '기준-A');
  assert.equal(v.versions.gens[1].text, 'g1');
  assert.equal(lib.lyricVersionLabel(v.versions, 'o'), '원본', '표시 문구만 원본(실제 확정 아님)');
  assert.equal(v.versions.origin, null, '원본 id 는 확정하지 않는다');
  for (const id of ['a', 'b']) assert.ok(base.readRecentLyricHistory(s.lyricGenerationHistoryV1).ko.entries.some((x) => x.id === id), id + ' 보존');
});

test('Studio 혼합 언어(ko + ja): 카드(lane)별 버전이 독립이고 lyrics·selectedId 가 언어별로 일치한다', () => {
  let s = { id: 'n1', title: 'T', koreanTitle: 'T', englishTitle: 'J', lyrics: { korean: '한글 원본', english: '日本語原文' }, appliedKeywords: { lyricLanguages: ['ko', 'ja'], secondaryLanguage: 'ja', lyricsByLanguage: { ko: '한글 원본', ja: '日本語原文' } } };
  assert.equal(lib.lyricSlotForLanguage(s, 'ko'), 'korean');
  assert.equal(lib.lyricSlotForLanguage(s, 'ja'), 'english');
  assert.equal(lib.lyricSlotForLanguage(s, 'en'), null);
  s = studioApply(s, { type: 'generate', n: 1, text: '일본어 생성' }, 'english');
  s = studioApply(s, { type: 'generate', n: 1, text: '한글 생성' }, 'korean');
  s = studioApply(s, { type: 'generate', n: 2, text: '일본어 생성2' }, 'english');
  const ko = studioView(s, 'korean'), ja = studioView(s, 'english');
  assert.equal(ko.versions.gens[1].text, '한글 생성');
  assert.equal(ko.versions.gens[2], undefined, 'ja 카드 연산이 ko 카드에 새지 않는다');
  assert.equal(ja.versions.gens[1].text, '일본어 생성');
  assert.equal(ja.versions.gens[2].text, '일본어 생성2');
  assert.equal(s.lyrics.korean, '한글 생성');
  assert.equal(s.lyrics.english, '일본어 생성2');
  assert.equal(s.appliedKeywords.lyricsByLanguage.ko, '한글 생성');
  assert.equal(s.appliedKeywords.lyricsByLanguage.ja, '일본어 생성2');
  const archive = base.readRecentLyricHistory(s.lyricGenerationHistoryV1);
  const selected = (lane) => archive[lane].entries.find((x) => x.id === archive[lane].selectedId).text;
  assert.equal(selected('ko'), s.lyrics.korean, 'ko lane selectedId 와 lyrics 일치');
  assert.equal(selected('foreign'), s.lyrics.english, 'ja lane selectedId 와 lyrics 일치');
  assert.equal(ko.versions.origin.text, '한글 원본');
  assert.equal(ja.versions.origin.text, '日本語原文');
});

test('Studio 하트: 확인된 첫 저장(새 문서)은 평범한 payload 라 Studio 가 만든 추가생성 본문·selectedId 가 함께 저장되고, 기존/연결 문서는 기존 보호를 유지한다', () => {
  let s = song('원본');
  s = studioApply(s, { type: 'generate', n: 1, text: 'Studio 생성' });
  const payload = { lyrics: s.lyrics, lyricGenerationHistoryV1: s.lyricGenerationHistoryV1, appliedKeywords: { lyricsByLanguage: s.appliedKeywords.lyricsByLanguage } };
  const union = (...items) => ({ __union: items });
  const fresh = base.buildStudioHeartWritePayload(payload, true, union, { knownNewDocument: true });
  assert.equal(fresh, payload, '새 문서: payload 그대로');
  assert.equal(fresh.lyrics.korean, 'Studio 생성');
  assert.ok(Array.isArray(fresh.lyricGenerationHistoryV1.ko.entries));
  const existing = base.buildStudioHeartWritePayload(payload, true, union);
  assert.equal(existing.lyrics.korean, undefined, '기존/연결 문서: 슬롯을 고른 lane 의 lyrics 생략(기존 보호)');
  assert.equal(existing.lyricGenerationHistoryV1, undefined, '슬롯 entry 만 있는 lane 은 건드리지 않는다');
  assert.equal(base.buildStudioHeartWritePayload(payload, true, union, { knownNewDocument: false }).lyrics.korean, undefined);
  // 새 문서로 저장된 곡은 원본 id 필드 없이도 Music Note 에서 같은 버전으로 읽힌다.
  const saved = { ...s, lyricOriginIdsV1: undefined };
  const v = view(saved);
  assert.equal(v.originStatus, 'confirmed');
  assert.equal(v.gens[1].text, 'Studio 생성');
});

test('비동기 추가생성: 확인 즉시 모달이 닫히고 생성은 기다리지 않으며 busy 가드는 생성 함수가 잡는다(Music Note·Studio)', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const slice = (src, from, to) => { const a = src.indexOf(from); assert.ok(a >= 0, from); const b = src.indexOf(to, a + from.length); assert.ok(b > a, to); return src.slice(a, b); };
  const confirm = slice(page, 'const confirmNoteLyricRegenerate=async()=>{', 'const noteCueCustomNames');
  const calls = []; let dialog = 'open'; const state = { submit: false };
  let release;
  const gen = () => { calls.push('generate'); return new Promise((r) => { release = r; }); };
  const ctx = {
    noteLyricRegenDialog: { uid: 'u', id: 's1', slot: 'korean', lang: 'ko', fingerprint: 'f', free: 1, choice: null }, noteLyricRegenSubmitRef: state2(state),
    noteLyricSelectedRef: { current: { id: 's1' } }, readNoteLyricView: () => ({ current: { lang: 'ko', text: 'x' } }), auth: { currentUser: { uid: 'u' } }, user: { uid: 'u' },
    getFavoriteDocumentId: (x) => x.id, musicNoteLyricFingerprint: () => 'f', setNoteLyricRegenDialog: (v) => { dialog = v; calls.push('close'); }, showFavoriteToast: () => calls.push('toast'),
    generateNoteLyric: gen,
  };
  function state2(o) { return { get current() { return o.submit; }, set current(v) { o.submit = v; } }; }
  const fn = runInNewContext(transpile('const wrapper=function(){' + confirm + ' return confirmNoteLyricRegenerate;};') + ';wrapper()', ctx);
  const done = fn();
  assert.equal(dialog, null, '확인 즉시 모달 닫힘');
  assert.deepEqual(calls.slice(0, 2), ['close', 'generate'], '닫은 뒤 생성 시작(순서)');
  return done.then(() => {
    assert.equal(state.submit, false, '확인 연타 가드는 시작 직후 풀린다');
    const gsrc = slice(page, 'const generateNoteLyric=async', 'const noteLyricParentOfKey');
    const prefix = gsrc.slice(0, gsrc.indexOf('try{'));
    assert.ok(prefix.includes('noteLyricBusyRef.current=true') && !/await /.test(prefix), 'busy 가드는 첫 await 이전 동기 구간에서 잡힌다');
    assert.ok(gsrc.includes('finally{noteLyricBusyRef.current=false;setNoteLyricBusy(null);}'), '가드 해제는 생성 종료 때만');
    assert.ok(gsrc.includes('setNoteLyricNotify({uid,id,slot,key:'), '성공 시 완료 알림 신호');
    const app = source('src/App.tsx');
    const studio = slice(app, 'const confirmStudioLyricRegenerate = () => {', 'const requestStudioLyricSave');
    assert.ok(studio.indexOf('setStudioLyricRegenDialog(null);\n    void runStudioLyricGeneration') > 0, 'Studio 도 확인 즉시 닫고 await 없이 시작');
    const run = slice(app, 'const runStudioLyricGeneration = async', 'const requestStudioLyricSave');
    assert.ok(run.indexOf('lyricGenerationInFlight.current = true') < run.indexOf('await '), 'Studio busy 가드도 첫 await 이전 동기 구간');
    assert.ok(run.includes('finally {\n      lyricGenerationInFlight.current = false;'), 'Studio 가드 해제는 종료 때만');
    assert.ok(run.includes('studioLyricNotifyTokenRef.current'), 'Studio 완료 알림 신호');
  });
});

test('Studio 저장 경로: 신규 리스너·폴링·전체 조회 없이 기존 최근곡 행 저장 경로만 쓴다', () => {
  const app = source('src/App.tsx');
  const a = app.indexOf('═════ #1603 Studio 가사 플로팅 버전'), b = app.indexOf('const buildSongRegenerationPayload');
  const block = app.slice(a, b);
  assert.ok(a > 0 && b > a);
  assert.equal(/onSnapshot|setInterval|getDocs|getDoc\(|setDoc\(|addDoc\(|updateDoc\(|fetch\(/.test(block), false);
  assert.ok(block.includes('persistLyricHistoryLocallyOrExactly') && block.includes("'add-lyrics-language'"));
});

// ---- 리뷰 보완: 하트 첫 저장 '새 문서' 판정(동작 테스트, 문자열 검사 아님) ----
test('Studio 하트 첫 저장: 로컬이 뒤처졌거나 불확실하면 새 문서로 보지 않아 타기기 슬롯을 평범한 payload 로 덮지 않는다', () => {
  const ok = { hasDocRef: true, linkedAuthorityId: '', deterministicDoc: true, explicitlyUnsavedAt: null, detachedAt: null, fullCatalogReady: true, initialLiveReady: true, localVersion: 5, remoteVersion: 5, existsInLocalCatalog: false };
  assert.equal(base.isKnownNewStudioHeartDocument(ok), true);
  assert.equal(base.isKnownNewStudioHeartDocument({ ...ok, remoteVersion: 4 }), true);
  const uncertain = {
    '원격 버전이 앞섬(로컬 카탈로그 뒤처짐)': { remoteVersion: 6 },
    '로컬 버전 없음': { localVersion: 0, remoteVersion: 0 },
    '버전이 숫자가 아님': { remoteVersion: NaN },
    '초기 라이브 동기화 전': { initialLiveReady: false },
    '전체 카탈로그 미준비': { fullCatalogReady: false },
    '이미 카탈로그에 있음': { existsInLocalCatalog: true },
    '연결된 문서': { linkedAuthorityId: 'fav-1' },
    '결정적 id 아님': { deterministicDoc: false },
    '이전 해제 이력': { explicitlyUnsavedAt: 123 },
    '연결 분리 이력': { detachedAt: 123 },
    '문서 참조 없음': { hasDocRef: false },
  };
  for (const [name, patch] of Object.entries(uncertain)) assert.equal(base.isKnownNewStudioHeartDocument({ ...ok, ...patch }), false, name);

  // 판정이 false 면 payload 는 보호 경로: Music Note 슬롯 entry 는 합집합에서 제외되고 슬롯 선택 lane 의 lyrics 는 덮지 않는다.
  const origin = entry('legacy-aaaa11', 1, 'ko', 'origin');
  const slot = entry('lv1g1.bbbbbb22', 2, 'ko', 'gen1');
  const payload = { lyrics: { korean: 'gen1', english: '' }, lyricGenerationHistoryV1: { ko: { entries: [origin, slot], selectedId: slot.id }, en: { entries: [], selectedId: null } } };
  const union = (...items) => ({ __union: items });
  const decide = (patch) => base.buildStudioHeartWritePayload(payload, true, union, { knownNewDocument: base.isKnownNewStudioHeartDocument({ ...ok, ...patch }) });
  assert.equal(decide({}).lyrics.korean, 'gen1');
  assert.equal(JSON.stringify(decide({}).lyricGenerationHistoryV1), JSON.stringify(payload.lyricGenerationHistoryV1));
  const lagging = decide({ remoteVersion: 9 });
  assert.equal(lagging.lyrics.korean, undefined);
  assert.ok(lagging.lyricGenerationHistoryV1?.ko?.entries?.__union, 'arrayUnion 유지');
  assert.equal(lagging.lyricGenerationHistoryV1.ko.selectedId, undefined, '슬롯 선택 lane 은 selectedId 도 덮지 않음');
  assert.equal(JSON.stringify(lagging.lyricGenerationHistoryV1).includes('lv1g1'), false, '슬롯 entry 는 합치지 않음');
});
