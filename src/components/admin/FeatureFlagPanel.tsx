// 관리자 앱 설정의 '기능 관리' 구역 (#1603). 탭 2개: 업데이트 관리 / 기능 공개 관리.
// 이미 받아 둔 수신값 보관소만 구독한다: 서버 호출·Firestore R/W·리스너·폴링 0.
// 게시는 JSON 미리보기·복사까지이며 저장·Remote Config 게시는 별도 승인 전이라 만들지 않는다.
import { useState, useSyncExternalStore } from 'react';
import { Flag } from 'lucide-react';
import { FEATURE_DEFINITIONS, type FeatureDefinition } from '../../constants/featureRegistry';
import {
  getNavigationMenuAccessMode,
  NAVIGATION_MENU_KEYS,
  type NavigationVisibilitySettings,
} from '../../constants/navigationVisibility';
import {
  buildFeatureFlagPublishPreview,
  buildFeatureFlagRows,
  FEATURE_DISPLAY,
  FEATURE_STATE_LABELS,
  getFeatureAudience,
  getFeatureName,
  getUnknownRemoteKeys,
  isUpdateRow,
  type FeatureDisplayMap,
  type FeatureFlagDraft,
  type FeatureMenuModes,
} from '../../lib/featureFlagAdmin';
import { getFeatureFlagRemoteParam, readFeatureFlagSnapshot, subscribeFeatureFlags } from '../../services/featureFlagService';
import ReleaseTab from './featureFlag/ReleaseTab';
import { IDLE_CLASS, SELECTED_CLASS, type FeatureAdminView } from './featureFlag/shared';
import UpdateTab from './featureFlag/UpdateTab';

const TABS = [
  { id: 'updates', label: '업데이트 관리' },
  { id: 'release', label: '기능 공개 관리' },
] as const;

