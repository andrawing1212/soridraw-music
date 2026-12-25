import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

// #1603: Music Note 가사 언어별 "최초 원본 1 + 최신 수정본 1" 규칙(버전 누적 금지·원본 불변·구버전 데이터 보존).
const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const transpile = (code) => ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const lib = {};
runInNewContext(transpile(source('src/lib/recentUnconfirmedRecovery436.ts')), { exports: lib, TextEncoder, console });
const entry = (id, at, lang, text, title = 'T') => ({ id, at, lang, text, title });
const songWith = (korean, history) => ({ id: 'n1', title: 'T', lyrics: { korean, english: '' }, appliedKeywords: {}, ...(history ? { lyricGenerationHistoryV1: history } : {}) });
const apply = (song, patch) => ({ ...song, ...patch, lyrics: { ...song.lyrics, ...(patch.lyrics || {}) } });

test('첫 수정은 현재 가사를 원본으로 보존하고 수정본 1개만 추가, 이후 수정은 수정본만 교체한다', () => {
  let song = songWith('원본 가사');
  song = apply(song, lib.buildMusicNoteLyricVersionPatch(song, 'korean', entry('e1', 10, 'ko', '수정 1')));
  let lane = lib.readRecentLyricHistory(song.lyricGenerationHistoryV1).ko;
  assert.equal(JSON.stringify(lane.entries.map((x) => x.text)), JSON.stringify(['원본 가사', '수정 1']));
  for (let i = 2; i <= 6; i += 1) {
    song = apply(song, lib.buildMusicNoteLyricVersionPatch(song, 'korean', entry('e' + i, 10 + i, 'ko', '수정 ' + i)));
  }
  lane = lib.readRecentLyricHistory(song.lyricGenerationHistoryV1).ko;
  assert.equal(JSON.stringify(lane.entries.map((x) => x.text)), JSON.stringify(['원본 가사', '수정 6']), '수정 횟수와 무관하게 원본 + 최신 수정본 2개');
  assert.equal(song.lyrics.korean, '수정 6');
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko', undefined, song.lyricOriginIdsV1.ko.ko).text, '원본 가사');
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko'), null, 'id 없이 at/순서만으로는 확정하지 않는다');
});

test('원본 토글 대상은 원본이 현재 가사와 다를 때만 있고, 같으면 없다', () => {
  const lane = { entries: [entry('a', 1, 'ko', '원본'), entry('b', 2, 'ko', '수정')], selectedId: 'b' };
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lane, { lang: 'ko', text: '수정' }, 'a').id, 'a');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lane, { lang: 'ko', text: '수정' }), null, 'id 없는 구버전 2-entry 는 순서만으로 원본을 보여주지 않는다');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lane, { lang: 'ko', text: '원본' }, 'a'), null);
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(undefined, { lang: 'ko', text: '아무' }), null);
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lane, { lang: 'ko', text: '' }), null);
});

test('기존 다중 버전 데이터는 삭제·일괄 변환하지 않는다: 순서만으로 원본을 확정하지 않고 모든 entry 를 보존한다', () => {
  const history = { ko: { entries: [entry('a', 1, 'ko', 'v1'), entry('b', 2, 'ko', 'v2'), entry('c', 3, 'ko', 'v3')], selectedId: 'c' } };
  let song = songWith('v3', history);
  song = apply(song, lib.buildMusicNoteLyricVersionPatch(song, 'korean', entry('d', 4, 'ko', 'v4')));
  const lane = lib.readRecentLyricHistory(song.lyricGenerationHistoryV1).ko;
  assert.equal(JSON.stringify(lane.entries.map((x) => x.id)), JSON.stringify(['a', 'b', 'c', 'd']), '삭제·교체 없음(누적)');
  assert.equal(lane.selectedId, 'd');
  assert.equal(song.lyricOriginIdsV1.ko.ko, '', '미확정 표식');
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko', undefined, ''), null);
});

// FavoritesPage.readNoteLyricView + regenerateLyricsOnly 입력 선택(view.original ?? view.current)을 그대로 모사한다.
const regenInput = (song) => {
  const current = { lang: 'ko', text: song.lyrics.korean };
  const lane = lib.readRecentLyricHistory(song.lyricGenerationHistoryV1).ko;
  const original = lib.musicNoteLyricOriginalToggleEntry(lane, current, lib.readLyricOriginIds(song.lyricOriginIdsV1).ko?.ko);
  return { toggle: original?.text ?? null, currentLyrics: (original ?? current).text, lane };
};

test('시계 정상/역전 모두: 저장→원본 전환→재생성 입력이 최초 원본이고 수정마다 최신 수정본 1개만 교체된다', () => {
  const clocks = {
    정상: [1000, 1500, 2000, 2500],
    '역전(원본보다 이른 시각)': [1000, 500, 300, 100],
    '역전 후 복구': [1000, 500, 5000, 200],
  };
  for (const [name, [t0, ...times]] of Object.entries(clocks)) {
    // 원본 entry 가 이미 이력에 있는 곡(Studio 생성 직후) + 이력이 없는 곡(첫 수정 시 before 로 보존) 둘 다 검증한다.
    for (const seeded of [true, false]) {
      let song = songWith('원본 가사', seeded ? { ko: { entries: [entry('orig', t0, 'ko', '원본 가사')], selectedId: 'orig' } } : undefined);
      times.forEach((at, i) => {
        song = apply(song, lib.buildMusicNoteLyricVersionPatch(song, 'korean', entry('e' + i, at, 'ko', '수정 ' + i)));
        const input = regenInput(song);
        const label = `${name}/${seeded ? '이력 있음' : '이력 없음'}/수정 ${i}`;
        assert.equal(song.lyrics.korean, '수정 ' + i, label);
        assert.equal(input.toggle, '원본 가사', `${label}: 원본 토글 표시`);
        assert.equal(input.currentLyrics, '원본 가사', `${label}: 재생성 입력 = 최초 원본`);
        assert.equal(JSON.stringify(input.lane.entries.map((x) => x.text).sort()), JSON.stringify(['원본 가사', '수정 ' + i].sort()), `${label}: 원본 1 + 최신 수정본 1`);
        assert.equal(input.lane.selectedId, 'e' + i, label);
      });
    }
  }
});

test('시계 모호한 기존 데이터(selected 가 at 최댓값 아님): 원본을 추측 확정하지 않고, 어떤 entry 도 삭제하지 않는다', () => {
  // 역전 시계 [late(500) sel, orig(1000)] 와 정상 시계 stale 병합 [a(1) sel, b(2)] 는 구조가 같아 구별할 근거가 없다.
  const lane = { entries: [entry('late', 500, 'ko', '수정본'), entry('orig', 1000, 'ko', '원본')], selectedId: 'late' };
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko'), null, '원본 미확정(어떤 entry 도 원본으로 보이지 않음)');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lane, { lang: 'ko', text: '수정본' }), null, '토글 없음(잘못된 원본 표시 금지)');
  const out = lib.setLatestMusicNoteLyricVersion({ ko: lane }, 'ko', entry('late', 500, 'ko', '수정본'), entry('next', 100, 'ko', '다음 수정'));
  assert.equal(JSON.stringify(out.ko.entries.map((x) => x.id).sort()), JSON.stringify(['late', 'next', 'orig']), '원본 후보 모두 보존');
  assert.ok(out.ko.entries.find((x) => x.id === 'next').at > 1000, '새 entry 는 레인 최댓값보다 뒤로 기록');
});

