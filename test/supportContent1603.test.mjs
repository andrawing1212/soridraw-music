// #1603 고객지원 1단계: 검색·분류·공지 정렬·탭, 그리고 서버 호출이 없다는 계약. 실행: npx tsx --test test/supportContent1603.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SUPPORT_CATEGORIES, STATIC_SUPPORT_CONTENT } from '../src/data/supportContent.ts';
import { filterSupportFaqs, parseSupportTab, sortSupportNotices } from '../src/lib/supportContent.ts';

const { faqs, notices } = STATIC_SUPPORT_CONTENT;

test('분류 목록과 정적 데이터의 id·분류', () => {
  assert.deepEqual([...SUPPORT_CATEGORIES], ['계정', '생성', 'Music Note', 'Explore', '요금·기타']);
  const ids = [...faqs, ...notices].map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const category of SUPPORT_CATEGORIES) assert.ok(faqs.some((faq) => faq.category === category), category);
});

test('FAQ 분류·검색은 질문과 답변을 대소문자 구분 없이 본다', () => {
  assert.equal(filterSupportFaqs(faqs, null, '  ').length, faqs.length);
  assert.ok(filterSupportFaqs(faqs, '계정', '').every((faq) => faq.category === '계정'));
  assert.deepEqual(filterSupportFaqs(faqs, null, 'google').map((faq) => faq.id), ['account-login']);
  assert.deepEqual(filterSupportFaqs(faqs, '생성', 'google'), []);
});

test('중요 공지가 먼저, 그다음 최신 날짜', () => {
  const sample = [
    { id: 'a', title: '', body: '', pinned: false, publishedOn: '2026-12-02' },
    { id: 'b', title: '', body: '', pinned: true, publishedOn: '2026-11-01' },
    { id: 'c', title: '', body: '', pinned: false, publishedOn: '2026-12-03' },
  ];
  assert.deepEqual(sortSupportNotices(sample).map((n) => n.id), ['b', 'c', 'a']);
  assert.equal(sample[0].id, 'a');
});

test('확인 전 문구는 임시 안내 플래그로 화면에 표시한다', () => {
  assert.equal(STATIC_SUPPORT_CONTENT.isProvisional, true);
  assert.match(fs.readFileSync('src/pages/SupportPage.tsx', 'utf8'), /content\.isProvisional && tab !== 'inquiry'/);
});

test('알 수 없는 탭 값은 FAQ', () => {
  assert.equal(parseSupportTab(null), 'faq');
  assert.equal(parseSupportTab('x'), 'faq');
  assert.equal(parseSupportTab('inquiry'), 'inquiry');
});

test('공개 화면은 리스너·폴링·직접 쓰기가 없고 문의를 전송하지 않는다', () => {
  const read = (file) => fs.readFileSync(file, 'utf8');
  for (const file of ['src/pages/SupportPage.tsx', 'src/data/supportContent.ts', 'src/lib/supportContent.ts']) {
    assert.doesNotMatch(read(file), /from ['"](firebase|\.\.\/firebase)|\bfetch\(|onSnapshot|setInterval/, file);
  }
  assert.doesNotMatch(read('src/services/supportContentSource.ts'), /onSnapshot|setInterval|setDoc|updateDoc|addDoc|writeBatch|runTransaction|support_draft'\)/);
  assert.doesNotMatch(read('src/pages/SupportPage.tsx'), /<form|<textarea|type="submit"/);
});
