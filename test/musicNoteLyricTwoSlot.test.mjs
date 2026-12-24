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

test('시계 역전 기존 데이터: 최신 수정본 at 이 원본보다 작아도 원본/토글이 수정본으로 바뀌지 않고, 두 entry 모두 보존', () => {
  const lane = { entries: [entry('late', 500, 'ko', '수정본'), entry('orig', 1000, 'ko', '원본')], selectedId: 'late' };
  assert.equal(lib.musicNoteLyricOriginalEntry(lane, 'ko').id, 'orig');
  assert.equal(lib.musicNoteLyricOriginalToggleEntry(lane, { lang: 'ko', text: '수정본' }).id, 'orig');
  const out = lib.setLatestMusicNoteLyricVersion({ ko: lane }, 'ko', entry('late', 500, 'ko', '수정본'), entry('next', 100, 'ko', '다음 수정'));
  assert.equal(JSON.stringify(out.ko.entries.map((x) => x.id).sort()), JSON.stringify(['next', 'orig']));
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
