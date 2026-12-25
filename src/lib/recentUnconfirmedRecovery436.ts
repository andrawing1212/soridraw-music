// app436 — recover only demonstrably newer, locally retained generated rows.
// This helper is pure: it never reads/writes shared user data or makes a
// cache look canonical. A skipped recovery retains the local only-copy.
export type RecentRecoverySong = Record<string, any>;
export type RecentRecoveryPlan = { songs: RecentRecoverySong[]; recovered: RecentRecoverySong[] };

export const planRecentUnconfirmedRecovery436 = (
  canonical: readonly RecentRecoverySong[],
  local: readonly RecentRecoverySong[],
  unconfirmedIds: readonly string[],
  canonicalVersion: number,
  getStableId: (song: RecentRecoverySong) => string | null,
): RecentRecoveryPlan | null => {
  if (!Number.isSafeInteger(canonicalVersion) || canonicalVersion <= 0) return null;
  if (!Array.isArray(canonical) || !Array.isArray(local) || !Array.isArray(unconfirmedIds)) return null;
  // This release targets ONLY the observed 9 canonical / 10 local,
  // single unconfirmed newly generated row. Never repair clear/delete or
  // unrelated shorter catalogs via speculative cache reconciliation.
  if (canonical.length !== 9 || local.length !== 10 || unconfirmedIds.length > 10) return null;
  const canonicalIds = new Set(canonical.map(getStableId).filter(Boolean));
  if (canonicalIds.size !== 9) return null;
  const localIds = new Set(local.map(getStableId).filter(Boolean));
  if (localIds.size !== 10 || ![...canonicalIds].every((id) => localIds.has(id))) return null;
  const localById = new Map<string, RecentRecoverySong>();
  for (const song of local) {
    const id = getStableId(song);
    if (id && !localById.has(id)) localById.set(id, song);
  }

  // Never reinterpret an arbitrary cache-only song as a new generation. The
  // existing generation-time durable UID-scoped unconfirmed marker is required.
  const missing = [...new Set(unconfirmedIds)]
    .filter((id) => id && !canonicalIds.has(id));
  if (missing.length !== 1 || canonical.length + missing.length !== 10) return null;
  const recovered: RecentRecoverySong[] = [];
  for (const id of missing) {
    const song = localById.get(id);
    const createdAt = Number(song?.createdAt || 0);
    // If a later canonical mutation occurred, this row might have been
    // deliberately removed. Never resurrect it without stronger provenance.
    if (!song || !Number.isSafeInteger(createdAt) || createdAt <= canonicalVersion) return null;
    recovered.push(song);
  }
  const finalSongs = [...recovered, ...canonical];
  if (finalSongs.length > 10) return null;
  return { songs: finalSongs, recovered };
};

// Apply one settled Recent text edit to its exact canonical row, never to an
// older aggregate copied from a different device. No added/removed memberships.
export const patchExactRecentTextRow436 = (
  canonical: readonly RecentRecoverySong[],
  editedSong: RecentRecoverySong,
  getStableId: (song: RecentRecoverySong) => string | null,
): RecentRecoverySong[] | null => {
  if (!Array.isArray(canonical) || canonical.length === 0 || canonical.length > 10) return null;
  const targetId = getStableId(editedSong);
  if (!targetId) return null;
  const matches = canonical
    .map((song, index) => getStableId(song) === targetId ? index : -1)
    .filter((index) => index >= 0);
  // Deleted/ambiguous canonical identity cannot be silently recreated.
  if (matches.length !== 1) return null;
  const original = canonical[matches[0]];
  // A save-heart or media update can advance a generic updatedAtMs without
  // editing text. Prefer the dedicated text-edit revision on BOTH sides to
  // avoid discarding a later genuine title/lyrics edit on another device.
  const originalTextAt = Number(original.appliedKeywords?.editedInStudioAt || 0);
  const pendingTextAt = Number(editedSong.appliedKeywords?.editedInStudioAt || 0);
  const currentEditAt = originalTextAt > 0 ? originalTextAt
    : pendingTextAt > 0 ? 0 : Number(original.updatedAtMs || 0);
  const incomingEditAt = pendingTextAt > 0 ? pendingTextAt
    : originalTextAt > 0 ? 0 : Number(editedSong.updatedAtMs || 0);
  const staleText = currentEditAt > 0 && incomingEditAt > 0 && currentEditAt > incomingEditAt;
  const hasHistory = editedSong.lyricGenerationHistoryV1 != null;
  if (staleText && !hasHistory) return null;
  const mergedHistory = hasHistory ? mergeRecentLyricHistory(original.lyricGenerationHistoryV1, editedSong.lyricGenerationHistoryV1, !staleText) : undefined;
  if (staleText && mergedHistory) {
    const rows = canonical.map((song,index) => index === matches[0] ? { ...original, lyricGenerationHistoryV1: mergedHistory } : song);
    assertRecentLyricHistoryBudget(mergedHistory, rows);
    return rows;
  }

  // The pending operation is TEXT ONLY: preserve the canonical save-heart,
  // public/locked flags, owner, generation IDs, Suno media and all other
  // per-track metadata which may have changed on another device.
  const merged: RecentRecoverySong = { ...original };
  for (const key of ['title', 'koreanTitle', 'englishTitle', 'prompt', 'updatedAtMs']) {
    if (Object.prototype.hasOwnProperty.call(editedSong, key)) merged[key] = editedSong[key];
  }
  if (editedSong.lyrics && typeof editedSong.lyrics === 'object' && !Array.isArray(editedSong.lyrics)) {
    merged.lyrics = { ...(original.lyrics || {}), ...editedSong.lyrics };
  }
  if (editedSong.appliedKeywords && typeof editedSong.appliedKeywords === 'object') {
    const oldApplied = original.appliedKeywords || {};
    const nextApplied: RecentRecoverySong = { ...oldApplied };
    for (const key of ['secondaryLanguage', 'titleLanguages', 'titlesByLanguage',
      'lyricsByLanguage', 'lyricLanguages', 'hasAddedLyricsLanguage', 'addedLyricsLanguage', 'addedLyricsLanguageAt', 'isNoLyrics', 'editedInStudio', 'editedInStudioAt']) {
      if (!Object.prototype.hasOwnProperty.call(editedSong.appliedKeywords, key)) continue;
      if (key === 'lyricsByLanguage' || key === 'titlesByLanguage') {
        nextApplied[key] = { ...(oldApplied[key] || {}), ...(editedSong.appliedKeywords[key] || {}) };
      } else {
        nextApplied[key] = editedSong.appliedKeywords[key];
      }
    }
    merged.appliedKeywords = nextApplied;
  }
  if (mergedHistory) merged.lyricGenerationHistoryV1 = mergedHistory;
  const rows = canonical.map((song, index) => index === matches[0] ? merged : song);
  if (mergedHistory) assertRecentLyricHistoryBudget(mergedHistory, rows);
  return rows;
};

