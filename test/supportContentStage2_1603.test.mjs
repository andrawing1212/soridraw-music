// #1603 고객지원 2단계: 문서 형식 검증, 게시 분리, 크기 검사, 캐시·fallback 판정. 실행: npx tsx --test test/supportContentStage2_1603.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { STATIC_SUPPORT_CONTENT } from '../src/data/supportContent.ts';
import {
  SUPPORT_DOC_MAX_BYTES,
  SUPPORT_DOC_WARN_BYTES,
  buildSupportDraftDoc,
  buildSupportPublicDoc,
  createSupportContentSource,
  createSupportDraft,
  findSupportPublishProblems,
  moveSupportItem,
  parsePublicSupportDoc,
  parseSupportDraftDoc,
  supportDocBytes,
} from '../src/lib/supportContent.ts';

const faq = (id, extra = {}) => ({ id, category: '계정', question: `q-${id}`, answer: `a-${id}`, ...extra });
const notice = (id, extra = {}) => ({ id, title: `t-${id}`, publishedOn: '2026-12-27', pinned: false, body: `b-${id}`, ...extra });
const draft = () => ({
  isProvisional: true,
  faqs: [faq('f1', { published: true }), faq('f2', { published: false, answer: '비공개 초안', memo: '내부 메모' })],
  notices: [notice('n1', { published: false }), notice('n2', { published: true, authorEmail: 'x@example.com' })],
});

test('게시 문서에는 게시 항목의 공개 필드만 들어간다', () => {
  const published = buildSupportPublicDoc(draft(), 3);
  assert.deepEqual(Object.keys(published).sort(), ['faqs', 'isProvisional', 'notices', 'revision', 'schema']);
  assert.deepEqual(published.faqs, [faq('f1')]);
  assert.deepEqual(published.notices, [notice('n2')]);
  assert.doesNotMatch(JSON.stringify(published), /비공개 초안|내부 메모|example\.com|"published"/);
});

test('초안 문서는 비공개 항목을 보존하고 알 수 없는 필드는 버린다', () => {
  const doc = buildSupportDraftDoc(draft(), 3);
  assert.doesNotMatch(JSON.stringify(doc), /내부 메모|example\.com/);
  const parsed = parseSupportDraftDoc(doc);
  assert.equal(parsed.revision, 3);
  assert.deepEqual(parsed.draft.faqs.map((item) => item.published), [true, false]);
});

test('초안: 작성 중인 빈 칸은 유지하고, 형식을 모르면 null', () => {
  const parsed = parseSupportDraftDoc({ schema: 1, revision: 0, faqs: [faq('f', { question: '' })], notices: [] });
  assert.equal(parsed.draft.faqs.length, 1);
  assert.equal(parsed.draft.isProvisional, true);
  for (const bad of [null, {}, { schema: 2, revision: 1, faqs: [], notices: [] }, { schema: 1, revision: '1', faqs: [], notices: [] }]) {
    assert.equal(parseSupportDraftDoc(bad), null);
  }
});

test('공개 문서 검증: 잘못된 항목·중복 id 제외, 남는 것이 없으면 null', () => {
  const parsed = parsePublicSupportDoc({
    schema: 1,
    faqs: [faq('a'), faq('a'), faq('b', { category: '기타' }), faq('c', { answer: '  ' }), 'x', null],
    notices: [notice('n'), notice('m', { publishedOn: '어제' }), notice('k', { publishedOn: '2026-99-99' })],
  });
  assert.deepEqual(parsed.faqs.map((item) => item.id), ['a']);
  assert.deepEqual(parsed.notices.map((item) => item.id), ['n']);
  assert.equal(parsed.isProvisional, true);
  assert.equal(parsePublicSupportDoc({ schema: 1, isProvisional: false, faqs: [faq('a')], notices: [] }).isProvisional, false);
  for (const bad of [null, undefined, {}, [], { schema: 1, faqs: [], notices: [] }, { schema: 2, faqs: [faq('a')], notices: [] }]) {
    assert.equal(parsePublicSupportDoc(bad), null);
  }
});

