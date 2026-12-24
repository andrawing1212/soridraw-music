// Extracted from src/lib/recentUnconfirmedRecovery436.ts (blob 767c20e3); no browser dependencies.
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

// #1603: 언어별 최초 원본 id(곡 문서의 형제 필드 lyricOriginIdsV1). src/lib/recentUnconfirmedRecovery436.ts 와 같은 규칙의 서버 사본.
// 먼저 기록된 비어 있지 않은 id 는 불변(충돌 거부), ''(미확정 표식)만 명시적 id 로 올라갈 수 있다.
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
export const assertLyricOriginReferencesKept = (priorIds: unknown, priorHistory: unknown, nextIds: unknown, nextHistory: unknown) => {
  const prior = readLyricOriginIds(priorIds), next = readLyricOriginIds(nextIds);
  const before = readRecentLyricHistory(priorHistory), after = readRecentLyricHistory(nextHistory);
  const has = (h: LyricHistoryV1, lane: LyricHistoryLane, lang: string, id: string) => Boolean(h[lane]?.entries.some(x => x.id === id && x.lang === lang));
  for (const lane of lyricLanes) for (const [lang, id] of Object.entries(next[lane] || {})) {
    if (!id || has(after, lane, lang, id)) continue;
    if (prior[lane]?.[lang] !== id || has(before, lane, lang, id)) throw new Error('lyric-origin-id-missing-entry');
  }
};

export const musicNoteLyricSlots = (song:any) => {
  const applied = song?.appliedKeywords || {};
  const declared: string[] = Array.isArray(applied.lyricLanguages) ? [...new Set<string>(applied.lyricLanguages.filter((x:any)=>lyricLangs.has(x)))] : [];
  const leftText = String(song?.lyrics?.korean || '');
  const rightText = String(song?.lyrics?.english || song?.lyrics?.foreign || '');
  const leftLang = leftText && declared.length && !declared.includes('ko') ? declared[0] : 'ko';
  const rightLang = declared.find(x=>x!==leftLang && x!=='ko') || (lyricLangs.has(applied.secondaryLanguage) && applied.secondaryLanguage !== 'ko' && applied.secondaryLanguage !== leftLang ? applied.secondaryLanguage : 'en');
  const leftLane:LyricHistoryLane = leftLang === 'ko' ? 'ko' : 'foreign';
  const rightLane:LyricHistoryLane = leftLang !== 'ko' && leftText ? 'secondForeign' : 'foreign';
  return {
    korean:{lang:leftLang,text:leftText,title:String(song?.koreanTitle || ''),lane:leftLane},
    english:{lang:rightLang,text:rightText,title:String(song?.englishTitle || ''),lane:rightLane},
  };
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

