import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const load = (path) => {
  const out = ts.transpileModule(read(path), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  runInNewContext(out, { module, exports: module.exports, Object, Number, String, Boolean, Array });
  return module.exports;
};
const lib = load('src/lib/musicNoteTitleRevision.ts');

test('알려진 revision 과 서버 확정 revision 을 구분한다(요약 행에는 필드 없음 = 알 수 없음)', () => {
  assert.equal(lib.readKnownMusicNoteTitleRevision({ titleRevision: 3 }), 3);
  assert.equal(lib.readKnownMusicNoteTitleRevision({}), undefined);
  assert.equal(lib.readKnownMusicNoteTitleRevision({ titleRevision: '3' }), undefined);
  assert.equal(lib.readKnownMusicNoteTitleRevision({ titleRevision: -1 }), undefined);
  assert.equal(lib.readServerMusicNoteTitleRevision({}), 0);
  assert.equal(lib.readServerMusicNoteTitleRevision({ titleRevision: 4 }), 4);
});

test('제목 키가 있는 patch 만 base+1 을 싣고 비제목 patch 는 그대로다', () => {
  assert.deepEqual({ ...lib.withNextMusicNoteTitleRevision({ title: 'B' }, 2) }, { title: 'B', titleRevision: 3 });
  assert.deepEqual({ ...lib.withNextMusicNoteTitleRevision({ koreanTitle: '' , memo: 'm' }, 0) }, { koreanTitle: '', memo: 'm', titleRevision: 1 });
  assert.deepEqual({ ...lib.withNextMusicNoteTitleRevision({ memo: 'm' }, 5) }, { memo: 'm' });
  assert.equal(lib.hasMusicNoteTitleRevisionKeys({ displayGenre: null }), true);
});

test('혼합 patch 분리: 제목 키와 나머지를 나누고 revision 은 어느 쪽에도 넣지 않는다', () => {
  const { title, rest } = lib.splitMusicNoteTitlePatch({ title: 'T', englishTitle: 'E', memo: 'm', titleRevision: 9 });
  assert.deepEqual({ ...title }, { title: 'T', englishTitle: 'E' });
  assert.deepEqual({ ...rest }, { memo: 'm' });
});

test('거절 분류: 반영됨(ACK 유실) / 충돌(다른 저장이 먼저 승인) / revision 무관 거절', () => {
  const sent = { title: 'X', koreanTitle: 'X' };
  // 서버 revision 이 base(4)를 넘고 값이 같다 → 우리 값이 이미 반영됨
  assert.equal(lib.classifyMusicNoteTitleDenial({ title: 'X', koreanTitle: 'X', titleRevision: 5 }, sent, 4), 'applied');
  // 서버 revision 이 base 를 넘고 값이 다르다 → 다른 기기가 먼저 승인
  assert.equal(lib.classifyMusicNoteTitleDenial({ title: 'Z', koreanTitle: 'Z', titleRevision: 5 }, sent, 4), 'conflict');
  // revision 이 base 그대로 → Rules 거절 원인이 revision 이 아니다(인증·권한·네트워크)
  assert.equal(lib.classifyMusicNoteTitleDenial({ title: 'A', koreanTitle: 'A', titleRevision: 4 }, sent, 4), 'unchanged');
  assert.equal(lib.classifyMusicNoteTitleDenial({ title: 'X', koreanTitle: 'X', titleRevision: 4 }, sent, 4), 'unchanged');
  assert.equal(lib.classifyMusicNoteTitleDenial(null, sent, 4), 'unchanged');
  // revision 필드가 없던 문서(0)에서 다른 기기가 처음 저장(1): base 0 → 충돌
  assert.equal(lib.classifyMusicNoteTitleDenial({ title: 'Z', koreanTitle: 'Z', titleRevision: 1 }, sent, 0), 'conflict');
});

test('거절 사유 판별은 permission-denied 와 호출부 표식만 후보로 본다', () => {
  assert.equal(lib.isMusicNoteTitleRevisionDenial({ code: 'permission-denied' }), true);
  assert.equal(lib.isMusicNoteTitleRevisionDenial({ code: 'firestore/permission-denied' }), true);
  assert.equal(lib.isMusicNoteTitleRevisionDenial({ musicNoteTitleRevisionDenied: true }), true);
  assert.equal(lib.isMusicNoteTitleRevisionDenial({ code: 'unavailable' }), false);
  assert.equal(lib.isMusicNoteTitleRevisionDenial(new Error('x')), false);
});

test('배포 단계 스위치는 기본 false 이고 켜기 전에는 기존 quiet 창이 그대로다', () => {
  const guarded = read('src/lib/musicNoteGuardedDraft.ts');
  assert.match(guarded, /export const MUSIC_NOTE_TITLE_REVISION_RULES_ENFORCED: boolean = false;/);
  assert.match(guarded, /MUSIC_NOTE_TITLE_REVISION_RULES_ENFORCED&&Number\.isSafeInteger\(receipt\.snapshot\?\.baseTitleRevision\)/);
  assert.match(guarded, /nowMs-Number\(receipt\.sentAtMs\)>=MUSIC_NOTE_SENDING_QUIET_MS\|\|isRevisionProtectedMusicNoteTitleReceipt\(receipt\)/);
});

test('재실행 정산: 곡 단위 재평가만 남고 전체 목록 재순회 타이머는 없다', () => {
  const page = read('src/pages/FavoritesPage.tsx');
  assert.match(page, /const recoverOne = async \(draft: any\)/);
  assert.match(page, /void recoverOne\(draft\)\.catch/);
  assert.doesNotMatch(page, /window\.setTimeout\(\(\) => \{ recoveryTimers\.delete\(timer\); if \(!recoveryCancelled\) void runRestartRecovery\(\)/);
});

test('정상 저장은 base 를 들고 가는 W1, 알 수 없을 때만 1회 읽기 — 호출 구조 확인', () => {
  const app = read('src/App.tsx');
  assert.match(app, /titleRevisionBase = titleRevisionBaseArg \?\? readKnownMusicNoteTitleRevision\(currentFavorite\) \?\? \(source \? 0 : undefined\);/);
  assert.match(app, /sanitizedUpdates = sanitizeForFirestore\(\{ \.\.\.sanitizedUpdates, \[MUSIC_NOTE_TITLE_REVISION_FIELD\]: titleRevisionBase \+ 1 \}\);/);
  const fence = read('functions/src/musicNotePrivateLyricSaveP0.ts');
  assert.match(fence, /updates\.titleRevision = currentRevision \+ 1;/);
});
