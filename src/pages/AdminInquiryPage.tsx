// #1603 1:1 문의 관리(userManagement 권한). 들어올 때·필터를 바꿀 때 20건씩 읽고, 원문과 작성자는 바꾸지 않는다.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import AdminPageLayout from '../components/AdminPageLayout';
import InquiryAttachments from '../components/support/InquiryAttachments';
import { SUPPORT_INQUIRY_ANSWER_MAX } from '../constants/supportInquiry';
import { validateSupportAnswer, type SupportInquiry } from '../lib/supportInquiry';
import {
  SupportAnswerConflictError,
  answerInquiry,
  deleteInquiry,
  listInquiriesForAdmin,
  type SupportInquiryPage,
} from '../services/supportInquiryService';

type Filter = SupportInquiry['status'] | 'all';
/** base 는 쓰기 시작할 때 본 답변 시각. 그 사이 답변이 바뀌면 초안을 입력란에 덮어 보이지 않고 따로 보여 준다. */
type AnswerDraft = { text: string; base: number; stale?: string };

const editorValue = (item: SupportInquiry, draft?: AnswerDraft) => (draft && draft.base === item.answeredAtMs ? draft.text : item.answer);
const staleDraft = (item: SupportInquiry, draft?: AnswerDraft) => (draft && draft.base !== item.answeredAtMs ? draft.text : draft?.stale);

const FILTERS: Array<[Filter, string]> = [['waiting', '답변 대기'], ['answered', '답변 완료'], ['all', '전체']];
const CARD = 'rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)]';
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffbb22]';
const FIELD = `w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] px-3 py-2.5 text-base font-medium text-[var(--text-primary)] sm:text-sm ${FOCUS}`;
const BUTTON = `inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-black disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`;
const SUB_BUTTON = `${BUTTON} border border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-primary)]`;

