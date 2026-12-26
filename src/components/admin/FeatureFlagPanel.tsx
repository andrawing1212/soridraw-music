// 관리자 앱 설정의 '기능 공개' 구역 (#1603 PR4).
// 이미 받아 둔 수신값 보관소만 구독한다: 서버 호출·Firestore R/W·리스너·폴링 0.
// 게시는 JSON 미리보기·복사까지이며 저장·Remote Config 게시는 별도 승인 전이라 만들지 않는다.
import { useState, useSyncExternalStore } from 'react';
import { Flag } from 'lucide-react';
import { FEATURE_DEFINITIONS, FEATURE_STATES, type FeatureDefinition, type FeatureState } from '../../constants/featureRegistry';
import { useFeatureVersionChoice } from '../../hooks/useFeatureAccess';
import {
  buildFeatureFlagPublishPreview,
  buildFeatureFlagRows,
  FEATURE_STATE_LABELS,
  getVersionChoiceUi,
  VERSION_STATE_LABELS,
  type FeatureFlagDraft,
} from '../../lib/featureFlagAdmin';
import { getFeatureFlagRemoteParam, readFeatureFlagSnapshot, subscribeFeatureFlags } from '../../services/featureFlagService';

const KIND_LABELS: Readonly<Record<FeatureDefinition['kind'], string>> = {
  page: '페이지',
  feature: '내부 기능',
  version: '신규 버전',
};

const STATE_BADGES: Readonly<Record<FeatureState, string>> = {
  off: 'bg-[#D8A4A2] text-[#211615]',
  admin: 'bg-[#ffbb22] text-black',
  member: 'bg-[#BBA8CA] text-[#1b161d]',
  public: 'bg-white/[0.09] text-[var(--text-primary)]',
};

const labelFor = (definition: FeatureDefinition, state: FeatureState) => (
  (definition.kind === 'version' ? VERSION_STATE_LABELS : FEATURE_STATE_LABELS)[state]
);

