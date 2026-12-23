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

test('부풀려진 base(서버 revision < base): inflated 로 분류하고, 증명된 같은 값만 서버 값으로 낮춘다', () => {
  const sent = { title: 'X', koreanTitle: 'X' };
  // 삭제 후 같은 ID 재생성: 서버 revision 0(필드 없음), 이 기기 base 5
  assert.equal(lib.classifyMusicNoteTitleDenial({ title: 'A', koreanTitle: 'A' }, sent, 5), 'inflated');
  // 값이 같아도 서버 revision 이 base 보다 낮으면 inflated(applied 로 오인해 base 를 이어가지 않는다)
  assert.equal(lib.classifyMusicNoteTitleDenial({ title: 'X', koreanTitle: 'X', titleRevision: 1 }, sent, 5), 'inflated');
  // 경계: 서버 == base 는 여전히 unchanged, 서버 > base 는 conflict/applied
  assert.equal(lib.classifyMusicNoteTitleDenial({ title: 'A', titleRevision: 5 }, sent, 5), 'unchanged');
  assert.equal(lib.classifyMusicNoteTitleDenial({ title: 'Z', koreanTitle: 'Z', titleRevision: 6 }, sent, 5), 'conflict');
  // 상한: 증명된 부풀린 값(5)과 같을 때만 서버 값(0)으로, 그 뒤 새로 받은 다른 승인 revision 은 그대로
  const proof = { inflated: 5, server: 0 };
  assert.equal(lib.capProvenInflatedMusicNoteTitleRevision(5, proof), 0);
  assert.equal(lib.capProvenInflatedMusicNoteTitleRevision(2, proof), 2);
  assert.equal(lib.capProvenInflatedMusicNoteTitleRevision(undefined, proof), undefined);
  assert.equal(lib.capProvenInflatedMusicNoteTitleRevision(5, undefined), 5);
});

test('거절 사유 판별은 permission-denied 와 호출부 표식만 후보로 본다', () => {
  assert.equal(lib.isMusicNoteTitleRevisionDenial({ code: 'permission-denied' }), true);
  assert.equal(lib.isMusicNoteTitleRevisionDenial({ code: 'firestore/permission-denied' }), true);
  assert.equal(lib.isMusicNoteTitleRevisionDenial({ musicNoteTitleRevisionDenied: true }), true);
  assert.equal(lib.isMusicNoteTitleRevisionDenial({ code: 'unavailable' }), false);
  assert.equal(lib.isMusicNoteTitleRevisionDenial(new Error('x')), false);
});

test('배포 단계 스위치는 Rules 강제 확인 후 ON(true)이고, 조건부 영수증만 즉시 정산하며 나머지는 기존 quiet 창이 그대로다', () => {
  const guarded = read('src/lib/musicNoteGuardedDraft.ts');
  assert.match(guarded, /export const MUSIC_NOTE_TITLE_REVISION_RULES_ENFORCED: boolean = true;/);
  assert.match(guarded, /MUSIC_NOTE_TITLE_REVISION_RULES_ENFORCED&&Number\.isSafeInteger\(receipt\.snapshot\?\.baseTitleRevision\)/);
  assert.match(guarded, /nowMs-Number\(receipt\.sentAtMs\)>=MUSIC_NOTE_SENDING_QUIET_MS\|\|isRevisionProtectedMusicNoteTitleReceipt\(receipt\)/);
});