// Private per-song history. No silent eviction of old generated lyrics.
export type LyricHistoryLane = 'ko' | 'foreign' | 'secondForeign';
export type LyricHistoryEntry = { id: string; at: number; lang: string; text: string; title: string };
export type LyricHistoryV1 = Partial<Record<LyricHistoryLane, { entries: LyricHistoryEntry[]; selectedId: string }>>;
const lyricLanes: LyricHistoryLane[] = ['ko','foreign','secondForeign'];
const lyricLangs = new Set(['ko','en','ja','zh','es','fr','de','ru','th']);
export const recentLyricBytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value ?? null)).length;
export const assertRecentLyricHistoryBudget = (history: LyricHistoryV1, aggregate?: unknown) => {
  if (recentLyricBytes(history) > 48000 || (aggregate !== undefined && recentLyricBytes(aggregate) > 800000))
    throw new Error('recent-lyric-history-capacity');
};
const validEntry = (x: any): x is LyricHistoryEntry => Boolean(x && typeof x.id === 'string' && x.id.length <= 120
  && Number.isSafeInteger(x.at) && x.at >= 0 && lyricLangs.has(x.lang)
  && typeof x.text === 'string' && x.text.trim() && typeof x.title === 'string');
export const readRecentLyricHistory = (value: unknown): LyricHistoryV1 => {
  if (value == null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid-lyric-history');
  const input = value as LyricHistoryV1;
  const out: LyricHistoryV1 = {};
  for (const lane of lyricLanes) {
    const item = input[lane];
    if (!item) continue;
    if (!Array.isArray(item.entries) || !item.entries.every(validEntry) ||
        new Set(item.entries.map(x => x.id)).size !== item.entries.length ||
        !item.entries.some(x => x.id === item.selectedId)) throw new Error('invalid-lyric-history');
    out[lane] = { entries: [...item.entries].sort((a,b) => a.at-b.at || a.id.localeCompare(b.id)), selectedId: item.selectedId };
  }
  return out;
};
export const mergeRecentLyricHistory = (original: unknown, incoming: unknown, selectIncoming = true): LyricHistoryV1 => {
  const a = readRecentLyricHistory(original), b = readRecentLyricHistory(incoming);
  const result: LyricHistoryV1 = {};
  for (const lane of lyricLanes) {
    const old = a[lane], next = b[lane];
    if (!old || !next) { if (old || next) result[lane] = (old || next)!; continue; }
    const entries = new Map(old.entries.map(x => [x.id,x]));
    for (const x of next.entries) {
      const previous = entries.get(x.id);
      if (previous && (previous.lang !== x.lang || previous.text !== x.text || previous.title !== x.title || previous.at !== x.at)) throw new Error('lyric-history-id-conflict');
      entries.set(x.id,x);
    }
    result[lane] = { entries: [...entries.values()].sort((x,y) => x.at-y.at || x.id.localeCompare(y.id)),
      selectedId: (selectIncoming ? next : old).selectedId };
  }
  assertRecentLyricHistoryBudget(result);
  return result;
};
export const sameLyricVersionContent = (a: Pick<LyricHistoryEntry,'lang'|'text'|'title'>, b: Pick<LyricHistoryEntry,'lang'|'text'|'title'>) =>
  a.lang === b.lang && a.text === b.text && a.title === b.title;
export const appendRecentLyricVersion = (history: unknown, lane: LyricHistoryLane, before: LyricHistoryEntry | null, after: LyricHistoryEntry): LyricHistoryV1 => {
  const out = readRecentLyricHistory(history);
  const entries = [...(out[lane]?.entries || [])];
  if (before && !entries.some(x => sameLyricVersionContent(x,before))) entries.push(before);
  if (entries.some(x => x.id === after.id)) throw new Error('lyric-history-id-conflict');
  entries.push(after);
  out[lane] = { entries: entries.sort((a,b) => a.at-b.at || a.id.localeCompare(b.id)), selectedId: after.id };
  assertRecentLyricHistoryBudget(out);
  return out;
};

// ── Music Note 전용: 언어별 "최초 원본 1 + 최신 수정본 1" (#1603) ─────────────────────────────────────────
// 데이터는 기존 lyricGenerationHistoryV1(레인별 entries/selectedId)을 그대로 쓴다 — 마이그레이션·스키마 변경 없음,
// 구버전 클라이언트도 같은 값을 읽는다. Studio 의 appendRecentLyricVersion(버전 누적)은 건드리지 않는다.
//  - 원본  : 해당 레인에서 현재 언어(lang)의 "가장 먼저 기록된" entry. 한 번 정해지면 교체하지 않는다(읽기 전용).
//  - 수정본: 현재 슬롯 텍스트(= selectedId entry). 저장마다 이 entry 하나만 교체한다(새 버전 누적 금지).
//  - 기존 다중 버전의 중간 entry 는 삭제하지 않고 보존한다(UI 에서만 숨김).
// ── 언어별 최초 원본 ID 영속 필드 lyricOriginIdsV1 (#1603) ────────────────────────────────────────────────
// 곡 문서의 최상위 형제 필드 { [lane]: { [lang]: entryId } }. lyricGenerationHistoryV1 의 lane 객체는 읽고 쓸 때마다
// entries/selectedId 만으로 재구성되므로(구버전·Studio 포함) 그 안에 두면 사라진다 → 같은 문서의 형제 필드로 둔다.
//  - 비어 있지 않은 문자열: 그 언어의 최초 원본 entry id. 한 번 기록되면 바뀌지 않는다(병합도 먼저 기록된 값 우선, 충돌은 거부).
//  - '' (빈 문자열): "근거가 모호해 확정하지 못함" 표식. 다음 저장 뒤에도 at 만으로 원본이 확정되지 않게 유지한다.
//  - 필드/키 없음: 구버전 데이터. 아래 resolveMusicNoteLyricOrigin 의 보수적 규칙으로 읽는다.
// 구버전 writer 는 이 필드를 읽지도 쓰지도 않는다(부분 갱신이라 보존). 필드가 사라져도 보수 규칙으로 되돌아갈 뿐 entry 는 잃지 않는다.
export type LyricOriginIdsV1 = Partial<Record<LyricHistoryLane, Record<string, string>>>;
export const readLyricOriginIds = (value: unknown): LyricOriginIdsV1 => {
  const out: LyricOriginIdsV1 = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const lane of lyricLanes) {
    const item = (value as Record<string, unknown>)[lane];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const map: Record<string, string> = {};
    for (const lang of lyricLangs) {
      const id = (item as Record<string, unknown>)[lang];
      if (typeof id === 'string' && id.length <= 120) map[lang] = id;
    }
    if (Object.keys(map).length) out[lane] = map;
  }
  return out;
};
// 먼저 기록된 비어 있지 않은 id 는 바뀌지 않는다. ''(모호 표식)만 명시적 확정 id 로 올라갈 수 있다.
// 서로 다른 id 가 충돌하면 어느 쪽도 고르지 않고 거부한다(동시 편집·구버전 payload 가 불변 id 를 바꾸지 못한다).
export const mergeLyricOriginIds = (base: unknown, incoming: unknown, baseHistory?: unknown): LyricOriginIdsV1 => {
  const a = readLyricOriginIds(base), b = readLyricOriginIds(incoming);
  // 기록된 id 가 이미 가리키는 entry 를 잃은 상태(구버전 writer·덮어쓰기로 끊김)면 보호할 원본이 없으므로 ''(미확정)과 같게 본다
  // → 사용자의 명시적 재확인만 새 id 로 올릴 수 있고, 살아 있는 id 는 계속 불변이다.
  if (baseHistory !== undefined) {
    try {
      const archive = readRecentLyricHistory(baseHistory);
      for (const lane of lyricLanes) for (const [lang, id] of Object.entries(a[lane] || {})) {
        if (id && !archive[lane]?.entries.some(x => x.id === id && x.lang === lang)) a[lane]![lang] = '';
      }
    } catch { /* 읽을 수 없는 history 는 보수적으로 id 를 그대로 보호 */ }
  }
  const out: LyricOriginIdsV1 = {};
  for (const lane of lyricLanes) {
    const map: Record<string, string> = { ...(a[lane] || {}) };
    for (const [lang, id] of Object.entries(b[lane] || {})) {
      const prior = map[lang];
      if (prior === undefined || prior === '') map[lang] = id;
      else if (id !== '' && id !== prior) throw new Error('lyric-origin-id-conflict');
    }
    if (Object.keys(map).length) out[lane] = map;
  }
  return out;
};
// 원본 판정(기록된 id 가 있으면 그것이 최우선, 없으면 구버전 데이터를 보수적으로 읽는다):
//  · 기록된 id 의 entry(같은 언어)가 있으면 그것이 원본. 기록은 있으나 entry 가 없거나 ''이면 미확정.
//  · 기록이 없을 때 — 같은 언어 entry 가 1개면 그 entry, 2개 이상이면 미확정(at/selected/순서 추측 금지).
// status 'confirmed' 만 "최초 원본 기준 재생성"에 쓴다. 'none' 은 이 언어 기록이 아직 없는 상태(현재 가사가 곧 최초 원본).
export type MusicNoteLyricOriginStatus = 'confirmed' | 'unconfirmed' | 'none';
export type MusicNoteLyricOriginResolution = { entry: LyricHistoryEntry | null; certain: boolean; status: MusicNoteLyricOriginStatus; recorded: boolean };
export const resolveMusicNoteLyricOrigin = (
  lane: LyricHistoryV1[LyricHistoryLane] | undefined,
  lang: string,
  originId?: string,
): MusicNoteLyricOriginResolution => {
  const same = (lane?.entries || []).filter(x => x.lang === lang);
  if (originId !== undefined) {
    const found = originId ? same.find(x => x.id === originId) : undefined;
    return found
      ? { entry: found, certain: true, status: 'confirmed', recorded: true }
      : { entry: null, certain: false, status: 'unconfirmed', recorded: true };
  }
  if (!same.length) return { entry: null, certain: false, status: 'none', recorded: false };
  // 같은 언어 기록이 단 하나면 후보가 하나뿐이라 순서·시계 추측이 필요 없다.
  if (same.length === 1) return { entry: same[0], certain: true, status: 'confirmed', recorded: false };
  // 둘 이상인데 기록된 id 가 없으면 at/selected/배열 순서만으로는 최초 원본을 확정할 수 없다(시계 역전·분기·stale 병합·3개+ 누적 모두 동일).
  // 어떤 entry 도 원본으로 보여주거나 재생성 기준으로 쓰지 않고, 모든 entry 를 보존한다. 사용자의 명시적 '원본 확인'으로만 확정된다.
  return { entry: null, certain: false, status: 'unconfirmed', recorded: false };
};
// '원본 확인' 화면용 읽기 전용 후보: 그 언어의 기존 entry 전부(오래된 순). 삭제·변경 없음.
export const musicNoteLyricOriginCandidates = (lane: LyricHistoryV1[LyricHistoryLane] | undefined, lang: string): LyricHistoryEntry[] =>
  (lane?.entries || []).filter(x => x.lang === lang).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
