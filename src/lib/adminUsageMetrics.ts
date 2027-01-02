// Pure aggregate contract. Never derive historical activity from profile snapshots.
const DAY = 86_400_000;
const KST = 9 * 60 * 60 * 1000;
export const MAX_USAGE_DAYS = 90;
export const MIN_DEMOGRAPHIC_CELL = 5;
export type DateRange = { start: string; end: string };
export type UsagePreset = 1 | 7 | 30 | 90;
export function kstDay(now = Date.now()): string {
  return new Date(now + KST).toISOString().slice(0, 10);
}
function dayIndex(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const ms = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? ms / DAY : null;
}
const dayString = (index: number) => new Date(index * DAY).toISOString().slice(0, 10);
export function rangeDays(range: DateRange): number | null {
  const start = dayIndex(range.start);
  const end = dayIndex(range.end);
  if (start === null || end === null) return null;
  const days = end - start + 1;
  return days >= 1 && days <= MAX_USAGE_DAYS ? days : null;
}
export function validUsageRange(range: DateRange, today: string): boolean {
  return rangeDays(range) !== null && dayIndex(today) !== null && range.end <= today;
}
export function presetRange(days: UsagePreset, today: string): DateRange {
  const end = dayIndex(today);
  if (end === null) throw new RangeError('Invalid KST day');
  return { start: dayString(end - days + 1), end: today };
}
export function previousRange(range: DateRange): DateRange | null {
  const days = rangeDays(range);
  const start = dayIndex(range.start);
  return days === null || start === null ? null : {
    start: dayString(start - days),
    end: dayString(start - 1),
  };
}
export function sameRange(a: DateRange, b: DateRange): boolean {
  return a.start === b.start && a.end === b.end;
}
export type Measurement = { state: 'measured'; value: number } | { state: 'uncollected' | 'unavailable' | 'suppressed' };
export const UNCOLLECTED: Measurement = { state: 'uncollected' };
function countValue(m: Measurement | undefined): number | null {
  if (m?.state !== 'measured' || !Number.isSafeInteger(m.value) || m.value < 0) return null;
  return m.value;
}
export const COUNT_METRICS = [
  ['signups', '가입자'], ['visitors', '순 방문 사용자'], ['activeUsers', '기간 내 활성 사용자'],
  ['dau', '종료일 DAU'], ['wau', '종료일 기준 WAU'], ['mau', '종료일 기준 MAU'],
  ['sessions', '세션'], ['generated', '곡 생성 성공'], ['generationFailed', '곡 생성 실패'],
  ['applyUsers', '다음곡에 적용 성공 사용자'], ['applySuccess', '다음곡에 적용 성공 횟수'],
  ['applyOwn', '내 곡 적용 성공 횟수'], ['applyPublic', '타인 공개곡 적용 성공 횟수'],
  ['apiConnected', 'API 연결 완료 사용자'], ['firstGenerated', '첫 생성 성공 사용자'],
  ['returned', '재방문 사용자'],
] as const;
export type CountMetric = typeof COUNT_METRICS[number][0] | 'activeSeconds';
export const GROUPS = {
  signupMethod: { label: '가입 방식', keys: ['google', 'email', 'other', 'unknown'] },
  loginMethod: { label: '로그인 방식', keys: ['google', 'email', 'other', 'unknown'] },
  channel: { label: '유입 채널', keys: ['direct', 'search', 'social', 'referral', 'campaign', 'other', 'unknown'] },
  device: { label: '기기', keys: ['desktop', 'mobile', 'tablet', 'other', 'unknown'] },
  browser: { label: '브라우저', keys: ['chrome', 'safari', 'edge', 'firefox', 'other', 'unknown'] },
  os: { label: '운영체제', keys: ['windows', 'macos', 'android', 'ios', 'linux', 'other', 'unknown'] },
  features: { label: '기능 이용', keys: ['studio', 'musicNote', 'explore', 'library', 'other', 'unknown'] },
  gender: { label: '성별 (선택 응답)', keys: ['female', 'male', 'other', 'unknown'] },
  age: { label: '연령대 (선택 응답)', keys: ['under18', '18to24', '25to34', '35to44', '45to54', '55plus', 'unknown'] },
} as const;
export type GroupKey = keyof typeof GROUPS;
// Supply only bounded, aggregate values from an authorized source. No user IDs or raw events.
export type UsageSnapshot = {
  range: DateRange;
  counts: Partial<Record<CountMetric, Measurement>>;
  groups?: Partial<Record<GroupKey, Readonly<Record<string, Measurement>>>>;
};
export function readCount(snapshot: UsageSnapshot | undefined, key: CountMetric): Measurement {
  const m = snapshot?.counts[key];
  if (!m) return UNCOLLECTED;
  if (m.state !== 'measured') return m;
  return countValue(m) === null ? { state: 'unavailable' } : m;
}
export function ratio(numerator: Measurement, denominator: Measurement, percent = false): Measurement {
  const n = countValue(numerator), d = countValue(denominator);
  if (numerator.state === 'suppressed' || denominator.state === 'suppressed') return { state: 'suppressed' };
  if (numerator.state === 'unavailable' || denominator.state === 'unavailable') return { state: 'unavailable' };
  if (n === null || d === null) return UNCOLLECTED;
  if (!d || (percent && n > d)) return { state: 'unavailable' };
  return { state: 'measured', value: (n / d) * (percent ? 100 : 1) };
}
export function metricDelta(current: Measurement, previous: Measurement): number | null {
  if (current.state !== 'measured' || previous.state !== 'measured' ||
      !Number.isFinite(current.value) || !Number.isFinite(previous.value) || current.value < 0 || previous.value <= 0) return null;
  return (current.value - previous.value) / previous.value * 100;
}
export function groupRows(snapshot: UsageSnapshot | undefined, key: GroupKey): { key: string; value: Measurement }[] {
  const values = snapshot?.groups?.[key];
  const rows = GROUPS[key].keys.map(k => {
    const value = values?.[k] ?? UNCOLLECTED;
    return { key: k, value: value.state === 'measured' && countValue(value) === null ? { state: 'unavailable' } as Measurement : value };
  });
  // Suppress the entire demographic breakdown (including unknown), not just one cell.
  // No incomplete demographic vector or complementary disclosure.
  // With no measured or suppressed cell there is nothing to protect: keep rows as-is,
  // so data that was never collected is not presented as hidden data.
  const hasData = rows.some(row => row.value.state === 'measured' || row.value.state === 'suppressed');
  if ((key === 'gender' || key === 'age') && hasData && rows.some(row => {
    const count = countValue(row.value);
    return count === null || (count > 0 && count < MIN_DEMOGRAPHIC_CELL);
  })) {
    return rows.map(row => ({ key: row.key, value: { state: 'suppressed' } }));
  }
  return rows;
}
export function demographicUnknownRate(snapshot: UsageSnapshot | undefined, key: 'gender' | 'age'): Measurement {
  const rows = groupRows(snapshot, key);
  if (rows.some(row => row.value.state === 'suppressed')) return { state: 'suppressed' };
  if (rows.some(row => row.value.state === 'unavailable')) return { state: 'unavailable' };
  const counts = rows.map(row => countValue(row.value));
  if (counts.some(n => n === null)) return UNCOLLECTED;
  const total = counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);
  const unknown = rows.find(row => row.key === 'unknown')?.value ?? UNCOLLECTED;
  return ratio(unknown, { state: 'measured', value: total }, true);
}
export function measurementLabel(m: Measurement, suffix = '', digits = 0): string {
  if (m.state === 'measured') {
    if (!Number.isFinite(m.value) || m.value < 0) return '확인 불가';
    return m.value.toLocaleString('ko-KR', { maximumFractionDigits: digits }) + suffix;
  }
  return { uncollected: '미수집', unavailable: '확인 불가', suppressed: '소수집단 비공개' }[m.state];
}
