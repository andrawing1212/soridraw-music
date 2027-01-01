import { hasGeminiTrial, setGeminiTrial, armGeminiDiagCapture, isGeminiDiagCaptureArmed, readGeminiDiagCapture } from '../services/geminiAdminTrial';
import { DIAG_DEFAULT_OPTIONS, describeDiagReason, previewDiagnostic, runGeminiDiagnostic, type DiagOptions, type DiagRunResult } from '../services/geminiAdminDiagnostic';
import { useEffect, useState } from 'react';
import AdminPageLayout from '../components/AdminPageLayout';
import { auth } from '../firebase';

// Gemini 관리 > 곡 생성 진단(#1604). 앱 설정에 있던 항목을 옮긴 것이며 권한은 appSettings 그대로다.
export default function AdminGeminiDiagnosticsPage() {
  const [trial, setTrial] = useState(() => hasGeminiTrial(auth.currentUser?.uid || ''));
  useEffect(() => {
    if (!trial) return;
    const timer = window.setInterval(() => {
      if (!hasGeminiTrial(auth.currentUser?.uid || '')) setTrial(false);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [trial]);

  return (
    <AdminPageLayout title="Gemini 관리" description="곡 생성 진단과 1회 대기시간 연장을 관리합니다.">
      <div className="space-y-5">
        <section className="rounded-3xl bg-[var(--bg-secondary)] px-5 py-4 md:px-6">
          <h3 className="text-sm font-black">Gemini 곡 생성 진단</h3>
          <p className="my-2 text-xs text-[var(--text-secondary)]">
            이 탭에서 10분 안에 Hydrogen, 3.8 또는 3.6 하나만 수동 선택해 생성하세요.
            다음 첫 요청의 서버 응답을 최대 150초 기다립니다. 새로고침하거나 한 번 사용하면 기본값으로 돌아갑니다.
            생성 시 API 할당량이 사용됩니다.
          </p>
          <button type="button" aria-pressed={trial} className="rounded-xl bg-[var(--button-bg,#333)] px-4 py-2 text-sm aria-pressed:bg-[#ffbb22] aria-pressed:text-black"
            onClick={() => {
              const uid = auth.currentUser?.uid || '';
              setGeminiTrial(uid, !hasGeminiTrial(uid));
              setTrial(hasGeminiTrial(uid));
            }}>
            {trial ? '진단 대기 중 · 기본값으로 복원' : '기본 대기시간 · 1회 연장하기'}
          </button>
        </section>

        <GeminiDiagnosticPanel />
      </div>
    </AdminPageLayout>
  );
}

const DIAG_TOGGLES: Array<{ key: keyof DiagOptions; label: string; hint: string }> = [
  { key: 'thinkingLowest', label: '① 추론 최저 지원 수준', hint: 'ON: 요청 복제본의 thinkingConfig 최저/제거 + adminDiagThinking="lowest". 서버 적용 여부는 결과의 추론 수준(thinkingLevelSent)으로 확인하며, 서버가 적용하기 전에는 서버 쪽 효과가 없습니다.' },
  { key: 'promptMinimal', label: '② 사용자 지시(contents) 축약', hint: 'ON: 사용자 지시를 앞 400자로 축약' },
  { key: 'lyricRulesMinimal', label: '③ 가사 규칙 구간 제거', hint: 'ON: systemInstruction의 LYRIC 머리말 규칙 블록 제거(제거 글자 수 표시)' },
  { key: 'schemaMinimal', label: '④ JSON schema 최소', hint: 'ON: 필수(required) 구조만 남긴 최소 schema / OFF: 실제 schema 그대로' },
  { key: 'fullMinimal', label: '⑤ 완전 최소 요청', hint: 'ON: systemInstruction 전체를 짧은 대체문으로 교체하고 캡처의 장르·분위기·주제 값만 보존한 짧은 가사 요청으로 구성, responseSchema 제거(JSON 모드 유지), 추론 LOW. 보존 필드가 캡처에 없으면 실행 거부. 위 ①~④와 독립이며 기본 OFF.' },
];

function blockedResult(model: string, reason: string): DiagRunResult {
  return { state: 'blocked', reason, model, clientTotalMs: 0, httpStatus: null, ok: false, code: null, sizes: null, originalSizes: null, changes: [], requestedOptions: 0, serverDiag: null };
}

function GeminiDiagnosticPanel() {
  const uid = auth.currentUser?.uid || '';
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<DiagOptions>({ ...DIAG_DEFAULT_OPTIONS });
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<DiagRunResult | null>(null);
  const [, setTick] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  useEffect(() => {
    if (!open && !running) return;
    const timer = window.setInterval(() => setTick(v => v + 1), 1000);
    return () => window.clearInterval(timer);
  }, [open, running]);
  const armed = isGeminiDiagCaptureArmed(uid);
  const captured = readGeminiDiagCapture(uid);

  const run = async () => {
    if (running || !uid || !captured) return;
    // 실행 시점의 옵션을 한 번 고정(스냅샷)해 미리보기·전송에 같은 값을 쓴다.
    const chosen: DiagOptions = { ...options };
    const preview = previewDiagnostic(captured.json, captured.model, chosen);
    if (preview.ok === false) { setResult(blockedResult(captured.model, preview.reason)); return; }
    const summary = preview.changes.length
      ? `적용될 변경:\n- ${preview.changes.join('\n- ')}`
      : '적용될 변경: 없음 — 체크된 옵션이 없어 실제 요청과 동일하게 전송됩니다(완전 최소 요청 등을 쓰려면 취소 후 체크하세요).';
    if (!window.confirm(`무료 한도(모델별 하루 20회) 1회를 소비합니다.\n\n${summary}\n\n예상 전송 크기: ${preview.requestBytes}바이트 (원본 ${preview.originalRequestBytes}바이트), 지시문 ${preview.systemInstructionChars}자 (원본 ${preview.originalSystemInstructionChars}자)\n단일 호출이며 자동 재시도·후속 호출·곡 저장은 없습니다. 실행할까요?`)) return;
    setStartedAt(Date.now());
    setRunning(true);
    setResult(null);
    try {
      setResult(await runGeminiDiagnostic({ uid, options: chosen }));
    } finally {
      // 자동 복원: 실행 후 모든 옵션을 기본값으로 되돌린다.
      setOptions({ ...DIAG_DEFAULT_OPTIONS });
      setRunning(false);
    }
  };

  const d = result?.serverDiag || null;
  const ms = (v: number | null | undefined) => (v === null || v === undefined ? '-' : `${v}ms`);
  const rows: Array<[string, string]> = result?.state === 'done' ? [
    ['요청 크기', `실제 전송 요청 ${result.sizes?.requestBytes ?? '-'} bytes (원본 캡처 ${result.originalSizes?.requestBytes ?? '-'}) / 서버 adminDiag.requestBytes ${d?.requestBytes ?? '-'} bytes`],
    ['지시문 글자 수', `${result.sizes?.systemInstructionChars ?? '-'}자 (원본 ${result.originalSizes?.systemInstructionChars ?? '-'}자 / 서버 보고 ${d?.systemInstructionChars ?? '-'}자, 가사 규칙 제거 ${result.sizes?.removedRuleChars ?? 0}자)`],
    ['적용 여부', result.changes.length ? `적용됨(${result.requestedOptions}개 옵션 체크) — ${result.changes.join(' · ')}` : `미적용 — 체크된 옵션 ${result.requestedOptions}개, 변경 없음(실제 요청과 동일 전송). 옵션은 실행 후 기본값으로 복원되므로 재실행 시 다시 체크해야 합니다.`],
    ['추론 수준', d?.thinkingLevelSent ?? '-'],
    ['첫 바이트', ms(d?.firstByteMs)],
    ['첫 텍스트 delta', ms(d?.firstTextDeltaMs)],
    ['마지막 delta', ms(d?.lastTextDeltaMs)],
    ['terminal', ms(d?.terminalMs)],
    ['경과 시간(최종)', `클라이언트 ${(result.clientTotalMs / 1000).toFixed(1)}초`],
    ['총 시간', d?.totalMs != null ? `서버 ${d.totalMs}ms / 클라이언트 ${result.clientTotalMs}ms` : `클라이언트 ${result.clientTotalMs}ms`],
    ['이벤트 수', d?.events?.total != null ? `${d.events.total} (delta ${d.textDeltaCount ?? '-'}, 텍스트 ${d.textChars ?? '-'}자)` : '-'],
    ['토큰', d?.usage && Object.keys(d.usage).length ? Object.entries(d.usage).map(([k, v]) => `${k}=${v}`).join(', ') : '-'],
    ['결과 코드', `HTTP ${d?.httpStatus ?? result.httpStatus ?? '-'} / ${d?.outcome ?? (result.ok ? 'ok' : 'error')} / ${d?.code ?? result.code ?? '-'}`],
  ] : [];

  return (
    <section className="rounded-3xl bg-[var(--bg-secondary)] px-5 py-4 md:px-6">
      <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="text-sm font-black">
        Gemini 진단(1회) {open ? '▲' : '▼'}
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-xs text-[var(--text-secondary)]">
          <p>
            실제 곡 생성이 만든 요청 1건을 이 탭 메모리에 캡처(10분, 저장·로그 없음)한 뒤, 그 복제본에만 아래 변형을 적용해 단일 호출합니다.
            토글이 모두 OFF면 실제 요청과 동일합니다. 실행은 즉시 1회 소비되고 옵션은 기본값으로 복원되며, 실패해도 자동 재시도하지 않고 진단 응답은 곡으로 저장되지 않습니다.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={running}
              onClick={() => { armGeminiDiagCapture(uid, !armed); setResult(null); setTick(v => v + 1); }}
              className="rounded-xl bg-[var(--button-bg,#333)] px-3 py-1.5 aria-pressed:bg-[#ffbb22] aria-pressed:text-black" aria-pressed={armed}>
              {armed ? '캡처 대기 중 — 모델 1개를 수동 선택해 곡 생성 1회 (해제)' : '다음 실제 곡 생성 요청 캡처'}
            </button>
            <span>{captured ? `캡처됨: ${captured.model} / ${captured.json.length}자 (이 곡 생성 자체는 평소처럼 1회 호출됩니다)` : '캡처 없음'}</span>
          </div>
          <div className="space-y-2">
            {DIAG_TOGGLES.map(t => (
              <label key={t.key} className="flex items-start gap-2">
                <input type="checkbox" disabled={running} checked={options[t.key]}
                  onChange={e => setOptions(o => ({ ...o, [t.key]: e.target.checked }))} />
                <span><b>{t.label}</b> — {t.hint}</span>
              </label>
            ))}
            <label className="flex items-start gap-2">
              <input type="checkbox" checked disabled />
              <span><b>⑥ 후속 보정·번역 호출 없음</b> — 항상 단일 호출이며 후속 호출은 이 도구에서 실행하지 않습니다.</span>
            </label>
          </div>
          <button type="button" disabled={running || !captured} onClick={run}
            className="rounded-xl bg-[#ffbb22] px-4 py-2 text-sm font-bold text-black disabled:opacity-50">
            {running ? '진단 실행 중…' : '진단 1회 실행'}
          </button>
          {running && startedAt !== null && <p aria-live="off">경과 시간: {Math.floor((Date.now() - startedAt) / 1000)}초 (제한 시간은 변경되지 않음)</p>}
          {result?.state === 'blocked' && <p className="font-bold text-[#ffbb22]">실행되지 않음: {describeDiagReason(result.reason || "")}</p>}
          {result?.state === 'done' && (
            <div>
              <table className="w-full text-left"><tbody>
                {rows.map(([k, v]) => (<tr key={k}><th className="pr-3 py-0.5 font-bold">{k}</th><td>{v}</td></tr>))}
              </tbody></table>
              {!d && <p className="mt-1">서버가 adminDiag를 반환하지 않아 클라이언트 측정값(총 시간·HTTP 상태·오류 코드)만 표시합니다.</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