// 이력 용량(48KB) 접근 판단 — 넘기기 전에 안내만 한다(삭제·축소 없음).
export const LYRIC_HISTORY_NEAR_CAPACITY_BYTES = 40000;
export const lyricHistoryNearCapacity = (history: unknown) => recentLyricBytes(history) >= LYRIC_HISTORY_NEAR_CAPACITY_BYTES;
export const musicNoteLyricOriginalEntry = (
  lane: LyricHistoryV1[LyricHistoryLane] | undefined,
  lang: string,
  _current?: Pick<LyricHistoryEntry, 'lang' | 'text'>,
  originId?: string,
): LyricHistoryEntry | null => resolveMusicNoteLyricOrigin(lane, lang, originId).entry;
// 원본 보기 토글이 필요한가: 확정된 원본이 있고 현재(수정본) 텍스트와 다를 때만 그 원본을 돌려준다.
// 미확정(모호) 상태에서는 어떤 entry 도 "원본"으로 보여주지 않는다(데이터는 그대로 보존).
export const musicNoteLyricOriginalToggleEntry = (
  lane: LyricHistoryV1[LyricHistoryLane] | undefined,
  current: Pick<LyricHistoryEntry, 'lang' | 'text'>,
  originId?: string,
): LyricHistoryEntry | null => {
  if (!current.text.trim()) return null;
  const origin = resolveMusicNoteLyricOrigin(lane, current.lang, originId);
  return origin.certain && origin.entry && origin.entry.text.trim() !== current.text.trim() ? origin.entry : null;
};
// 제목 표기는 슬롯과 entry 사이에서 달라질 수 있으므로(예: 제목 편집) 같은 가사인지는 언어+본문만으로 판단한다.
const sameMusicNoteLyricText = (a: Pick<LyricHistoryEntry, 'lang' | 'text'>, b: Pick<LyricHistoryEntry, 'lang' | 'text'>) =>
  a.lang === b.lang && a.text.trim() === b.text.trim();
