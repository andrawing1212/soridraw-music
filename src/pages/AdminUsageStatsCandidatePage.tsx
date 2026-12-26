import React, { useState } from 'react';
import {
  COUNT_METRICS, GROUPS, kstDay, presetRange, previousRange, validUsageRange,
  sameRange, readCount, ratio, metricDelta, groupRows, demographicUnknownRate, measurementLabel,
  MIN_DEMOGRAPHIC_CELL,
  type DateRange, type UsagePreset, type UsageSnapshot, type Measurement, type GroupKey,
} from '../lib/adminUsageMetrics';

// Not routed or connected. A future authorized admin route must provide bounded
// aggregate snapshots; this component does not fetch, persist, or collect data.
type Props = {
  current?: UsageSnapshot;
  previous?: UsageSnapshot;
  onRangeChange?: (range: DateRange) => void;
};
const PRESETS: { days: UsagePreset; label: string }[] = [
  { days: 1, label: '오늘' }, { days: 7, label: '7일' }, { days: 30, label: '30일' }, { days: 90, label: '90일' },
];
const LABELS: Record<string, string> = {
  google: 'Google', email: '이메일', other: '기타', unknown: '미확인',
  direct: '직접 방문', search: '검색', social: '소셜', referral: '추천 링크', campaign: '캠페인',
  desktop: 'PC', mobile: '모바일', tablet: '태블릿',
  chrome: 'Chrome', safari: 'Safari', edge: 'Edge', firefox: 'Firefox',
  windows: 'Windows', macos: 'macOS', android: 'Android', ios: 'iOS', linux: 'Linux',
  studio: 'Studio', musicNote: 'Music Note', explore: 'Explore', library: 'Library',
  female: '여성', male: '남성', under18: '18세 미만', '18to24': '18~24세',
  '25to34': '25~34세', '35to44': '35~44세', '45to54': '45~54세', '55plus': '55세 이상',
};
const panel = 'rounded-2xl bg-btn-bg border border-btn-border p-4 min-w-0';
const muted = 'text-[var(--text-secondary)]';
const formatDelta = (delta: number | null) => delta === null ? '비교 불가' :
  (delta > 0 ? '+' : '') + delta.toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + '%';