const formatDateTime = (ms: number) => (ms ? new Date(ms).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' }) : '');

export default function AdminInquiryPage() {
  const [filter, setFilter] = useState<Filter>('waiting');
  const [page, setPage] = useState<SupportInquiryPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, AnswerDraft>>({});
  const requestRef = useRef(0);

  const load = useCallback(async (current: Filter, previous: SupportInquiryPage | null = null) => {
    const request = ++requestRef.current;
    setLoading(true);
    setError('');
    if (!previous) setPage(null);
    try {
      const next = await listInquiriesForAdmin(current === 'all' ? null : current, previous?.next ?? null);
      if (request !== requestRef.current) return;
      setPage({ items: [...(previous?.items ?? []), ...next.items], next: next.next });
    } catch (loadError) {
      console.error('Support inquiry admin list failed:', loadError);
      if (request === requestRef.current) setError('문의를 불러오지 못했습니다. 권한(회원 관리)과 연결 상태를 확인해 주세요.');
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => { void load(filter); }, [filter, load]);

  const run = async (action: () => Promise<void>, failure: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
      setOpenId(null);
      await load(filter);
    } catch (actionError) {
      console.error(failure, actionError);
      if (actionError instanceof SupportAnswerConflictError) {
        await load(filter);
        setError(`${actionError.message} 내 초안은 해당 문의에 남아 있습니다('전체'에서 확인).`);
      } else setError(failure);
    } finally {
      setBusy(false);
    }
  };

  const answer = (item: SupportInquiry) => {
    const { value, problem } = validateSupportAnswer(editorValue(item, answers[item.id]));
    if (problem) {
      setError(problem);
      return;
    }
    if (!window.confirm(item.status === 'answered' ? '답변을 수정할까요?' : '답변을 등록할까요? 작성자에게 바로 보입니다.')) return;
    void run(async () => {
      await answerInquiry(item, value);
      setAnswers(({ [item.id]: _saved, ...rest }) => rest);
    }, '답변을 저장하지 못했습니다.');
  };

  const remove = (item: SupportInquiry) => {
    if (!window.confirm('이 문의와 첨부를 완전히 삭제할까요? 되돌릴 수 없습니다.')) return;
    void run(() => deleteInquiry(item), '문의를 삭제하지 못했습니다.');
  };

  return (
    <AdminPageLayout title="1:1 문의 관리" description="문의를 확인하고 답변합니다." stackActionsOnMobile>
      <div data-soridraw-admin-inquiry="true" className="mx-auto w-full max-w-3xl space-y-3">
        <div role="group" aria-label="상태 필터" className="grid grid-cols-3 gap-1.5">
          {FILTERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              disabled={busy}
              onClick={() => { setOpenId(null); setFilter(value); }}
              className={`${BUTTON} ${filter === value ? 'soridraw-selected-strong bg-[#FFB400]' : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" className={`${SUB_BUTTON} w-full`} disabled={busy || loading} onClick={() => void load(filter)}>새로고침</button>

        {error && <p role="alert" className="break-keep text-sm font-bold text-red-400">{error}</p>}
        {loading && <p role="status" className="py-6 text-center text-sm font-medium text-[var(--text-secondary)]">불러오는 중…</p>}
        {!loading && page?.items.length === 0 && <p className="py-10 text-center text-sm font-medium text-[var(--text-secondary)]">문의가 없습니다.</p>}

        <ul className="space-y-2">
          {page?.items.map((item) => (
            <li key={item.id} className={CARD}>
              <button
                type="button"
                aria-expanded={openId === item.id}
                onClick={() => setOpenId(openId === item.id ? null : item.id)}
                className={`w-full rounded-2xl px-4 py-3.5 text-left ${FOCUS}`}
              >
                <span className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[var(--text-secondary)]">
                  <span className={`rounded-full px-2 py-0.5 font-black ${item.status === 'waiting' ? 'bg-[#FFB400]/20 text-[var(--text-primary)]' : 'bg-[var(--bg-secondary)]'}`}>
                    {item.status === 'answered' ? '답변 완료' : '답변 대기'}
                  </span>
                  {item.category}
                  <span>{formatDateTime(item.createdAtMs)}</span>
                </span>
                <span className="mt-1 block break-all text-sm font-black">{item.title}</span>
              </button>
              {openId === item.id && (
                <div className="space-y-3 px-4 pb-4">
                  <p className="break-all text-[11px] font-medium text-[var(--text-secondary)]">작성자 UID: {item.ownerUid}</p>
                  <p className="whitespace-pre-wrap break-words text-sm font-medium leading-6 text-[var(--text-secondary)]">{item.body}</p>
                  <InquiryAttachments inquiryId={item.id} count={item.attachmentCount} className={SUB_BUTTON} />
                  <label className="block space-y-1.5">
                    <span className="text-xs font-bold text-[var(--text-secondary)]">
                      답변{item.answeredAtMs ? ` · ${formatDateTime(item.answeredAtMs)} 등록` : ''}
                    </span>
                    <textarea
                      className={FIELD}
                      rows={6}
                      maxLength={SUPPORT_INQUIRY_ANSWER_MAX}
                      disabled={busy}
                      value={editorValue(item, answers[item.id])}
                      onChange={(event) => {
                        const text = event.target.value;
                        setAnswers((current) => ({ ...current, [item.id]: { text, base: item.answeredAtMs, stale: staleDraft(item, current[item.id]) } }));
                      }}
                    />
                  </label>
                  {staleDraft(item, answers[item.id]) && (
                    <div className="rounded-xl bg-[var(--bg-secondary)] px-3 py-3">
                      <p className="text-xs font-black">저장되지 않은 내 초안 — 그 사이 답변이 바뀌었습니다. 위의 현재 답변을 확인하세요.</p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium leading-6">{staleDraft(item, answers[item.id])}</p>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className={`${BUTTON} bg-[#BBA8CA] text-[#1b161d]`} disabled={busy} onClick={() => answer(item)}>
                      {item.status === 'answered' ? '답변 수정' : '답변 등록'}
                    </button>
                    <button type="button" className={`${SUB_BUTTON} ml-auto !text-red-400`} disabled={busy} onClick={() => remove(item)}>삭제</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>

        {page?.next && !loading && (
          <button type="button" className={`${SUB_BUTTON} w-full`} disabled={busy} onClick={() => void load(filter, page)}>더 보기</button>
        )}
      </div>
    </AdminPageLayout>
  );
}
