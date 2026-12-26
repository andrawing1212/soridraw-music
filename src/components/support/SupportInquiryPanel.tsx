// #1603 고객지원 1:1 문의 탭(작성 + 본인 내역). SUPPORT_INQUIRY_ENABLED 가 true 일 때만 불러온다.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  SUPPORT_INQUIRY_BODY_MAX,
  SUPPORT_INQUIRY_MAX_IMAGES,
  SUPPORT_INQUIRY_PRIVACY_NOTICE,
  SUPPORT_INQUIRY_TITLE_MAX,
} from '../../constants/supportInquiry';
import { SUPPORT_CATEGORIES, type SupportCategory } from '../../data/supportContent';
import { auth } from '../../firebase';
import { canEncodeWebp, compressSupportImage } from '../../lib/supportImage';
import {
  nextSupportSeen,
  readSupportInquiryDraft,
  validateSupportInquiry,
  writeSupportInquiryDraft,
  type SupportInquiry,
  type SupportInquiryInput,
} from '../../lib/supportInquiry';
import { createInquiry, listMyInquiries } from '../../services/supportInquiryService';
import InquiryAttachments from './InquiryAttachments';
import {
  readSupportAnswerSeen,
  readSupportAnswerSignal,
  useSupportAnswerUnread,
  writeSupportAnswerSeen,
} from './useSupportAnswerUnread';

const CARD = 'rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)]';
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffbb22]';
const FIELD = `w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] px-3 py-2.5 text-base font-medium text-[var(--text-primary)] sm:text-sm ${FOCUS}`;
const SUB_BUTTON = `inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] px-4 text-sm font-black disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`;
const EMPTY: SupportInquiryInput = { category: '계정', title: '', body: '' };

type Image = { url: string; blob: Blob };