test('재실행 정산: 곡 단위 재평가만 남고 전체 목록 재순회 타이머는 없다', () => {
  const page = read('src/pages/FavoritesPage.tsx');
  assert.match(page, /const recoverOne = async \(draft: any\)/);
  assert.match(page, /void recoverOne\(draft\)\.catch/);
  assert.doesNotMatch(page, /window\.setTimeout\(\(\) => \{ recoveryTimers\.delete\(timer\); if \(!recoveryCancelled\) void runRestartRecovery\(\)/);
});

test('승인 revision 증거: 더 높은 revision 만 받고, 낮은 revision(오래된 캐시·순서 역전)은 제목 값과 함께 통째로 무시한다', () => {
  const prior = { id: 's', title: 'Z', koreanTitle: 'Z', englishTitle: '', titleRevision: 5, memo: 'm' };
  // 높은 revision: 그대로 받는다(제목 값과 revision 한 쌍)
  const higher = { id: 's', title: 'Q', koreanTitle: 'Q', titleRevision: 6 };
  assert.equal(lib.reconcileMusicNoteTitleEvidence(prior, higher), higher);
  // 같은 revision: 그대로(다른 필드 병합은 기존 규칙)
  const same = { id: 's', memo: 'm2', titleRevision: 5 };
  assert.equal(lib.reconcileMusicNoteTitleEvidence(prior, same), same);
  // 낮은 revision: 제목 키와 revision 이 함께 사라진다. 비제목 필드는 남는다.
  const stale = lib.reconcileMusicNoteTitleEvidence(prior, { id: 's', title: 'OLD', koreanTitle: 'OLD', englishTitle: 'o', displayGenre: 'g', titleRevision: 4, memo: 'late' });
  assert.deepEqual({ ...stale }, { id: 's', memo: 'late' });
  // revision 을 모르는 행(Catalog 요약·미리보기·구버전)은 base 를 올리지도 내리지도 못한다
  const unknown = { id: 's', title: 'Preview', koreanTitle: 'Preview' };
  assert.equal(lib.reconcileMusicNoteTitleEvidence(prior, unknown), unknown);
  // 이미 가진 행이 revision 을 모르면 들어온 값을 그대로 받는다
  const incoming = { id: 's', title: 'N', titleRevision: 2 };
  assert.equal(lib.reconcileMusicNoteTitleEvidence({ id: 's', title: 'A' }, incoming), incoming);
});

test('통째 대체 신호(RTDB update): 낮은 revision 은 제목 쌍과 최신성을 지키고, revision 을 모르는 신호는 기존 revision 을 지우지 않는다', () => {
  const prior = { id: 's', title: 'Z', koreanTitle: 'Z', englishTitle: '', titleRevision: 5, updatedAtMs: 9000 };
  // 낮은 revision(순서 역전): 제목·revision 은 기존 쌍 유지, 비제목 필드는 들어온 값, updatedAtMs 는 큰 값
  const stale = lib.keepHigherMusicNoteTitleEvidence(prior, { id: 's', title: 'OLD', koreanTitle: 'OLD', englishTitle: 'o', titleRevision: 4, updatedAtMs: 1500, isLocked: true });
  assert.deepEqual({ ...stale }, { id: 's', title: 'Z', koreanTitle: 'Z', englishTitle: '', titleRevision: 5, updatedAtMs: 9000, isLocked: true });
  // 높은 revision: 그대로
  const higher = { id: 's', title: 'Q', koreanTitle: 'Q', titleRevision: 6, updatedAtMs: 9500 };
  assert.equal(lib.keepHigherMusicNoteTitleEvidence(prior, higher), higher);
  // revision 을 모르는 신호 + 같은 제목(비제목 저장): 기존 revision 이어받기
  assert.equal(lib.keepHigherMusicNoteTitleEvidence(prior, { id: 's', title: 'Z', koreanTitle: 'Z', englishTitle: '', isLocked: true }).titleRevision, 5);
  // revision 을 모르는 확정 신호가 제목을 바꿨다(구버전 쓰기): 이어받지 않는다 = 알 수 없음
  assert.equal(lib.keepHigherMusicNoteTitleEvidence(prior, { id: 's', title: 'Old-client', koreanTitle: 'Old-client', englishTitle: '' }).titleRevision, undefined);
  // 미확정 미리보기(제목이 달라도 승인 revision 은 그대로): 이어받는다
  assert.equal(lib.keepHigherMusicNoteTitleEvidence(prior, { id: 's', title: 'Preview', koreanTitle: 'Preview', englishTitle: '' }, true).titleRevision, 5);
  // 기존 행이 revision 을 모르면 아무것도 만들어내지 않는다
  assert.equal(lib.keepHigherMusicNoteTitleEvidence({ id: 's', title: 'A' }, { id: 's', title: 'A' }, true).titleRevision, undefined);
});

test('승인 revision 증거는 확정된 쓰기 뒤의 신호(update·restore·save)에서만 받는다 — 미리보기는 제외', () => {
  for (const op of ['update', 'restore', 'save']) assert.equal(lib.isMusicNoteTitleEvidenceOperation(op), true, op);
  for (const op of ['detail-preview', 'heart-preview-save', 'heart-preview-unsave', 'suno-media-preview', 'edit-preview', 'structure-update', 'shared-note-save', '', undefined])
    assert.equal(lib.isMusicNoteTitleEvidenceOperation(op), false, String(op));
});

test('상세 합성: 상세 본문이 목록 행보다 낡았으면 revision 을 비워 서버 1회 확인에 맡긴다(낡은 제목에 높은 base 금지)', () => {
  // 상세 본문(실제 문서)은 필드가 없으면 0
  assert.equal(lib.resolveHydratedMusicNoteTitleRevision({}, { id: 's' }), 0);
  assert.equal(lib.resolveHydratedMusicNoteTitleRevision({ titleRevision: 5 }, { titleRevision: 5 }), 5);
  // 행이 더 낮거나 모르면 상세 값
  assert.equal(lib.resolveHydratedMusicNoteTitleRevision({ titleRevision: 5 }, { titleRevision: 3 }), 5);
  assert.equal(lib.resolveHydratedMusicNoteTitleRevision({ titleRevision: 5 }, {}), 5);
  // 행이 더 높다 = 다른 기기의 승인 저장을 RTDB 로 이미 받았는데 상세 본문(캐시)은 낡았다 → 알 수 없음
  assert.equal(lib.resolveHydratedMusicNoteTitleRevision({ titleRevision: 5 }, { titleRevision: 6 }), undefined);
  assert.equal(lib.resolveHydratedMusicNoteTitleRevision({}, { titleRevision: 1 }), undefined);
});

test('증거 전달 구조: 요약 키에 titleRevision, 미리보기 신호에는 싣지 않고 수신 쪽도 한 번 더 뗀다', () => {
  assert.match(read('src/lib/userDataEngine.ts'), /'title', 'koreanTitle', 'englishTitle', 'genre', 'appliedKeywords', 'searchTokens',\n[^\n]*\n  'titleRevision',/);
  const sync = read('src/services/userDomainSyncService.ts');
  assert.match(sync, /!isMusicNoteTitleEvidenceOperation\(context\.operation\)\) delete projectedItem\[MUSIC_NOTE_TITLE_REVISION_FIELD\]/);
  const app = read('src/App.tsx');
  assert.match(app, /isMusicNoteTitleEvidenceOperation\(normalizedOperation\) \|\| !\(MUSIC_NOTE_TITLE_REVISION_FIELD in item\)/);
  assert.match(app, /reconcileMusicNoteTitleEvidence\(prior, item\)/);
  assert.match(app, /keepHigherMusicNoteTitleEvidence\(previousItem, mergedIncomingItem, !isMusicNoteTitleEvidenceOperation\(normalizedOperation\)\)/);
  const page = read('src/pages/FavoritesPage.tsx');
  assert.match(page, /resolveHydratedMusicNoteTitleRevision\(detail, song\)/);
  assert.match(page, /titleRevisionProvenInflatedRef\.current\.set\(draftConflictKey\(uid, id\), \{ inflated: baseRevision/);
  assert.match(page, /capProvenInflatedMusicNoteTitleRevision\(readKnownMusicNoteTitleRevision\(currentSong\), inflationProof\)/);
  // 상세를 연 뒤 RTDB 로 더 높은 revision 을 받았으면 화면의 곡 값을 base 로 쓴다(낡은 상세 기준에 묶이지 않는다)
  assert.match(page, /visibleTitleRevision !== undefined && visibleTitleRevision > baselineTitleRevision \? visibleTitleRevision : baselineTitleRevision/);
});

test('Explore 공개 제목 저장은 방금 읽은 원본의 revision 을 base 로 명시하고 revision 거절을 일반 실패와 구분해 안내한다', () => {
  const explore = read('src/pages/ExplorePage.tsx');
  assert.match(explore, /updateFavorite\(sourceId,updates,undefined,latest,undefined,readServerMusicNoteTitleRevision\(latest\)\)/);
  assert.match(explore, /musicNoteTitleRevisionDenied\?:unknown\}\|null\)\?\.musicNoteTitleRevisionDenied===true/);
});

test('base 인자 없던 공개곡 직접 제목 저장도 상한 base 를 쓰고 거절 시 같은 서버 1회 분류·성공 시 증명 삭제를 거친다', () => {
  const page = read('src/pages/FavoritesPage.tsx');
  assert.match(page, /capProvenInflatedMusicNoteTitleRevision\(readKnownMusicNoteTitleRevision\(current\), titleRevisionProvenInflatedRef\.current\.get\(directTitleKey\)\)/);
  assert.match(page, /updateFavorite\(sourceId,updates,undefined,undefined,undefined,directTitleBase\)/);
  assert.match(page, /settleRejectedTitleRevisionWrite\(user\.uid, sourceId, \{ updatedAtMs: 0 \}, updates, deniedBase, writeError, true\)/);
  // 토스트 억제는 settle 이 만든 충돌 오류에만 — 그 외 거절/읽기 실패는 error.message 안내를 유지한다.
  assert.match(page, /sourceCommitted \|\| !\(error instanceof Error && error\.message === 'music-note-title-revision-conflict'\)/);
  assert.match(page, /titleRevisionProvenInflatedRef\.current\.delete\(directTitleKey\)/);
  assert.match(page, /titleRevisionProvenInflatedRef\.current\.delete\(casKey\)/);
});

test('정상 저장은 base 를 들고 가는 W1, 알 수 없을 때만 1회 읽기 — 호출 구조 확인', () => {
  const app = read('src/App.tsx');
  assert.match(app, /titleRevisionBase = titleRevisionBaseArg \?\? readKnownMusicNoteTitleRevision\(currentFavorite\) \?\? readKnownMusicNoteTitleRevision\(source\);/);
  assert.match(app, /sanitizedUpdates = sanitizeForFirestore\(\{ \.\.\.sanitizedUpdates, \[MUSIC_NOTE_TITLE_REVISION_FIELD\]: titleRevisionBase \+ 1 \}\);/);
  const fence = read('functions/src/musicNotePrivateLyricSaveP0.ts');
  assert.match(fence, /updates\.titleRevision = currentRevision \+ 1;/);
});
