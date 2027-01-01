// 관리자 '기능 관리' 두 탭이 함께 쓰는 표시 조각 (#1603). 서버 호출 0.
import type { ReactNode } from 'react';
import type { FeatureDefinition, FeatureState } from '../../../constants/featureRegistry';
import {
  getFeatureName,
  getUnverifiedNote,
  type FeatureAudience,
  type FeatureDisplayMap,
  type FeatureFlagRow,
  type FeatureMenuModes,
} from '../../../lib/featureFlagAdmin';

/** 두 탭이 공유하는 화면 상태. states = 수신값(없으면 코드 기본값), draft = 아직 게시하지 않은 편집값. */
export type FeatureAdminView = Readonly<{
  rows: readonly FeatureFlagRow[];
  registry: readonly FeatureDefinition[];
  display: FeatureDisplayMap;
  states: Readonly<Record<string, FeatureState>>;
  draft: Readonly<Record<string, FeatureState>>;
  menuModes: FeatureMenuModes;
  /** 받은 값이 있는가. 없으면 코드 기본값을 보여주는 중이다. */
  hasSnapshot: boolean;
  setState: (row: FeatureFlagRow, next: FeatureState) => void;
  getAudience: (definition: FeatureDefinition, withDraft?: boolean) => FeatureAudience;
}>;

export const KIND_LABELS: Readonly<Record<FeatureDefinition['kind'], string>> = {
  page: '페이지',
  feature: '새 기능',
  version: '새 버전',
};

export const SELECTED_CLASS = 'bg-[#ffbb22] text-black shadow-sm';
export const IDLE_CLASS = 'text-[var(--text-secondary)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]';

export function Chip({ tone = 'plain', children }: { tone?: 'plain' | 'accent' | 'warn'; children: ReactNode }) {
  const color = tone === 'accent'
    ? 'bg-[#ffbb22] text-black'
    : tone === 'warn' ? 'bg-[#D8A4A2] text-[#211615]' : 'bg-white/[0.09] text-[var(--text-primary)]';
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${color}`}>{children}</span>;
}

/** 서버 수신 설정 · 부모 차단 · 편집 중을 서로 섞지 않고 한 줄씩 보여준다. */
export function StatusLines({ view, row, labels }: {
  view: FeatureAdminView;
  row: FeatureFlagRow;
  labels: Readonly<Record<FeatureState, string>>;
}) {
  const { definition, received, current } = row;
  const draft = view.draft[definition.key];
  const actual = view.getAudience(definition);
  const next = view.getAudience(definition, true);
  // 자기는 그대로인데 상위 항목의 편집 때문에 실제 대상이 바뀌는 경우.
  const affected = !draft && next.audience !== actual.audience;
  const irreversible = (draft === 'member' || draft === 'public')
    && getUnverifiedNote(definition, view.display[definition.key]?.legacyVerified === true) !== null;
  return (
    <div className="mt-1 space-y-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
      <p>
        {received ? '서버에서 받은 설정' : view.hasSnapshot ? '서버 설정에 없음 · 코드 기본값' : '서버 설정 확인 불가 · 코드 기본값'}
        {': '}<strong className="text-[var(--text-primary)]">{labels[current]}</strong>
      </p>
      {actual.blockedBy ? (
        <p data-testid={`flag-blocked-${definition.key}`} className="font-bold text-[#D8A4A2]">
          실제로는 {labels[actual.audience]} — {actual.blockedBy} 때문에 차단
        </p>
      ) : null}
      {view.display[definition.key]?.usageNote ? (
        <p data-testid={`flag-usage-${definition.key}`}>{view.display[definition.key]?.usageNote}</p>
      ) : null}
      {draft ? (
        <p data-testid={`flag-draft-${definition.key}`} className="font-bold text-[#ffbb22]">
          편집 중(게시 전): {labels[draft]}
          {next.blockedBy ? ` · 게시해도 ${next.blockedBy} 때문에 ${labels[next.audience]}` : ''}
        </p>
      ) : null}
      {irreversible ? (
        <p data-testid={`flag-irreversible-${definition.key}`} className="font-bold text-[#D8A4A2]">
          게시하면 이 화면에서 복구할 수 없습니다.
        </p>
      ) : null}
      {affected ? (
        <p data-testid={`flag-affected-${definition.key}`} className="font-bold text-[#ffbb22]">
          게시하면 실제 {labels[next.audience]}{next.blockedBy ? ` — ${next.blockedBy}` : ''}
        </p>
      ) : null}
    </div>
  );
}

export function Details({ view, row }: { view: FeatureAdminView; row: FeatureFlagRow }) {
  const { definition, received } = row;
  return (
    <details className="mt-1 text-[11px] text-[var(--text-secondary)]">
      <summary className="cursor-pointer select-none font-bold">상세</summary>
      <p className="mt-1 break-all leading-relaxed">
        키 {definition.key} · 종류 {definition.kind}
        {definition.parent ? ` · 부모 ${definition.parent}(${getFeatureName(definition.parent, view.display)})` : ''}
        {' · '}수신값 {received ?? '없음'} · 코드 기본값 {definition.codeDefault}
      </p>
    </details>
  );
}
