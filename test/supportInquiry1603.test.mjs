// #1603 고객지원 3단계: 공개 스위치, 슬롯 ID, 입력 검증, 이미지 압축, 입력 보존. 실행: npx tsx --test test/supportInquiry1603.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as config from '../src/constants/supportInquiry.ts';
import {
  clearSupportInquiryDrafts,
  hasUnreadSupportAnswer,
  kstDayNumber,
  nextSupportSeen,
  parseSupportInquiry,
  readSupportInquiryDraft,
  supportInquiryIdCandidates,
  validateSupportAnswer,
  validateSupportInquiry,
  writeSupportInquiryDraft,
} from '../src/lib/supportInquiry.ts';
import { canEncodeWebp, encodeSupportImage, findSupportImageProblem, fitSupportImage } from '../src/lib/supportImage.ts';

const read = (file) => fs.readFileSync(file, 'utf8');

test('문의 기능은 기본 OFF 이고, 안내 문구가 없으면 스위치를 켜도 열리지 않는다', () => {
  assert.equal(config.SUPPORT_INQUIRY_ENABLED, false);
  assert.match(read('src/constants/supportInquiry.ts'), /const SUPPORT_INQUIRY_SWITCH = false;/);
  assert.match(read('src/constants/supportInquiry.ts'), /SUPPORT_INQUIRY_SWITCH && SUPPORT_INQUIRY_PRIVACY_NOTICE\.trim\(\) !== ''/);
});

test('WebP 를 못 만드는 브라우저(PNG 반환·오류)는 첨부 불가로 판정한다', () => {
  const canvas = (result) => () => ({ width: 0, height: 0, toDataURL: () => result });
  assert.equal(canEncodeWebp(canvas('data:image/webp;base64,x')), true);
  assert.equal(canEncodeWebp(canvas('data:image/png;base64,x')), false);
  assert.equal(canEncodeWebp(() => { throw new Error('no canvas'); }), false);
});

test('읽음 기준: 방금 본 답변은 늦게 온 신호에 다시 뜨지 않고, 이후 답변은 뜬다', () => {
  const answeredAt = 1_000_000;
  const seen = nextSupportSeen(0, 0, [{ answeredAtMs: answeredAt }, { answeredAtMs: 0 }]);
  assert.equal(hasUnreadSupportAnswer(answeredAt + 2_000, seen), false);
  assert.equal(hasUnreadSupportAnswer(answeredAt + 3_600_000, seen), true);
  assert.equal(nextSupportSeen(0, 42, []), 42);
  assert.equal(nextSupportSeen(99, 42, []), 99);
});

test('로그아웃 정리: 문의 작성 글만 지운다', () => {
  const map = new Map([['soridraw_support_inquiry_draft_v1_a', '1'], ['other', '2'], ['soridraw_support_inquiry_draft_v1_b', '3']]);
  clearSupportInquiryDrafts({ get length() { return map.size; }, key: (i) => [...map.keys()][i], removeItem: (k) => map.delete(k) });
  assert.deepEqual([...map.keys()], ['other']);
});