test('C1: 정상 시계에서 selected 가 가장 오래된 entry 인 stale 병합도 원본은 a 이고 후퇴하지 않는다', () => {
  const lane = { entries: [entry('a', 1, 'ko', 'A'), entry('b', 2, 'ko', 'B')], selectedId: 'a' };
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko', { lang: 'ko', text: 'A' }), null, 'id 없이는 미확정');
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko', { lang: 'ko', text: 'A' }, 'a').id, 'a');
  // 실제 병합 경로: canonical 은 단일 entry a(selected), 오래된 쪽 기기는 [a, b(selected b)] — selectIncoming=false(stale).
  const canonical = { ko: { entries: [entry('a', 1, 'ko', 'A')], selectedId: 'a' } };
  const incoming = { ko: { entries: [entry('a', 1, 'ko', 'A'), entry('b', 2, 'ko', 'B')], selectedId: 'b' } };
  const stale = lib.mergeRecentLyricHistory(canonical, incoming, false).ko;
  assert.equal(stale.selectedId, 'a');
  assert.equal(lib.musicNoteLyricOriginalEntry(stale, 'ko', { lang: 'ko', text: 'A' }, 'a').id, 'a');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(stale, { lang: 'ko', text: 'A' }, 'a'), null, '원본=현재 → 토글 없음');
  const fresh = lib.mergeRecentLyricHistory(canonical, incoming, true).ko;
  assert.equal(lib.musicNoteLyricOriginalEntry(fresh, 'ko', { lang: 'ko', text: 'B' }, 'a').id, 'a', '기록된 원본 a, 수정본 b');
  // 이 상태에서 저장해도 a 는 삭제·교체되지 않고 이후 원본이 a 로 유지된다.
  const saved = lib.setLatestMusicNoteLyricVersion({ ko: stale }, 'ko', entry('a', 1, 'ko', 'A'), entry('c', 3, 'ko', 'C'), { ko: 'a' }).ko;
  assert.equal(JSON.stringify(saved.entries.map((x) => x.id)), JSON.stringify(['a', 'b', 'c']));
  assert.equal(lib.musicNoteLyricOriginalEntry(saved, 'ko', { lang: 'ko', text: 'C' }, 'a').id, 'a');
});

test('C2: 3개 이상 누적/기기 분기 병합 + 시계 역전은 중간 entry 를 원본으로 오판하지 않고 모두 보존한다', () => {
  const a = { entries: [entry('c', 300, 'ko', 'C'), entry('b', 500, 'ko', 'B'), entry('a', 1000, 'ko', 'A')], selectedId: 'c' };
  assert.equal(lib.musicNoteLyricOriginalEntry(a, 'ko', { lang: 'ko', text: 'C' }), null, '중간 entry b 를 원본으로 오판하지 않음');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(a, { lang: 'ko', text: 'C' }), null, '추측 원본으로 토글/재생성하지 않는다');
  // 기기 분기 병합: 서로 다른 기기의 entry 합집합. selected 는 한쪽 기기의 최신일 뿐 전체 최댓값이 아니다.
  const deviceA = { ko: { entries: [entry('o', 1000, 'ko', 'O')], selectedId: 'o' } };
  const deviceB = { ko: { entries: [entry('o', 1000, 'ko', 'O'), entry('e1', 500, 'ko', 'E1'), entry('e2', 300, 'ko', 'E2')], selectedId: 'e2' } };
  const merged = lib.mergeRecentLyricHistory(deviceA, deviceB, true).ko;
  assert.equal(merged.selectedId, 'e2');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(merged, { lang: 'ko', text: 'E2' }), null);
  assert.equal(lib.musicNoteLyricOriginalEntry(merged, 'ko'), null);
  // 저장해도 어느 entry 도 삭제되지 않는다.
  const out = lib.setLatestMusicNoteLyricVersion({ ko: merged }, 'ko', entry('e2', 300, 'ko', 'E2'), entry('e3', 100, 'ko', 'E3')).ko;
  assert.equal(JSON.stringify(out.entries.map((x) => x.id).sort()), JSON.stringify(['e1', 'e2', 'e3', 'o']));
});

test('C2/C3: 새로 쓰는 데이터는 시계가 계속 역전돼도 언어 전환 왕복 후에도 최초 원본이 유지된다', () => {
  let h = { foreign: { entries: [entry('o', 1000, 'en', 'orig en')], selectedId: 'o' } };
  let originIds = { en: 'o' };
  const step = (before, after) => {
    originIds = { ...originIds, ...lib.planMusicNoteLyricOriginIds(h, 'foreign', before, after, originIds) };
    h = lib.setLatestMusicNoteLyricVersion(h, 'foreign', before, after, originIds);
    return h.foreign;
  };
  const oid = (lang) => originIds[lang];
  const m = step(entry('x', 1, 'en', 'orig en'), entry('m', 500, 'en', 'edit en'));
  assert.equal(lib.musicNoteLyricOriginalEntry(m, 'en', undefined, oid('en')).id, 'o');
  const j = step(entry('x', 1, 'en', 'edit en'), entry('j', 100, 'ja', '日本語'));
  assert.equal(lib.musicNoteLyricOriginalEntry(j, 'ja', undefined, oid('ja')).id, 'j');
  assert.equal(lib.musicNoteLyricOriginalEntry(j, 'en'), null, 'id 없이는 at 만으로 확정하지 않음');
  assert.equal(lib.musicNoteLyricOriginalEntry(j, 'en', undefined, oid('en')).id, 'o', '기록된 id 는 언어 전환 후에도 유지');
  const n = step(entry('x', 1, 'ja', '日本語'), entry('n', 50, 'en', 'again en'));
  assert.equal(lib.musicNoteLyricOriginalEntry(n, 'en', undefined, oid('en')).id, 'o', '왕복 후 최초 원본 유지');
  assert.equal(lib.musicNoteLyricOriginalEntry(n, 'ja', undefined, oid('ja')).id, 'j');
  assert.equal(n.entries.length, 4, '다른 언어 entry 와 이전 수정본 모두 보존');
});

test('C3: 외국어 전환 후 selected 가 다른 언어를 가리키는 기존 데이터는 at 만으로 이전 언어 원본을 확정하지 않는다', () => {
  const lane = { entries: [entry('m', 500, 'en', 'm en'), entry('o', 1000, 'en', 'o en'), entry('j', 2000, 'ja', '日本語')], selectedId: 'j' };
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'en', { lang: 'en', text: 'm en' }), null);
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lane, { lang: 'en', text: 'm en' }), null);
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ja').id, 'j', '현재 언어 단일 entry 는 그대로 원본');
  const out = lib.setLatestMusicNoteLyricVersion({ foreign: lane }, 'foreign', entry('j', 2000, 'ja', '日本語'), entry('n', 10, 'en', 'back en')).foreign;
  assert.equal(out.entries.length, 4, '삭제 없음');
});

test('단일 entry 는 후보가 하나뿐이라 원본이다(순서·시계 추측 불필요)', () => {
  const lane = { entries: [entry('a', 1, 'ko', '기록된 가사')], selectedId: 'a' };
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko', { lang: 'ko', text: '레인 밖에서 바뀐 가사' }).id, 'a');
  // 단일 entry 는 selected 라도 원본이다(원본=현재면 토글 없음).
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko', { lang: 'ko', text: '기록된 가사' }).id, 'a');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lane, { lang: 'ko', text: '기록된 가사' }), null);
});

