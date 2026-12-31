// #1604 — 최근곡 텍스트 정산(150초)은 UID 하나의 타이머를 공유한다. 그 창 안에서 여러 곡을
// 편집하면 마지막 곡만 남지 않도록, 아직 정본에 반영하지 않은 곡을 모두 보관한다(순수 함수, I/O 없음).
import { patchExactRecentTextRow436, type RecentRecoverySong } from './recentUnconfirmedRecovery436';

const MAX_PENDING_ROWS = 10; // 최근곡 문서의 최대 행 수와 같다.

/** 같은 곡은 최신 내용으로 교체하고 맨 뒤(최신)로 보낸다. */
export const addPendingRecentTextRow = <T>(
  rows: readonly T[] | undefined,
  row: T | undefined,
  isSame: (left: T, right: T) => boolean,
): T[] => {
  const previous = rows || [];
  if (!row) return [...previous];
  return [...previous.filter((item) => !isSame(item, row)), row].slice(-MAX_PENDING_ROWS);
};

/** 함께 정산하는 곡들의 mirror 대상을 합친다. 같은 곡은 새 대상이 우선한다. */
export const mergePendingMirrorTargets = <T extends { targetSongId: string }>(
  next: readonly T[] | undefined,
  previous: readonly T[] | undefined,
): T[] => {
  const ids = new Set((next || []).map((target) => target.targetSongId));
  return [...(next || []), ...(previous || []).filter((target) => !ids.has(target.targetSongId))].slice(0, MAX_PENDING_ROWS);
};

/** 병합 불가로 보류한 곡은 정본을 읽어도 그 행만 로컬 초안을 유지한다. 정본에서 삭제된 곡은 되살리지 않는다. */
export const keepHeldRecentRows = <T extends RecentRecoverySong>(
  canonical: readonly T[],
  cached: readonly T[],
  heldIds: readonly string[],
  getStableId: (song: T) => string | null,
): T[] => canonical.map((row) => {
  const id = getStableId(row);
  return (id && heldIds.includes(id) && cached.find((item) => getStableId(item) === id)) || row;
});

/**
 * 대기 중인 편집을 정본 행 목록에 텍스트만 덧씌운다. 삭제된 곡과 더 새로운 정본 텍스트가 있는 곡은
 * 건너뛴다(patchExactRecentTextRow436 규칙 그대로). applied 는 실제로 반영한 곡의 결과 행이다.
 * 한 곡의 병합 예외(가사 이력 용량·id 충돌)는 그 곡만 failed 로 돌려주고 나머지는 계속 반영한다.
 */
export const applyPendingRecentTextRows = (
  canonical: readonly RecentRecoverySong[],
  pendingRows: readonly RecentRecoverySong[],
  getStableId: (song: RecentRecoverySong) => string | null,
): { rows: RecentRecoverySong[]; applied: RecentRecoverySong[]; failed: { row: RecentRecoverySong; error: unknown }[] } => {
  let rows = [...canonical];
  const applied: RecentRecoverySong[] = [];
  const failed: { row: RecentRecoverySong; error: unknown }[] = [];
  for (const pending of pendingRows) {
    let patched: RecentRecoverySong[] | null;
    try {
      patched = patchExactRecentTextRow436(rows, pending, getStableId);
    } catch (error) {
      failed.push({ row: pending, error });
      continue;
    }
    if (!patched) continue;
    rows = patched;
    const id = getStableId(pending);
    const row = rows.find((song) => getStableId(song) === id);
    if (row) applied.push(row);
  }
  return { rows, applied, failed };
};
