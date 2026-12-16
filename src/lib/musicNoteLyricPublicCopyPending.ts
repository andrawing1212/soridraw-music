// Per-account, per-song marker: a saved Music Note lyric whose Explore public copy
// was deferred (local transition in flight, live read/POST failure or ambiguity).
// Local only: no Worker read, no Firestore field. Cleared after a confirmed publish.
const MUSIC_NOTE_LYRIC_PUBLIC_COPY_PENDING_KEY = 'soridraw_note_lyric_public_copy_pending_v1:';
const MUSIC_NOTE_LYRIC_PUBLIC_COPY_PENDING_LIMIT = 200;

const readPendingIds = (uid: string): string[] => {
  if (!uid || typeof localStorage === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(MUSIC_NOTE_LYRIC_PUBLIC_COPY_PENDING_KEY + uid) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string' && id.length > 0) : [];
  } catch { return []; }
};

const writePendingIds = (uid: string, ids: string[]) => {
  if (!uid || typeof localStorage === 'undefined') return;
  try {
    if (!ids.length) localStorage.removeItem(MUSIC_NOTE_LYRIC_PUBLIC_COPY_PENDING_KEY + uid);
    else localStorage.setItem(MUSIC_NOTE_LYRIC_PUBLIC_COPY_PENDING_KEY + uid, JSON.stringify(ids.slice(-MUSIC_NOTE_LYRIC_PUBLIC_COPY_PENDING_LIMIT)));
  } catch { /* storage unavailable: the canonical lyric save is unaffected */ }
};

export const hasMusicNoteLyricPublicCopyPending = (uid: string, sourceId: string): boolean =>
  Boolean(sourceId) && readPendingIds(uid).includes(sourceId);

export const markMusicNoteLyricPublicCopyPending = (uid: string, sourceId: string) => {
  if (!sourceId) return;
  const ids = readPendingIds(uid).filter(id => id !== sourceId);
  writePendingIds(uid, [...ids, sourceId]);
};

export const clearMusicNoteLyricPublicCopyPending = (uid: string, sourceId: string) => {
  const ids = readPendingIds(uid);
  if (ids.includes(sourceId)) writePendingIds(uid, ids.filter(id => id !== sourceId));
};
