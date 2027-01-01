// 관리자 앱 설정의 '기능 관리' 구역 (#1603). 탭 2개: 업데이트 관리 / 기능 공개 관리.
// 이미 받아 둔 수신값 보관소만 구독한다: 서버 호출·Firestore R/W·리스너·폴링 0.
// 서버 확인·게시 버튼은 FEATURE_FLAG_PUBLISH_ENABLED(별도 승인) 전까지 비활성이다. 그 전에는 JSON 미리보기·복사만 된다.
import { useState, useSyncExternalStore } from 'react';
import { Flag } from 'lucide-react';
import { FEATURE_DEFINITIONS, type FeatureDefinition } from '../../constants/featureRegistry';
import {
  getNavigationMenuAccessMode,
  NAVIGATION_MENU_KEYS,
  type NavigationVisibilitySettings,
} from '../../constants/navigationVisibility';
import {
  buildExplicitOffChanges,
  buildFeatureFlagPublishPreview,
  buildFeatureFlagPublishRequest,
  buildFeatureFlagRows,
  buildRestoreChanges,
  describeFeatureFlagServerError,
  diffFeatureFlagDraft,
  FEATURE_DISPLAY,
  FEATURE_FLAG_PUBLISH_ENABLED,
  FEATURE_STATE_LABELS,
  getFeatureAudience,
  getFeatureName,
  getPublishBlockNote,
  getUnknownRemoteKeys,
  isUpdateRow,
  canSelectState,
  parseFeatureFlagServerState,
  SERVER_ERROR_TITLES,
  type FeatureDisplayMap,
  type FeatureFlagChange,
  type FeatureFlagDraft,
  type FeatureFlagServerError,
  type FeatureFlagServerState,
  type FeatureMenuModes,
} from '../../lib/featureFlagAdmin';
import { callFeatureFlagFunction } from '../../services/featureFlagPublishClient';
import {
  getFeatureFlagEnvironment,
  getFeatureFlagRemoteParam,
  ingestFeatureFlagValue,
  readFeatureFlagSnapshot,
  subscribeFeatureFlags,
} from '../../services/featureFlagService';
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
  const received = useSyncExternalStore(subscribeFeatureFlags, readFeatureFlagSnapshot, readFeatureFlagSnapshot);
  const [server, setServer] = useState<FeatureFlagServerState | null>(null);
  const [lastPublished, setLastPublished] = useState<readonly FeatureFlagChange[]>([]);
  const [busy, setBusy] = useState(false);
  const [serverMessage, setServerMessage] = useState<{ ok: boolean; text: string; kind?: FeatureFlagServerError['kind'] } | null>(null);
  // 서버 값을 확인한 뒤에는 화면·diff 의 기준이 그 값이다(이 기기의 수신값이 낡았을 수 있다).
  const snapshot = server?.snapshot ?? received;
  const environment = getFeatureFlagEnvironment();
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
      if (!canSelectState({definition: row.definition, current: row.current, next, legacyVerified: display[row.definition.key]?.legacyVerified === true})) return previous;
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

  const readServer = async () => {
    if (!FEATURE_FLAG_PUBLISH_ENABLED || !environment || busy) return;
    setBusy(true);
    setServerMessage(null);
    try {
      const next = parseFeatureFlagServerState(await callFeatureFlagFunction({ action: 'read', environment }), environment);
      if (!next) throw new Error('서버 응답을 확인하지 못했습니다.');
      // 확인 전에 고른 편집값은 다른 값을 보고 고른 것일 수 있어 버린다.
      setDraft({});
      setLastPublished([]);
      setServer(next);
      setServerMessage({ ok: true, text: `서버 값 rev ${next.snapshot.rev}을 확인했습니다. 지금 고르고 게시하세요.` });
    } catch (error) {
      setServer(null);
      setServerMessage({ ok: false, ...describeFeatureFlagServerError(error, 'read') });
    } finally {
      setBusy(false);
    }
  };

  const publish = async (changes: readonly FeatureFlagChange[], label: string) => {
    if (!FEATURE_FLAG_PUBLISH_ENABLED || !environment || !server || busy || !changes.length) return;
    // 상위 제한 등으로 거절될 게시는 보내지 않는다. 확인한 서버 값과 되돌리기 기록도 그대로 둔다.
    const blockNote = getPublishBlockNote(server.snapshot, changes, registry, display);
    if (blockNote) {
      setServerMessage({ ok: false, text: blockNote });
      return;
    }
    const summary = changes
      .map(({ key, from, to }) => `${getFeatureName(key, display)}: ${FEATURE_STATE_LABELS[from]} → ${FEATURE_STATE_LABELS[to]}`)
      .join('\n');
    if (!window.confirm(`${environment.toUpperCase()}에 ${label}할까요?\n${summary}`)) return;
    setBusy(true);
    setServerMessage(null);
    try {
      const result = await callFeatureFlagFunction(buildFeatureFlagPublishRequest(environment, server, changes));
      const next = parseFeatureFlagServerState(result, environment);
      if (!next) throw new Error('게시 결과를 확인하지 못했습니다.');
      ingestFeatureFlagValue(next.value);
      setServer(next);
      setLastPublished(changes);
      // 게시 결과와 같아진 편집값만 비운다. 되돌리기·모두 비공개에 없던 편집값과 게시 중에 고른 값은 남긴다.
      setDraft((previous) => Object.fromEntries(
        diffFeatureFlagDraft(next.snapshot, previous, registry).map(({ key, to }) => [key, to]),
      ));
      setServerMessage({ ok: true, text: `rev ${next.snapshot.rev}로 게시했습니다.` });
    } catch (error) {
      // 적용됐는지 알 수 없을 수 있다. 다시 확인하기 전에는 게시할 수 없다.
      setServer(null);
      setLastPublished([]);
      const { kind, text } = describeFeatureFlagServerError(error, 'publish');
      setServerMessage({ ok: false, kind, text: lastPublished.length ? `${text} 직전 게시 되돌리기 기록은 지워졌습니다.` : text });
    } finally {
      setBusy(false);
    }
  };

  const serverReady = FEATURE_FLAG_PUBLISH_ENABLED && Boolean(server) && !busy;
  const offChanges = server ? buildExplicitOffChanges(server.snapshot, registry, display) : [];
  const restoreChanges = buildRestoreChanges(lastPublished);
  const serverButtonClass = `rounded-2xl bg-white/[0.055] px-5 py-3 text-sm font-black disabled:cursor-not-allowed disabled:opacity-60 ${
    FEATURE_FLAG_PUBLISH_ENABLED ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
  }`;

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
        <button type="button" onClick={readServer} disabled={!FEATURE_FLAG_PUBLISH_ENABLED || !environment || busy} className={serverButtonClass}>
          {FEATURE_FLAG_PUBLISH_ENABLED ? '서버 값 확인' : '서버 저장 · 준비 중(별도 승인)'}
        </button>
        <button type="button" onClick={() => publish(preview.changes, '게시')} disabled={!serverReady || !preview.json} className={serverButtonClass}>
          {FEATURE_FLAG_PUBLISH_ENABLED ? 'Remote Config 게시' : 'Remote Config 게시 · 준비 중(별도 승인)'}
        </button>
        {FEATURE_FLAG_PUBLISH_ENABLED ? (
          <>
            <button
              type="button"
              onClick={() => publish(restoreChanges, '직전 게시 되돌리기를 게시')}
              disabled={!serverReady || !restoreChanges.length}
              className={serverButtonClass}
            >
              직전 게시 되돌리기
            </button>
            <button
              type="button"
              onClick={() => publish(offChanges, '새 기능 모두 비공개를 게시')}
              disabled={!serverReady || !offChanges.length}
              className={serverButtonClass}
            >
              새 기능 모두 비공개
            </button>
          </>
        ) : null}
      </div>
      {serverMessage ? (
        <p role="status" className={`mt-2 text-xs font-bold ${serverMessage.ok ? 'text-[#BBA8CA]' : 'text-[#D8A4A2]'}`}>
          {serverMessage.kind ? <strong className="block font-black">{SERVER_ERROR_TITLES[serverMessage.kind]}</strong> : null}
          {serverMessage.text}
        </p>
      ) : FEATURE_FLAG_PUBLISH_ENABLED && !server && !busy ? (
        <p className="mt-2 text-xs font-bold text-[var(--text-secondary)]">
          게시와 '새 기능 모두 비공개'는 '서버 값 확인' 뒤에 할 수 있습니다. 확인하면 편집 중인 값은 지워집니다.
        </p>
      ) : null}

      <details data-testid="flag-diagnostics" className="mt-4 border-t border-white/[0.06] pt-4">
        <summary className="cursor-pointer select-none text-xs font-black text-[var(--text-secondary)]">상세 · 진단</summary>
        <div className="mt-2 space-y-1 break-all text-[11px] leading-relaxed text-[var(--text-secondary)]">
          <p>
            {!remoteParam
              ? '이 주소는 환경 판별 대상이 아니어서 수신값이 없습니다.'
              : snapshot
                ? `${server ? '서버 확인값' : '수신값(읽기 전용)'}: ${remoteParam} · rev ${snapshot.rev}`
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