// 이번 저장에서 기록해야 할 언어별 원본 id(저장 전 상태 기준). 이미 기록된 값(''포함)은 건드리지 않는다.
//  · 이 언어 기록이 레인에 없다 → 저장 직전에 보이던 텍스트(before)가 있으면 그것(setLatest 가 entry 로 보존), 없으면 이번 새 entry.
//  · 이 언어 기록이 있다 → 보수적 규칙(resolveMusicNoteLyricOrigin)이 확정하면 그 id, 모호하면 ''(미확정 표식 — 다음 저장 뒤에도 유지).
export const planMusicNoteLyricOriginIds = (
  history: unknown,
  lane: LyricHistoryLane,
  before: LyricHistoryEntry | null,
  after: LyricHistoryEntry,
  existing?: Record<string, string>,
): Record<string, string> => {
  const archive = readRecentLyricHistory(history)[lane];
  const plan: Record<string, string> = {};
  for (const lang of new Set([before?.lang, after.lang].filter((x): x is string => Boolean(x)))) {
    if (existing?.[lang] !== undefined) continue;
    const resolved = resolveMusicNoteLyricOrigin(archive, lang);
    if (resolved.status === 'none') plan[lang] = before && before.lang === lang ? before.id : after.id;
    else plan[lang] = resolved.certain && resolved.entry ? resolved.entry.id : '';
  }
  return plan;
};
// 저장 뒤에도 원본 id 가 가리키는 entry 가 남아 있어야 한다. 저장 전에 이미 끊어져 있던 기록(손상)은 저장을 막지 않는다.
export const assertLyricOriginReferencesKept = (priorIds: unknown, priorHistory: unknown, nextIds: unknown, nextHistory: unknown) => {
  const prior = readLyricOriginIds(priorIds), next = readLyricOriginIds(nextIds);
  const before = readRecentLyricHistory(priorHistory), after = readRecentLyricHistory(nextHistory);
  const has = (h: LyricHistoryV1, lane: LyricHistoryLane, lang: string, id: string) => Boolean(h[lane]?.entries.some(x => x.id === id && x.lang === lang));
  for (const lane of lyricLanes) for (const [lang, id] of Object.entries(next[lane] || {})) {
    if (!id || has(after, lane, lang, id)) continue;
    if (prior[lane]?.[lang] !== id || has(before, lane, lang, id)) throw new Error('lyric-origin-id-missing-entry');
  }
};
export const setLatestMusicNoteLyricVersion = (
  history: unknown,
  lane: LyricHistoryLane,
  before: LyricHistoryEntry | null,
  after: LyricHistoryEntry,
  originIds?: Record<string, string>,
): LyricHistoryV1 => {
  const out = readRecentLyricHistory(history);
  let entries = [...(out[lane]?.entries || [])];
  const priorSelectedId = out[lane]?.selectedId;
  // 기록 순서를 at 에 반영한다: 새로 쓰는 entry 는 레인의 모든 기존 at 보다 커야 selectedId(최신)가 항상 at 최댓값이다.
  // 이미 저장된 entry 의 at 은 고치지 않는다(추측으로 덮어쓰기 금지).
  const maxAt = entries.reduce((m, x) => Math.max(m, x.at), -1);
  // 첫 수정/생성 직전의 보이는 텍스트가 레인에 없으면 그것이 "최초 확정 원본"이 된다(레인이 비어 있지 않으면 최신 쪽으로 기록).
  let pushedBeforeAt = -1;
  if (before && !entries.some(x => sameMusicNoteLyricText(x, before))) {
    const kept = entries.length ? { ...before, at: Math.max(before.at, maxAt + 1) } : before;
    pushedBeforeAt = kept.at;
    entries.push(kept);
  }
  if (entries.some(x => x.id === after.id)) throw new Error('lyric-history-id-conflict');
  const origin = resolveMusicNoteLyricOrigin({ entries, selectedId: priorSelectedId || '' }, after.lang, originIds?.[after.lang]);
  // 지금 보이는 최신 수정본(원본이 아닌 selected entry, 같은 언어, 현재 텍스트와 동일)만 교체 대상이다.
  // 원본이 확정되지 않은(시계 모호) 기존 데이터에서는 어떤 entry 도 삭제하지 않는다.
  const prior = priorSelectedId ? entries.find(x => x.id === priorSelectedId) : undefined;
  if (prior && before && origin.certain && prior.lang === after.lang && prior.id !== origin.entry?.id && sameMusicNoteLyricText(prior, before)) {
    entries = entries.filter(x => x.id !== prior.id);
  }
  const newestAt = Math.max(maxAt, pushedBeforeAt);
  entries.push(after.at > newestAt ? after : { ...after, at: newestAt + 1 });
  out[lane] = { entries: entries.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id)), selectedId: after.id };
  assertRecentLyricHistoryBudget(out);
  return out;
};

