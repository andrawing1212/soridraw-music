// A title draft that was held back on purpose because another device confirmed the same song's title later.
// The draft itself stays in the existing IndexedDB draft store untouched; this marker only says "never send this
// draft automatically". It lives in this device's localStorage (no server read or write) so the hold survives
// leaving the page, a reload and an app restart. It is matched to the exact draft (by its updatedAtMs): a new,
// explicitly confirmed edit creates a new draft and is therefore never held by an old marker.
const holdKey = (uid: string, sourceId: string) => `soridraw:music-note-held-title:${uid}:${sourceId}`;

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export const holdMusicNoteTitleDraft = (uid: string, sourceId: string, draftUpdatedAtMs: number) => {
  if (!uid || !sourceId || !Number.isFinite(draftUpdatedAtMs)) return;
  try {
    storage()?.setItem(holdKey(uid, sourceId), JSON.stringify({ draftUpdatedAtMs: Math.floor(draftUpdatedAtMs), heldAt: Date.now() }));
  } catch {
    // Without a marker the draft keeps the previous behaviour (it is still durable and never lost).
  }
};

export const isMusicNoteTitleDraftHeld = (uid: string, sourceId: string, draftUpdatedAtMs: number): boolean => {
  if (!uid || !sourceId) return false;
  try {
    const raw = storage()?.getItem(holdKey(uid, sourceId));
    if (!raw) return false;
    return Number(JSON.parse(raw)?.draftUpdatedAtMs) === Math.floor(Number(draftUpdatedAtMs));
  } catch {
    return false;
  }
};

export const releaseMusicNoteTitleDraftHold = (uid: string, sourceId: string) => {
  if (!uid || !sourceId) return;
  try {
    storage()?.removeItem(holdKey(uid, sourceId));
  } catch {
    // Nothing to undo.
  }
};
