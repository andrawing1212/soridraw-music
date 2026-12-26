// #1603 고객지원 화면의 순수 판정. 검색·분류·정렬은 모두 기기 안에서만 한다(서버 R/W 0).
import { SUPPORT_CATEGORIES, type SupportCategory, type SupportContent, type SupportFaq, type SupportNotice } from '../data/supportContent';

export const SUPPORT_TABS = ['faq', 'notice', 'inquiry'] as const;
export type SupportTab = (typeof SUPPORT_TABS)[number];

export function parseSupportTab(value: string | null): SupportTab {
  return (SUPPORT_TABS as readonly string[]).includes(value || '') ? (value as SupportTab) : 'faq';
}

export function filterSupportFaqs(faqs: SupportFaq[], category: SupportCategory | null, query: string): SupportFaq[] {
  const needle = query.trim().toLocaleLowerCase();
  return faqs.filter((faq) => (
    (!category || faq.category === category)
    && (!needle || `${faq.question}\n${faq.answer}`.toLocaleLowerCase().includes(needle))
  ));
}

/** 중요 공지를 위에 고정하고, 그 안에서는 최신 날짜가 먼저다. */
export function sortSupportNotices(notices: SupportNotice[]): SupportNotice[] {
  return [...notices].sort((a, b) => (
    Number(b.pinned) - Number(a.pinned) || b.publishedOn.localeCompare(a.publishedOn)
  ));
}

// ---- 2단계: 공개 문서(app_settings/support_public)·초안 문서(app_settings/support_draft) 형식 ----

export const SUPPORT_SCHEMA = 1;
/** Firestore 문서 한도(1MiB)에 닿기 전에 막는다. 직렬화 JSON 의 UTF-8 바이트로 잰다. */
export const SUPPORT_DOC_WARN_BYTES = 500_000;
export const SUPPORT_DOC_MAX_BYTES = 700_000;

export type SupportDraftFaq = SupportFaq & { published: boolean };
export type SupportDraftNotice = SupportNotice & { published: boolean };
export type SupportDraft = { isProvisional: boolean; faqs: SupportDraftFaq[]; notices: SupportDraftNotice[] };
export type SupportPublicDoc = SupportContent & { schema: typeof SUPPORT_SCHEMA; revision: number };
export type SupportDraftDoc = SupportDraft & { schema: typeof SUPPORT_SCHEMA; revision: number };

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const isCategory = (value: unknown): value is SupportCategory => (SUPPORT_CATEGORIES as readonly unknown[]).includes(value);

/** 필드를 하나씩 골라 새 객체를 만든다. 문서에 다른 필드가 섞여 있어도 결과에는 남지 않는다. */
const pickFaq = (raw: Raw): SupportFaq => ({
  id: text(raw.id),
  category: isCategory(raw.category) ? raw.category : '요금·기타',
  question: text(raw.question),
  answer: text(raw.answer),
});
const pickNotice = (raw: Raw): SupportNotice => ({
  id: text(raw.id),
  title: text(raw.title),
  publishedOn: text(raw.publishedOn),
  pinned: raw.pinned === true,
  body: text(raw.body),
});

const isCompleteFaq = (faq: SupportFaq) => Boolean(faq.id && faq.question && faq.answer);
const isCompleteNotice = (notice: SupportNotice) => Boolean(notice.id && notice.title && notice.body && isDate(notice.publishedOn));

const uniqueById = <T extends { id: string }>(items: T[]): T[] => {
  const seen = new Set<string>();
  return items.filter((item) => item.id && !seen.has(item.id) && Boolean(seen.add(item.id)));
};

/** 공개 문서를 화면 값으로. 형식이 다르거나 보여 줄 항목이 없으면 null(정적 임시 안내를 쓴다). */
export function parsePublicSupportDoc(data: unknown): SupportContent | null {
  if (!isRecord(data) || data.schema !== SUPPORT_SCHEMA || !Array.isArray(data.faqs) || !Array.isArray(data.notices)) return null;
  const faqs = uniqueById(data.faqs.filter(isRecord).filter((raw) => isCategory(raw.category)).map(pickFaq).filter(isCompleteFaq));
  const notices = uniqueById(data.notices.filter(isRecord).map(pickNotice).filter(isCompleteNotice));
  if (faqs.length === 0 && notices.length === 0) return null;
  // 관리자가 명시적으로 끈 경우(false)에만 임시 안내 표시를 없앤다.
  return { isProvisional: data.isProvisional !== false, faqs, notices };
}

