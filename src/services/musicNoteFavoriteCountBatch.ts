import { doc, increment, updateDoc } from '../lib/firestoreMeasured';
import { db } from '../firebase';

const STORAGE_BASE = 'soridraw_music_note_favorite_count_delta_v1';
const FLUSH_MS = 30_000;

type PendingState = {
  delta: number;
  timer: ReturnType<typeof setTimeout> | null;
  flushing: boolean;
};

const states = new Map<string, PendingState>();

// #1604 — 같은 계정의 여러 탭이 한 pending 합계를 각자 메모리에 복사해 두면 같은 증감이
// 두 번 반영된다. 저장소를 유일한 원본으로 두고, 증감 1건마다 고유 key 를 추가한 뒤
// 전송 직전에 탭 간 잠금 안에서 가져가며 지운다.
// keyFor(uid) 는 이전 버전이 남긴 합계 key 이며 가져갈 때 함께 비운다.
const keyFor = (uid: string) => `${STORAGE_BASE}_${uid}`;

const persistedKeys = (uid: string): string[] => {
  if (!uid || typeof window === 'undefined') return [];
  try {
    const base = keyFor(uid);
    const keys: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key === base || key?.startsWith(`${base}:`)) keys.push(key);
    }
    return keys;
  } catch {
    return [];
  }
};

const ensureState = (uid: string): PendingState => {
  const existing = states.get(uid);
  if (existing) return existing;
  // delta 는 저장소에 남기지 못한 증감만 담는다.
  const next: PendingState = { delta: 0, timer: null, flushing: false };
  states.set(uid, next);
  return next;
};

const addPending = (uid: string, safeDelta: number): void => {
  const state = ensureState(uid);
  try {
    const entry = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(`${keyFor(uid)}:${entry}`, String(safeDelta));
  } catch {
    state.delta += safeDelta;
  }
};

const claimPending = (uid: string): number => {
  const state = ensureState(uid);
  let total = state.delta;
  state.delta = 0;
  for (const key of persistedKeys(uid)) {
    try {
      const value = Number(window.localStorage.getItem(key) || 0);
      window.localStorage.removeItem(key);
      if (Number.isFinite(value)) total += Math.trunc(value);
    } catch {}
  }
  return total;
};

const claimAcrossTabs = async (uid: string): Promise<number> => {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks?.request) return claimPending(uid);
  return locks.request(keyFor(uid), async () => claimPending(uid));
};

const hasPending = (uid: string): boolean =>
  Boolean(ensureState(uid).delta) || persistedKeys(uid).length > 0;

const schedule = (uid: string): void => {
  const state = ensureState(uid);
  if (state.timer) clearTimeout(state.timer);
  if (!hasPending(uid)) {
    state.timer = null;
    return;
  }
  state.timer = setTimeout(() => {
    state.timer = null;
    void flushMusicNoteFavoriteCountDelta(uid);
  }, FLUSH_MS);
};

export const queueMusicNoteFavoriteCountDelta = (uid: string, delta: number): void => {
  const safeUid = String(uid || '').trim();
  const safeDelta = Math.trunc(Number(delta || 0));
  if (!safeUid || !safeDelta) return;
  addPending(safeUid, safeDelta);
  schedule(safeUid);
};

export const resumeMusicNoteFavoriteCountDelta = (uid: string): void => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return;
  if (hasPending(safeUid)) schedule(safeUid);
};

export const flushMusicNoteFavoriteCountDelta = async (uid: string): Promise<void> => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return;
  const state = ensureState(safeUid);
  if (state.flushing) return;

  state.flushing = true;
  let captured = 0;

  try {
    captured = await claimAcrossTabs(safeUid);
    // 다른 탭이 이미 가져갔거나 순증감이 0이면 쓰지 않는다.
    if (captured) await updateDoc(doc(db, 'users', safeUid), { favoriteCount: increment(captured) });
  } catch (error) {
    if (captured) addPending(safeUid, captured);
    console.warn('Music Note favoriteCount batch flush failed; keeping local pending delta.', error);
  } finally {
    state.flushing = false;
    if (hasPending(safeUid)) schedule(safeUid);
  }
};

// One real save/unsave still writes its canonical favorite document immediately.
// This helper only coalesces the derived users/{uid}.favoriteCount statistic.
export const MUSIC_NOTE_FAVORITE_COUNT_BATCH_MS = FLUSH_MS;
