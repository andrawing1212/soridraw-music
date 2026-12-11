import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import {
  findSingleLocalFavoriteDocumentId,
  inspectExactStudioHeartDocument,
  type StudioHeartExactReadReport,
  type ExactFavoriteColorField,
} from '../lib/studioHeartSingleDocDiagnostic';

// Admin-only existing CACHE LIVE panel: one bounded server query per explicit
// check, never a guarantee of total Firestore billed read units.
export default function StudioHeartSingleDocDiagnostic() {
  const [title, setTitle] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [message, setMessage] = useState('');
  const [report, setReport] = useState<StudioHeartExactReadReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [alreadyRead, setAlreadyRead] = useState(false);
  const uid = String(auth.currentUser?.uid || '').trim();
  const uidRef = useRef(uid);
  const titleRef = useRef(title);
  const documentIdRef = useRef(documentId);
  const busyRef = useRef(false);
  const requestSequenceRef = useRef(0);
  const activeRequestRef = useRef<{ sequence: number; uid: string; documentId: string; title: string } | null>(null);

  // A late response must never label a different document or signed-in user.
  // Invalidate synchronously when either input changes, even if an event
  // was already queued before the disabled input was painted.
  const invalidateRequest = () => {
    requestSequenceRef.current += 1;
    activeRequestRef.current = null;
    busyRef.current = false;
    setBusy(false);
    setAlreadyRead(false);
    setReport(null);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      const nextUid = String(user?.uid || '').trim();
      if (uidRef.current === nextUid) return;
      uidRef.current = nextUid;
      invalidateRequest();
      titleRef.current = '';
      documentIdRef.current = '';
      setTitle('');
      setDocumentId('');
      setMessage('로그인 계정이 변경되어 이전 조회 결과를 폐기했습니다.');
    });
    return () => {
      // Also discard responses from a hidden/unmounted diagnostic panel.
      requestSequenceRef.current += 1;
      activeRequestRef.current = null;
      busyRef.current = false;
      unsubscribe();
    };
  }, []);

  const findLocal = () => {
    if (busyRef.current) return;
    invalidateRequest();
    const match = findSingleLocalFavoriteDocumentId(String(auth.currentUser?.uid || '').trim(), titleRef.current);
    if (!match) {
      documentIdRef.current = '';
      setDocumentId('');
      setMessage('현재 기기에 정확히 일치하는 저장곡이 없거나 동명곡이 있습니다. 원본 PC에서 고유 문서번호를 확인하세요.');
      return;
    }
    documentIdRef.current = match;
    setDocumentId(match);
    setMessage('현재 브라우저에서 고유 문서번호를 찾았습니다. 서버 조회 전까지는 로컬 기록입니다.');
  };

  const inspect = async () => {
    const requestUid = String(auth.currentUser?.uid || '').trim();
    const requestDocumentId = documentIdRef.current.trim();
    const requestTitle = titleRef.current;
    if (busyRef.current || alreadyRead || !requestUid || requestUid !== uidRef.current
      || !requestDocumentId || documentId.trim() !== requestDocumentId || title !== requestTitle) return;
    const request = {
      sequence: ++requestSequenceRef.current,
      uid: requestUid,
      documentId: requestDocumentId,
      title: requestTitle,
    };
    activeRequestRef.current = request;
    busyRef.current = true;
    setBusy(true);
    setReport(null);
    setMessage('');
    setAlreadyRead(true);
    const isCurrentRequest = () => (
      activeRequestRef.current?.sequence === request.sequence
      && uidRef.current === request.uid
      && auth.currentUser?.uid === request.uid
      && documentIdRef.current.trim() === request.documentId
      && titleRef.current === request.title
    );
    try {
      const result = await inspectExactStudioHeartDocument(request.uid, request.documentId);
      if (!isCurrentRequest()) return;
      setReport(result);
      setMessage('서버 원본 단건 조회를 완료했습니다. 곡·색상·하트를 수정하지 않았습니다.');
    } catch {
      if (!isCurrentRequest()) return;
      setMessage('서버 확인 실패: 로그인 상태, 권한 또는 네트워크를 확인하세요. 실패를 저장곡 없음으로 해석하면 안 됩니다.');
    } finally {
      if (isCurrentRequest()) {
        activeRequestRef.current = null;
        busyRef.current = false;
        setBusy(false);
      }
    }
  };

  const label = (value: boolean | null) => value === null ? '판정 불가' : value ? '예' : '아니요';
  const colorLabel = (value: ExactFavoriteColorField) => ({
    unavailable: '원본 없음/미확인', absent: '필드 없음', gray: '회색/명시적 해제',
    red: '빨강', orange: '주황', yellow: '노랑', green: '초록',
    blue: '파랑', purple: '보라', invalid: '기타/비표준값', blocked: '기기 저장소 확인 불가',
  }[value]);
  return (
    <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.035] p-2.5 text-[11px] text-white/75">
      <div className="font-black text-white/90">뮤직노트 특정곡 원본 확인 · 읽기 전용</div>
      <div className="mt-1 text-[10px] leading-4 text-white/55">
        원본 PC에서 먼저 곡을 찾으세요. 본인으로 확인된 로컬 곡만 검색합니다. 하트·저장곡을 변경하지 않습니다.
        서버 확인은 버튼을 누를 때만 단건 조회하며, 실제 청구 읽기 수는 인덱스 등에 따라 달라질 수 있습니다.
      </div>
      <input
        aria-label="현재 기기에 있는 곡의 정확한 제목"
        value={title}
        disabled={busy}
        onChange={(event) => {
          titleRef.current = event.target.value;
          invalidateRequest();
          setTitle(event.target.value);
        }}
        placeholder="정확한 곡 제목 (로컬 검색만)"
        className="mt-2 w-full rounded border border-white/15 bg-black/30 px-2 py-1.5 text-[11px] text-white"
      />
      <button type="button" disabled={busy} onClick={findLocal}
        className="mt-1 rounded border border-white/15 px-2 py-1 text-[11px] font-bold">
        이 브라우저에서 문서 찾기 · 서버 0회
      </button>
      <label className="mt-2 block text-[10px] text-white/55" htmlFor="studio-heart-exact-doc-id">
        저장 문서번호 (다른 기기에서는 원본 PC 번호 붙여넣기)
      </label>
      <input id="studio-heart-exact-doc-id" value={documentId}
        disabled={busy}
        onChange={(event) => {
          documentIdRef.current = event.target.value;
          invalidateRequest();
          setDocumentId(event.target.value);
        }}
        placeholder="정확한 저장 문서번호"
        className="mt-1 w-full rounded border border-white/15 bg-black/30 px-2 py-1.5 text-[11px] text-white"
      />
      <div className="mt-1 flex flex-wrap gap-1">
        <button type="button" disabled={!documentId.trim() || busy}
          onClick={() => { if (documentId) void navigator.clipboard?.writeText(documentId); }}
          className="rounded border border-white/15 px-2 py-1 disabled:opacity-40">문서번호 복사</button>
        <button type="button" disabled={!uid || !documentId.trim() || busy || alreadyRead}
          onClick={() => void inspect()}
          className="rounded border border-white/25 bg-white/10 px-2 py-1 font-bold disabled:opacity-40">
          {busy ? '확인 중…' : '서버 저장문서 단건 확인'}
        </button>
      </div>
      {message ? <div role="status" className="mt-2 break-words text-[10px]">{message}</div> : null}
      {report ? <div className="mt-2 space-y-0.5 rounded bg-black/20 px-2 py-1.5 text-[11px]">
        <div>이 계정의 서버 저장문서 존재: {label(report.documentPresent)}</div>
        <div>로그인 계정 소유: {label(report.ownerMatchesSignedInUser)}</div>
        <div>서버 저장 상태 활성: {label(report.serverActive)}</div>
        <div>이 기기 Music Note 목록(본인 확인 행): {label(report.deviceMusicNoteRow)}</div>
        <div>이 기기 임시 표시: {label(report.deviceRowIsOptimistic)}</div>
        <div>이 기기 미확정 저장 대기: {label(report.devicePendingIntent)}</div>
        <div>대기 중 저장 의도: {label(report.devicePendingDesiredSaved)}</div>
        <div>이 기기 하트 기록: {label(report.deviceRecentHeartAuthority)}</div>
        <div>이 기기 Catalog 캐시 존재: {label(report.deviceCatalogCached)}</div>
        <div>Catalog 캐시에 저장곡 포함: {label(report.deviceCatalogContainsDocument)}</div>
        <div className="mt-1 border-t border-white/10 pt-1 font-bold text-white/85">곡 색상 원본 비교 · 동일한 서버 1건 조회 결과</div>
        <div>서버 현재색 favoriteColorTag: {colorLabel(report.serverFavoriteColorTag)}</div>
        <div>서버 다른색 colorTag: {colorLabel(report.serverColorTag)}</div>
        <div>서버 과거색 favoriteColor: {colorLabel(report.serverLegacyFavoriteColor)}</div>
        <div>서버 과거색 noteColor: {colorLabel(report.serverLegacyNoteColor)}</div>
        <div>서버 과거색 color: {colorLabel(report.serverLegacyColor)}</div>
        <div>이 기기 계정별 로컬 색상표: {colorLabel(report.deviceColorMap)}</div>
        <div>이 기기 목록의 현재색 필드: {colorLabel(report.deviceSummaryFavoriteColorTag)}</div>
        <div className="text-[10px] leading-4 text-white/50">필드 없음과 명시적 회색 해제를 구분합니다. 서버에 과거색이 있어도 현재색 해제가 최신 의도일 수 있으므로 자동 복구·덮어쓰기는 하지 않습니다.</div>
        <div className="pt-1 text-[10px] text-white/50">문서번호·계정번호·가사·인증정보는 결과에 포함되지 않습니다.</div>
      </div> : null}
    </div>
  );
}