/** 초안 문서를 편집 값으로. 작성 중인 빈 칸은 그대로 두고, 형식을 모르는 문서는 null(덮어쓰지 않는다). */
export function parseSupportDraftDoc(data: unknown): { revision: number; draft: SupportDraft } | null {
  if (!isRecord(data) || data.schema !== SUPPORT_SCHEMA || !Array.isArray(data.faqs) || !Array.isArray(data.notices)) return null;
  if (!Number.isInteger(data.revision) || (data.revision as number) < 0) return null;
  return {
    revision: data.revision as number,
    draft: {
      isProvisional: data.isProvisional !== false,
      faqs: uniqueById(data.faqs.filter(isRecord).map((raw) => ({ ...pickFaq(raw), published: raw.published === true }))),
      notices: uniqueById(data.notices.filter(isRecord).map((raw) => ({ ...pickNotice(raw), published: raw.published === true }))),
    },
  };
}

/** 초안 문서가 아직 없을 때의 시작값: 지금 화면에 보이는 정적 임시 안내. */
export function createSupportDraft(content: SupportContent): SupportDraft {
  return {
    isProvisional: content.isProvisional,
    faqs: content.faqs.map((faq) => ({ ...faq, published: true })),
    notices: content.notices.map((notice) => ({ ...notice, published: true })),
  };
}

export function buildSupportDraftDoc(draft: SupportDraft, revision: number): SupportDraftDoc {
  return {
    schema: SUPPORT_SCHEMA,
    revision,
    isProvisional: draft.isProvisional,
    faqs: draft.faqs.map((faq) => ({ ...pickFaq(faq), published: faq.published })),
    notices: draft.notices.map((notice) => ({ ...pickNotice(notice), published: notice.published })),
  };
}

/** 게시 항목의 공개 필드만 새로 만든다. 비공개 항목과 published 표시는 공개 문서에 들어가지 않는다. */
export function buildSupportPublicDoc(draft: SupportDraft, revision: number): SupportPublicDoc {
  return {
    schema: SUPPORT_SCHEMA,
    revision,
    isProvisional: draft.isProvisional,
    faqs: draft.faqs.filter((faq) => faq.published).map(pickFaq),
    notices: draft.notices.filter((notice) => notice.published).map(pickNotice),
  };
}

/** 게시를 막아야 하는 항목. 빈 칸이 있는 게시 항목은 공개 화면에서 사라지므로 저장 전에 알려 준다. */
export function findSupportPublishProblems(draft: SupportDraft): string[] {
  return [
    ...draft.faqs.flatMap((faq, index) => (
      faq.published && !isCompleteFaq(pickFaq(faq)) ? [`FAQ ${index + 1}번: 질문과 답변을 입력해 주세요.`] : []
    )),
    ...draft.notices.flatMap((notice, index) => (
      notice.published && !isCompleteNotice(pickNotice(notice)) ? [`공지 ${index + 1}번: 제목·날짜·내용을 입력해 주세요.`] : []
    )),
  ];
}

export const supportDocBytes = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).length;

export function moveSupportItem<T>(items: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

// ---- 공개 화면의 읽기 판정: 로컬 캐시 → 공개 문서 1회 → 정적 임시 안내 ----

export type SupportContentSource = {
  /** 바로 그릴 수 있는 값(로컬 캐시 또는 정적 데이터). */
  getSnapshot(): SupportContent;
  /** 최신 값. 화면에 들어올 때 한 번만 부른다(리스너·폴링 없음). 실패해도 reject 하지 않는다. */
  load(): Promise<SupportContent>;
  /** 이 기기에서 게시한 직후 캐시를 새 공개 문서로 바꾼다(추가 읽기 없음). */
  prime(published: SupportPublicDoc): void;
};

export function createSupportContentSource(options: {
  fallback: SupportContent;
  readCache(): { data: unknown; isFresh: boolean } | null;
  writeCache(data: unknown): void;
  /** 문서가 없으면 null. */
  fetchPublic(): Promise<unknown>;
}): SupportContentSource {
  const { fallback, readCache, writeCache, fetchPublic } = options;
  let inFlight: Promise<SupportContent> | null = null;
  const resolve = (data: unknown) => parsePublicSupportDoc(data) ?? fallback;

  const fetchOnce = async (stale: unknown): Promise<SupportContent> => {
    try {
      const parsed = parsePublicSupportDoc(await fetchPublic());
      // "없음"도 캐시한다. 첫 게시 전에 방문할 때마다 읽지 않는다.
      writeCache(parsed ? { schema: SUPPORT_SCHEMA, ...parsed } : null);
      return parsed ?? fallback;
    } catch (error) {
      // Rules 가 거절하면 TTL 동안 다시 묻지 않는다. 그 밖의 실패(오프라인 등)는 다음 방문에 다시 시도한다.
      if ((error as { code?: string } | null)?.code === 'permission-denied') writeCache(stale);
      return resolve(stale);
    }
  };

  return {
    getSnapshot: () => resolve(readCache()?.data),
    load() {
      const cached = readCache();
      if (cached?.isFresh) return Promise.resolve(resolve(cached.data));
      inFlight ??= fetchOnce(cached?.data ?? null).finally(() => { inFlight = null; });
      return inFlight;
    },
    prime(published) {
      writeCache(published);
    },
  };
}