function Metric({ label, value, before, suffix = '', digits = 0, unitNote }: {
  label: string; value: Measurement; before: Measurement; suffix?: string; digits?: number; unitNote?: string;
}) {
  return <div className={panel}>
    <div className={'text-sm font-semibold ' + muted}>{label}</div>
    <div className="mt-2 text-2xl font-black tabular-nums break-words">{measurementLabel(value, suffix, digits)}</div>
    <div className={'mt-2 text-xs ' + muted}>직전 기간 {measurementLabel(before, suffix, digits)} · {formatDelta(metricDelta(value, before))}</div>
    {unitNote && <div className={'mt-1 text-xs ' + muted}>{unitNote}</div>}
  </div>;
}
export default function AdminUsageStatsCandidatePage({ current, previous, onRangeChange }: Props = {}) {
  const today = kstDay();
  const [range, setRange] = useState<DateRange>(() => presetRange(7, today));
  const [custom, setCustom] = useState<DateRange>(range);
  const [isCustom, setIsCustom] = useState(false);
  const compare = previousRange(range);
  const activeSnapshot = current && sameRange(current.range, range) ? current : undefined;
  const priorSnapshot = previous && compare && sameRange(previous.range, compare) ? previous : undefined;
  const select = (next: DateRange) => {
    if (!validUsageRange(next, today)) return;
    setRange(next); setCustom(next); onRangeChange?.(next);
  };
  const get = (k: typeof COUNT_METRICS[number][0]) => readCount(activeSnapshot, k);
  const before = (k: typeof COUNT_METRICS[number][0]) => readCount(priorSnapshot, k);
  const activeRate = (s?: UsageSnapshot) => ratio(readCount(s, 'activeUsers'), readCount(s, 'visitors'), true);
  const applyRate = (s?: UsageSnapshot) => ratio(readCount(s, 'applyUsers'), readCount(s, 'activeUsers'), true);
  const activeTime = (s?: UsageSnapshot) => ratio(readCount(s, 'activeSeconds'), readCount(s, 'activeUsers'));
  const sessionTime = (s?: UsageSnapshot) => ratio(readCount(s, 'activeSeconds'), readCount(s, 'sessions'));
  return <section className="space-y-5 text-[var(--text-primary)]">
    <div>
      <h1 className="text-2xl md:text-4xl font-black">이용 통계</h1>
      <p className={'mt-1 text-sm ' + muted}>한국 시간 기준 · 오늘 포함 기간은 집계 중일 수 있습니다.</p>
    </div>
    <div className={panel + ' space-y-3'}>
      <div className="flex flex-wrap gap-2" aria-label="조회 기간">
        {PRESETS.map(p => <button key={p.days} type="button" aria-pressed={!isCustom && sameRange(range, presetRange(p.days, today))}
          className={'rounded-xl px-3 py-2 text-sm font-bold ' + (!isCustom && sameRange(range, presetRange(p.days, today)) ? 'bg-brand-orange text-white' : 'bg-btn-hover ' + muted)}
          onClick={() => { setIsCustom(false); select(presetRange(p.days, today)); }}>{p.label}</button>)}
        <button type="button" aria-pressed={isCustom} className={'rounded-xl px-3 py-2 text-sm font-bold ' + (isCustom ? 'bg-brand-orange text-white' : 'bg-btn-hover ' + muted)}
          onClick={() => setIsCustom(true)}>직접 선택</button>
      </div>
      {isCustom && <form onSubmit={e => { e.preventDefault(); select(custom); }} className="flex flex-wrap gap-3 items-end">
        <label className="min-w-0 text-sm">시작일<input type="date" className="block max-w-full mt-1 bg-btn-hover rounded-lg p-2" value={custom.start} max={today} onChange={e => setCustom(r => ({...r, start: e.target.value}))}/></label>
        <label className="min-w-0 text-sm">종료일<input type="date" className="block max-w-full mt-1 bg-btn-hover rounded-lg p-2" value={custom.end} max={today} onChange={e => setCustom(r => ({...r, end: e.target.value}))}/></label>
        <button type="submit" disabled={!validUsageRange(custom, today)} className="rounded-lg bg-brand-orange px-4 py-2 text-white disabled:opacity-40">조회</button>
        {!validUsageRange(custom, today) && <p role="status" className={'text-xs ' + muted}>오늘 이전의 1~90일 범위를 선택하세요.</p>}
      </form>}
      <p className={'text-xs ' + muted}>선택 {range.start} ~ {range.end} · 직전 동일 길이 {compare?.start} ~ {compare?.end}</p>
      {!activeSnapshot && <p role="status" className="text-sm">통계 데이터 연결 전 또는 이 기간의 집계가 없습니다. 수치를 추정하지 않습니다.</p>}
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {COUNT_METRICS.map(([key,label]) => <Metric key={key} label={label} value={get(key)} before={before(key)}/>)}
      <Metric label="활성 사용자 비율" value={activeRate(activeSnapshot)} before={activeRate(priorSnapshot)} suffix="%" digits={1} unitNote="기간 내 활성 사용자 / 순 방문 사용자"/>
      <Metric label="다음곡에 적용 사용자 비율" value={applyRate(activeSnapshot)} before={applyRate(priorSnapshot)} suffix="%" digits={1} unitNote="적용 성공 사용자 / 기간 내 활성 사용자"/>
      <Metric label="활성 사용자당 평균 활성 시간" value={activeTime(activeSnapshot)} before={activeTime(priorSnapshot)} suffix="초" digits={1} unitNote="활성 시간 합계 / 기간 내 활성 사용자"/>
      <Metric label="세션당 평균 활성 시간" value={sessionTime(activeSnapshot)} before={sessionTime(priorSnapshot)} suffix="초" digits={1} unitNote="활성 시간 합계 / 세션 수"/>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
      {(Object.keys(GROUPS) as GroupKey[]).map(key => <section key={key} className={panel}>
        <h2 className="font-bold mb-3">{GROUPS[key].label}</h2>
        <dl className="space-y-2">
          {groupRows(activeSnapshot, key).map(row => <div key={row.key} className="flex gap-2 items-baseline justify-between text-sm">
            <dt className={muted}>{LABELS[row.key]}</dt><dd className="font-semibold tabular-nums">{measurementLabel(row.value)}</dd>
          </div>)}
        </dl>
        {(key === 'gender' || key === 'age') && <p className={'mt-3 text-xs ' + muted}>미확인 비율: {measurementLabel(demographicUnknownRate(activeSnapshot, key), '%', 1)} · {MIN_DEMOGRAPHIC_CELL}명 미만 비공개 기준</p>}
      </section>)}
    </div>
    <section className={panel}>
      <h2 className="font-bold">전환 단계</h2>
      <p className={'text-xs mt-1 ' + muted}>각 단계의 기간 내 사용자 수입니다. 동일 코호트 연결이 검증되기 전에는 전환율로 표시하지 않습니다.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-3">
        {([['visitors','방문'], ['signups','가입'], ['apiConnected','API 연결'], ['firstGenerated','첫 생성'], ['returned','재방문']] as const).map(([key,label]) =>
          <div key={key} className="bg-btn-hover rounded-xl p-3"><p className={'text-xs ' + muted}>{label}</p><p className="font-bold mt-1">{measurementLabel(get(key))}</p></div>)}
      </div>
    </section>
  </section>;
}