test('기존 다중 버전: 시계가 정상으로 보여도(3개+ 누적, selected 유일 최댓값) at/selected/순서만으로 원본을 확정하지 않는다', () => {
  const lane = { entries: [entry('a', 1, 'ko', 'v1'), entry('b', 2, 'ko', 'v2'), entry('c', 3, 'ko', 'v3')], selectedId: 'c' };
  for (const text of ['v3', 'v2', 'v1']) assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko', { lang: 'ko', text }), null);
  const two = { entries: [entry('a', 1, 'ko', 'v1'), entry('b', 2, 'ko', 'v2')], selectedId: 'b' };
  assert.equal(lib.resolveMusicNoteLyricOrigin(two, 'ko').status, 'unconfirmed');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(two, { lang: 'ko', text: 'v2' }), null);
});

test('외국어 카드: 언어를 바꿔 생성해도 다른 언어의 원본은 건드리지 않고 같은 언어의 수정본만 교체한다', () => {
  const lane = { entries: [entry('a', 1, 'en', 'orig en'), entry('b', 2, 'en', 'new en')], selectedId: 'b' };
  const out = lib.setLatestMusicNoteLyricVersion({ foreign: lane }, 'foreign', entry('b', 2, 'en', 'new en'), entry('c', 3, 'en', 'newer en'), { en: 'a' });
  assert.equal(JSON.stringify(out.foreign.entries.map((x) => x.id)), JSON.stringify(['a', 'c']), '확정된 원본이 있으면 수정본만 교체');
  const legacy = lib.setLatestMusicNoteLyricVersion({ foreign: lane }, 'foreign', entry('b', 2, 'en', 'new en'), entry('c', 3, 'en', 'newer en'));
  assert.equal(JSON.stringify(legacy.foreign.entries.map((x) => x.id)), JSON.stringify(['a', 'b', 'c']), '미확정은 교체하지 않고 보존');
  const other = lib.setLatestMusicNoteLyricVersion({ foreign: lane }, 'foreign', entry('b', 2, 'en', 'new en'), entry('j', 3, 'ja', '日本語'));
  assert.equal(JSON.stringify(other.foreign.entries.map((x) => x.id)), JSON.stringify(['a', 'b', 'j']), '다른 언어는 기존 항목을 지우지 않는다');
});

test('Studio 의 버전 누적 함수는 그대로 누적한다(Studio 동작 불변)', () => {
  const first = lib.appendRecentLyricVersion(undefined, 'ko', entry('a', 1, 'ko', 'one'), entry('b', 2, 'ko', 'two'));
  const second = lib.appendRecentLyricVersion(first, 'ko', entry('b', 2, 'ko', 'two'), entry('c', 3, 'ko', 'three'));
  assert.equal(second.ko.entries.length, 3);
});

// 공개곡은 공개 사본 갱신 시점을 바꾸지 않도록 즉시 flush 대상에서 제외한다(비공개곡만 닫기 즉시 flush).
test('가사·메모 즉시 flush: 비공개곡은 닫기에서 1회, 공개곡·제목 전용 임시본은 0회', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  const take = (name) => {
    const start = page.indexOf('  const ' + name + ' =');
    assert.notEqual(start, -1, name);
    const end = page.indexOf('\n  };', start);
    return page.slice(start, end + '\n  };'.length);
  };
  const run = ({ publicState, isPublicFlag, pending }) => {
    const calls = [];
    const exports = {};
    const store = { getFavorites: () => [{ id: 's1', isPublic: isPublicFlag === true }] };
    runInNewContext(transpile([take('musicNoteSongIsPublicForFlush'), take('musicNotePendingNeedsImmediateFlush'), take('flushLyricMemoPendingNow'),
      'exports.close = (id) => flushLyricMemoPendingNow(id);'].join('\n')), {
      exports, console, Object,
      user: { uid: 'u' }, favoritesStore: store, getFavoriteDocumentId: (x) => x.id,
      explorePublicationStateRef: { current: publicState ? { s1: { status: publicState } } : {} },
      favoriteDetailPendingPatchRef: { current: { get: () => pending } },
      favoriteDetailDraftPersistInFlightRef: { current: { get: () => undefined } },
      flushFavoriteDetailPendingPatch: async (reason, id) => { calls.push([reason, id]); },
    });
    exports.close('s1');
    return calls.length;
  };
  const lyric = { songId: 's1', updates: { lyrics: {} }, lyricExpectedFingerprint: 'fp' };
  const memo = { songId: 's1', updates: { musicNoteMemo: 'm' } };
  const title = { songId: 's1', updates: { koreanTitle: 't' } };
  assert.equal(run({ publicState: 'private', pending: lyric }), 1, '비공개 가사');
  assert.equal(run({ publicState: 'private', pending: memo }), 1, '비공개 메모');
  assert.equal(run({ pending: lyric }), 1, '상태 미확인·공개 표식 없음 = 비공개 취급');
  assert.equal(run({ publicState: 'public', pending: lyric }), 0, '공개곡 가사는 기존 시점 유지');
  assert.equal(run({ publicState: 'public', pending: memo }), 0, '공개곡 메모도 제외');
  assert.equal(run({ isPublicFlag: true, pending: lyric }), 0, '상태 미확인이면 isPublic 표식으로 판정(기존 목록 규칙)');
  assert.equal(run({ publicState: 'private', isPublicFlag: true, pending: lyric }), 1, '확인된 상태가 우선');
  assert.equal(run({ publicState: 'private', pending: title }), 0, '제목 전용 임시본은 기존 동작(닫기 로컬 전용)');
});

// ── #1603 언어별 최초 원본 고유 ID 영속 필드 lyricOriginIdsV1 ─────────────────────────────────────────────
const save = (song, text, at, lang = 'ko', slot = 'korean') => apply(song, lib.buildMusicNoteLyricVersionPatch(song, slot, entry('e' + at, at, lang, text)));
const originOf = (song, lane = 'ko', lang = 'ko') => {
  const history = lib.readRecentLyricHistory(song.lyricGenerationHistoryV1)[lane];
  return lib.resolveMusicNoteLyricOrigin(history, lang, lib.readLyricOriginIds(song.lyricOriginIdsV1)[lane]?.[lang]);
};
const ids = (song, lane = 'ko') => (lib.readRecentLyricHistory(song.lyricGenerationHistoryV1)[lane]?.entries || []).map((x) => x.id);

test('ID: 최초 저장이 원본 id 를 같은 patch 에 기록하고, 수정·재생성·재실행 후에도 id 와 참조 entry 가 불변이다', () => {
  let song = songWith('원본 가사');
  song = save(song, '수정 1', 10);
  const firstOrigin = song.lyricOriginIdsV1.ko.ko;
  assert.ok(firstOrigin.endsWith('-previous'), '저장 직전 보이던 가사(before)가 최초 원본으로 확정');
  for (let i = 2; i <= 8; i += 1) song = save(song, '수정 ' + i, 10 + i);
  assert.equal(song.lyricOriginIdsV1.ko.ko, firstOrigin);
  const origin = originOf(song);
  assert.equal(origin.status, 'confirmed');
  assert.equal(origin.recorded, true);
  assert.equal(origin.entry.text, '원본 가사');
  assert.equal(ids(song).length, 2, '원본 1 + 최신 수정본 1');
  // 같은 입력 재실행(동일 id)은 충돌로 거부되고 상태는 그대로다.
  assert.throws(() => lib.buildMusicNoteLyricVersionPatch(song, 'korean', entry('e18', 18, 'ko', '다시')), /lyric-history-id-conflict/);
});

