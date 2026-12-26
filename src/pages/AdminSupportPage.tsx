// #1603 고객지원 FAQ·공지 관리(appSettings 권한 전용 경로). 들어올 때 초안 1회 읽기, 저장 버튼을 누를 때만 쓴다.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Loader2, Plus, Trash2 } from 'lucide-react';
import AdminPageLayout from '../components/AdminPageLayout';
import { SUPPORT_CATEGORIES, type SupportCategory } from '../data/supportContent';
import { playPageFade } from '../lib/pageFade';
import {
  SUPPORT_DOC_MAX_BYTES,
  SUPPORT_DOC_WARN_BYTES,
  buildSupportDraftDoc,
  findSupportPublishProblems,
  moveSupportItem,
  supportDocBytes,
  type SupportDraft,
  type SupportDraftFaq,
  type SupportDraftNotice,
} from '../lib/supportContent';
import { SupportRevisionConflictError, loadSupportDraft, saveSupportContent } from '../services/supportContentAdmin';

type Section = 'faq' | 'notice';

const CARD = 'rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)]';
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffbb22]';
const FIELD = `w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] px-3 py-2.5 text-base font-medium text-[var(--text-primary)] sm:text-sm ${FOCUS}`;
const BUTTON = `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-black transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`;
const SUB_BUTTON = `${BUTTON} border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]`;
const ICON_BUTTON = `${SUB_BUTTON} w-11 !px-0`;

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};
const serialize = (draft: SupportDraft) => JSON.stringify(draft);

