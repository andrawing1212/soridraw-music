// '업데이트 관리' 탭 (#1603): 새 기능·새 버전의 상태, 기존/신규 비교, 테스트·보류·공개·복구. 서버 호출 0.
// 버튼은 편집값만 바꾼다. 게시 전에는 어떤 것도 '완료'로 표시하지 않는다.
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FEATURE_STATES, type FeatureState } from '../../../constants/featureRegistry';
import { useFeatureAccess, useFeatureVersionChoice } from '../../../hooks/useFeatureAccess';
import FeatureTestBadge from '../../common/FeatureTestBadge';
import {
  ADMIN_TEST_ONLY_KEYS,
  canSelectState,
  getPublishAvailabilityNote,
  getFeatureLocation,
  getFeatureName,
  getRestoreUi,
  getUnverifiedNote,
  getVersionChoiceUi,
  isUpdateRow,
  UPDATE_STATUS_LABELS,
  type FeatureFlagRow,
} from '../../../lib/featureFlagAdmin';
import { Chip, Details, IDLE_CLASS, KIND_LABELS, SELECTED_CLASS, StatusLines, type FeatureAdminView } from './shared';

/** 이 기기에 실제로 적용되는 버전. 서버 설정·편집값과 별개로 판정 함수 결과만 보여준다. */
function DeviceVersion({ view, row }: { view: FeatureAdminView; row: FeatureFlagRow }) {
  const { definition, current } = row;
  const { key, kind } = definition;
  // 이 화면은 관리자 전용이고 관리자에게는 기존 메뉴 제한이 없다.
  const adminTestOnly = ADMIN_TEST_ONLY_KEYS.includes(key);
  const access = useFeatureAccess(key, { parentAllowed: !adminTestOnly || current === 'admin', versionApply: 'immediate', registry: view.registry });
  const legacyVerified = view.display[key]?.legacyVerified === true;
  // 선택 버튼을 쓸 수 있는 경우(관리자 선공개 + 호환 확인)에만 관리자 서버 확인을 요청한다.
  const { canChoose, choice, setChoice } = useFeatureVersionChoice(key, undefined, {
    verifyAdmin: kind === 'version' && current === 'admin' && legacyVerified && access.allowed,
  });
  const unverifiedAdmin = !canChoose;
  // This admin contract does not enable playback by itself; the player gate is a separate candidate.
  const running = !adminTestOnly && (kind === 'version' ? access.usesNewVersion : access.allowed);
  const deviceText = adminTestOnly ? (current === 'admin' && access.allowed && !access.loading && canChoose
    ? '관리자 테스트 설정 허용 · 플레이어 적용 별도 확인' : '비공개 또는 접근 확인 전 · 테스트 미허용') : !access.allowed
    ? (unverifiedAdmin ? '확인 불가(관리자 서버 확인 전) · 지금은 닫힘' : '이용 불가(차단)')
    : kind !== 'version'
      ? '사용 가능'
      : access.usesNewVersion
        ? '신규 버전'
        : unverifiedAdmin && current === 'admin' ? '기존 버전(관리자 서버 확인 전)' : '기존 버전';
  const ui = getVersionChoiceUi({ state: current, canChoose, choice, legacyVerified });

  return (
    <div className="mt-3 rounded-2xl bg-black/15 p-3">
      <p data-testid={`device-version-${key}`} className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[var(--text-primary)]">
        이 기기 적용: {deviceText}
        <FeatureTestBadge featureKey={key} access={access} registry={view.registry} />
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
        <div className={`rounded-xl border p-2 ${!running ? 'border-[#ffbb22]' : 'border-white/10'}`}>
          <p className="font-black text-[var(--text-primary)]">기존</p>
          <p>{kind === 'version' ? '지금 쓰는 화면' : '이 기능 없음'}</p>
        </div>
        <div className={`rounded-xl border p-2 ${running ? 'border-[#ffbb22]' : 'border-white/10'}`}>
          <p className="font-black text-[var(--text-primary)]">신규</p>
          <p>{kind === 'version' ? '업데이트된 화면' : '새 기능 사용'}</p>
        </div>
      </div>
      {kind === 'version' ? (
        <div data-testid={`version-choice-${key}`} className="mt-2">
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-black/20 p-1">
            {(['legacy', 'new'] as const).map((value) => (
              <button
                key={value}
                type="button"
                disabled={!ui.enabled}
                aria-pressed={ui.selected === value}
                onClick={() => setChoice(value)}
                className={`rounded-xl px-3 py-2 text-[11px] font-black transition-all disabled:cursor-not-allowed disabled:opacity-55 ${ui.selected === value ? SELECTED_CLASS : IDLE_CLASS}`}
              >
                {value === 'legacy' ? '기존 버전' : '신규 버전'}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {ui.note} 열려 있는 화면은 그대로이며 다음 진입 때 적용됩니다.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function UpdateCard({ view, row, hidden }: { view: FeatureAdminView; row: FeatureFlagRow; hidden: boolean }) {
  const [confirming, setConfirming] = useState<'public' | 'restore' | null>(null);
  const { definition, current } = row;
  const { key } = definition;
  const name = getFeatureName(key, view.display);
  const location = getFeatureLocation(definition, view.registry, view.display);
  const legacyVerified = view.display[key]?.legacyVerified === true;
  const restore = getRestoreUi(definition, legacyVerified);
  const unverified = getUnverifiedNote(definition, legacyVerified);
  const selected = view.draft[key] ?? current;
  const released = current === 'member' || current === 'public';

  const unavailable = getPublishAvailabilityNote(key);
  const can = (next: FeatureState) => canSelectState({ definition, current, next, legacyVerified });
  const choose = (next: FeatureState) => { setConfirming(null); if (can(next)) view.setState(row, next); };
  const actions = [
    { label: '관리자 테스트 시작', pressed: selected === 'admin', disabled: unverified !== null || !can('admin'), run: () => choose('admin') },
    // 공개한 새 버전을 내리는 것은 '복구'로만 한다.
    { label: '보류', pressed: selected === 'off', disabled: !can('off') || (definition.kind === 'version' && released), run: () => choose('off') },
    { label: '전체 공개', pressed: selected === 'public', disabled: !can('public'), run: () => setConfirming('public') },
    { label: '기존 버전으로 복구', pressed: false, disabled: !can('off') || !restore.supported || (current === 'off' && selected === 'off'), run: () => setConfirming('restore') },
  ];
  const target = view.getAudience(definition, true);

  // 접힘은 <details> 로만 한다: 닫혀 있어도 내용은 mount 되어 있어 판정·확인 상태가 그대로다.
  return (
    <li data-testid={`update-row-${key}`} hidden={hidden} className="rounded-2xl bg-black/15">
      <details className="group">
      <summary data-testid={`update-summary-${key}`} className="flex cursor-pointer select-none list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="break-keep text-sm font-black text-[var(--text-primary)]">{name}</span>
            <Chip>{KIND_LABELS[definition.kind]}</Chip>
            <Chip tone={current === 'admin' ? 'accent' : 'plain'}>{UPDATE_STATUS_LABELS[current]}</Chip>
            {view.draft[key] ? <Chip tone="accent">편집 중</Chip> : null}
            {view.getAudience(definition).blockedBy ? <Chip tone="warn">상위 설정으로 차단</Chip> : null}
          </span>
          <span className="mt-1 block text-[11px] text-[var(--text-secondary)]">적용 위치: {location}</span>
        </span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-white/[0.06] px-4 pb-4 pt-2">
      <StatusLines view={view} row={row} labels={UPDATE_STATUS_LABELS} />
      <DeviceVersion view={view} row={row} />
      <div className="mt-3 grid grid-cols-2 gap-1 rounded-2xl bg-black/20 p-1 lg:grid-cols-4">
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            aria-pressed={action.pressed}
            disabled={action.disabled}
            onClick={action.run}
            className={`rounded-xl px-2 py-2 text-[11px] font-black transition-all disabled:cursor-not-allowed disabled:opacity-45 ${action.pressed ? SELECTED_CLASS : IDLE_CLASS}`}
          >
            {action.label}
          </button>
        ))}
      </div>
      {unavailable ? <p data-testid={`update-publish-unavailable-${key}`} className="mt-1 text-[11px] font-bold text-[#D8A4A2]">{unavailable}</p> : null}
      {unverified ? (
        <p data-testid={`flag-unverified-${key}`} className="mt-1 text-[11px] font-bold leading-relaxed text-[#D8A4A2]">{unverified}</p>
      ) : (
        <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">{restore.note}</p>
      )}
      {confirming ? (
        <div role="alertdialog" aria-label="대상 확인" className="mt-2 rounded-2xl border border-[#ffbb22] p-3 text-[11px] leading-relaxed text-[var(--text-primary)]">
          <p className="font-black">
            {confirming === 'public' ? `'${name}'(${location})을 전체 공개로 편집할까요?` : `'${name}'(${location})을 기존 버전으로 복구하도록 편집할까요?`}
          </p>
          <p className="mt-1 text-[var(--text-secondary)]">
            {confirming === 'public'
              ? '이 주소의 앱에 코드가 있는지만 확인됩니다. 다른 주소의 배포 여부는 확인할 수 없습니다.'
              : '공개 설정만 바꿉니다. 이미 저장된 데이터는 되돌리지 않습니다.'}
            {confirming === 'public' && target.blockedBy ? ` 게시해도 ${target.blockedBy} 때문에 막힙니다.` : ''}
          </p>
          {confirming === 'public' && unverified ? (
            <p className="mt-1 font-bold text-[#D8A4A2]">전체 공개를 게시한 뒤에는 이 화면에서 복구할 수 없습니다.</p>
          ) : null}
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => choose(confirming === 'public' ? 'public' : 'off')} className={`rounded-xl px-4 py-2 font-black ${SELECTED_CLASS}`}>확인</button>
            <button type="button" onClick={() => setConfirming(null)} className="rounded-xl bg-white/[0.07] px-4 py-2 font-black">취소</button>
          </div>
        </div>
      ) : null}
      <Details view={view} row={row} />
      </div>
      </details>
    </li>
  );
}

export default function UpdateTab({ view }: { view: FeatureAdminView }) {
  const updates = view.rows.filter(isUpdateRow);
  const [filter, setFilter] = useState<FeatureState | 'all'>('all');
  if (!updates.length) {
    return (
      <p className="rounded-2xl bg-black/15 p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
        등록된 업데이트가 아직 없습니다. 새 기능이나 새 버전을 코드에 등록하면 여기에 자동으로 나타납니다.
      </p>
    );
  }
  const count = (state: FeatureState) => updates.filter((row) => row.current === state).length;
  const filters = [
    { id: 'all' as const, label: '전체', total: updates.length },
    ...FEATURE_STATES.filter((state) => count(state) > 0).map((state) => ({ id: state, label: UPDATE_STATUS_LABELS[state], total: count(state) })),
  ];
  // 게시로 고른 상태의 항목이 0개가 되면 전체를 보여준다.
  const active = filters.some((item) => item.id === filter) ? filter : 'all';
  return (
    <>
      <div role="group" aria-label="상태 필터" className="mb-3 flex flex-wrap gap-2">
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            data-filter={item.id}
            aria-pressed={active === item.id}
            onClick={() => setFilter(item.id)}
            className={`rounded-xl px-3 py-2 text-[11px] font-black transition-all ${active === item.id ? SELECTED_CLASS : `bg-white/[0.06] ${IDLE_CLASS}`}`}
          >
            {item.label} {item.total}
          </button>
        ))}
      </div>
      <ul className="space-y-2">
        {updates.map((row) => <UpdateCard key={row.definition.key} view={view} row={row} hidden={active !== 'all' && row.current !== active} />)}
      </ul>
    </>
  );
}