// A device-local reading cursor never changes the persisted history's selectedId.
// The current live text is also reachable when it has been manually edited.
export type RecentLyricLocalViewEntry = { id: string | null; lang: string; text: string; title: string };
export const resolveRecentLyricLocalView = (
  lane: LyricHistoryV1[LyricHistoryLane] | undefined,
  current: Pick<LyricHistoryEntry,'lang'|'text'|'title'>,
  cursor?: string,
) => {
  const entries: RecentLyricLocalViewEntry[] = (lane?.entries || []).map(x => ({id:x.id,lang:x.lang,text:x.text,title:x.title}));
  let canonicalIndex = entries.findIndex(x => x.id === lane?.selectedId && sameLyricVersionContent(x,current));
  if (canonicalIndex < 0) canonicalIndex = entries.findIndex(x => sameLyricVersionContent(x,current));
  if (canonicalIndex < 0) { canonicalIndex = entries.length; entries.push({...current,id:null}); }
  const cursorIndex = cursor ? entries.findIndex(x => x.id === cursor) : -1;
  const index = cursorIndex >= 0 ? cursorIndex : canonicalIndex;
  return {entries,index,canonicalIndex,entry:entries[index],historical:index !== canonicalIndex};
};
export const stepRecentLyricLocalView = (view: ReturnType<typeof resolveRecentLyricLocalView>, direction: 'prev'|'next') => {
  const index = view.index + (direction === 'prev' ? -1 : 1);
  if (index < 0 || index >= view.entries.length) return undefined;
  return {cursor:index === view.canonicalIndex ? null : view.entries[index].id};
};
export const recentLyricCursorKey = (uid:string,songKey:string,lane:LyricHistoryLane) => JSON.stringify([uid,songKey,lane]);

// A reference is a detached value captured at the actual generation click.
// Browsing afterwards cannot change a running request or the canonical row.
export const captureDisplayedKoreanLyric = (
  view: ReturnType<typeof resolveRecentLyricLocalView> | undefined,
): RecentLyricLocalViewEntry | null => {
  const entry = view?.entry;
  return entry?.lang === 'ko' && entry.text.trim() ? { ...entry } : null;
};