test('ID: 첫 생성(가사 없음 → 첫 가사)은 새 entry 가 원본으로 기록된다', () => {
  let song = { id: 'n2', title: 'T', lyrics: { korean: '', english: '' }, appliedKeywords: {} };
  song = save(song, '처음 생성', 5);
  assert.equal(song.lyricOriginIdsV1.ko.ko, 'e5');
  song = save(song, '고침', 6);
  assert.equal(song.lyricOriginIdsV1.ko.ko, 'e5');
  assert.equal(JSON.stringify(ids(song)), JSON.stringify(['e5', 'e6']));
});

test('ID: 시계 역전·재시도·언어 왕복 후에도 원본 id 가 바뀌지 않고, 언어마다 자기 원본을 가진다', () => {
  let song = songWith('KO 원본');
  song = save(song, 'KO 수정', 1000);
  const koOrigin = song.lyricOriginIdsV1.ko.ko;
  for (const at of [900, 800, 50, 7]) song = save(song, 'KO 역전 ' + at, at);
  assert.equal(song.lyricOriginIdsV1.ko.ko, koOrigin, '시계가 계속 역전돼도 불변');
  assert.equal(originOf(song).entry.text, 'KO 원본');
  // 같은 카드(슬롯)에서 en 으로 바꿨다가 ko 로 되돌린다.
  song = save(song, 'EN first', 1, 'en');
  const lane = Object.keys(song.lyricOriginIdsV1).find((l) => song.lyricOriginIdsV1[l].en);
  assert.ok(lane, 'en 원본이 같은 저장에 기록됨');
  const enOrigin = song.lyricOriginIdsV1[lane].en;
  song = save(song, 'EN second', 2, 'en');
  song = save(song, 'KO again', 3, 'ko');
  song = save(song, 'KO again 2', 4, 'ko');
  assert.equal(song.lyricOriginIdsV1[lane].en, enOrigin, 'en 원본 불변');
  assert.equal(song.lyricOriginIdsV1.ko.ko, koOrigin, '왕복 후에도 ko 원본 불변');
  const all = Object.values(song.lyricGenerationHistoryV1).flatMap((l) => l.entries.map((x) => x.id));
  assert.ok(all.includes(koOrigin) && all.includes(enOrigin), '참조 entry 는 모두 보존');
});

test('ID: 모호한 기존 데이터는 저장 후에도 미확정을 유지하고 entry 는 하나도 삭제하지 않는다(다음 저장 후 오판 방지)', () => {
  const history = { ko: { entries: [entry('late', 500, 'ko', '수정본'), entry('orig', 1000, 'ko', '원본')], selectedId: 'late' } };
  let song = songWith('수정본', history);
  assert.equal(originOf(song).status, 'unconfirmed');
  for (let i = 0; i < 4; i += 1) {
    song = save(song, '다음 ' + i, 100 + i);
    assert.equal(song.lyricOriginIdsV1.ko.ko, '', '모호 표식 유지(at 최소 entry 로 되돌아가 late 를 원본으로 오판하지 않음)');
    assert.equal(originOf(song).status, 'unconfirmed', '저장 ' + (i + 1) + '회 후에도 미확정');
    assert.equal(lib.musicNoteLyricOriginalToggleEntry(lib.readRecentLyricHistory(song.lyricGenerationHistoryV1).ko, { lang: 'ko', text: song.lyrics.korean }, ''), null, '잘못된 원본 토글 없음');
  }
  const kept = ids(song);
  assert.ok(['late', 'orig'].every((id) => kept.includes(id)), '기존 entry 전부 보존');
  assert.equal(kept.length, 6, '미확정 레인은 교체하지 않고 누적(삭제 없음)');
});

test('ID: 구버전 데이터는 단일 entry 일 때만 기존 저장에 편승해 확정하고, 3개+ 누적 등은 미확정 표식으로 유지한다', () => {
  let single = songWith('S', { ko: { entries: [entry('s', 1, 'ko', 'S')], selectedId: 's' } });
  single = save(single, 'S2', 2);
  assert.equal(single.lyricOriginIdsV1.ko.ko, 's');
  let multi = songWith('v3', { ko: { entries: [entry('a', 1, 'ko', 'v1'), entry('b', 2, 'ko', 'v2'), entry('c', 3, 'ko', 'v3')], selectedId: 'c' } });
  multi = save(multi, 'v4', 4);
  assert.equal(multi.lyricOriginIdsV1.ko.ko, '', '3개+ 누적·selected 유일 최댓값이어도 at 최소를 원본으로 확정·기록하지 않는다');
  assert.equal(JSON.stringify(ids(multi)), JSON.stringify(['a', 'b', 'c', 'e4']), '모든 entry 보존');
  for (let i = 5; i < 8; i += 1) multi = save(multi, 'v' + i, i);
  assert.equal(multi.lyricOriginIdsV1.ko.ko, '', '다음 저장 후에도 미확정');
  assert.equal(originOf(multi).status, 'unconfirmed');
  // C3: 외국어 전환 후(selected 가 다른 언어) 이전 언어 원본은 추측 확정하지 않는다.
  const c3 = songWith('日本語', { foreign: { entries: [entry('m', 500, 'en', 'm en'), entry('o', 1000, 'en', 'o en'), entry('j', 2000, 'ja', '日本語')], selectedId: 'j' } });
  assert.equal(lib.planMusicNoteLyricOriginIds(c3.lyricGenerationHistoryV1, 'foreign', entry('j', 2000, 'ja', '日本語'), entry('n', 3000, 'en', 'back'), undefined).en, '');
});

test('ID: mergeLyricOriginIds — 먼저 기록된 id 불변, 충돌 거부, 모호 표식은 명시적 id 로만 올라간다', () => {
  const base = { ko: { ko: 'a' } };
  assert.equal(JSON.stringify(lib.mergeLyricOriginIds(base, undefined)), JSON.stringify(base), 'id 없는 payload(구버전)는 기존 값을 지우지 않는다');
  assert.equal(JSON.stringify(lib.mergeLyricOriginIds(base, {})), JSON.stringify(base));
  assert.equal(JSON.stringify(lib.mergeLyricOriginIds(base, { ko: { ko: 'a', en: 'x' } })), JSON.stringify({ ko: { ko: 'a', en: 'x' } }));
  assert.throws(() => lib.mergeLyricOriginIds(base, { ko: { ko: 'b' } }), /lyric-origin-id-conflict/, '덮어쓰는 payload 거부');
  assert.equal(JSON.stringify(lib.mergeLyricOriginIds(base, { ko: { ko: '' } })), JSON.stringify(base), "''로 지워도 유지");
  assert.equal(lib.mergeLyricOriginIds({ ko: { ko: '' } }, { ko: { ko: 'z' } }).ko.ko, 'z');
  assert.equal(lib.mergeLyricOriginIds({ ko: { ko: 'z' } }, { ko: { ko: '' } }).ko.ko, 'z');
  // 동시 편집: 먼저 기록한 쪽이 이긴다(다른 id 는 충돌).
  assert.throws(() => lib.mergeLyricOriginIds({ ko: { ko: 'dev-a' } }, { ko: { ko: 'dev-b' } }), /conflict/);
  // 잘못된 형태는 무시된다.
  assert.equal(JSON.stringify(lib.readLyricOriginIds({ ko: { xx: 'a', ko: 5 }, bad: { ko: 'a' }, foreign: [] })), JSON.stringify({}));
});