function ItemCard({ open, onToggle, label, title, published, index, count, onMove, onDelete, children }: {
  open: boolean;
  onToggle: () => void;
  label: string;
  title: string;
  published: boolean;
  index: number;
  count: number;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
  children: React.ReactNode;
}) {
  return (
    <li className={CARD}>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left ${FOCUS}`}
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[var(--text-secondary)]">
            <span className={`rounded-full px-2 py-0.5 font-black ${published ? 'bg-[#FFB400]/20 text-[var(--text-primary)]' : 'bg-[var(--bg-secondary)]'}`}>
              {published ? '게시' : '비공개'}
            </span>
            {label}
          </span>
          <span className="mt-1 block break-all text-sm font-black">{title || '(제목 없음)'}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="space-y-3 px-4 pb-4">
          {children}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={ICON_BUTTON} aria-label="위로 이동" disabled={index === 0} onClick={() => onMove(-1)}>
              <ArrowUp aria-hidden="true" className="h-4 w-4" />
            </button>
            <button type="button" className={ICON_BUTTON} aria-label="아래로 이동" disabled={index === count - 1} onClick={() => onMove(1)}>
              <ArrowDown aria-hidden="true" className="h-4 w-4" />
            </button>
            <button type="button" className={`${SUB_BUTTON} ml-auto !text-red-400`} onClick={onDelete}>
              <Trash2 aria-hidden="true" className="h-4 w-4" />
              삭제
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-bold text-[var(--text-secondary)]">{label}</span>
      {children}
    </label>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
      <input type="checkbox" className="h-4 w-4 accent-[#FFB400]" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

export default function AdminSupportPage() {
  const [draft, setDraft] = useState<SupportDraft | null>(null);
  const [revision, setRevision] = useState(0);
  const [savedDraft, setSavedDraft] = useState('');
  const [isNew, setIsNew] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState<'load' | 'save' | 'publish' | null>('load');
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const [section, setSection] = useState<Section>('faq');
  const [openId, setOpenId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const previousSectionRef = useRef(section);

  const load = useCallback(async () => {
    setBusy('load');
    setLoadError('');
    setNotice(null);
    try {
      const loaded = await loadSupportDraft();
      setDraft(loaded.draft);
      setRevision(loaded.revision);
      setSavedDraft(serialize(loaded.draft));
      setIsNew(loaded.isNew);
    } catch (error) {
      console.error('Support draft load failed:', error);
      setDraft(null);
      setLoadError('초안을 불러오지 못했습니다. 권한과 연결 상태를 확인해 주세요.');
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  React.useLayoutEffect(() => {
    if (previousSectionRef.current === section) return;
    previousSectionRef.current = section;
    if (listRef.current) playPageFade([listRef.current]);
  }, [section]);

  const dirty = draft !== null && serialize(draft) !== savedDraft;
  const bytes = useMemo(() => (draft ? supportDocBytes(buildSupportDraftDoc(draft, revision + 1)) : 0), [draft, revision]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const update = (next: (current: SupportDraft) => SupportDraft) => {
    setNotice(null);
    setDraft((current) => (current ? next(current) : current));
  };
  const patchFaq = (id: string, patch: Partial<SupportDraftFaq>) => update((current) => ({
    ...current,
    faqs: current.faqs.map((item) => (item.id === id ? { ...item, ...patch } : item)),
  }));
  const patchNotice = (id: string, patch: Partial<SupportDraftNotice>) => update((current) => ({
    ...current,
    notices: current.notices.map((item) => (item.id === id ? { ...item, ...patch } : item)),
  }));

  const addItem = () => {
    const id = newId(section);
    update((current) => (section === 'faq'
      ? { ...current, faqs: [{ id, category: '계정', question: '', answer: '', published: false }, ...current.faqs] }
      : { ...current, notices: [{ id, title: '', publishedOn: today(), pinned: false, body: '', published: false }, ...current.notices] }));
    setOpenId(id);
  };

  const save = async (publish: boolean) => {
    if (!draft || busy) return;
    if (publish) {
      const problems = findSupportPublishProblems(draft);
      if (problems.length > 0) {
        setNotice({ error: true, text: problems.join(' ') });
        return;
      }
      const faqCount = draft.faqs.filter((item) => item.published).length;
      const noticeCount = draft.notices.filter((item) => item.published).length;
      const lines = [
        `공개 화면에 게시합니다. FAQ ${faqCount}건, 공지 ${noticeCount}건`,
        faqCount + noticeCount === 0 ? '게시 항목이 없어 사용자에게는 앱의 기본 임시 안내가 보입니다.' : '',
        draft.isProvisional ? '' : '"임시 안내(디렉터 확인 전)" 표시를 끈 상태입니다. 확인된 문구일 때만 진행하세요.',
      ];
      if (!window.confirm(lines.filter(Boolean).join('\n\n'))) return;
    }
    setBusy(publish ? 'publish' : 'save');
    setNotice(null);
    try {
      const nextRevision = await saveSupportContent(draft, revision, publish);
      setRevision(nextRevision);
      setSavedDraft(serialize(draft));
      setIsNew(false);
      setNotice({ error: false, text: publish ? '게시했습니다. 다른 기기에는 최대 1시간 안에 보입니다.' : '초안을 저장했습니다. 공개 화면은 바뀌지 않았습니다.' });
    } catch (error) {
      console.error('Support content save failed:', error);
      const code = (error as { code?: string } | null)?.code;
      setNotice({
        error: true,
        text: error instanceof SupportRevisionConflictError ? error.message
          : code === 'permission-denied' ? '저장 권한이 없습니다(앱 설정 권한 필요).'
            : code ? '저장하지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요.'
              : (error as Error).message,
      });
    } finally {
      setBusy(null);
    }
  };

  const reload = () => {
    if (dirty && !window.confirm('저장하지 않은 변경은 사라집니다. 다시 불러올까요?')) return;
    void load();
  };

  const confirmDelete = (run: () => void) => {
    if (window.confirm('이 항목을 삭제할까요? 저장·게시를 눌러야 반영됩니다.')) run();
  };

  return (
    <AdminPageLayout title="고객지원 관리" description="FAQ와 공지를 편집합니다." stackActionsOnMobile>
      {loadError && (
        <div role="alert" className={`flex flex-wrap items-center justify-between gap-3 px-4 py-4 ${CARD}`}>
          <p className="break-keep text-sm font-bold">{loadError}</p>
          <button type="button" className={SUB_BUTTON} onClick={() => void load()}>다시 시도</button>
        </div>
      )}

      {busy === 'load' && !draft && (
        <div role="status" className="flex justify-center py-16">
          <Loader2 aria-hidden="true" className="h-8 w-8 animate-spin text-[#BBA8CA]" />
          <span className="sr-only">불러오는 중</span>
        </div>
      )}

      {draft && (
        <div data-soridraw-admin-support="true" className="mx-auto w-full max-w-3xl space-y-3">
          <div className={`space-y-3 px-4 py-4 ${CARD}`}>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={SUB_BUTTON} disabled={busy !== null || (!dirty && !isNew)} onClick={() => void save(false)}>
                {busy === 'save' ? '저장 중…' : '초안 저장'}
              </button>
              <button type="button" className={`${BUTTON} bg-[#BBA8CA] text-[#1b161d]`} disabled={busy !== null} onClick={() => void save(true)}>
                {busy === 'publish' ? '게시 중…' : '게시'}
              </button>
              <button type="button" className={SUB_BUTTON} disabled={busy !== null} onClick={reload}>다시 불러오기</button>
              {dirty && <span className="text-xs font-black text-[#FFB400]">저장하지 않은 변경</span>}
            </div>
            <p className="break-keep text-xs font-medium leading-5 text-[var(--text-secondary)]">
              추가·수정·삭제·순서·비공개 전환은 "게시"를 눌러야 공개 화면에 반영됩니다. 공개 문서는 누구나 읽을 수 있으므로 개인정보나 내부 메모를 넣지 마세요.
              {isNew && ' 저장된 초안이 없어 현재 임시 안내에서 시작했습니다.'}
            </p>
            <Check
              label='"임시 안내(디렉터 확인 전)" 표시'
              checked={draft.isProvisional}
              onChange={(isProvisional) => update((current) => ({ ...current, isProvisional }))}
            />
            {bytes > SUPPORT_DOC_WARN_BYTES && (
              <p role="alert" className="break-keep text-xs font-black text-[#FFB400]">
                초안 크기 {Math.round(bytes / 1000)}KB — {Math.round(SUPPORT_DOC_MAX_BYTES / 1000)}KB를 넘으면 저장할 수 없습니다.
              </p>
            )}
            <p role="status" className={`break-keep text-sm font-bold ${notice?.error ? 'text-red-400' : ''}`}>{notice?.text}</p>
          </div>

          <div role="group" aria-label="편집 대상" className="grid grid-cols-2 gap-1.5">
            {(['faq', 'notice'] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={section === item}
                onClick={() => setSection(item)}
                className={`${BUTTON} ${section === item ? 'soridraw-selected-strong bg-[#FFB400]' : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'}`}
              >
                {item === 'faq' ? `FAQ ${draft.faqs.length}` : `공지 ${draft.notices.length}`}
              </button>
            ))}
          </div>

          {/* 저장 중에는 편집을 잠가, 저장된 내용과 화면이 어긋나지 않게 한다. */}
          <fieldset disabled={busy !== null} className="min-w-0">
            <div ref={listRef} className="space-y-2">
              <button type="button" className={`${SUB_BUTTON} w-full`} onClick={addItem}>
                <Plus aria-hidden="true" className="h-4 w-4" />
                {section === 'faq' ? 'FAQ 추가' : '공지 추가'}
              </button>
              {section === 'notice' && (
                <p className="break-keep text-xs font-medium text-[var(--text-secondary)]">
                  공개 화면은 중요 공지 → 최신 날짜 순이며, 같은 날짜끼리는 여기의 순서를 따릅니다.
                </p>
              )}
              <ul className="space-y-2">
                {section === 'faq' && draft.faqs.map((faq, index) => (
                  <React.Fragment key={faq.id}>
                    <ItemCard
                      open={openId === faq.id}
                      onToggle={() => setOpenId(openId === faq.id ? null : faq.id)}
                      label={faq.category}
                      title={faq.question}
                      published={faq.published}
                      index={index}
                      count={draft.faqs.length}
                      onMove={(delta) => update((current) => ({ ...current, faqs: moveSupportItem(current.faqs, index, delta) }))}
                      onDelete={() => confirmDelete(() => update((current) => ({ ...current, faqs: current.faqs.filter((item) => item.id !== faq.id) })))}
                    >
                      <Field label="분류">
                        <select className={FIELD} value={faq.category} onChange={(event) => patchFaq(faq.id, { category: event.target.value as SupportCategory })}>
                          {SUPPORT_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                        </select>
                      </Field>
                      <Field label="질문">
                        <input className={FIELD} value={faq.question} onChange={(event) => patchFaq(faq.id, { question: event.target.value })} />
                      </Field>
                      <Field label="답변">
                        <textarea className={FIELD} rows={5} value={faq.answer} onChange={(event) => patchFaq(faq.id, { answer: event.target.value })} />
                      </Field>
                      <Check label="게시" checked={faq.published} onChange={(published) => patchFaq(faq.id, { published })} />
                    </ItemCard>
                  </React.Fragment>
                ))}
                {section === 'notice' && draft.notices.map((item, index) => (
                  <React.Fragment key={item.id}>
                    <ItemCard
                      open={openId === item.id}
                      onToggle={() => setOpenId(openId === item.id ? null : item.id)}
                      label={`${item.pinned ? '중요 · ' : ''}${item.publishedOn}`}
                      title={item.title}
                      published={item.published}
                      index={index}
                      count={draft.notices.length}
                      onMove={(delta) => update((current) => ({ ...current, notices: moveSupportItem(current.notices, index, delta) }))}
                      onDelete={() => confirmDelete(() => update((current) => ({ ...current, notices: current.notices.filter((other) => other.id !== item.id) })))}
                    >
                      <Field label="제목">
                        <input className={FIELD} value={item.title} onChange={(event) => patchNotice(item.id, { title: event.target.value })} />
                      </Field>
                      <Field label="날짜">
                        <input type="date" className={FIELD} value={item.publishedOn} onChange={(event) => patchNotice(item.id, { publishedOn: event.target.value })} />
                      </Field>
                      <Field label="내용">
                        <textarea className={FIELD} rows={6} value={item.body} onChange={(event) => patchNotice(item.id, { body: event.target.value })} />
                      </Field>
                      <div className="flex flex-wrap gap-x-6">
                        <Check label="게시" checked={item.published} onChange={(published) => patchNotice(item.id, { published })} />
                        <Check label="중요 고정" checked={item.pinned} onChange={(pinned) => patchNotice(item.id, { pinned })} />
                      </div>
                    </ItemCard>
                  </React.Fragment>
                ))}
              </ul>
            </div>
          </fieldset>
        </div>
      )}
    </AdminPageLayout>
  );
}