// Music Note legacy korean/english fields are slots, not proof of language.
// Existing full documents may hold two foreign languages or no Korean.
export type MusicNoteLyricSlot = 'korean' | 'english';
export const musicNoteLyricSlots = (song:any) => {
  const applied = song?.appliedKeywords || {};
  const declared: string[] = Array.isArray(applied.lyricLanguages) ? [...new Set<string>(applied.lyricLanguages.filter((x:any)=>lyricLangs.has(x)))] : [];
  const leftText = String(song?.lyrics?.korean || '');
  const rightText = String(song?.lyrics?.english || song?.lyrics?.foreign || '');
  // Physical storage slots are not the user's display order. Prefer a
  // unique exact language-map match when an older row used different slots.
  const exactLanguage=(text:string)=>{const matches=[...lyricLangs].filter(lang=>text.trim()&&String(applied.lyricsByLanguage?.[lang]||'').trim()===text.trim());return matches.length===1?matches[0]:undefined;};
  const leftLang = exactLanguage(leftText) || (leftText && declared.length && !declared.includes('ko') ? declared[0] : 'ko');
  const rightLang = exactLanguage(rightText) || declared.find(x=>x!==leftLang && (x!=='ko'||leftLang!=='ko')) || (lyricLangs.has(applied.secondaryLanguage) && applied.secondaryLanguage !== leftLang ? applied.secondaryLanguage : 'en');
  const leftLane:LyricHistoryLane = leftLang === 'ko' ? 'ko' : 'foreign';
  const rightLane:LyricHistoryLane = rightLang==='ko'?'ko':leftLang !== 'ko' && leftText ? 'secondForeign' : 'foreign';
  return {
    korean:{lang:leftLang,text:leftText,title:String(song?.koreanTitle || ''),lane:leftLane},
    english:{lang:rightLang,text:rightText,title:String(song?.englishTitle || ''),lane:rightLane},
  };
};
// The first declared generated language is the primary card. A lone occupied
// legacy storage slot always renders first, even if it is named "english".
export const musicNoteLyricDisplaySlots = (song:any): [MusicNoteLyricSlot,MusicNoteLyricSlot] => {
  const slots=musicNoteLyricSlots(song);
  if(!slots.korean.text.trim()&&slots.english.text.trim())return ['english','korean'];
  if(!slots.english.text.trim())return ['korean','english'];
  const primary=Array.isArray(song?.appliedKeywords?.lyricLanguages)?song.appliedKeywords.lyricLanguages[0]:undefined;
  return primary===slots.english.lang&&primary!==slots.korean.lang?['english','korean']:['korean','english'];
};
// Preserve the original card archive lane on cross-language replacement.
// The exact selected current version identifies its lane, without migration.
export const lyricHistoryLaneForCurrent = (history:unknown,current:Pick<LyricHistoryEntry,'lang'|'text'|'title'>,fallback:LyricHistoryLane):LyricHistoryLane => {
  if(!current.text.trim())return fallback;
  try{
    const archive=readRecentLyricHistory(history);
    const matches=lyricLanes.filter(lane=>archive[lane]?.entries.some(x=>x.id===archive[lane]?.selectedId&&sameLyricVersionContent(x,current)));
    if(matches.length===1)return matches[0];
    const textMatches=lyricLanes.filter(lane=>archive[lane]?.entries.some(x=>x.id===archive[lane]?.selectedId&&x.lang===current.lang&&x.text===current.text));
    return textMatches.length===1?textMatches[0]:fallback;
  }catch{return fallback;}
};
export const musicNoteLyricFingerprint = (song:any) => {
  const slots=musicNoteLyricSlots(song);
  const archive=readRecentLyricHistory(song?.lyricGenerationHistoryV1);
  const history=lyricLanes.flatMap(lane=>{
    const value=archive[lane];
    return value?[[lane,value.selectedId,value.entries.map(x=>[x.id,x.at,x.lang,x.text,x.title])]]:[];
  });
  return JSON.stringify({slots,history});
};
export const buildMusicNoteLyricVersionPatch = (song:any,slot:MusicNoteLyricSlot,entry:LyricHistoryEntry) => {
  const slots=musicNoteLyricSlots(song);
  const current=slots[slot], other=slots[slot==='korean'?'english':'korean'];
  if (other.text.trim() && other.lang===entry.lang) throw new Error('lyric-version-language-conflict');
  const before:LyricHistoryEntry|null=current.text.trim()?{id:entry.id+'-previous',at:Math.max(0,entry.at-1),lang:current.lang,text:current.text,title:current.title}:null;
  const adding=!current.text.trim()&&Boolean(other.text.trim());
  const added={...current,lang:entry.lang,text:entry.text,title:entry.title};
  const displayOrder=musicNoteLyricDisplaySlots(song);
  const ordered=displayOrder.map(key=>key===slot?added:slots[key]).filter(x=>x.text.trim());
  const languages=ordered.map(x=>x.lang);
  // Preserve generation order in metadata, retain Korean-first physical
  // storage when Korean is present, and never move a same-language edit.
  const repack=adding||(current.lang!==entry.lang&&ordered.length===2);
  const ko=ordered.find(x=>x.lang==='ko');
  const nextSlots=repack
    ? (ko?{korean:ko,english:ordered.find(x=>x!==ko)!}:{korean:ordered[0],english:ordered[1]})
    : {...slots,[slot]:added};
  const lane:LyricHistoryLane=adding
    ? (entry.lang==='ko'?'ko':other.lang==='ko'?'foreign':'secondForeign')
    : lyricHistoryLaneForCurrent(song?.lyricGenerationHistoryV1,current,current.lane);
  // 최초 원본 id 는 같은 저장에 편승해 기록한다(추가 문서·쓰기 없음). 이미 기록된 값은 바뀌지 않는다.
  const existingOrigins=readLyricOriginIds(song?.lyricOriginIdsV1);
  const originPlan=planMusicNoteLyricOriginIds(song?.lyricGenerationHistoryV1,lane,before,entry,existingOrigins[lane]);
  const laneOrigins={...(existingOrigins[lane]||{}),...originPlan};
  const archive=setLatestMusicNoteLyricVersion(song?.lyricGenerationHistoryV1,lane,before,entry,laneOrigins);
  const lyricOriginIdsV1=mergeLyricOriginIds(existingOrigins,{[lane]:laneOrigins},song?.lyricGenerationHistoryV1);
  assertLyricOriginReferencesKept(existingOrigins,song?.lyricGenerationHistoryV1,lyricOriginIdsV1,archive);
  const applied=song?.appliedKeywords || {};
  const lyricsByLanguage={...(applied.lyricsByLanguage||{})};
  const titlesByLanguage={...(applied.titlesByLanguage||{})};
  for(const x of [nextSlots.korean,nextSlots.english]) if(x.text.trim()){lyricsByLanguage[x.lang]=x.text;titlesByLanguage[x.lang]=x.title;}
  return {
    lyrics:repack?{...(song?.lyrics||{}),korean:nextSlots.korean.text,english:nextSlots.english.text}:{...(song?.lyrics||{}),[slot]:entry.text},
    ...(nextSlots.korean.title !== String(song?.koreanTitle||'') ? {koreanTitle:nextSlots.korean.title} : {}),
    ...(nextSlots.english.title !== String(song?.englishTitle||'') ? {englishTitle:nextSlots.english.title} : {}),
    lyricGenerationHistoryV1:archive,
    lyricOriginIdsV1,
    appliedKeywords:{lyricLanguages:languages,titleLanguages:languages,secondaryLanguage:nextSlots.english.lang,lyricsByLanguage,titlesByLanguage},
  };
};

// A language change belongs to its existing card/lane, not the last stored
// language. Protect the other card's visible AND canonical languages.
export const isLyricLanguageChoiceBlocked = (target:string, visible:string|undefined, otherLanguages:readonly string[], busy=false) =>
  busy || target===visible || otherLanguages.includes(target);