test('ID: 참조 entry 가 사라지는 저장(구버전 writer·stale 상태)은 거부하고, 이미 끊어진 기록은 저장을 막지 않는다', () => {
  const withOrigin = { ko: { entries: [entry('o', 1, 'ko', 'O'), entry('e', 2, 'ko', 'E')], selectedId: 'e' } };
  const dropped = { ko: { entries: [entry('e', 2, 'ko', 'E'), entry('n', 3, 'ko', 'N')], selectedId: 'n' } };
  assert.throws(() => lib.assertLyricOriginReferencesKept({ ko: { ko: 'o' } }, withOrigin, { ko: { ko: 'o' } }, dropped), /missing-entry/);
  assert.doesNotThrow(() => lib.assertLyricOriginReferencesKept({ ko: { ko: 'o' } }, withOrigin, { ko: { ko: 'o' } }, { ko: { entries: [entry('o', 1, 'ko', 'O'), entry('n', 3, 'ko', 'N')], selectedId: 'n' } }));
  assert.doesNotThrow(() => lib.assertLyricOriginReferencesKept({ ko: { ko: 'gone' } }, withOrigin, { ko: { ko: 'gone' } }, dropped), '저장 전부터 끊어져 있던 기록은 막지 않음');
  assert.throws(() => lib.assertLyricOriginReferencesKept({}, withOrigin, { ko: { ko: 'nope' } }, withOrigin), /missing-entry/, '존재하지 않는 id 신규 기록 거부');
  // 끊어진 기록(entry 없음)은 미확정으로 읽는다 — 추측 대체 없음.
  assert.equal(lib.resolveMusicNoteLyricOrigin(dropped.ko, 'ko', 'o').status, 'unconfirmed');
});

test('ID: 병합(mergeRecentLyricHistory)·stale 병합 뒤에도 기록된 원본 id 가 최우선이다', () => {
  const canonical = { ko: { entries: [entry('o', 1000, 'ko', 'O'), entry('e', 500, 'ko', 'E')], selectedId: 'e' } };
  assert.equal(lib.resolveMusicNoteLyricOrigin(canonical.ko, 'ko').status, 'unconfirmed', 'id 가 없으면 모호');
  assert.equal(lib.resolveMusicNoteLyricOrigin(canonical.ko, 'ko', 'o').entry.id, 'o', 'id 가 있으면 시계와 무관하게 확정');
  const incoming = { ko: { entries: [entry('o', 1000, 'ko', 'O'), entry('x', 200, 'ko', 'X')], selectedId: 'x' } };
  for (const selectIncoming of [true, false]) {
    const merged = lib.mergeRecentLyricHistory(canonical, incoming, selectIncoming).ko;
    assert.equal(lib.resolveMusicNoteLyricOrigin(merged, 'ko', 'o').entry.id, 'o');
    assert.equal(merged.entries.length, 3);
  }
});

test('ID: 명시적 원본 확인 patch — 미확정 언어만 대상, entry 는 바뀌지 않고, 확정된 원본은 바꿀 수 없다', () => {
  const history = { ko: { entries: [entry('late', 500, 'ko', '수정본'), entry('orig', 1000, 'ko', '원본')], selectedId: 'late' } };
  const song = songWith('수정본', history);
  const patch = lib.buildMusicNoteLyricOriginConfirmPatch(song, 'korean', 'orig');
  assert.equal(JSON.stringify(Object.keys(patch).sort()), JSON.stringify(['lyricGenerationHistoryV1', 'lyricOriginIdsV1']));
  assert.equal(JSON.stringify(lib.readRecentLyricHistory(patch.lyricGenerationHistoryV1)), JSON.stringify(lib.readRecentLyricHistory(history)), 'entry 불변');
  assert.equal(lib.musicNoteLyricFingerprint({ ...song, ...patch }), lib.musicNoteLyricFingerprint(song), '저장 지문 불변');
  const confirmed = apply(song, patch);
  assert.equal(originOf(confirmed).status, 'confirmed');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lib.readRecentLyricHistory(confirmed.lyricGenerationHistoryV1).ko, { lang: 'ko', text: '수정본' }, 'orig').id, 'orig');
  assert.throws(() => lib.buildMusicNoteLyricOriginConfirmPatch(confirmed, 'korean', 'late'), /conflict/);
  assert.throws(() => lib.buildMusicNoteLyricOriginConfirmPatch(song, 'korean', 'nope'), /missing-entry/);
  const certain = songWith('v1', { ko: { entries: [entry('a', 1, 'ko', 'v1')], selectedId: 'a' } });
  assert.throws(() => lib.buildMusicNoteLyricOriginConfirmPatch(certain, 'korean', 'a'), /already-confirmed/);
  // 확정 후 저장하면 원본 orig 는 유지되고 수정본만 교체된다.
  const next = save(confirmed, '새 수정', 2000);
  assert.equal(next.lyricOriginIdsV1.ko.ko, 'orig');
  assert.ok(ids(next).includes('orig'));
});

test('ID: 구버전 요청(id 필드 없음)·덮어쓰기 payload 를 서버/트랜잭션 병합 규칙에 통과시켜도 id 가 바뀌지 않는다', () => {
  let song = save(songWith('원본'), '수정', 10);
  const recorded = song.lyricOriginIdsV1;
  // 구버전 patch: lyricOriginIdsV1 키가 없다 → 병합 결과는 기존 id 그대로(키가 없으면 문서 필드는 건드리지 않는다).
  const oldPatch = { lyrics: { korean: '구버전 수정' }, lyricGenerationHistoryV1: lib.appendRecentLyricVersion(song.lyricGenerationHistoryV1, 'ko', null, entry('old', 20, 'ko', '구버전 수정')) };
  assert.equal('lyricOriginIdsV1' in oldPatch, false);
  assert.equal(JSON.stringify(lib.mergeLyricOriginIds(recorded, undefined)), JSON.stringify(recorded));
  lib.assertLyricOriginReferencesKept(recorded, song.lyricGenerationHistoryV1, recorded, oldPatch.lyricGenerationHistoryV1);
  // 구버전 Studio 누적 이후에도 id 는 가리키는 entry 가 남아 있어 확정 상태를 유지한다.
  song = { ...song, ...oldPatch };
  assert.equal(originOf(song).status, 'confirmed');
  assert.equal(originOf(song).entry.text, '원본');
  // 구버전/오염 payload 가 다른 id 로 덮어쓰기를 시도하면 거부된다.
  assert.throws(() => lib.mergeLyricOriginIds(recorded, { ko: { ko: 'old' } }), /conflict/);
});

