// APP508: render the latest linked Music Note title over a Recent row.
// Pure projection: never persist the rendered row or change membership/history.
const str = v => typeof v === 'string' ? v.trim() : '';
const gen = s => {
  const batch = str(s?.appliedKeywords?.generationBatchId);
  const index = Number(s?.appliedKeywords?.generationIndex);
  return batch && Number.isInteger(index) && index > 0 ? batch + ':' + index : '';
};
const millis = s => {
  const ms = Number(s?.createdAtMs || (typeof s?.createdAt === 'number' ? s.createdAt : 0));
  return Number.isSafeInteger(ms) && ms > 0 ? ms : 0;
};
const legacy = (id, ms) => str(id) && ms > 0 ? str(id) + ':' + ms : '';
const shared = s => s?.sharedReadOnly === true || s?.isSharedMusicNote === true ||
  s?.isSharedView === true || ['shared_track', 'shared_music_note'].includes(s?.sourceType);
const ownerMatches = (s, uid) => [s?.uid, s?.ownerUid].every(v => !str(v) || str(v) === uid);
const noteId = s => str(s?.firestoreId) || str(s?.id);
const add = (index, kind, value, note) => {
  if (!value) return;
  const key = kind + ':' + value;
  const previous = index.get(key);
  if (previous === undefined) index.set(key, note);
  else if (previous !== note) index.set(key, null); // ambiguous: fail closed
};
export const buildRecentLinkedNoteTitleIndex = (notes, uid, isRemoved) => {
  const index = new Map();
  if (!uid) return index;
  for (const n of notes || []) {
    if (!n || !noteId(n) || shared(n) || !ownerMatches(n, uid) ||
        str(n.uid || n.ownerUid) !== uid || isRemoved(n) ||
        n.__studioHeartPendingLocal === true || n.__studioHeartRemotePreviewLocal === true ||
        n.__studioHeartRemotePreview === true) continue;
    add(index, 'doc', noteId(n), n);
    add(index, 'generation', gen(n), n);
    add(index, 'song', str(n.soridrawSongId), n);
    add(index, 'sync', str(n.recentSongSyncKey), n);
    add(index, 'legacy', legacy(n.recentLegacySourceId, Number(n.recentLegacyCreatedAtMs)), n);
  }
  return index;
};
const strip = s => str(s).replace(/^(\[[^\]]+\]\s*)+/g, '').trim().replace(/^['"]+|['"]+$/g,'').trim();
const sameGeneration = (a,b) => !gen(a) || !gen(b) || gen(a) === gen(b);
/** @template T @param {T} song @param {Map<string, any>} index @param {string} uid @returns {T} */
export function projectRecentLinkedNoteTitle(song, index, uid) {
  const s = /** @type {any} */ (song);
  if (!s || !uid || !ownerMatches(s, uid) || shared(s) ||
      s.recentFavoriteDetachedAt || s.recentFavoriteExplicitlyUnsavedAt ||
      s.__recentSongEditPreview === true || s.__recentSongHistoryIncomplete === true) return song;
  const doc = str(s.favoriteFirestoreId), alias = str(s.musicNoteFavoriteId);
  if (doc && alias && doc !== alias) return song;
  const linked = doc || alias;
  let note;
  if (linked) {
    // An explicit document link must never jump to a duplicate or another note.
    note = index.get('doc:' + linked);
  } else {
    if (s.editedInStudio === true || s.appliedKeywords?.editedInStudio === true) return song;
    const keys = [
      ['generation', gen(s)], ['song', str(s.soridrawSongId)],
      ['sync', str(s.recentSongSyncKey)], ['legacy', legacy(s.id || s.taskId || s.sourceId, millis(s))],
    ].filter(([,v]) => v).map(([k,v]) => k + ':' + v);
    const matches = keys.filter(k => index.has(k)).map(k => index.get(k));
    if (!matches.length || matches.some(n => !n || n !== matches[0])) return song;
    note = matches[0];
  }
  if (!note || !sameGeneration(s,note)) return song;
  const raw = strip(note.title);
  if (!raw) return song;
  const applied = s.appliedKeywords || {};
  const secondary = str(applied.secondaryLanguage) ||
    (applied.titleLanguages || []).find(l => l !== 'ko') ||
    (applied.lyricLanguages || []).find(l => l !== 'ko') || 'en';
  let ko = strip(note.koreanTitle), foreign = strip(note.englishTitle);
  // A catalog summary may contain the combined title but no split fields.
  if (!ko && !foreign) {
    const parts = raw.split(/[|│]/).map(strip).filter(Boolean);
    if (parts.length === 2) {
      [ko,foreign] = /[가-힣]/.test(parts[1]) && !/[가-힣]/.test(parts[0]) ? [parts[1],parts[0]] : parts;
    } else if (/[가-힣]/.test(raw) || (s.koreanTitle && !s.englishTitle)) ko = raw;
    else foreign = raw;
  }
  if (ko && ko === foreign) foreign = '';
  const titles = { ...(applied.titlesByLanguage || {}) };
  // Replace the edited display lanes, not other language, lyric or media fields.
  if (ko) titles.ko = ko; else delete titles.ko;
  if (foreign) titles[secondary === 'ko' ? 'en' : secondary] = foreign;
  else delete titles[secondary === 'ko' ? 'en' : secondary];
  const langs = Object.keys(titles).filter(k => str(titles[k]));
  return { ...s, title: note.title, koreanTitle: ko, englishTitle: foreign,
    appliedKeywords: { ...applied, titlesByLanguage: titles, titleLanguages: langs } };
}
