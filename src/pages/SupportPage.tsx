import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, Pin, Search } from 'lucide-react';
import { SUPPORT_CATEGORIES, type SupportCategory, type SupportContent } from '../data/supportContent';
import { playPageFade } from '../lib/pageFade';
import {
  SUPPORT_TABS,
  filterSupportFaqs,
  parseSupportTab,
  sortSupportNotices,
  type SupportTab,
} from '../lib/supportContent';
import { supportContentSource } from '../services/supportContentSource';
import { SUPPORT_INQUIRY_ENABLED } from '../constants/supportInquiry';

// 문의 기능이 꺼져 있으면 작성·내역 코드는 빌드에 들어가지 않는다.
const SupportInquiryPanelLazy = SUPPORT_INQUIRY_ENABLED
  ? React.lazy(() => import('../components/support/SupportInquiryPanel'))
  : null;

const TAB_LABELS: Record<SupportTab, string> = {
  faq: 'FAQ',
  notice: '공지',
  inquiry: '1:1 문의',
};

const CARD = 'rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)]';
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffbb22]';
const SELECTED = 'soridraw-selected-strong bg-[#FFB400]';
const IDLE = 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]';

/** 접힌 내용은 inert 라 키보드·화면낭독 대상이 아니다. 펼침은 로컬 상태만 바꾼다(R0/W0). */
function AccordionItem({ id, heading, children }: { id: string; heading: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const buttonId = `support-${id}-button`;
  const panelId = `support-${id}-panel`;
  return (
    <li className={CARD}>
      <h2>
        <button
          type="button"
          id={buttonId}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((current) => !current)}
          className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left ${FOCUS}`}
        >
          <span className="min-w-0 flex-1">{heading}</span>
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </h2>
      <div
        className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
      >
        <div className="min-h-0 overflow-hidden" id={panelId} role="region" aria-labelledby={buttonId} inert={!open}>
          <p className="whitespace-pre-line break-keep px-4 pb-4 text-sm font-medium leading-6 text-[var(--text-secondary)]">
            {children}
          </p>
        </div>
      </div>
    </li>
  );
}

export default function SupportPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseSupportTab(searchParams.get('tab'));
  const [content, setContent] = useState<SupportContent>(() => supportContentSource.getSnapshot());
  const [category, setCategory] = useState<SupportCategory | null>(null);
  const [query, setQuery] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<SupportTab, HTMLButtonElement | null>>>({});
  const previousTabRef = useRef(tab);

  useEffect(() => {
    let active = true;
    // 실패하면 이미 그려 둔 값을 그대로 둔다.
    supportContentSource.load().then((next) => { if (active) setContent(next); }, () => undefined);
    return () => { active = false; };
  }, []);

  // 탭이 실제로 바뀐 때만 본문을 페이드한다(첫 진입은 PageFade 담당). '화면 전환' 배율과 동작 줄이기를 따른다.
  React.useLayoutEffect(() => {
    if (previousTabRef.current === tab) return;
    previousTabRef.current = tab;
    if (panelRef.current) playPageFade([panelRef.current]);
  }, [tab]);

  const selectTab = (next: SupportTab) => {
    setSearchParams(next === 'faq' ? {} : { tab: next }, { replace: true });
  };

  const handleTabKeyDown = (event: React.KeyboardEvent) => {
    // Alt+←(뒤로 가기) 같은 브라우저 단축키는 가로채지 않는다.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const index = SUPPORT_TABS.indexOf(tab);
    const last = SUPPORT_TABS.length - 1;
    const nextIndex = event.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : event.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
        : event.key === 'Home' ? 0
          : event.key === 'End' ? last
            : null;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = SUPPORT_TABS[nextIndex];
    selectTab(next);
    tabRefs.current[next]?.focus();
  };

  const faqs = filterSupportFaqs(content.faqs, category, query);
  const notices = sortSupportNotices(content.notices);

  return (
    <main data-soridraw-account-page=""
      data-soridraw-support-page="true"
      className="min-h-screen bg-[var(--bg-primary)] px-3 pt-24 pb-16 text-[var(--text-primary)] sm:px-6"
    >
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <header>
          <h1 className="text-2xl font-black">고객지원</h1>
          <p className="mt-1 break-keep text-sm font-medium text-[var(--text-secondary)]">자주 묻는 질문과 공지를 확인하세요.</p>
        </header>

        <div role="tablist" aria-label="고객지원" onKeyDown={handleTabKeyDown} className="grid grid-cols-3 gap-1.5">
          {SUPPORT_TABS.map((item) => (
            <button
              key={item}
              ref={(node) => { tabRefs.current[item] = node; }}
              type="button"
              role="tab"
              id={`support-tab-${item}`}
              aria-selected={tab === item}
              aria-controls="support-tabpanel"
              tabIndex={tab === item ? 0 : -1}
              onClick={() => selectTab(item)}
              className={`min-h-11 rounded-xl px-2 py-2 text-sm font-black transition-colors ${FOCUS} ${tab === item ? SELECTED : IDLE}`}
            >
              {TAB_LABELS[item]}
              {item === 'inquiry' && !SUPPORT_INQUIRY_ENABLED && <small className="block text-[11px] font-bold opacity-70">준비 중</small>}
            </button>
          ))}
        </div>

        <div
          ref={panelRef}
          role="tabpanel"
          id="support-tabpanel"
          aria-labelledby={`support-tab-${tab}`}
          className="space-y-3"
        >
          {content.isProvisional && tab !== 'inquiry' && (
            <p data-soridraw-support-provisional="true" className="break-keep text-xs font-bold text-[var(--text-secondary)]">
              임시 안내(디렉터 확인 전)입니다. 내용은 바뀔 수 있습니다.
            </p>
          )}
          {tab === 'faq' && (
            <>
              <label className={`flex h-11 items-center gap-2 px-3.5 ${CARD}`}>
                <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                <span className="sr-only">FAQ 검색</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="FAQ 검색"
                  className="min-w-0 flex-1 bg-transparent text-base font-medium text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)] sm:text-sm"
                />
              </label>

              <div role="group" aria-label="FAQ 분류" className="flex flex-wrap gap-1.5">
                {[null, ...SUPPORT_CATEGORIES].map((item) => (
                  <button
                    key={item || 'all'}
                    type="button"
                    aria-pressed={category === item}
                    onClick={() => setCategory(item)}
                    className={`min-h-9 rounded-full px-3.5 text-xs font-black transition-colors ${FOCUS} ${category === item ? SELECTED : IDLE}`}
                  >
                    {item || '전체'}
                  </button>
                ))}
              </div>

              <p className="sr-only" role="status">검색 결과 {faqs.length}건</p>
              {faqs.length === 0 ? (
                <p className="py-10 text-center text-sm font-medium text-[var(--text-secondary)]">조건에 맞는 질문이 없습니다.</p>
              ) : (
                <ul className="space-y-2">
                  {faqs.map((faq) => (
                    <React.Fragment key={faq.id}>
                      <AccordionItem
                        id={faq.id}
                        heading={(
                          <>
                            <span className="block text-[11px] font-bold text-[var(--text-secondary)]">{faq.category}</span>
                            <span className="block break-keep text-sm font-black">{faq.question}</span>
                          </>
                        )}
                      >
                        {faq.answer}
                      </AccordionItem>
                    </React.Fragment>
                  ))}
                </ul>
              )}

              <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-4 ${CARD}`}>
                <p className="break-keep text-sm font-bold text-[var(--text-secondary)]">원하는 답을 찾지 못하셨나요?</p>
                <button
                  type="button"
                  onClick={() => {
                    selectTab('inquiry');
                    tabRefs.current.inquiry?.focus();
                  }}
                  className={`min-h-11 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] px-4 text-sm font-black ${FOCUS}`}
                >
                  문의하기
                </button>
              </div>
            </>
          )}

          {tab === 'notice' && notices.length === 0 && (
            <p className="py-10 text-center text-sm font-medium text-[var(--text-secondary)]">게시된 공지가 없습니다.</p>
          )}

          {tab === 'notice' && (
            <ul className="space-y-2">
              {notices.map((notice) => (
                <React.Fragment key={notice.id}>
                  <AccordionItem
                    id={notice.id}
                    heading={(
                      <>
                        <span className="flex items-center gap-2 text-[11px] font-bold text-[var(--text-secondary)]">
                          {notice.pinned && (
                            <span className="inline-flex items-center gap-1 font-black text-[var(--text-primary)]">
                              <Pin aria-hidden="true" className="h-3 w-3" />
                              중요
                            </span>
                          )}
                          <time dateTime={notice.publishedOn}>{notice.publishedOn.replaceAll('-', '.')}</time>
                        </span>
                        <span className="block break-keep text-sm font-black">{notice.title}</span>
                      </>
                    )}
                  >
                    {notice.body}
                  </AccordionItem>
                </React.Fragment>
              ))}
            </ul>
          )}

          {tab === 'inquiry' && SupportInquiryPanelLazy && (
            <React.Suspense fallback={<p role="status" className="py-10 text-center text-sm font-medium text-[var(--text-secondary)]">불러오는 중…</p>}>
              <SupportInquiryPanelLazy />
            </React.Suspense>
          )}

          {/* 공개 전에는 입력란·전송 버튼을 두지 않는다. */}
          {tab === 'inquiry' && !SupportInquiryPanelLazy && (
            <div className={`px-5 py-12 text-center ${CARD}`}>
              <h2 className="text-base font-black">1:1 문의는 준비 중입니다</h2>
              <p className="mx-auto mt-2 max-w-sm break-keep text-sm font-medium leading-6 text-[var(--text-secondary)]">
                아직 문의를 접수하지 않습니다. 준비되면 이 화면에서 안내합니다.
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
