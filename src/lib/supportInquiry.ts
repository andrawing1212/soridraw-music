// #1603 1:1 문의의 순수 판정: 문서 ID(일일 3건), 입력 검증, 문서 해석, 입력 보존, 답변 읽음 표시.
import { SUPPORT_CATEGORIES, type SupportCategory } from '../data/supportContent';
import {
  SUPPORT_INQUIRY_ANSWER_MAX,
  SUPPORT_INQUIRY_BODY_MAX,
  SUPPORT_INQUIRY_DAILY_SLOTS,
  SUPPORT_INQUIRY_MAX_IMAGES,
  SUPPORT_INQUIRY_TITLE_MAX,
} from '../constants/supportInquiry';

export type SupportInquiry = {
  id: string;
  ownerUid: string;
  category: SupportCategory;
  title: string;
  body: string;
  status: 'waiting' | 'answered';
  attachmentCount: number;
  createdAtMs: number;
  answer: string;
  answeredAtMs: number;
};

export type SupportInquiryInput = { category: SupportCategory; title: string; body: string };

const DAY_MS = 86_400_000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
/** 기기 시계가 KST 자정 근처에서 서버와 어긋날 수 있는 폭. */
const CLOCK_SKEW_MS = 10 * 60 * 1000;

/** Rules 의 (request.time + 9h) / 1일 과 같은 날짜번호. */
export const kstDayNumber = (ms: number): number => Math.floor((ms + KST_OFFSET_MS) / DAY_MS);

export const supportInquiryId = (uid: string, day: number, slot: number): string => `${uid}_${day}_${slot}`;

/**
 * 시도할 문서 ID 순서. 이미 아는 내 문의 ID 는 건너뛴다.
 * KST 자정 근처면 서버 날짜가 하루 다를 수 있어 인접 날짜의 빈 슬롯 1개를 마지막에 한 번 더 시도한다.
 */
export function supportInquiryIdCandidates(uid: string, nowMs: number, usedIds: Iterable<string>): string[] {
  const used = new Set(usedIds);
  const free = (day: number) => Array.from({ length: SUPPORT_INQUIRY_DAILY_SLOTS }, (_, index) => supportInquiryId(uid, day, index + 1))
    .filter((id) => !used.has(id));
  const day = kstDayNumber(nowMs);
  const today = free(day);
  // 오늘 3건을 모두 쓴 것을 알면, 자정 직후라도 전날 ID 는 서버가 거절하므로 앞선 날짜만 본다.
  const adjacent = kstDayNumber(nowMs + CLOCK_SKEW_MS) !== day ? day + 1
    : kstDayNumber(nowMs - CLOCK_SKEW_MS) !== day ? day - 1
      : null;
  return adjacent === null ? today : [...today, ...free(adjacent).slice(0, 1)];
}

/** 저장할 값으로 다듬고, 문제가 있으면 첫 안내 문구를 돌려준다. */
export function validateSupportInquiry(input: SupportInquiryInput, imageCount: number): { value: SupportInquiryInput; problem: string } {
  const value = { category: input.category, title: input.title.trim(), body: input.body.trim() };
  const problem = !(SUPPORT_CATEGORIES as readonly string[]).includes(value.category) ? '문의 유형을 골라 주세요.'
    : !value.title ? '제목을 입력해 주세요.'
      : value.title.length > SUPPORT_INQUIRY_TITLE_MAX ? `제목은 ${SUPPORT_INQUIRY_TITLE_MAX}자까지입니다.`
        : !value.body ? '내용을 입력해 주세요.'
          : value.body.length > SUPPORT_INQUIRY_BODY_MAX ? `내용은 ${SUPPORT_INQUIRY_BODY_MAX}자까지입니다.`
            : imageCount > SUPPORT_INQUIRY_MAX_IMAGES ? `스크린샷은 ${SUPPORT_INQUIRY_MAX_IMAGES}장까지입니다.`
              : '';
  return { value, problem };
}