const formatDate = (ms: number) => (ms ? new Date(ms).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' }) : '');

export default function SupportInquiryPanel() {
  const [user, setUser] = useState<User | null>(() => auth.currentUser);
  useEffect(() => onAuthStateChanged(auth, setUser), []);

  if (!user) {
    return (
      <div className={`px-5 py-12 text-center ${CARD}`}>
        <h2 className="text-base font-black">로그인 후 문의할 수 있습니다</h2>
        <p className="mx-auto mt-2 max-w-sm break-keep text-sm font-medium leading-6 text-[var(--text-secondary)]">
          문의와 답변은 로그인한 본인만 볼 수 있습니다.
        </p>
      </div>
    );
  }
  // 계정이 바뀌면 이전 계정의 입력·내역이 남지 않도록 새로 만든다.
  return (
    <React.Fragment key={user.uid}>
      <SignedInInquiry user={user} />
    </React.Fragment>
  );
}

function SignedInInquiry({ user }: { user: User }) {
  const uid = user.uid;
  const [input, setInput] = useState<SupportInquiryInput>(() => readSupportInquiryDraft(window.localStorage, uid) ?? EMPTY);
  const [images, setImages] = useState<Image[]>([]);
  const [busy, setBusy] = useState<'image' | 'send' | null>(null);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const [items, setItems] = useState<SupportInquiry[] | null>(null);
  const [listError, setListError] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const sendingRef = useRef(false);
  const failedRef = useRef(false);
  const imagesRef = useRef<Image[]>([]);
  const unread = useSupportAnswerUnread(uid);
  const [freshIds, setFreshIds] = useState<string[]>([]);
  const [canAttach] = useState(() => canEncodeWebp());
  imagesRef.current = images;

  useEffect(() => () => imagesRef.current.forEach((image) => URL.revokeObjectURL(image.url)), []);
  useEffect(() => { writeSupportInquiryDraft(window.localStorage, uid, input); }, [uid, input]);

  const reload = useCallback(async () => {
    setListError(false);
    const signal = readSupportAnswerSignal(uid);
    try {
      const next = await listMyInquiries(uid);
      const seen = readSupportAnswerSeen(uid);
      setFreshIds((current) => [...current, ...next.filter((item) => item.answeredAtMs > seen).map((item) => item.id)]);
      writeSupportAnswerSeen(uid, nextSupportSeen(seen, signal, next));
      setItems(next);
      return next;
    } catch (error) {
      console.error('Support inquiry list failed:', error);
      setListError(true);
      return null;
    }
  }, [uid]);

  useEffect(() => { void reload(); }, [reload]);

  const patch = (next: Partial<SupportInquiryInput>) => {
    setNotice(null);
    setInput((current) => ({ ...current, ...next }));
  };

  const addImages = async (files: File[]) => {
    setNotice(null);
    setBusy('image');
    try {
      for (const file of files.slice(0, SUPPORT_INQUIRY_MAX_IMAGES - imagesRef.current.length)) {
        const blob = await compressSupportImage(file);
        const image = { blob, url: URL.createObjectURL(blob) };
        imagesRef.current = [...imagesRef.current, image];
        setImages(imagesRef.current);
      }
    } catch (error) {
      setNotice({ error: true, text: (error as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const removeImage = (url: string) => {
    URL.revokeObjectURL(url);
    setImages((current) => current.filter((image) => image.url !== url));
  };

  const finish = async (text: string) => {
    failedRef.current = false;
    images.forEach((image) => URL.revokeObjectURL(image.url));
    setImages([]);
    setInput(EMPTY);
    setNotice({ error: false, text });
    await reload();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sendingRef.current || busy) return;
    const { value, problem } = validateSupportInquiry(input, images.length);
    if (problem) {
      setNotice({ error: true, text: problem });
      return;
    }
    if (!navigator.onLine) {
      setNotice({ error: true, text: '오프라인입니다. 연결 후 다시 보내 주세요. 작성한 글은 이 기기에 남아 있습니다.' });
      return;
    }
    sendingRef.current = true;
    setBusy('send');
    setNotice(null);
    try {
      let known = items;
      // 직전 전송이 응답만 못 받고 접수됐을 수 있으면 먼저 내역을 확인해 중복 접수를 막는다.
      if (failedRef.current) {
        known = await reload();
        if (!known) throw new Error('앞서 보낸 문의가 접수됐는지 확인할 수 없어 다시 보내지 않았습니다. 연결 후 다시 시도해 주세요.');
        if (known.some((item) => item.title === value.title && item.body === value.body && item.status === 'waiting')) {
          await finish('앞서 보낸 문의가 이미 접수되어 있습니다.');
          return;
        }
      }
      await createInquiry(uid, value, images.map((image) => image.blob), (known ?? []).map((item) => item.id));
      await finish('문의를 접수했습니다. 답변은 이 화면에서 확인할 수 있습니다.');
    } catch (error) {
      console.error('Support inquiry send failed:', error);
      failedRef.current = true;
      const code = (error as { code?: string } | null)?.code;
      setNotice({
        error: true,
        text: code ? '보내지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요. 작성한 글은 이 기기에 남아 있습니다.' : (error as Error).message,
      });
    } finally {
      sendingRef.current = false;
      setBusy(null);
    }
  };

  const needsEmailVerification = !user.emailVerified && user.providerData.some((provider) => provider.providerId === 'password');

  return (
    <div data-soridraw-support-inquiry="true" className="space-y-3">
      {needsEmailVerification ? (
        <p className={`break-keep px-4 py-4 text-sm font-bold ${CARD}`}>이메일 인증을 마친 계정만 문의할 수 있습니다.</p>
      ) : (
        <form onSubmit={(event) => void submit(event)} noValidate className={`space-y-3 px-4 py-4 ${CARD}`}>
          <h2 className="text-base font-black">문의 작성</h2>
          <fieldset disabled={busy === 'send'} className="min-w-0 space-y-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[var(--text-secondary)]">문의 유형</span>
              <select className={FIELD} value={input.category} onChange={(event) => patch({ category: event.target.value as SupportCategory })}>
                {SUPPORT_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[var(--text-secondary)]">제목 ({input.title.length}/{SUPPORT_INQUIRY_TITLE_MAX})</span>
              <input className={FIELD} value={input.title} maxLength={SUPPORT_INQUIRY_TITLE_MAX} onChange={(event) => patch({ title: event.target.value })} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-[var(--text-secondary)]">내용 ({input.body.length}/{SUPPORT_INQUIRY_BODY_MAX})</span>
              <textarea className={FIELD} rows={7} value={input.body} maxLength={SUPPORT_INQUIRY_BODY_MAX} onChange={(event) => patch({ body: event.target.value })} />
            </label>

            {!canAttach && (
              <p data-soridraw-support-no-attach="true" className="break-keep text-xs font-bold leading-5 text-[var(--text-secondary)]">
                이 브라우저에서는 스크린샷을 첨부할 수 없습니다(iPhone·iPad와 Safari 등). 글 문의는 보낼 수 있고, 첨부가 필요하면 PC나 Android의 Chrome에서 작성해 주세요.
              </p>
            )}
            {canAttach && <div className="space-y-2">
              <p className="text-xs font-bold text-[var(--text-secondary)]">스크린샷 (선택, 최대 {SUPPORT_INQUIRY_MAX_IMAGES}장)</p>
              <div className="flex flex-wrap items-start gap-2">
                {images.map((image, index) => (
                  <div key={image.url} className="flex flex-col items-center gap-1.5">
                    <img src={image.url} alt={`첨부할 스크린샷 ${index + 1}`} className="h-24 w-24 rounded-xl border border-[var(--border-color)] object-cover" />
                    <button type="button" className={SUB_BUTTON} aria-label={`스크린샷 ${index + 1} 빼기`} onClick={() => removeImage(image.url)}>빼기</button>
                  </div>
                ))}
                {images.length < SUPPORT_INQUIRY_MAX_IMAGES && (
                  <label className={`${SUB_BUTTON} cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-[#ffbb22]`}>
                    {busy === 'image' ? '처리 중…' : '이미지 추가'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      className="sr-only"
                      disabled={busy !== null}
                      onChange={(event) => {
                        const files = Array.from(event.target.files ?? []);
                        event.target.value = '';
                        if (files.length) void addImages(files);
                      }}
                    />
                  </label>
                )}
              </div>
            </div>}
          </fieldset>

          {SUPPORT_INQUIRY_PRIVACY_NOTICE && (
            <p className="whitespace-pre-line break-keep text-xs font-medium leading-5 text-[var(--text-secondary)]">{SUPPORT_INQUIRY_PRIVACY_NOTICE}</p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy !== null} className={`min-h-11 rounded-xl bg-[#FFB400] px-5 text-sm font-black soridraw-selected-strong disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`}>
              {busy === 'send' ? '보내는 중…' : '문의 보내기'}
            </button>
            <span className="text-xs font-medium text-[var(--text-secondary)]">하루 3건까지 보낼 수 있고, 보낸 문의는 고치거나 지울 수 없습니다.</span>
          </div>
          <p role="status" className={`break-keep text-sm font-bold ${notice?.error ? 'text-red-400' : ''}`}>{notice?.text}</p>
        </form>
      )}

      <section aria-label="내 문의 내역" className="space-y-2">
        <h2 className="text-base font-black">내 문의 내역</h2>
        {unread && items && (
          <div role="status" className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${CARD}`}>
            <p className="text-sm font-bold">새 답변이 도착했습니다.</p>
            <button type="button" className={SUB_BUTTON} onClick={() => void reload()}>내역 새로고침</button>
          </div>
        )}
        {listError && (
          <div role="alert" className={`flex flex-wrap items-center justify-between gap-3 px-4 py-4 ${CARD}`}>
            <p className="text-sm font-bold">내역을 불러오지 못했습니다.</p>
            <button type="button" className={SUB_BUTTON} onClick={() => void reload()}>다시 시도</button>
          </div>
        )}
        {!listError && items === null && <p role="status" className="py-6 text-center text-sm font-medium text-[var(--text-secondary)]">불러오는 중…</p>}
        {!listError && items?.length === 0 && <p className="py-6 text-center text-sm font-medium text-[var(--text-secondary)]">보낸 문의가 없습니다.</p>}
        <ul className="space-y-2">
          {items?.map((item) => (
            <li key={item.id} className={CARD}>
              <button
                type="button"
                aria-expanded={openId === item.id}
                onClick={() => setOpenId(openId === item.id ? null : item.id)}
                className={`w-full rounded-2xl px-4 py-3.5 text-left ${FOCUS}`}
              >
                <span className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[var(--text-secondary)]">
                  <span className={`rounded-full px-2 py-0.5 font-black ${item.status === 'answered' ? 'bg-[#FFB400]/20 text-[var(--text-primary)]' : 'bg-[var(--bg-secondary)]'}`}>
                    {item.status === 'answered' ? '답변 완료' : '답변 대기'}
                  </span>
                  {freshIds.includes(item.id) && <span className="rounded-full bg-[#FFB400] px-2 py-0.5 font-black text-black">새 답변</span>}
                  {item.category}
                  <span>{formatDate(item.createdAtMs)}</span>
                </span>
                <span className="mt-1 block break-all text-sm font-black">{item.title}</span>
              </button>
              {openId === item.id && (
                <div className="space-y-3 px-4 pb-4">
                  <p className="whitespace-pre-wrap break-words text-sm font-medium leading-6 text-[var(--text-secondary)]">{item.body}</p>
                  <InquiryAttachments inquiryId={item.id} count={item.attachmentCount} className={SUB_BUTTON} />
                  {item.status === 'answered' && (
                    <div className="rounded-xl bg-[var(--bg-secondary)] px-3 py-3">
                      <p className="text-xs font-black">답변 · {formatDate(item.answeredAtMs)}</p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium leading-6">{item.answer}</p>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