function VersionChoiceRow({ featureKey, state }: { featureKey: string; state: FeatureState }) {
  const { canChoose, choice, setChoice } = useFeatureVersionChoice(featureKey);
  const ui = getVersionChoiceUi({ state, canChoose, choice });
  return (
    <div data-testid={`version-choice-${featureKey}`} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="break-all text-xs font-black text-[var(--text-primary)]">{featureKey}</p>
        <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">{ui.note}</p>
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-1 rounded-2xl bg-black/20 p-1 sm:min-w-[210px]">
        {(['legacy', 'new'] as const).map((value) => (
          <button
            key={value}
            type="button"
            disabled={!ui.enabled}
            aria-pressed={ui.selected === value}
            onClick={() => setChoice(value)}
            className={`rounded-xl px-3 py-2 text-[11px] font-black transition-all disabled:cursor-not-allowed disabled:opacity-55 ${
              ui.selected === value ? 'bg-[#BBA8CA] text-[#1b161d] shadow-sm' : 'text-[var(--text-secondary)]'
            }`}
          >
            {value === 'legacy' ? '기존 버전' : '신규 버전'}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function FeatureFlagPanel({ registry = FEATURE_DEFINITIONS }: { registry?: readonly FeatureDefinition[] }) {
  const snapshot = useSyncExternalStore(subscribeFeatureFlags, readFeatureFlagSnapshot, readFeatureFlagSnapshot);
  const remoteParam = getFeatureFlagRemoteParam();
  const [draft, setDraft] = useState<FeatureFlagDraft>({});
  const [copyResult, setCopyResult] = useState<{ json: string; message: string } | null>(null);
  const rows = buildFeatureFlagRows(snapshot, registry);
  const versionRows = rows.filter((row) => row.definition.kind === 'version');
  const preview = buildFeatureFlagPublishPreview(snapshot, draft, registry);

  const copy = async () => {
    const { json } = preview;
    if (!json) return;
    try {
      await navigator.clipboard.writeText(json);
      setCopyResult({ json, message: '복사했습니다. 복사만으로는 아무것도 바뀌지 않습니다.' });
    } catch {
      setCopyResult({ json, message: '복사하지 못했습니다. 위 JSON을 직접 선택해 복사해 주세요.' });
    }
  };

  return (
    <section data-testid="feature-flag-panel" className="rounded-3xl bg-[var(--bg-secondary)] p-5 shadow-sm md:p-6">
      <div className="mb-5 flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.05] text-[#BBA8CA]">
          <Flag className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-black text-[var(--text-primary)]">기능 공개</h3>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            위 메뉴 설정은 그대로이며, 기능 공개는 그 조건을 더 좁히기만 합니다. 부모 페이지가 막히면 하위 항목도 막힙니다.
          </p>
          <p className="mt-1 break-all text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {!remoteParam
              ? '이 주소는 환경 판별 대상이 아니어서 수신값이 없습니다. 코드 기본값으로 표시합니다.'
              : snapshot
                ? `수신값(읽기 전용): ${remoteParam} · rev ${snapshot.rev}`
                : `${remoteParam} 값을 받은 적이 없어 코드 기본값으로 표시합니다.`}
          </p>
        </div>
      </div>

      <ul className="space-y-2">
        {rows.map(({ definition, received, current }) => (
          <li key={definition.key} data-testid={`flag-row-${definition.key}`} className="flex flex-col gap-3 rounded-2xl bg-black/15 px-4 py-3 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="break-all text-sm font-black text-[var(--text-primary)]">{definition.key}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${STATE_BADGES[current]}`}>{current}</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {KIND_LABELS[definition.kind]}{definition.parent ? ` · 부모 ${definition.parent}` : ''}
                {' · '}수신값 {received ?? '없음'} · 코드 기본값 {definition.codeDefault}
              </p>
            </div>
            <select
              aria-label={`${definition.key} 게시 후보 상태`}
              value={draft[definition.key] ?? current}
              onChange={(event) => setDraft((previous) => {
                const next = { ...previous };
                const value = event.target.value as FeatureState;
                if (value === current) delete next[definition.key];
                else next[definition.key] = value;
                return next;
              })}
              className="w-full shrink-0 rounded-xl border border-white/10 bg-[var(--bg-secondary)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] md:w-56"
            >
              {FEATURE_STATES.map((state) => <option key={state} value={state}>{labelFor(definition, state)}</option>)}
            </select>
          </li>
        ))}
      </ul>

      <div className="mt-5 border-t border-white/[0.06] pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-black text-[var(--text-primary)]">게시 JSON 미리보기</h4>
          <span className="rounded-full bg-[#ffbb22] px-2 py-0.5 text-[10px] font-black text-black">Master 전용 게시 후보</span>
        </div>
        {preview.changes.length === 0 ? (
          <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">위에서 상태를 바꾸면 변경 내용과 JSON이 여기에 나타납니다.</p>
        ) : (
          <>
            <ul data-testid="flag-diff" className="mt-2 space-y-1 text-xs font-bold text-[var(--text-primary)]">
              {preview.changes.map(({ key, from, to }) => <li key={key} className="break-all">{key}: {from} → {to}</li>)}
            </ul>
            {preview.error ? <p role="alert" className="mt-2 text-xs font-bold text-[#D8A4A2]">{preview.error}</p> : null}
            {preview.json ? (
              <pre data-testid="flag-json" className="mt-2 select-all whitespace-pre-wrap break-all rounded-2xl bg-black/20 px-4 py-3 text-[11px] text-[var(--text-primary)]">{preview.json}</pre>
            ) : null}
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
              이 기기가 받은 값을 바탕으로 만듭니다. 게시 전에 콘솔의 현재 rev와 값이 같은지 확인하세요.
            </p>
          </>
        )}
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={copy}
            disabled={!preview.json}
            className="rounded-2xl bg-[#BBA8CA] px-5 py-3 text-sm font-black text-[#1b161d] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            JSON 복사
          </button>
          <button type="button" disabled className="cursor-not-allowed rounded-2xl bg-white/[0.055] px-5 py-3 text-sm font-black text-[var(--text-secondary)] opacity-60">
            서버 저장 · 준비 중(별도 승인)
          </button>
          <button type="button" disabled className="cursor-not-allowed rounded-2xl bg-white/[0.055] px-5 py-3 text-sm font-black text-[var(--text-secondary)] opacity-60">
            Remote Config 게시 · 준비 중(별도 승인)
          </button>
        </div>
        {copyResult && copyResult.json === preview.json ? (
          <p role="status" className="mt-2 text-xs font-bold text-[#BBA8CA]">{copyResult.message}</p>
        ) : null}
      </div>

      <div className="mt-5 border-t border-white/[0.06] pt-5">
        <h4 className="text-sm font-black text-[var(--text-primary)]">관리자 버전 선택(이 기기)</h4>
        <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          열려 있는 작업 화면은 그대로이며, 바꾼 버전은 다음 화면 진입 때 적용됩니다.
        </p>
        <div className="mt-3 space-y-3">
          {versionRows.length
            ? versionRows.map((row) => <VersionChoiceRow key={row.definition.key} featureKey={row.definition.key} state={row.current} />)
            : <p className="text-xs text-[var(--text-secondary)]">등록된 신규 버전 항목이 아직 없습니다.</p>}
        </div>
      </div>
    </section>
  );
}
