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
// 원본 판정 근거(새 필드·스키마 변경 없음, 구버전 클라이언트도 같은 값을 읽는다):
//  · selectedId 는 append/set 에서만 바뀌어 "가장 최근에 기록된 entry"를 가리킨다.
//  · 같은 언어 entry 가 하나면 그 entry 가 원본이다.
//  · selectedId 가 같은 언어 entry 이고 그 at 이 같은 언어 entry 중 유일한 최댓값이면 기록 순서와 시계가 일치한다
//    → at 이 가장 이른 entry 가 원본이다(정상 시계, 3개 이상 누적 포함).
//  · selectedId 가 최댓값이 아니면(기기 시계 역전·분기 병합·stale 병합) 정상 시계의 [a(1) sel, b(2)] 와 역전 시계의
//    [late(500) sel, orig(1000)] 는 구조가 같아 구별할 근거가 없다. 추측으로 원본을 확정하지 않고 selected 자신을 돌려준다
//    (토글 없음·재생성은 현재 가사 기준·selected 는 교체 대상에서 제외 → 어느 entry 도 잃지 않는다).
//  · selectedId 가 다른 언어 entry 를 가리키면(외국어 전환 후) 이 언어의 최신 신호가 없어 at 만으로 확정하지 않는다(null).
//  새로 쓰는 entry 의 at 은 레인 최댓값보다 크게 보정되므로(setLatestMusicNoteLyricVersion) 이후 데이터는 첫 경우에 속한다.
//  기존 모호 데이터를 확정하는 근본 해결은 레인별 originId 영속 필드가 필요하며 별도 승인 사안이다.
const resolveMusicNoteLyricOrigin = (
  lane: LyricHistoryV1[LyricHistoryLane] | undefined,
  lang: string,
): { entry: LyricHistoryEntry | null; certain: boolean } => {
  const same = (lane?.entries || []).filter(x => x.lang === lang);
  if (!same.length) return { entry: null, certain: false };
  if (same.length === 1) return { entry: same[0], certain: true };
  const selected = same.find(x => x.id === lane?.selectedId);
  if (!selected) return { entry: null, certain: false };
  if (!same.every(x => x === selected || x.at < selected.at)) return { entry: selected, certain: false };
  return { entry: same.reduce((a, b) => (b.at < a.at || (b.at === a.at && b.id < a.id)) ? b : a), certain: true };
};
export const musicNoteLyricOriginalEntry = (
  lane: LyricHistoryV1[LyricHistoryLane] | undefined,
  lang: string,
  _current?: Pick<LyricHistoryEntry, 'lang' | 'text'>,
): LyricHistoryEntry | null => resolveMusicNoteLyricOrigin(lane, lang).entry;
// 원본 보기 토글이 필요한가: 원본이 있고 현재(수정본) 텍스트와 다를 때만 그 원본을 돌려준다.
export const musicNoteLyricOriginalToggleEntry = (
  lane: LyricHistoryV1[LyricHistoryLane] | undefined,
  current: Pick<LyricHistoryEntry, 'lang' | 'text'>,
): LyricHistoryEntry | null => {
  if (!current.text.trim()) return null;
  const original = musicNoteLyricOriginalEntry(lane, current.lang, current);
  return original && original.text.trim() !== current.text.trim() ? original : null;
};
// 제목 표기는 슬롯과 entry 사이에서 달라질 수 있으므로(예: 제목 편집) 같은 가사인지는 언어+본문만으로 판단한다.
const sameMusicNoteLyricText = (a: Pick<LyricHistoryEntry, 'lang' | 'text'>, b: Pick<LyricHistoryEntry, 'lang' | 'text'>) =>
  a.lang === b.lang && a.text.trim() === b.text.trim();
export const setLatestMusicNoteLyricVersion = (
  history: unknown,
  lane: LyricHistoryLane,
  before: LyricHistoryEntry | null,
  after: LyricHistoryEntry,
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
  const origin = resolveMusicNoteLyricOrigin({ entries, selectedId: priorSelectedId || '' }, after.lang);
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
  const archive=setLatestMusicNoteLyricVersion(song?.lyricGenerationHistoryV1,lane,before,entry);
  const applied=song?.appliedKeywords || {};
  const lyricsByLanguage={...(applied.lyricsByLanguage||{})};
  const titlesByLanguage={...(applied.titlesByLanguage||{})};
  for(const x of [nextSlots.korean,nextSlots.english]) if(x.text.trim()){lyricsByLanguage[x.lang]=x.text;titlesByLanguage[x.lang]=x.title;}
  return {
    lyrics:repack?{...(song?.lyrics||{}),korean:nextSlots.korean.text,english:nextSlots.english.text}:{...(song?.lyrics||{}),[slot]:entry.text},
    ...(nextSlots.korean.title !== String(song?.koreanTitle||'') ? {koreanTitle:nextSlots.korean.title} : {}),
    ...(nextSlots.english.title !== String(song?.englishTitle||'') ? {englishTitle:nextSlots.english.title} : {}),
    lyricGenerationHistoryV1:archive,
    appliedKeywords:{lyricLanguages:languages,titleLanguages:languages,secondaryLanguage:nextSlots.english.lang,lyricsByLanguage,titlesByLanguage},
  };
};

// A language change belongs to its existing card/lane, not the last stored
// language. Protect the other card's visible AND canonical languages.
export const isLyricLanguageChoiceBlocked = (target:string, visible:string|undefined, otherLanguages:readonly string[], busy=false) =>
  busy || target===visible || otherLanguages.includes(target);