// 모호(미확정) 곡의 명시적 원본 확인: 사용자가 고른 기존 entry 를 그 언어의 원본으로 기록한다(entry 는 하나도 바꾸지 않는다).
// 기록이 없거나 ''(미확정)인 언어만 대상이며, 이미 확정된 원본은 바꿀 수 없다. history 는 그대로 함께 보내
// 기존 가사 저장 경로(지문 보호·임시 저장·동기화)를 그대로 탄다.
export const buildMusicNoteLyricOriginConfirmPatch = (song:any,slot:MusicNoteLyricSlot,entryId:string) => {
  const current=musicNoteLyricSlots(song)[slot];
  const lane=lyricHistoryLaneForCurrent(song?.lyricGenerationHistoryV1,current,current.lane);
  const archive=readRecentLyricHistory(song?.lyricGenerationHistoryV1);
  const entry=archive[lane]?.entries.find(x=>x.id===entryId&&x.lang===current.lang);
  if(!entry)throw new Error('lyric-origin-id-missing-entry');
  const existing=readLyricOriginIds(song?.lyricOriginIdsV1);
  let prior=existing[lane]?.[current.lang];
  // 끊어진 기록(가리키는 entry 가 없음)은 보호할 원본이 없으므로 재확인을 허용한다. 살아 있는 id 는 바꿀 수 없다.
  if(prior&&!archive[lane]?.entries.some(x=>x.id===prior&&x.lang===current.lang))prior='';
  if(prior!==undefined&&prior!==''&&prior!==entryId)throw new Error('lyric-origin-id-conflict');
  if(prior===undefined&&resolveMusicNoteLyricOrigin(archive[lane],current.lang).certain)throw new Error('lyric-origin-already-confirmed');
  const lyricOriginIdsV1=mergeLyricOriginIds(existing,{[lane]:{[current.lang]:entryId}},song?.lyricGenerationHistoryV1);
  // 구버전 writer(APP≤494)는 "최신 수정본(selected)"을 교체한다. 사용자가 고른 원본이 지금 selected 면 구버전 저장 한 번에 원본 entry 가 사라질 수 있다
  // (구버전 코드 실행 검증으로 확인). 그래서 같은 내용의 최신 복사본을 새 selected 로 추가해 구버전이 복사본만 교체하게 한다 — entry 는 하나도 삭제하지 않는다.
  // 이력 용량이 모자라 복사본을 못 만들면 확인하지 않고 거부한다(데이터 변경·삭제 0) — 다른 버전을 고르면 용량을 늘리지 않고 확정할 수 있다.
  const lanePatch=archive[lane]!;
  if(lanePatch.selectedId===entryId){
    const maxAt=lanePatch.entries.reduce((m,x)=>Math.max(m,x.at),-1);
    const copy:LyricHistoryEntry={...entry,id:(entry.id.length<=112?entry.id:entry.id.slice(0,112))+'-latest',at:maxAt+1};
    if(!lanePatch.entries.some(x=>x.id===copy.id)){
      const withCopy:LyricHistoryV1={...archive,[lane]:{entries:[...lanePatch.entries,copy],selectedId:copy.id}};
      try{assertRecentLyricHistoryBudget(withCopy);return {lyricGenerationHistoryV1:withCopy,lyricOriginIdsV1};}
      catch{throw new Error('lyric-origin-copy-capacity');}
    }
  }
  return {lyricGenerationHistoryV1:archive,lyricOriginIdsV1};
};

// Studio 하트 저장(setDoc merge)이 쓸 lyricGenerationHistoryV1.
// merge 는 lane.entries 배열을 통째로 교체한다. 문서가 이미 있는지(Music Note 에서 만든 entry 가 있는지) 읽기 없이는 알 수 없으므로,
// 존재 여부를 추측하지 않고 Firestore 서버 쪽 arrayUnion 으로 쓴다: 문서가 없으면 Studio entry 로 새로 만들고(첫 저장 기록 유지),
// 이미 있으면 기존 entry 는 그대로 두고 없는 Studio entry 만 합친다(손실 0, 추가 읽기 0). selectedId 는 Studio 가 덮어쓰는 가사와 일치하도록 Studio 값.
// arrayUnion 은 firebase 의 것을 주입한다(순수 함수 유지·테스트 가능). 읽을 수 없는 history 는 쓰지 않는다(undefined → 호출자가 필드 제외).
// #1603: Music Note 가 만든 버전 슬롯 entry(lv1o 원본 / lv1g 생성 / lv1e 수정)는 Studio 가 합집합으로 다시 쓰지 않는다.
// Studio 로컬 이력은 canonical 을 합집합으로 받아 오래 머물 수 있어, Music Note 에서 삭제·교체한 생성본/수정본이 여기서 되살아날 수 있다(부모+수정본 함께).
// 이 entry 들은 Music Note 의 조건부 저장(지문 일치 transaction)으로만 생성·삭제되므로 Studio 쓰기에서 제외해도 잃는 것이 없다. 새 필드·읽기 0.
// Studio 의 selectedId 가 이런 entry 를 가리키면 서버에 없을 수도 있는 id 를 쓰지 않도록 selectedId 도 쓰지 않는다(서버 값 유지).
export const isMusicNoteLyricVersionEntryId = (id: unknown) => typeof id === 'string' && /^lv1[geo]/i.test(id);
// Studio 로컬 사본에서 선택이 Music Note 슬롯 entry 인 lane 들.
const studioMusicNoteSelectedLanes = (history: unknown): Set<LyricHistoryLane> => {
  try { const archive = readRecentLyricHistory(history); return new Set(lyricLanes.filter(lane => isMusicNoteLyricVersionEntryId(archive[lane]?.selectedId))); } catch { return new Set(); }
};
// 그 lane 에 해당하는 lyrics 저장 칸(korean/english)과 언어만 Studio 값에서 뺀다. 다른 lane(Studio 소유 선택)의 본문은 그대로 쓴다.
const withoutMusicNoteSelectedLyrics = (payload: Record<string, any>, history: unknown, lanes: Set<LyricHistoryLane>): Record<string, any> => {
  const slots = musicNoteLyricSlots(payload);
  const omitted = (['korean', 'english'] as const).filter(slot => {
    const current = slots[slot];
    return current.text.trim() && lanes.has(lyricHistoryLaneForCurrent(history, current, current.lane));
  });
  if (!omitted.length) return payload;
  const out: Record<string, any> = { ...payload };
  if (out.lyrics && typeof out.lyrics === 'object' && !Array.isArray(out.lyrics)) {
    const lyrics: Record<string, any> = { ...out.lyrics };
    for (const slot of omitted) { delete lyrics[slot]; if (slot === 'english') delete lyrics.foreign; }
    if (Object.keys(lyrics).length) out.lyrics = lyrics; else delete out.lyrics;
  }
  const keywords = out.appliedKeywords;
  if (keywords && typeof keywords === 'object' && !Array.isArray(keywords) && keywords.lyricsByLanguage && typeof keywords.lyricsByLanguage === 'object') {
    const byLanguage: Record<string, any> = { ...keywords.lyricsByLanguage };
    for (const slot of omitted) delete byLanguage[slots[slot].lang];
    const nextKeywords: Record<string, any> = { ...keywords };
    if (Object.keys(byLanguage).length) nextKeywords.lyricsByLanguage = byLanguage; else delete nextKeywords.lyricsByLanguage;
    out.appliedKeywords = nextKeywords;
  }
  return out;
};
export const buildStudioHeartHistoryUnionWrite = (
  studioHistory: unknown,
  arrayUnion: (...items: any[]) => unknown,
): Record<string, { entries: unknown; selectedId?: string }> | undefined => {
  if (!studioHistory) return undefined;
  let archive: LyricHistoryV1;
  try { archive = readRecentLyricHistory(studioHistory); } catch { return undefined; }
  const out: Record<string, { entries: unknown; selectedId?: string }> = {};
  for (const lane of lyricLanes) {
    const item = archive[lane];
    if (!item) continue;
    const own = item.entries.filter(x => !isMusicNoteLyricVersionEntryId(x.id));
    if (!own.length) continue; // Studio 가 소유한 entry 가 없으면 이 lane 은 건드리지 않는다
    out[lane] = isMusicNoteLyricVersionEntryId(item.selectedId)
      ? { entries: arrayUnion(...own) }
      : { entries: arrayUnion(...own), selectedId: item.selectedId };
  }
  return Object.keys(out).length ? out : undefined;
};
// Studio 하트 저장에서 Firestore 로 보낼 payload 결정(App.tsx 가 그대로 호출). 문서 ref 가 정해진 경로(연결/결정적 id: setDoc merge)만 history 를 arrayUnion 으로 바꾸고,
// addDoc(새 문서) 경로는 평범한 값 그대로다. 읽을 수 없는 history 는 필드에서 제외한다. 입력 payload 는 바꾸지 않는다(로컬 상태·sync item 은 평범한 값 유지).
// knownNewDocument: 이 곡의 결정적 id 문서가 전체 카탈로그에 없고(연결·이전 해제 이력도 없음) 첫 저장임이 로컬에서 확인된 경우. 지킬 기존 Music Note 슬롯이 없으므로
// Studio 가 직접 만든 추가생성/수정본(lv1*)도 평범한 payload 그대로 써야 문서가 가사 없이 만들어지지 않는다. 기존·연결 문서 경로의 보호는 그대로다.
// #1603: 하트 첫 저장이 '새 문서임을 로컬 정보만으로 확신할 수 있는가'. 하나라도 불확실하면 false → 기존·연결 문서와 같은 보호 경로(arrayUnion, 슬롯 선택 lane 의 lyrics 생략)를 쓴다.
// 로컬 카탈로그가 원격보다 뒤처진 경우(remote 버전 > local 버전)와 초기 라이브 동기화 전에는 다른 기기가 만든 슬롯을 못 봤을 수 있으므로 새 문서로 보지 않는다. 읽기 0(이미 가진 값만 사용).
export const isKnownNewStudioHeartDocument = (input: {
  hasDocRef: boolean;
  linkedAuthorityId?: string | null;
  deterministicDoc: boolean;
  explicitlyUnsavedAt?: unknown;
  detachedAt?: unknown;
  fullCatalogReady: boolean;
  initialLiveReady: boolean;
  localVersion: number;
  remoteVersion: number;
  existsInLocalCatalog: boolean;
}): boolean => Boolean(
  input.hasDocRef
  && !String(input.linkedAuthorityId || '').trim()
  && input.deterministicDoc
  && !input.explicitlyUnsavedAt
  && !input.detachedAt
  && input.fullCatalogReady
  && input.initialLiveReady
  && Number.isFinite(input.localVersion) && Number.isFinite(input.remoteVersion)
  && input.localVersion > 0
  && input.remoteVersion <= input.localVersion
  && !input.existsInLocalCatalog,
);