export default function FeatureFlagPanel({ registry = FEATURE_DEFINITIONS, display = FEATURE_DISPLAY, navigationSettings, navigationConfirmed = true }: {
  registry?: readonly FeatureDefinition[];
  display?: FeatureDisplayMap;
  /** 위 '상단 메뉴·페이지 이용 설정'의 저장된 값(이미 읽어 둔 것). */
  navigationSettings?: NavigationVisibilitySettings;
  navigationConfirmed?: boolean;
}) {
  const snapshot = useSyncExternalStore(subscribeFeatureFlags, readFeatureFlagSnapshot, readFeatureFlagSnapshot);
  const remoteParam = getFeatureFlagRemoteParam();
  const [tab, setTab] = useState<typeof TABS[number]['id']>('updates');
  const [draft, setDraft] = useState<FeatureFlagDraft>({});
  const [copyResult, setCopyResult] = useState<{ json: string; message: string } | null>(null);
  const rows = buildFeatureFlagRows(snapshot, registry);
  const preview = buildFeatureFlagPublishPreview(snapshot, draft, registry, display);
  const unknownKeys = getUnknownRemoteKeys(snapshot, registry);
  const states = Object.fromEntries(rows.map((row) => [row.definition.key, row.current]));
  const menuModes: FeatureMenuModes = navigationSettings
    ? Object.fromEntries(NAVIGATION_MENU_KEYS.map((key) => [`page.${key}`, getNavigationMenuAccessMode(navigationSettings, key)]))
    : {};

  const view: FeatureAdminView = {
    rows,
    registry,
    display,
    states,
    draft,
    menuModes,
    hasSnapshot: Boolean(snapshot),
    setState: (row, next) => setDraft((previous) => {
      const updated = { ...previous };
      if (next === row.current) delete updated[row.definition.key];
      else updated[row.definition.key] = next;
      return updated;
    }),
    getAudience: (definition, withDraft = false) => getFeatureAudience({
      definition, states: withDraft ? { ...states, ...draft } : states, menuModes, registry, display,
    }),
  };
  // 편집값은 게시 전이므로 세지 않는다.
  const pending = rows.filter((row) => isUpdateRow(row) && view.getAudience(row.definition).audience !== 'public').length;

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
      <div className="mb-4 flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.05] text-[#ffbb22]">
          <Flag className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-black text-[var(--text-primary)]">기능 관리</h3>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            공개 설정은 기존 로그인·요금제·상단 메뉴 조건을 더 좁히기만 합니다. 상위 페이지가 막히면 하위 기능도 막힙니다.
          </p>
          {!snapshot ? (
            <p data-testid="flag-unknown-server" className="mt-1 text-xs font-bold leading-relaxed text-[#D8A4A2]">
              서버 설정을 받은 적이 없어 확인할 수 없습니다. 아래는 코드 기본값입니다.
            </p>
          ) : null}
          {!navigationConfirmed ? (
            <p className="mt-1 text-xs font-bold leading-relaxed text-[#D8A4A2]">
              상단 메뉴 설정을 서버에서 확인하지 못해 이 기기에 저장된 값으로 판정합니다.
            </p>
          ) : null}
        </div>
      </div>

      <div role="tablist" aria-label="기능 관리" className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-black/20 p-1">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`rounded-xl px-3 py-2.5 text-xs font-black transition-all ${tab === id ? SELECTED_CLASS : IDLE_CLASS}`}
          >
            {label}{id === 'updates' ? ` · 미완료 ${pending}` : ''}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === 'updates' ? <UpdateTab view={view} /> : <ReleaseTab view={view} />}
      </div>

      {preview.changes.length ? (
        <div data-testid="flag-pending-changes" className="mt-4 rounded-2xl border border-[#ffbb22] p-4">
          <p className="text-xs font-black text-[#ffbb22]">편집 중 {preview.changes.length}건 · 게시 전이라 실제 앱은 바뀌지 않았습니다</p>
          <ul className="mt-2 space-y-1 text-xs font-bold text-[var(--text-primary)]">
            {preview.changes.map(({ key, from, to }) => (
              <li key={key}>{getFeatureName(key, display)}: {FEATURE_STATE_LABELS[from]} → {FEATURE_STATE_LABELS[to]}</li>
            ))}
          </ul>
          {preview.error ? <p role="alert" className="mt-2 text-xs font-bold text-[#D8A4A2]">{preview.error}</p> : null}
          <button type="button" onClick={() => setDraft({})} className="mt-2 rounded-xl bg-white/[0.07] px-4 py-2 text-[11px] font-black text-[var(--text-primary)]">
            편집 취소
          </button>
        </div>
      ) : null}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button type="button" disabled className="cursor-not-allowed rounded-2xl bg-white/[0.055] px-5 py-3 text-sm font-black text-[var(--text-secondary)] opacity-60">
          서버 저장 · 준비 중(별도 승인)
        </button>
        <button type="button" disabled className="cursor-not-allowed rounded-2xl bg-white/[0.055] px-5 py-3 text-sm font-black text-[var(--text-secondary)] opacity-60">
          Remote Config 게시 · 준비 중(별도 승인)
        </button>
      </div>

      <details data-testid="flag-diagnostics" className="mt-4 border-t border-white/[0.06] pt-4">
        <summary className="cursor-pointer select-none text-xs font-black text-[var(--text-secondary)]">상세 · 진단</summary>
        <div className="mt-2 space-y-1 break-all text-[11px] leading-relaxed text-[var(--text-secondary)]">
          <p>
            {!remoteParam
              ? '이 주소는 환경 판별 대상이 아니어서 수신값이 없습니다.'
              : snapshot
                ? `수신값(읽기 전용): ${remoteParam} · rev ${snapshot.rev}`
                : `${remoteParam} 값을 받은 적이 없습니다.`}
          </p>
          <p>
            이 앱에 코드가 없는 수신 항목 {unknownKeys.length}개{unknownKeys.length ? `(적용 안 함): ${unknownKeys.join(', ')}` : ''}
          </p>
          <p>다른 주소(정식·PREVIEW)에 코드가 배포됐는지는 이 화면에서 확인할 수 없습니다.</p>
        </div>
        {preview.changes.length === 0 ? (
          <p className="mt-2 text-[11px] text-[var(--text-secondary)]">상태를 편집하면 게시 후보 JSON이 여기에 나타납니다.</p>
        ) : (
          <>
            <ul data-testid="flag-diff" className="mt-2 space-y-1 text-[11px] font-bold text-[var(--text-primary)]">
              {preview.changes.map(({ key, from, to }) => <li key={key} className="break-all">{key}: {from} → {to}</li>)}
            </ul>
            {preview.json ? (
              <pre data-testid="flag-json" className="mt-2 select-all whitespace-pre-wrap break-all rounded-2xl bg-black/20 px-4 py-3 text-[11px] text-[var(--text-primary)]">{preview.json}</pre>
            ) : null}
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
              이 기기가 받은 값을 바탕으로 만듭니다. 게시 전에 콘솔의 현재 rev와 값이 같은지 확인하세요.
            </p>
          </>
        )}
        <button
          type="button"
          onClick={copy}
          disabled={!preview.json}
          className="mt-3 rounded-2xl bg-[#BBA8CA] px-5 py-3 text-sm font-black text-[#1b161d] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
        >
          JSON 복사
        </button>
        {copyResult && copyResult.json === preview.json ? (
          <p role="status" className="mt-2 text-xs font-bold text-[#BBA8CA]">{copyResult.message}</p>
        ) : null}
      </details>
    </section>
  );
}