test('첫 초안은 정적 임시 안내에서 시작하고 그대로 게시할 수 있다', () => {
  const initial = createSupportDraft(STATIC_SUPPORT_CONTENT);
  assert.deepEqual(findSupportPublishProblems(initial), []);
  assert.equal(initial.isProvisional, true);
  assert.deepEqual(parsePublicSupportDoc(buildSupportPublicDoc(initial, 1)), STATIC_SUPPORT_CONTENT);
});

test('빈 칸이 있는 게시 항목은 게시를 막고, 비공개 항목은 막지 않는다', () => {
  const value = { isProvisional: true, faqs: [faq('f', { question: '', published: true })], notices: [notice('n', { publishedOn: '', published: false })] };
  assert.equal(findSupportPublishProblems(value).length, 1);
  value.notices[0].published = true;
  assert.equal(findSupportPublishProblems(value).length, 2);
});

test('크기 검사는 UTF-8 바이트 기준이고 경고 500KB, 거부 700KB', () => {
  assert.equal(SUPPORT_DOC_WARN_BYTES, 500_000);
  assert.equal(SUPPORT_DOC_MAX_BYTES, 700_000);
  assert.equal(supportDocBytes('가'), 5); // 따옴표 2 + 한글 3
  const big = { isProvisional: true, faqs: [faq('f', { answer: '가'.repeat(240_000), published: true })], notices: [] };
  assert.ok(supportDocBytes(buildSupportDraftDoc(big, 1)) > SUPPORT_DOC_MAX_BYTES);
});

test('순서 이동은 경계를 넘지 않는다', () => {
  assert.deepEqual(moveSupportItem([1, 2, 3], 0, -1), [1, 2, 3]);
  assert.deepEqual(moveSupportItem([1, 2, 3], 2, 1), [1, 2, 3]);
  assert.deepEqual(moveSupportItem([1, 2, 3], 1, -1), [2, 1, 3]);
});

const publicDoc = { schema: 1, revision: 1, isProvisional: false, faqs: [faq('s')], notices: [] };
const harness = ({ cache = null, fetch } = {}) => {
  const state = { cache, reads: 0 };
  const source = createSupportContentSource({
    fallback: STATIC_SUPPORT_CONTENT,
    readCache: () => state.cache,
    writeCache: (data) => { state.cache = { data, isFresh: true }; },
    fetchPublic: async () => { state.reads += 1; return fetch(); },
  });
  return { state, source };
};

test('읽기 1회 후 캐시가 살아 있으면 다시 읽지 않는다(동시 호출 포함)', async () => {
  const { state, source } = harness({ fetch: () => publicDoc });
  assert.equal(source.getSnapshot(), STATIC_SUPPORT_CONTENT);
  const [a, b] = await Promise.all([source.load(), source.load()]);
  assert.equal(a.faqs[0].id, 's');
  assert.equal(b, a);
  assert.equal(source.getSnapshot().isProvisional, false);
  await source.load();
  assert.equal(state.reads, 1);
});

test('문서가 없거나 비어 있으면 정적 안내, 그 결과도 캐시한다', async () => {
  const { state, source } = harness({ fetch: () => null });
  assert.equal(await source.load(), STATIC_SUPPORT_CONTENT);
  assert.equal(await source.load(), STATIC_SUPPORT_CONTENT);
  assert.equal(state.reads, 1);
});

test('permission-denied 는 오류 없이 정적 안내를 쓰고 TTL 동안 다시 묻지 않는다', async () => {
  const { state, source } = harness({ fetch: () => { throw Object.assign(new Error('denied'), { code: 'permission-denied' }); } });
  assert.equal(await source.load(), STATIC_SUPPORT_CONTENT);
  await source.load();
  assert.equal(state.reads, 1);
});

test('일시 실패는 마지막 캐시를 유지하고 다음 방문에 다시 시도한다', async () => {
  const { state, source } = harness({
    cache: { data: publicDoc, isFresh: false },
    fetch: () => { throw Object.assign(new Error('offline'), { code: 'unavailable' }); },
  });
  assert.equal((await source.load()).faqs[0].id, 's');
  await source.load();
  assert.equal(state.reads, 2);
  assert.equal(state.cache.isFresh, false);
});

test('게시 직후에는 추가 읽기 없이 새 내용을 쓴다', async () => {
  const { state, source } = harness({ fetch: () => null });
  source.prime(publicDoc);
  assert.equal((await source.load()).faqs[0].id, 's');
  assert.equal(state.reads, 0);
});