test('OFF 일 때 작성·관리 화면은 플래그 뒤에서만 불러온다', () => {
  assert.match(read('src/pages/SupportPage.tsx'), /SUPPORT_INQUIRY_ENABLED\s*\n?\s*\? React\.lazy\(\(\) => import\('\.\.\/components\/support\/SupportInquiryPanel'\)\)/);
  assert.match(read('src/App.tsx'), /SUPPORT_INQUIRY_ENABLED \? lazy\(\(\) => import\('\.\/pages\/AdminInquiryPage'\)\) : null/);
  assert.match(read('src/components/AdminPageLayout.tsx'), /SUPPORT_INQUIRY_ENABLED \? \[\{ path: '\/admin\/inquiries'/);
});

test('리스너·폴링 없음, 첨부는 <img> 로만', () => {
  for (const file of [
    'src/services/supportInquiryService.ts', 'src/components/support/SupportInquiryPanel.tsx', 'src/pages/AdminInquiryPage.tsx',
    'src/components/support/useSupportAnswerUnread.ts', 'src/components/support/InquiryAttachments.tsx',
  ]) assert.doesNotMatch(read(file), /onSnapshot|setInterval|window\.open|dangerouslySetInnerHTML|<a\s/, file);
});

const KST_NOON = Date.parse('2026-12-27T12:00:00+09:00');

test('날짜번호는 KST 자정에 바뀐다', () => {
  const midnight = Date.parse('2026-12-28T00:00:00+09:00');
  assert.equal(kstDayNumber(midnight - 1), kstDayNumber(KST_NOON));
  assert.equal(kstDayNumber(midnight), kstDayNumber(KST_NOON) + 1);
});

test('슬롯 ID: 3개, 쓴 것은 건너뛰고, 자정 근처에서만 인접 날짜 1개를 덧붙인다', () => {
  const day = kstDayNumber(KST_NOON);
  assert.deepEqual(supportInquiryIdCandidates('u', KST_NOON, []), [`u_${day}_1`, `u_${day}_2`, `u_${day}_3`]);
  assert.deepEqual(supportInquiryIdCandidates('u', KST_NOON, [`u_${day}_1`, `u_${day}_3`]), [`u_${day}_2`]);
  const before = supportInquiryIdCandidates('u', Date.parse('2026-12-27T23:59:00+09:00'), []);
  assert.deepEqual(before.slice(3), [`u_${day + 1}_1`]);
  const after = supportInquiryIdCandidates('u', Date.parse('2026-12-27T00:01:00+09:00'), []);
  assert.deepEqual(after.slice(3), [`u_${day - 1}_1`]);
});

test('입력 검증: 다듬은 값으로 길이·분류·장수를 본다', () => {
  const ok = { category: '계정', title: ' 제목 ', body: ' 내용 ' };
  assert.deepEqual(validateSupportInquiry(ok, 2), { value: { category: '계정', title: '제목', body: '내용' }, problem: '' });
  for (const [input, count] of [
    [{ ...ok, category: '기타' }, 0], [{ ...ok, title: '  ' }, 0], [{ ...ok, title: 'a'.repeat(81) }, 0],
    [{ ...ok, body: '' }, 0], [{ ...ok, body: 'a'.repeat(2001) }, 0], [ok, 3],
  ]) assert.notEqual(validateSupportInquiry(input, count).problem, '');
  assert.notEqual(validateSupportAnswer('  ').problem, '');
  assert.notEqual(validateSupportAnswer('a'.repeat(2001)).problem, '');
  assert.equal(validateSupportAnswer(' 답 ').value, '답');
});

test('입력 보존: 저장·복원하고 비우면 지운다', () => {
  const map = new Map();
  const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
  const input = { category: '생성', title: 't', body: 'b' };
  writeSupportInquiryDraft(storage, 'u', input);
  assert.deepEqual(readSupportInquiryDraft(storage, 'u'), input);
  assert.equal(readSupportInquiryDraft(storage, 'other'), null);
  writeSupportInquiryDraft(storage, 'u', { category: '생성', title: '', body: '' });
  assert.equal(map.size, 0);
});

test('문서 해석과 새 답변 판정', () => {
  const item = parseSupportInquiry('i', { ownerUid: 'u', category: '?', attachmentCount: 9, createdAt: { toMillis: () => 5 } });
  assert.deepEqual([item.category, item.status, item.attachmentCount, item.createdAtMs, item.answeredAtMs], ['요금·기타', 'waiting', 2, 5, 0]);
  assert.equal(hasUnreadSupportAnswer(undefined, null), false);
  assert.equal(hasUnreadSupportAnswer(10, null), true);
  assert.equal(hasUnreadSupportAnswer(10, '10'), false);
});

test('이미지: 긴 변 1600px, 입력 형식·10MB 제한', () => {
  assert.deepEqual(fitSupportImage(4000, 3000), { width: 1600, height: 1200 });
  assert.deepEqual(fitSupportImage(3000, 4000), { width: 1200, height: 1600 });
  assert.deepEqual(fitSupportImage(800, 600), { width: 800, height: 600 });
  assert.equal(findSupportImageProblem({ type: 'image/png', size: 1 }), '');
  assert.notEqual(findSupportImageProblem({ type: 'image/svg+xml', size: 1 }), '');
  assert.notEqual(findSupportImageProblem({ type: 'image/jpeg', size: 10 * 1024 * 1024 + 1 }), '');
});

test('압축: 300KB 이하가 될 때까지 화질 다음 크기를 낮춘다', async () => {
  const calls = [];
  const webp = (size) => new Blob([new Uint8Array(size)], { type: 'image/webp' });
  const blob = await encodeSupportImage(4000, 4000, async (width, height, quality) => {
    calls.push([width, quality]);
    return webp(width > 1280 ? 400_000 : 100_000);
  });
  assert.equal(blob.size, 100_000);
  assert.deepEqual(calls[0], [1600, 0.82]);
  assert.deepEqual(calls.at(-1), [1280, 0.82]);
  assert.equal(calls.length, 5);
  await assert.rejects(encodeSupportImage(100, 100, async () => new Blob([], { type: 'image/png' })), /첨부할 수 없습니다/);
  await assert.rejects(encodeSupportImage(4000, 10, async () => webp(400_000)), /충분히 줄이지 못했습니다/);
});
