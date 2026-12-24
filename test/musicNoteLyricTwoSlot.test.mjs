import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko').text, '원본 가사');
});

test('원본 토글 대상은 원본이 현재 가사와 다를 때만 있고, 같으면 없다', () => {
  const lane = { entries: [entry('a', 1, 'ko', '원본'), entry('b', 2, 'ko', '수정')], selectedId: 'b' };
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lane, { lang: 'ko', text: '수정' }).id, 'a');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lane, { lang: 'ko', text: '원본' }), null);
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(undefined, { lang: 'ko', text: '아무' }), null);
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lane, { lang: 'ko', text: '' }), null);
});

test('기존 다중 버전 데이터는 삭제·일괄 변환하지 않는다: 원본=가장 이른 항목, 중간 항목 보존, 최신만 교체', () => {
  const history = { ko: { entries: [entry('a', 1, 'ko', 'v1'), entry('b', 2, 'ko', 'v2'), entry('c', 3, 'ko', 'v3')], selectedId: 'c' } };
  let song = songWith('v3', history);
  song = apply(song, lib.buildMusicNoteLyricVersionPatch(song, 'korean', entry('d', 4, 'ko', 'v4')));
  const lane = lib.readRecentLyricHistory(song.lyricGenerationHistoryV1).ko;
  assert.equal(JSON.stringify(lane.entries.map((x) => x.id)), JSON.stringify(['a', 'b', 'd']));
  assert.equal(lane.selectedId, 'd');
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko').id, 'a');
});

// FavoritesPage.readNoteLyricView + regenerateLyricsOnly 입력 선택(view.original ?? view.current)을 그대로 모사한다.
const regenInput = (song) => {
  const current = { lang: 'ko', text: song.lyrics.korean };
  const lane = lib.readRecentLyricHistory(song.lyricGenerationHistoryV1).ko;
  const original = lib.musicNoteLyricOriginalToggleEntry(lane, current);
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
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko').id, 'late', 'selected 자신 = 원본 미확정');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lane, { lang: 'ko', text: '수정본' }), null, '토글 없음(잘못된 원본 표시 금지)');
  const out = lib.setLatestMusicNoteLyricVersion({ ko: lane }, 'ko', entry('late', 500, 'ko', '수정본'), entry('next', 100, 'ko', '다음 수정'));
  assert.equal(JSON.stringify(out.ko.entries.map((x) => x.id).sort()), JSON.stringify(['late', 'next', 'orig']), '원본 후보 모두 보존');
  assert.ok(out.ko.entries.find((x) => x.id === 'next').at > 1000, '새 entry 는 레인 최댓값보다 뒤로 기록');
});

test('C1: 정상 시계에서 selected 가 가장 오래된 entry 인 stale 병합도 원본은 a 이고 후퇴하지 않는다', () => {
  const lane = { entries: [entry('a', 1, 'ko', 'A'), entry('b', 2, 'ko', 'B')], selectedId: 'a' };
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko', { lang: 'ko', text: 'A' }).id, 'a');
  // 실제 병합 경로: canonical 은 단일 entry a(selected), 오래된 쪽 기기는 [a, b(selected b)] — selectIncoming=false(stale).
  const canonical = { ko: { entries: [entry('a', 1, 'ko', 'A')], selectedId: 'a' } };
  const incoming = { ko: { entries: [entry('a', 1, 'ko', 'A'), entry('b', 2, 'ko', 'B')], selectedId: 'b' } };
  const stale = lib.mergeRecentLyricHistory(canonical, incoming, false).ko;
  assert.equal(stale.selectedId, 'a');
  assert.equal(lib.musicNoteLyricOriginalEntry(stale, 'ko', { lang: 'ko', text: 'A' }).id, 'a');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(stale, { lang: 'ko', text: 'A' }), null, '원본=현재 → 토글 없음');
  const fresh = lib.mergeRecentLyricHistory(canonical, incoming, true).ko;
  assert.equal(lib.musicNoteLyricOriginalEntry(fresh, 'ko', { lang: 'ko', text: 'B' }).id, 'a', '정상 병합은 원본 a, 수정본 b');
  // 이 상태에서 저장해도 a 는 삭제·교체되지 않고 이후 원본이 a 로 유지된다.
  const saved = lib.setLatestMusicNoteLyricVersion({ ko: stale }, 'ko', entry('a', 1, 'ko', 'A'), entry('c', 3, 'ko', 'C')).ko;
  assert.equal(JSON.stringify(saved.entries.map((x) => x.id)), JSON.stringify(['a', 'b', 'c']));
  assert.equal(lib.musicNoteLyricOriginalEntry(saved, 'ko', { lang: 'ko', text: 'C' }).id, 'a');
});