export const buildStudioHeartWritePayload = (
  payload: Record<string, any>,
  writesExistingRef: boolean,
  arrayUnion: (...items: any[]) => unknown,
  options?: { knownNewDocument?: boolean; lyricBundle?: 'protect' | 'union' },
): Record<string, any> => {
  // #1603 APP498 부모 묶음 저장. 'protect': 이미 있는 것으로 확인된 문서 — 가사·이력·원본 id 를 보내지 않는다(Music Note 쪽 변경 보호).
  // 'union': 문서가 없거나 확인할 수 없음 — 결정적 entry id 를 모두 arrayUnion 으로 보내 첫 저장에서 선택 묶음이 빠지지 않고 기존 entry 도 지워지지 않는다. 읽기 0.
  if (options?.lyricBundle === 'protect') {
    const { lyrics: _lyrics, lyricGenerationHistoryV1: _history, lyricOriginIdsV1: _origins, appliedKeywords, ...rest } = payload;
    if (!appliedKeywords || typeof appliedKeywords !== 'object') return rest;
    const { lyricsByLanguage: _byLanguage, ...keywords } = appliedKeywords;
    return { ...rest, appliedKeywords: keywords };
  }
  if (options?.lyricBundle === 'union' && writesExistingRef && payload.lyricGenerationHistoryV1) {
    const archive = readRecentLyricHistory(payload.lyricGenerationHistoryV1);
    const history: Record<string, { entries: unknown; selectedId: string }> = {};
    for (const lane of lyricLanes) {
      const item = archive[lane];
      if (item) history[lane] = { entries: arrayUnion(...item.entries), selectedId: item.selectedId };
    }
    return { ...payload, lyricGenerationHistoryV1: history };
  }
  if (!writesExistingRef ||!payload.lyricGenerationHistoryV1 || options?.knownNewDocument === true) return payload;
  const { lyricGenerationHistoryV1, ...rest } = payload;
  const union = buildStudioHeartHistoryUnionWrite(lyricGenerationHistoryV1, arrayUnion);
  // selectedId 를 쓰지 않는 lane(Studio 사본이 Music Note 슬롯 entry 를 선택 중)과 짝인 lyrics 칸·언어만 Studio 값으로 덮지 않는다
  // (selectedId 는 서버 값인데 본문만 Studio 값이면 문서의 선택 버전과 lyrics 가 어긋난다). Studio 소유 entry 를 선택한 lane·첫 저장은 기존과 동일하게 모두 쓴다.
  const withHistory = (base: Record<string, any>) => (union ? { ...base, lyricGenerationHistoryV1: union } : base);
  const slotLanes = studioMusicNoteSelectedLanes(lyricGenerationHistoryV1);
  return withHistory(slotLanes.size ? withoutMusicNoteSelectedLyrics(rest, lyricGenerationHistoryV1, slotLanes) : rest);
};