export function validateSupportAnswer(text: string): { value: string; problem: string } {
  const value = text.trim();
  const problem = !value ? '답변을 입력해 주세요.'
    : value.length > SUPPORT_INQUIRY_ANSWER_MAX ? `답변은 ${SUPPORT_INQUIRY_ANSWER_MAX}자까지입니다.`
      : '';
  return { value, problem };
}

const toMs = (value: unknown): number => {
  const stamp = value as { toMillis?: () => number } | null | undefined;
  return typeof stamp?.toMillis === 'function' ? stamp.toMillis() : 0;
};

export function parseSupportInquiry(id: string, data: Record<string, unknown>): SupportInquiry {
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  return {
    id,
    ownerUid: text(data.ownerUid),
    category: (SUPPORT_CATEGORIES as readonly unknown[]).includes(data.category) ? data.category as SupportCategory : '요금·기타',
    title: text(data.title),
    body: text(data.body),
    status: data.status === 'answered' ? 'answered' : 'waiting',
    attachmentCount: Math.min(SUPPORT_INQUIRY_MAX_IMAGES, Math.max(0, Math.floor(Number(data.attachmentCount) || 0))),
    createdAtMs: toMs(data.createdAt),
    answer: text(data.answer),
    answeredAtMs: toMs(data.answeredAt),
  };
}

type TextStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const draftKey = (uid: string) => `soridraw_support_inquiry_draft_v1_${uid}`;

/** 전송 실패·새로고침에 대비해 글만 이 기기에 남긴다(이미지는 남기지 않는다). */
export function readSupportInquiryDraft(storage: TextStorage, uid: string): SupportInquiryInput | null {
  try {
    const parsed = JSON.parse(storage.getItem(draftKey(uid)) || 'null');
    if (!parsed || typeof parsed.title !== 'string' || typeof parsed.body !== 'string') return null;
    if (!(SUPPORT_CATEGORIES as readonly unknown[]).includes(parsed.category)) return null;
    return { category: parsed.category, title: parsed.title, body: parsed.body };
  } catch {
    return null;
  }
}

export function writeSupportInquiryDraft(storage: TextStorage, uid: string, input: SupportInquiryInput): void {
  try {
    if (!input.title && !input.body) storage.removeItem(draftKey(uid));
    else storage.setItem(draftKey(uid), JSON.stringify(input));
  } catch {}
}

export const supportAnswerSeenKey = (uid: string) => `soridraw_support_seen_answer_v1_${uid}`;

/** 답변 저장 직후에 관리자 기기 시계로 쓰는 신호가 서버의 답변 시각보다 살짝 늦을 수 있는 폭. */
const ANSWER_SIGNAL_SKEW_MS = 5 * 60 * 1000;

/**
 * 내역을 읽은 뒤의 읽음 기준. 신호가 아직 프로필 캐시에 오지 않았어도 방금 보여 준 답변은 읽음으로 쳐서,
 * 늦게 도착한 신호가 '새 답변'을 다시 띄우지 않게 한다.
 */
export function nextSupportSeen(seen: number, signalBeforeRead: number, items: Array<{ answeredAtMs: number }>): number {
  const latest = Math.max(0, ...items.map((item) => item.answeredAtMs));
  return Math.max(seen || 0, signalBeforeRead || 0, latest ? latest + ANSWER_SIGNAL_SKEW_MS : 0);
}

/** 로그아웃하면 이 기기에 남은 작성 중 문의 글을 지운다. */
export function clearSupportInquiryDrafts(storage: Pick<Storage, 'length' | 'key' | 'removeItem'>): void {
  try {
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
    keys.forEach((key) => { if (key?.startsWith(draftKey(''))) storage.removeItem(key); });
  } catch {}
}

/** users 문서의 supportAnsweredAt 신호가 이 기기에서 마지막으로 확인한 값보다 새로우면 미확인. */
export const hasUnreadSupportAnswer = (signal: unknown, seen: unknown): boolean => {
  const at = Number(signal) || 0;
  return at > 0 && at > (Number(seen) || 0);
};
