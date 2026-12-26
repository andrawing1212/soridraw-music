// #1603 고객지원 화면의 순수 판정. 검색·분류·정렬은 모두 기기 안에서만 한다(서버 R/W 0).
import type { SupportCategory, SupportFaq, SupportNotice } from '../data/supportContent';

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