test('ID: 공개 노출 금지·허용 필드·R/W 증분 — 신규 필드는 사설 곡 문서에만 있고 공개 projection 에는 없다', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  // 공개 Catalog/Explore Worker 는 컬럼 단위 projection 이라 곡 문서의 새 필드를 읽지 않는다.
  for (const path of ['cloudflare/explore-worker/canonical/preview-worker.js', 'cloudflare/explore-worker/canonical/preview-entry.js']) {
    assert.equal(read(path).includes('lyricOriginIds'), false, path);
  }
  // 새 필드를 쓰는 위치는 정확히: 가사 저장 patch(클라이언트)·transaction 병합·fence 후보 키 목록뿐.
  assert.ok(read('src/services/musicNoteFenceCandidate.ts').includes("'lyricOriginIdsV1'"));
  // 운영 Rules 는 favorites 문서에 필드 허용 목록이 없고(제목 revision 조건뿐) 이 필드를 막지도 요구하지도 않는다.
  assert.equal(read('firestore.rules').includes('lyricOriginIds'), false);
  // 요청 크기 증분: 3 레인 × 2 언어까지 채워도 1KB 미만(기존 가사 저장 요청·문서에 편승, 문서/읽기 증가 없음).
  const full = { ko: { ko: 'a'.repeat(36), en: 'b'.repeat(36) }, foreign: { en: 'c'.repeat(36), ja: 'd'.repeat(36) }, secondForeign: { fr: 'e'.repeat(36), de: 'f'.repeat(36) } };
  assert.ok(Buffer.byteLength(JSON.stringify(full)) < 1024);
  const song = save(songWith('원본'), '수정', 10);
  const patch = lib.buildMusicNoteLyricVersionPatch(song, 'korean', entry('e11', 11, 'ko', '수정 2'));
  assert.equal(JSON.stringify(Object.keys(patch).sort()), JSON.stringify(['appliedKeywords', 'lyricGenerationHistoryV1', 'lyricOriginIdsV1', 'lyrics']), '기존 patch 키 + 신규 필드 1개');
});

// 서버 후보(Functions fence 경로)의 실제 코드를 변환해 그대로 실행한다(Admin SDK·네트워크 없음, 운영 접근 없음).
const loadServerModule = (name, cache = {}) => {
  if (cache[name]) return cache[name].exports;
  const mod = { exports: {} };
  cache[name] = mod;
  const req = (id) => (id.startsWith('./') ? loadServerModule(id.slice(2), cache) : id === 'node:crypto' ? { createHash: (a) => ({ update: () => ({ digest: () => a }) }) } : {});
  runInNewContext(transpile(source(`functions/src/${name}.ts`)), { exports: mod.exports, module: mod, require: req, TextEncoder, Buffer, console, JSON, Object, Number, Math, Set, Map, Array, Error });
  return mod.exports;
};
const server = loadServerModule('musicNotePrivateLyricSaveP0');
const genre = () => 'g';

test('ID(서버 후보): fence patch 가 id 를 병합하고, 구버전/덮어쓰기 payload 는 거부하며, id 없는 payload 는 기존 id 를 유지한다', () => {
  let song = save(songWith('원본'), '수정', 10);
  const doc = { ...song, uid: 'u', updatedAtMs: 1 };
  const next = save(song, '수정 2', 11);
  // 정상 patch: 새 history + 같은 id.
  const ok = server.prepareMusicNoteCanonicalPatchP0(doc, { lyrics: next.lyrics, lyricGenerationHistoryV1: next.lyricGenerationHistoryV1, lyricOriginIdsV1: next.lyricOriginIdsV1 }, genre, () => 5);
  assert.equal(ok.lyricOriginIdsV1.ko.ko, doc.lyricOriginIdsV1.ko.ko);
  // 구버전 patch(id 필드 없음): updates 에 필드를 싣지 않아 문서의 기존 값이 그대로 남는다.
  const old = server.prepareMusicNoteCanonicalPatchP0(doc, { lyrics: next.lyrics, lyricGenerationHistoryV1: next.lyricGenerationHistoryV1 }, genre, () => 5);
  assert.equal('lyricOriginIdsV1' in old, false);
  // 덮어쓰기 patch: 다른 id → 거부.
  assert.throws(() => server.prepareMusicNoteCanonicalPatchP0(doc, { lyricOriginIdsV1: { ko: { ko: 'other' } }, lyricGenerationHistoryV1: next.lyricGenerationHistoryV1 }, genre, () => 5), /FENCE_LYRIC_CONFLICT/);
  // 참조 entry 를 포함하지 않는 구버전 history patch: 서버는 history 를 합집합으로 병합하므로 원본 entry 가 사라지지 않는다.
  const withoutOrigin = { ko: { entries: [entry('only', 99, 'ko', 'x')], selectedId: 'only' } };
  const union = server.prepareMusicNoteCanonicalPatchP0(doc, { lyricGenerationHistoryV1: withoutOrigin }, genre, () => 5);
  assert.ok(union.lyricGenerationHistoryV1.ko.entries.some((x) => x.id === doc.lyricOriginIdsV1.ko.ko), '원본 entry 보존');
  // 허용 필드 목록: 신규 필드만 추가됐고 그 밖의 키는 여전히 거부.
  assert.throws(() => server.prepareMusicNoteCanonicalPatchP0(doc, { lyricOriginIdsV1: {}, title: 'x' }, genre, () => 5), /FENCE_PATCH_INVALID/);
});

// ── #1603 보완: 미확정 자동 확정 차단·원본 확인 UI·구버전 writer 보존·용량 ─────────────────────────────────────
const ambiguous = () => songWith('수정본', { ko: { entries: [entry('late', 500, 'ko', '수정본'), entry('orig', 1000, 'ko', '원본')], selectedId: 'late' } });

test('확인(비선택 entry): history·저장 지문 불변, 확정 후 원본 토글·최초 원본 기준 재생성 입력·수정본 교체가 동작한다', () => {
  const song = ambiguous();
  const patch = lib.buildMusicNoteLyricOriginConfirmPatch(song, 'korean', 'orig');
  assert.equal(JSON.stringify(lib.readRecentLyricHistory(patch.lyricGenerationHistoryV1)), JSON.stringify(lib.readRecentLyricHistory(song.lyricGenerationHistoryV1)));
  let confirmed = apply(song, patch);
  assert.equal(lib.musicNoteLyricFingerprint(confirmed), lib.musicNoteLyricFingerprint(song));
  const input = regenInput(confirmed);
  assert.equal(input.toggle, '원본');
  assert.equal(input.currentLyrics, '원본', '확정 후 재생성 입력 = 확정된 최초 원본');
  confirmed = save(confirmed, '새 수정', 2000);
  assert.equal(JSON.stringify(ids(confirmed).sort()), JSON.stringify(['e2000', 'orig']), '확정 뒤에는 원본 1 + 최신 수정본 1');
  assert.equal(confirmed.lyricOriginIdsV1.ko.ko, 'orig');
});

test('확인(selected 를 원본으로 지정): 같은 내용의 최신 복사본이 추가되고 entry 는 하나도 삭제되지 않는다', () => {
  const song = ambiguous();
  const patch = lib.buildMusicNoteLyricOriginConfirmPatch(song, 'korean', 'late');
  const lane = lib.readRecentLyricHistory(patch.lyricGenerationHistoryV1).ko;
  assert.ok(['late', 'orig'].every((id) => lane.entries.some((x) => x.id === id)), '기존 entry 보존');
  assert.equal(lane.entries.length, 3);
  assert.notEqual(lane.selectedId, 'late');
  assert.equal(lane.entries.find((x) => x.id === lane.selectedId).text, '수정본', '화면 가사 불변(같은 내용 복사본)');
  const confirmed = apply(song, patch);
  assert.equal(originOf(confirmed).entry.id, 'late');
  const next = save(confirmed, '다음', 3000);
  assert.ok(ids(next).includes('late') && ids(next).includes('orig'), '이후 저장은 복사본만 교체, 원본 지정 entry 유지');
  assert.equal(ids(next).length, 3);
});