test('C2: 3개 이상 누적/기기 분기 병합 + 시계 역전은 중간 entry 를 원본으로 오판하지 않고 모두 보존한다', () => {
  const a = { entries: [entry('c', 300, 'ko', 'C'), entry('b', 500, 'ko', 'B'), entry('a', 1000, 'ko', 'A')], selectedId: 'c' };
  assert.notEqual(lib.musicNoteLyricOriginalEntry(a, 'ko', { lang: 'ko', text: 'C' }).id, 'b', '이전: b 오판');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(a, { lang: 'ko', text: 'C' }), null, '추측 원본으로 토글/재생성하지 않는다');
  // 기기 분기 병합: 서로 다른 기기의 entry 합집합. selected 는 한쪽 기기의 최신일 뿐 전체 최댓값이 아니다.
  const deviceA = { ko: { entries: [entry('o', 1000, 'ko', 'O')], selectedId: 'o' } };
  const deviceB = { ko: { entries: [entry('o', 1000, 'ko', 'O'), entry('e1', 500, 'ko', 'E1'), entry('e2', 300, 'ko', 'E2')], selectedId: 'e2' } };
  const merged = lib.mergeRecentLyricHistory(deviceA, deviceB, true).ko;
  assert.equal(merged.selectedId, 'e2');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(merged, { lang: 'ko', text: 'E2' }), null);
  assert.notEqual(lib.musicNoteLyricOriginalEntry(merged, 'ko').id, 'e1');
  // 저장해도 어느 entry 도 삭제되지 않는다.
  const out = lib.setLatestMusicNoteLyricVersion({ ko: merged }, 'ko', entry('e2', 300, 'ko', 'E2'), entry('e3', 100, 'ko', 'E3')).ko;
  assert.equal(JSON.stringify(out.entries.map((x) => x.id).sort()), JSON.stringify(['e1', 'e2', 'e3', 'o']));
});

test('C2/C3: 새로 쓰는 데이터는 시계가 계속 역전돼도 언어 전환 왕복 후에도 최초 원본이 유지된다', () => {
  let h = { foreign: { entries: [entry('o', 1000, 'en', 'orig en')], selectedId: 'o' } };
  const step = (before, after) => { h = lib.setLatestMusicNoteLyricVersion(h, 'foreign', before, after); return h.foreign; };
  const m = step(entry('x', 1, 'en', 'orig en'), entry('m', 500, 'en', 'edit en'));
  assert.equal(lib.musicNoteLyricOriginalEntry(m, 'en').id, 'o');
  const j = step(entry('x', 1, 'en', 'edit en'), entry('j', 100, 'ja', '日本語'));
  assert.equal(lib.musicNoteLyricOriginalEntry(j, 'ja').id, 'j');
  assert.equal(lib.musicNoteLyricOriginalEntry(j, 'en'), null, '언어 전환 후 이전 언어는 selected 신호가 없어 at 만으로 확정하지 않음');
  const n = step(entry('x', 1, 'ja', '日本語'), entry('n', 50, 'en', 'again en'));
  assert.equal(lib.musicNoteLyricOriginalEntry(n, 'en').id, 'o', '왕복 후 최초 원본 유지');
  assert.equal(lib.musicNoteLyricOriginalEntry(n, 'ja').id, 'j');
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

test('selected 가 현재 가사와 다르면(레인 밖 변경) 최신 신호로 쓰지 않고 at 보조 판정을 쓴다', () => {
  const lane = { entries: [entry('a', 1, 'ko', '기록된 가사')], selectedId: 'a' };
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko', { lang: 'ko', text: '레인 밖에서 바뀐 가사' }).id, 'a');
  // 단일 entry 는 selected 라도 원본이다(원본=현재면 토글 없음).
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko', { lang: 'ko', text: '기록된 가사' }).id, 'a');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lane, { lang: 'ko', text: '기록된 가사' }), null);
});

test('기존 다중 버전: 시계 정상이면 가장 이른 entry 가 원본, selected 제외 후 보조 at 판정', () => {
  const lane = { entries: [entry('a', 1, 'ko', 'v1'), entry('b', 2, 'ko', 'v2'), entry('c', 3, 'ko', 'v3')], selectedId: 'c' };
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko', { lang: 'ko', text: 'v3' }).id, 'a');
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko', { lang: 'ko', text: 'v2' }).id, 'a', 'selected 불일치 → at 보조');
});

test('외국어 카드: 언어를 바꿔 생성해도 다른 언어의 원본은 건드리지 않고 같은 언어의 수정본만 교체한다', () => {
  const lane = { entries: [entry('a', 1, 'en', 'orig en'), entry('b', 2, 'en', 'new en')], selectedId: 'b' };
  const out = lib.setLatestMusicNoteLyricVersion({ foreign: lane }, 'foreign', entry('b', 2, 'en', 'new en'), entry('c', 3, 'en', 'newer en'));
  assert.equal(JSON.stringify(out.foreign.entries.map((x) => x.id)), JSON.stringify(['a', 'c']));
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
