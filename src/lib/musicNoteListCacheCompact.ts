// Music Note list cache (localStorage `soridraw_favorites_cache_<uid>`) compaction.
//
// Measured on the director's PC (APP450, 595 notes): the list cache was 5.8MB of
// a 10MB origin quota and ~77% of it was `appliedKeywords`. The largest parts are
// generation diagnostics that the Music Note list never renders. When the origin
// quota is full every later localStorage write fails silently (Gemini model
// selection, Music Note pending signals, Explore outboxes).
//
// OFF by default. Only the *local first-paint copy* is compacted; the in-memory
// list, Catalog/R2/Firestore data and every write path are unchanged.
// Before enabling, confirm that no save path rebuilds a server record from the
// cached list (would drop these fields server-side) and that the Studio result
// view reloads a Music Note song from its source before showing audit panels.
export const MUSIC_NOTE_LIST_CACHE_COMPACT_ENABLED = false;

// Generation diagnostics only. Display fields (hookBlueprint, lyricsByLanguage,
// vocal, style, customStructure, …) are intentionally kept.
export const MUSIC_NOTE_LIST_CACHE_DIAGNOSTIC_KEYS = [
  'lyricArchitectureAudit',
  'languageMixRewritePlan',
  'sectionIntegrityAudit',
  'languageMixAudit',
  'sectionIntegrityRepair',
] as const;

const compactEntry = (song: any): any => {
  const keywords = song?.appliedKeywords;
  if (!keywords || typeof keywords !== 'object' || Array.isArray(keywords)) return song;
  let next: Record<string, unknown> | null = null;
  for (const key of MUSIC_NOTE_LIST_CACHE_DIAGNOSTIC_KEYS) {
    if (!(key in keywords)) continue;
    if (!next) next = { ...keywords };
    delete next[key];
  }
  return next ? { ...song, appliedKeywords: next } : song;
};

/** Returns the list to serialize into the local first-paint cache. Never mutates input. */
export const compactMusicNoteListForLocalCache = (list: any[], enabled = MUSIC_NOTE_LIST_CACHE_COMPACT_ENABLED): any[] => {
  if (!enabled || !Array.isArray(list)) return list;
  return list.map(compactEntry);
};
