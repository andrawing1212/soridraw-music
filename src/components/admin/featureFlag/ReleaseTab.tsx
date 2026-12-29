// '기능 공개 관리' 탭 (#1603): 페이지 목록 → 펼치면 개별 기능. 서버 호출 0.
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FEATURE_STATES } from '../../../constants/featureRegistry';
import {
  canSelectState,
  getPublishAvailabilityNote,
  FEATURE_STATE_LABELS,
  getFeatureName,
  getPublicOnlyNote,
  getUnverifiedNote,
  VERSION_STATE_LABELS,
  type FeatureFlagRow,
  type FeatureTreeNode,
  buildFeatureTree,
} from '../../../lib/featureFlagAdmin';
import { Chip, Details, IDLE_CLASS, KIND_LABELS, SELECTED_CLASS, StatusLines, type FeatureAdminView } from './shared';

function ReleaseRow({ view, row }: { view: FeatureAdminView; row: FeatureFlagRow }) {
  const { definition, current } = row;
  const { key, kind } = definition;
  const name = getFeatureName(key, view.display);
  const labels = kind === 'version' ? VERSION_STATE_LABELS : FEATURE_STATE_LABELS;
  const legacyVerified = view.display[key]?.legacyVerified === true;
  const selected = view.draft[key] ?? current;
  const unverified = getUnverifiedNote(definition, legacyVerified);
  const publicOnly = getPublicOnlyNote(key);
  const unavailable = getPublishAvailabilityNote(key);
  return (
    <div data-testid={`flag-row-${key}`} className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-black text-[var(--text-primary)]">{name}</span>
        {kind === 'page' ? null : <Chip>{KIND_LABELS[kind]}</Chip>}
        {view.getAudience(definition).blockedBy ? <Chip tone="warn">상위 설정으로 차단</Chip> : null}
      </div>
      <StatusLines view={view} row={row} labels={labels} />
      <div role="group" aria-label={`${name} 공개 범위`} className="mt-2 grid grid-cols-2 gap-1 rounded-2xl bg-black/20 p-1 sm:grid-cols-4">
        {[...FEATURE_STATES].reverse().map((state) => (
          <button
            key={state}
            type="button"
            data-state={state}
            aria-pressed={selected === state}
            disabled={!canSelectState({ definition, current, next: state, legacyVerified })}
            onClick={() => view.setState(row, state)}
            className={`rounded-xl px-2 py-2 text-[11px] font-black transition-all disabled:cursor-not-allowed disabled:opacity-45 ${selected === state ? SELECTED_CLASS : IDLE_CLASS}`}
          >
            {labels[state]}
          </button>
        ))}
      </div>
      {unverified ? (
        <p data-testid={`flag-unverified-${key}`} className="mt-1 text-[11px] font-bold leading-relaxed text-[#D8A4A2]">{unverified}</p>
      ) : null}
      {unavailable ? <p data-testid={`flag-publish-unavailable-${key}`} className="mt-1 text-[11px] font-bold text-[#D8A4A2]">{unavailable}</p> : null}
      {publicOnly ? (
        <p data-testid={`flag-public-only-${key}`} className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">{publicOnly}</p>
      ) : null}
      <Details view={view} row={row} />
    </div>
  );
}

function Children({ view, nodes }: { view: FeatureAdminView; nodes: readonly FeatureTreeNode[] }) {
  return (
    <ul className="mt-3 space-y-3 border-l-2 border-white/10 pl-3">
      {nodes.map((node) => (
        <li key={node.row.definition.key}>
          <ReleaseRow view={view} row={node.row} />
          {node.children.length ? <Children view={view} nodes={node.children} /> : null}
        </li>
      ))}
    </ul>
  );
}

function PageCard({ view, node }: { view: FeatureAdminView; node: FeatureTreeNode }) {
  const [open, setOpen] = useState(false);
  const { key } = node.row.definition;
  return (
    <li className="rounded-2xl bg-black/15 p-4">
      <ReleaseRow view={view} row={node.row} />
      {node.children.length ? (
        <>
          <button
            type="button"
            aria-expanded={open}
            data-testid={`expand-${key}`}
            onClick={() => setOpen((value) => !value)}
            className="mt-2 inline-flex items-center gap-1 rounded-xl bg-white/[0.06] px-3 py-2 text-[11px] font-black text-[var(--text-primary)]"
          >
            개별 기능 {node.children.length}개
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
          {open ? <Children view={view} nodes={node.children} /> : null}
        </>
      ) : (
        <p className="mt-2 text-[11px] text-[var(--text-secondary)]">등록된 개별 기능 없음</p>
      )}
    </li>
  );
}

export default function ReleaseTab({ view }: { view: FeatureAdminView }) {
  const { pages, orphans } = buildFeatureTree(view.rows);
  return (
    <>
      <ul className="space-y-3">
        {pages.map((node) => <PageCard key={node.row.definition.key} view={view} node={node} />)}
      </ul>
      {orphans.length ? (
        <div className="mt-3 rounded-2xl border border-[#D8A4A2] p-4">
          <p className="text-xs font-black text-[#D8A4A2]">소속 페이지를 확인할 수 없는 항목(차단됨)</p>
          <div className="mt-3 space-y-3">{orphans.map((row) => <ReleaseRow key={row.definition.key} view={view} row={row} />)}</div>
        </div>
      ) : null}
    </>
  );
}