test('구버전 writer 실제 코드(APP494·초기 버전)로 저장해도 확정된 원본 entry 가 사라지지 않는다', () => {
  const load = (sha) => {
    let code;
    try { code = execFileSync('git', ['show', `${sha}:src/lib/recentUnconfirmedRecovery436.ts`], { encoding: 'utf8', cwd: new URL('..', import.meta.url), stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; }
    const l = {}; runInNewContext(transpile(code), { exports: l, TextEncoder, console }); return l;
  };
  const olds = ['a22f6b844', '0973b4010', '6c3c503a3', '36b40afad'].map(load).filter(Boolean);
  if (!olds.length) return; // shallow clone: 구버전 객체 없음
  let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  let runs = 0;
  for (let run = 0; run < 300; run += 1) {
    const n = 2 + Math.floor(rnd() * 3);
    const entries = Array.from({ length: n }, (_, i) => entry('q' + i, Math.floor(rnd() * 2000), 'ko', 'v' + i));
    const sel = entries[Math.floor(rnd() * n)];
    let song = songWith(sel.text, { ko: { entries, selectedId: sel.id } });
    song = apply(song, lib.buildMusicNoteLyricOriginConfirmPatch(song, 'korean', entries[Math.floor(rnd() * n)].id));
    const origin = song.lyricOriginIdsV1.ko.ko;
    for (const old of olds) {
      let s = song;
      for (let k = 0; k < 3; k += 1) {
        s = apply(s, old.buildMusicNoteLyricVersionPatch(s, 'korean', entry(`o${run}_${k}`, Math.floor(rnd() * 4000), 'ko', 'old' + k)));
        assert.ok(lib.readRecentLyricHistory(s.lyricGenerationHistoryV1).ko.entries.some((x) => x.id === origin), `구버전 저장 후 원본 entry 보존 (run ${run})`);
        assert.equal(s.lyricOriginIdsV1.ko.ko, origin, '구버전 patch 에는 id 키가 없어 id 불변');
      }
    }
    runs += 1;
  }
  assert.ok(runs > 100);
});

test('끊어진 원본 id(참조 entry 소실)는 사용자의 재확인으로만 새 id 가 되고, 살아 있는 id 는 동시 지정에도 덮어쓰지 못한다', () => {
  const dangling = { ko: { entries: [entry('x', 1, 'ko', 'X'), entry('y', 2, 'ko', 'Y')], selectedId: 'y' } };
  assert.equal(lib.mergeLyricOriginIds({ ko: { ko: 'gone' } }, { ko: { ko: 'x' } }, dangling).ko.ko, 'x');
  assert.throws(() => lib.mergeLyricOriginIds({ ko: { ko: 'x' } }, { ko: { ko: 'y' } }, dangling), /conflict/, '이미 확정된 원본 보호');
  const song = { ...songWith('Y', dangling), lyricOriginIdsV1: { ko: { ko: 'gone' } } };
  assert.equal(originOf(song).status, 'unconfirmed');
  const patch = lib.buildMusicNoteLyricOriginConfirmPatch(song, 'korean', 'x');
  assert.equal(patch.lyricOriginIdsV1.ko.ko, 'x');
  const live = { ...songWith('Y', dangling), lyricOriginIdsV1: { ko: { ko: 'x' } } };
  assert.throws(() => lib.buildMusicNoteLyricOriginConfirmPatch(live, 'korean', 'y'), /conflict/);
});

test('48KB 한도 접근: 안내만 하고 삭제하지 않으며, 한도 근처에서도 원본 확인은 가능하다', () => {
  const big = 'ㄱ'.repeat(6000); // 3바이트 × 6000 = 18KB
  const entries = [entry('a', 1, 'ko', big + '1'), entry('b', 2, 'ko', big + '2'), entry('c', 3, 'ko', big.slice(0, 2500) + '3')];
  const song = songWith(entries[2].text, { ko: { entries, selectedId: 'c' } });
  assert.ok(lib.lyricHistoryNearCapacity(song.lyricGenerationHistoryV1), '40KB 이상이면 안내 대상');
  assert.equal(lib.lyricHistoryNearCapacity(ambiguous().lyricGenerationHistoryV1), false);
  // 미확정 레인의 새 저장은 한도 오류로 거부되고(기존 데이터 변경 없음), 원본 확인(비선택)은 용량을 늘리지 않아 가능하다.
  assert.throws(() => lib.buildMusicNoteLyricVersionPatch(song, 'korean', entry('n', 9, 'ko', big)), /capacity/);
  const confirm = lib.buildMusicNoteLyricOriginConfirmPatch(song, 'korean', 'a');
  assert.equal(lib.readRecentLyricHistory(confirm.lyricGenerationHistoryV1).ko.entries.length, 3);
  // selected 를 지정하면 복사본이 한도를 넘는다 → 구버전 writer 1회 저장에 원본이 교체될 수 있으므로 확인을 막는다(데이터 변경·삭제 0).
  assert.throws(() => lib.buildMusicNoteLyricOriginConfirmPatch(song, 'korean', 'c'), /origin-copy-capacity/);
  assert.equal(lib.readRecentLyricHistory(song.lyricGenerationHistoryV1).ko.entries.length, 3);
});

test('Studio 하트 저장: 문서 존재 여부를 읽지 않고도 첫 저장은 history 를 기록하고 기존 문서는 entry 를 잃지 않는다', () => {
  // Firestore setDoc(merge) + arrayUnion 의미를 따르는 모사기: 맵은 깊게 병합, arrayUnion 은 기존 배열에 없는(깊은 동등 기준) 원소만 추가, 배열은 그 외 통째 교체.
  // (같은 payload 를 실제 Firestore 에뮬레이터 + 운영 Rules 로 별도 실행해 이 의미를 확인했다 — PR 본문 참조)
  const UNION = Symbol('union');
  const union = (...items) => ({ [UNION]: items });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const mergeInto = (target, payload) => {
    const out = { ...(target || {}) };
    for (const [key, value] of Object.entries(payload)) {
      if (value && typeof value === 'object' && value[UNION]) {
        const prior = Array.isArray(out[key]) ? out[key] : [];
        out[key] = [...prior, ...value[UNION].filter((item) => !prior.some((x) => same(x, item)))];
      } else if (value && typeof value === 'object' && !Array.isArray(value)) out[key] = mergeInto(out[key], value);
      else out[key] = value;
    }
    return out;
  };
  const studioHistory = { ko: { entries: [entry('s1', 5, 'ko', 'Studio 1'), entry('s2', 6, 'ko', 'Studio 2')], selectedId: 's2' } };
  const payload = { uid: 'u', title: 'T', lyrics: { korean: 'Studio 2' }, lyricGenerationHistoryV1: studioHistory };
  const before = JSON.stringify(payload);
  // (1) 결정적 id 첫 저장(문서가 아직 없음): Studio history 가 기록된다 — 직전 head 의 회귀 해소.
  const write = lib.buildStudioHeartWritePayload(payload, true, union);
  assert.equal(JSON.stringify(payload), before, '로컬 상태·sync item 용 입력 payload 는 바뀌지 않는다');
  const created = mergeInto(undefined, write);
  assert.equal(JSON.stringify(lib.readRecentLyricHistory(created.lyricGenerationHistoryV1).ko.entries.map((x) => x.id)), JSON.stringify(['s1', 's2']));
  assert.equal(created.lyricGenerationHistoryV1.ko.selectedId, 's2');
  // (2) 이미 Music Note 에서 만든 entry 와 원본 id 가 있는 문서(읽을 수 없는 경우): entry·id 모두 보존, Studio 에만 있는 entry 만 추가, 중복 없음.
  const existing = {
    uid: 'u', title: 'T', lyricOriginIdsV1: { ko: { ko: 'orig' } },
    lyricGenerationHistoryV1: { ko: { entries: [entry('orig', 1, 'ko', '원본'), entry('mine', 2, 'ko', 'Music Note 수정'), entry('s1', 5, 'ko', 'Studio 1')], selectedId: 'mine' } },
  };
  const after = mergeInto(existing, write);
  const lane = lib.readRecentLyricHistory(after.lyricGenerationHistoryV1).ko;
  assert.equal(JSON.stringify(lane.entries.map((x) => x.id).sort()), JSON.stringify(['mine', 'orig', 's1', 's2']));
  assert.equal(JSON.stringify(after.lyricOriginIdsV1), JSON.stringify({ ko: { ko: 'orig' } }), '원본 id 필드는 하트 저장이 건드리지 않는다');
  assert.equal(lib.resolveMusicNoteLyricOrigin(lane, 'ko', 'orig').status, 'confirmed');
  assert.equal(lib.musicNoteLyricFingerprint({ ...after, lyrics: { korean: 'Studio 2', english: '' }, appliedKeywords: {} }).includes('Music Note 수정'), true);
  // (3) 새 문서(addDoc) 경로: payload 를 그대로 쓴다.
  assert.equal(lib.buildStudioHeartWritePayload(payload, false, union), payload);
  // (4) history 가 없거나 읽을 수 없으면 필드를 보내지 않아 기존 history 는 그대로다.
  const noHistory = { uid: 'u', title: 'T' };
  assert.equal(lib.buildStudioHeartWritePayload(noHistory, true, union), noHistory);
  const broken = lib.buildStudioHeartWritePayload({ ...payload, lyricGenerationHistoryV1: { ko: { entries: [{ id: 1 }], selectedId: 'x' } } }, true, union);
  assert.equal('lyricGenerationHistoryV1' in broken, false);
  assert.equal(JSON.stringify(mergeInto(existing, broken).lyricGenerationHistoryV1), JSON.stringify(existing.lyricGenerationHistoryV1));
  // (5) App.tsx 연결: setDoc(merge)만 변환 payload, addDoc/syncItem/로컬은 평범한 payload.
  const app = source('src/App.tsx');
  assert.ok(app.includes('buildStudioHeartWritePayload(favoritePayload as Record<string, any>, Boolean(favoriteDocRef), arrayUnion, { knownNewDocument: knownNewHeartDocument, lyricBundle: bundleWriteMode })'));
  assert.ok(app.includes('setDoc(favoriteDocRef, favoriteWritePayload, { merge: true })'));
  assert.ok(app.includes('addDoc(collection(db, \'favorites\'), favoritePayload)'));
});

test('플로팅 버전 UI: 확인 전 쓰기·API 0, 확인은 기존 가사 저장 경로(commitNoteLyricPatch)에만 편승, 원본 확인 강제 UI 없음 (#1603 지시 대체)', () => {
  const page = source('src/pages/FavoritesPage.tsx');
  assert.equal(page.includes('setNoteOriginReview') || page.includes('confirmNoteLyricOrigin'), false, '강제 원본 확인 UI 제거');
  const slice = (from, to) => page.slice(page.indexOf(from), page.indexOf(to, page.indexOf(from)));
  const noWrite = (code) => /commitNoteLyricPatch|queueFavoriteDetailPatch|updateDoc|setDoc|runTransaction|fetch\(|regenerateLyricsOnly|translate/.test(code);
  // 열기/요청 단계는 화면 상태만 바꾼다.
  assert.equal(noWrite(slice('const requestNoteLyricSave', 'const saveNoteLyricEdit')), false, '저장 요청(V)은 확인창만 연다');
  assert.equal(noWrite(slice('const requestNoteVersionDelete', 'const confirmNoteVersionDelete')), false, '삭제 요청(X)은 확인창만 연다');
  assert.equal(noWrite(slice('const openNoteLyricRegenerate', 'const closeNoteLyricRegenerate')), false, '재생성 요청은 확인창만 연다');
  assert.equal(noWrite(slice('const selectNoteLyricNode', 'const noteKoreanSource')), false, '버전 보기 전환은 화면 상태(R0/W0)');
  // 확인 단계는 검증 후 기존 저장 경로 1회.
  const save = slice('const confirmNoteVersionSave', 'const requestNoteVersionDelete');
  assert.ok(save.includes('noteVersionDialogValid(dialog)') && save.includes('commitNoteLyricPatch(editor.source,patch') && save.includes('noteVersionSubmitRef.current'), '검증·중복 실행 가드·기존 경로');
  assert.equal(/onSnapshot|setInterval|addDoc|getDoc\(|runTransaction|setDoc|updateDoc/.test(save), false, '별도 R/W·리스너·폴링 없음');
  const del = slice('const confirmNoteVersionDelete', 'useEffect(()=>{const openId') || slice('const confirmNoteVersionDelete', '// 상세가 닫히면');
  assert.ok(del.includes('commitNoteLyricPatch(source,patch') && del.includes('noteVersionDialogValid(dialog)'));
  // 만석이면 교체 번호 필수, 용량 사전 판단은 AI 비용 발생보다 먼저.
  const regen = slice('const confirmNoteLyricRegenerate', 'const noteCueCustomNames');
  assert.ok(regen.includes('const n=dialog.free??dialog.choice') && regen.includes('if(!n)return'));
  const gen = slice('const generateNoteLyric', 'const noteLyricParentOfKey');
  assert.ok(gen.indexOf('lyricVersionWouldExceedCapacity(') > 0 && gen.indexOf('lyricVersionWouldExceedCapacity(') < gen.indexOf('regenerateLyricsOnly('));
  assert.ok(gen.includes("type:'generate',n:opts.n") && gen.includes('replace:opts.replace===true'), '성공 후에만 같은 번호 교체(patch 생성은 AI 응답 뒤)');
  assert.ok(gen.indexOf("type:'generate',n:opts.n") > gen.indexOf('regenerateLyricsOnly('));
  // 미저장 이탈 가드: 닫기 흐름이 가장 먼저 dirty 를 검사하고, native beforeunload 는 dirty 일 때만 등록한다.
  const close = slice('const closeSelectedSong', 'const cancelModalEditing');
  assert.ok(close.indexOf('noteLyricDirtyRef.current') > 0 && close.indexOf('noteLyricDirtyRef.current') < close.indexOf('flushLyricMemoPendingNow'));
  assert.ok(page.includes("if (!noteLyricDirty) return undefined;") && page.includes("window.addEventListener('beforeunload', warn)"));
  assert.ok(page.includes('저장하고 닫기') && page.includes('저장하지 않고 닫기') && page.includes('계속 편집하기'));
  // 팝업 폭 규칙: 모바일 안전 여백, PC/태블릿 문구 길이에 맞춘 넓은 폭(좁은 고정폭 금지).
  const dialogSource = source('src/components/MusicNoteLyricVersionDialog.tsx');
  assert.ok(dialogSource.includes('w-[calc(100vw-2rem)]') && dialogSource.includes('md:w-max') && dialogSource.includes('md:max-w-[min(46rem,calc(100vw-4rem))]'));
  // 도크 컴포넌트는 데이터 쓰기·AI 호출을 하지 않는다.
  const dock = source('src/components/MusicNoteLyricVersionDock.tsx');
  assert.equal(/firebase|fetch\(|updateDoc|setDoc|queueFavorite|regenerate/.test(dock), false);
});
