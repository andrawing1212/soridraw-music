export const SORIDRAW_MUSIC_NOTE_DETAIL_DRAFT_031 = true;

export type MusicNoteDetailPendingDraft = {
  key: string;
  uid: string;
  sourceId: string;
  baseVersion: number;
  updatedAtMs: number;
  updates: Record<string, any>;
  lyricExpectedFingerprint?: string;
  storageConflict?: true;
};
export type DraftSnapshot = Pick<MusicNoteDetailPendingDraft, 'baseVersion' | 'updates' | 'lyricExpectedFingerprint'>;
type GuardedEnvelope = {
  key: [string, string, string];
  uid: null;
  ownerUid: string;
  draft: MusicNoteDetailPendingDraft;
  conflicts: MusicNoteDetailPendingDraft[];
};
type DraftPair = { legacy?: MusicNoteDetailPendingDraft; guarded?: GuardedEnvelope; migrationFailed?: true };
export type MusicNoteDraftWriteResult = 'stored' | 'conflict' | 'unavailable';
export type MusicNoteDraftClearResult = 'cleared' | 'stale' | 'unavailable';

// One browser-origin/UID/song owner for admission and settlement. The lock is
// released automatically on tab close. No polling or server-side lease.
// Never pretend that a browser without Web Locks can serialize two tabs.
export const withMusicNoteDraftLock = <T>(uid: string, sourceId: string, work: () => Promise<T>): Promise<T> => {
  if (!uid || !sourceId || typeof navigator === 'undefined' || !navigator.locks) {
    return Promise.reject(new Error('music-note-draft-lock-unavailable'));
  }
  return navigator.locks.request('soridraw:music-note-detail:'+JSON.stringify([uid, sourceId]), {mode:'exclusive'}, work);
};

export const requireMusicNoteDraftStored = (result: MusicNoteDraftWriteResult): void => {
  if (result !== 'stored') throw new Error(result === 'conflict' ? 'music-note-draft-storage-conflict' : 'music-note-draft-storage-unavailable');
};

const DB_NAME = 'soridraw_music_note_detail_draft_v1';
const DB_STORE = 'drafts';
const DB_VERSION = 1;
let dbPromise: Promise<IDBDatabase | null> | null = null;

const keyFor = (uid: string, sourceId: string) => `${String(uid || '').trim()}:${String(sourceId || '').trim()}`;

// APP377 reads only the legacy string key and enumerates rows whose uid equals
// the signed-in UID. The array key AND null outer uid hide guarded drafts from
// both paths, without a DB version change that would disable old normal drafts.
const guardedKeyFor = (uid: string, sourceId: string): [string, string, string] => ['guarded-lyric-v1', uid, sourceId];
const isGuarded = (draft?: DraftSnapshot): boolean => draft?.lyricExpectedFingerprint !== undefined;

const clean = (value: any, depth = 0): any => {
  if (value === null) return null;
  if (value === undefined) return undefined;
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (value instanceof Date) return value.getTime();
  if (Array.isArray(value)) {
    if (depth > 14) return [];
    return value.map((item) => clean(item, depth + 1)).filter((item) => item !== undefined);
  }
  if (typeof value !== 'object' || depth > 14) return undefined;
  const next: Record<string, any> = {};
  Object.entries(value).forEach(([name, item]) => {
    const cleaned = clean(item, depth + 1);
    if (cleaned !== undefined) next[name] = cleaned;
  });
  return next;
};

const openDb = (): Promise<IDBDatabase | null> => {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    let settled = false;
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(DB_STORE)) {
        database.createObjectStore(DB_STORE, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      settled = true;
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        dbPromise = null;
      };
      resolve(database);
    };
    request.onerror = () => { if (!settled) resolve(null); };
    request.onblocked = () => { if (!settled) resolve(null); };
  });
  return dbPromise;
};

const requestValue = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

// Atomic local-only transfer. Returning success before transaction completion
// could lose a draft on quota failure; the old record is deleted in the same tx.
const withDraftStore = async <T>(fallback: T, work: (store: IDBObjectStore) => Promise<T>, onAbort?: (result: T) => T): Promise<T> => {
  const database = await openDb();
  if (!database) return fallback;
  try {
    const tx = database.transaction(DB_STORE, 'readwrite');
    const completed = new Promise<boolean>((resolve) => {
      tx.oncomplete = () => resolve(true);
      tx.onabort = () => resolve(false);
    });
    try {
      const result = await work(tx.objectStore(DB_STORE));
      return await completed ? result : onAbort ? onAbort(result) : fallback;
    } catch {
      try { tx.abort(); } catch { /* already completed */ }
      await completed;
      return fallback;
    }
  } catch { return fallback; }
};

const stableJson = (value: any): string => JSON.stringify(value, (_key, item) => {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
  return Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]]));
});
export const sameMusicNoteDraft = (a?: DraftSnapshot, b?: DraftSnapshot): boolean => Boolean(a && b &&
  a.baseVersion === b.baseVersion && a.lyricExpectedFingerprint === b.lyricExpectedFingerprint &&
  stableJson(clean(a.updates)) === stableJson(clean(b.updates)));
const makeEnvelope = (draft: MusicNoteDetailPendingDraft): GuardedEnvelope => ({
  key: guardedKeyFor(draft.uid, draft.sourceId), uid: null, ownerUid: draft.uid, draft, conflicts: [],
});
const retainConflict = (envelope: GuardedEnvelope, draft: MusicNoteDetailPendingDraft): GuardedEnvelope => {
  if (sameMusicNoteDraft(envelope.draft, draft) || envelope.conflicts.some(row => sameMusicNoteDraft(row, draft))) return envelope;
  return { ...envelope, conflicts: [...envelope.conflicts, draft] };
};
const normalizePair = (store: IDBObjectStore, pair: DraftPair): DraftPair => {
  // A guarded v1 row from an earlier APP511 build is relocated, never discarded.
  // If a second guarded draft exists, retain both instead of choosing a winner.
  if (pair.legacy && isGuarded(pair.legacy)) {
    const guarded = pair.guarded ? retainConflict(pair.guarded, pair.legacy) : makeEnvelope(pair.legacy);
    try {
      store.put(guarded);
      store.delete(pair.legacy.key);
      return { guarded };
    } catch {
      try { store.transaction.abort(); } catch { /* already aborted */ }
      return { ...pair, migrationFailed: true };
    }
  }
  return pair;
};
const loadPair = async (store: IDBObjectStore, uid: string, sourceId: string): Promise<DraftPair> => {
  const [legacy, guarded] = await Promise.all([
    requestValue(store.get(keyFor(uid, sourceId))),
    requestValue(store.get(guardedKeyFor(uid, sourceId))),
  ]);
  return normalizePair(store, { legacy, guarded });
};
const pairHasConflict = (pair: DraftPair): boolean => Boolean(pair.migrationFailed || (pair.guarded && (pair.legacy || pair.guarded.conflicts.length)));
const visibleDraft = (pair: DraftPair): MusicNoteDetailPendingDraft | null => {
  const draft = pair.guarded?.draft || pair.legacy;
  return draft ? { ...draft, ...(pairHasConflict(pair) ? { storageConflict: true as const } : {}) } : null;
};

export type MusicNoteDraftInspection = {status:'ready'; draft:MusicNoteDetailPendingDraft|null} | {status:'unavailable'};

// A committed, empty local read is not a storage error. Do not conflate
// another tab's cleanup with an unavailable database or an aborted migration.
export const inspectMusicNoteDetailDraft = async (uid: string, sourceId: string): Promise<MusicNoteDraftInspection> => {
  const safeUid = String(uid || '').trim();
  const safeSourceId = String(sourceId || '').trim();
  if (!safeUid || !safeSourceId) return {status:'unavailable'};
  return withDraftStore<MusicNoteDraftInspection>({status:'unavailable'},
    async store => ({status:'ready',draft:visibleDraft(await loadPair(store,safeUid,safeSourceId))}));
};

export const readMusicNoteDetailDraft = async (uid: string, sourceId: string): Promise<MusicNoteDetailPendingDraft | null> => {
  const result=await inspectMusicNoteDetailDraft(uid,sourceId);
  return result.status==='ready' ? result.draft : null;
};

// Caller holds the same UID/song lock across this exact check and settlement.
// Null means no pending row was observed, NOT a server ACK.
export const requireCurrentMusicNoteDraft = async (uid: string, sourceId: string, expected: DraftSnapshot): Promise<MusicNoteDetailPendingDraft|null> => {
  const result=await inspectMusicNoteDetailDraft(uid,sourceId);
  if(result.status==='unavailable')throw new Error('music-note-draft-storage-unavailable');
  const stored=result.draft;
  if(!stored)return null;
  if(stored.storageConflict || !sameMusicNoteDraft(stored,expected))throw new Error('music-note-draft-storage-conflict');
  return stored;
};

export const writeMusicNoteDetailDraft = async (
  uid: string,
  sourceId: string,
  baseVersion: number,
  updates: Record<string, any>,
  lyricExpectedFingerprint?: string,
  previous?: DraftSnapshot,
): Promise<MusicNoteDraftWriteResult> => {
  const safeUid = String(uid || '').trim();
  const safeSourceId = String(sourceId || '').trim();
  if (!safeUid || !safeSourceId) return 'unavailable';
  const cleanedUpdates = clean(updates);
  if (!cleanedUpdates || typeof cleanedUpdates !== 'object' || Object.keys(cleanedUpdates).length === 0) return 'unavailable';
  const record: MusicNoteDetailPendingDraft = {
    key: keyFor(safeUid, safeSourceId),
    uid: safeUid,
    sourceId: safeSourceId,
    baseVersion: Math.max(0, Math.floor(Number(baseVersion || 0))),
    updatedAtMs: Date.now(),
    updates: cleanedUpdates,
    ...(lyricExpectedFingerprint !== undefined ? {lyricExpectedFingerprint} : {}),
  };
  return withDraftStore<MusicNoteDraftWriteResult>('unavailable', async store => {
    const pair = await loadPair(store, safeUid, safeSourceId);
    if (pair.migrationFailed) return 'conflict';
    if (pair.guarded) {
      if (isGuarded(record) && !pairHasConflict(pair) && (sameMusicNoteDraft(pair.guarded.draft, previous) || sameMusicNoteDraft(pair.guarded.draft, record))) {
        store.put(makeEnvelope(record));
        return 'stored';
      }
      // Old/new tabs or rollback/re-upgrade can leave competing pending work.
      // Preserve every distinct snapshot and let the caller hold settlement.
      store.put(retainConflict(pair.guarded, record));
      return 'conflict';
    }
    if (!isGuarded(record)) {
      if (pair.legacy ? !sameMusicNoteDraft(pair.legacy, previous) && !sameMusicNoteDraft(pair.legacy, record) : Boolean(previous)) return 'conflict';
      store.put(record);
      return 'stored';
    }
    if (!pair.legacy && previous) return 'conflict';
    store.put(makeEnvelope(record));
    if (pair.legacy) {
      // Only the caller's exact previous draft is known to be incorporated.
      // Never delete an independently created ordinary draft just by song ID.
      if (sameMusicNoteDraft(pair.legacy, previous)) store.delete(pair.legacy.key);
      else return 'conflict';
    }
    return 'stored';
  }, result => result === 'conflict' ? 'conflict' : 'unavailable');
};

export const listMusicNoteDetailDrafts = async (uid: string): Promise<MusicNoteDetailPendingDraft[]> => {
  const safeUid = String(uid || '').trim();
  if (!safeUid) return [];
  return withDraftStore<MusicNoteDetailPendingDraft[]>([], async store => {
    const rows = await requestValue(store.getAll());
    const pairs = new Map<string, DraftPair>();
    for (const row of rows) {
      const guarded = row?.uid === null && row.ownerUid === safeUid && row.draft?.uid === safeUid && Array.isArray(row.key);
      const draft = guarded ? row.draft : row;
      if (draft?.uid !== safeUid || !draft.sourceId) continue;
      const pair = pairs.get(draft.sourceId) || {};
      if (guarded) pair.guarded = row;
      else if (row.key === keyFor(safeUid, draft.sourceId)) pair.legacy = row;
      pairs.set(draft.sourceId, pair);
    }
    return [...pairs.values()].map(pair => visibleDraft(normalizePair(store, pair)))
      .filter((draft): draft is MusicNoteDetailPendingDraft => draft !== null)
      .sort((a, b) => a.updatedAtMs - b.updatedAtMs);
  }, drafts => drafts.map(draft => ({ ...draft, storageConflict: true })));
};

export const clearMusicNoteDetailDraft = async (uid: string, sourceId: string, expected?: DraftSnapshot): Promise<MusicNoteDraftClearResult> => {
  const safeUid = String(uid || '').trim();
  const safeSourceId = String(sourceId || '').trim();
  if (!safeUid || !safeSourceId) return 'unavailable';
  return withDraftStore<MusicNoteDraftClearResult>('unavailable', async store => {
    const pair = await loadPair(store, safeUid, safeSourceId);
    if (pairHasConflict(pair)) return 'stale';
    const current = pair.guarded?.draft || pair.legacy;
    if (!current) return expected ? 'stale' : 'cleared';
    if (!sameMusicNoteDraft(current, expected)) return 'stale';
    store.delete(pair.guarded?.key || current.key);
    return 'cleared';
  });
};

export const mergeMusicNoteDetailDraft = (base: any, updates: Record<string, any>) => ({
  ...(base || {}),
  ...(updates || {}),
  ...(updates?.lyrics ? { lyrics: { ...(base?.lyrics || {}), ...(updates.lyrics || {}) } } : {}),
  ...(updates?.appliedKeywords ? { appliedKeywords: { ...(base?.appliedKeywords || {}), ...(updates.appliedKeywords || {}) } } : {}),
});

// Local tab state, keyed by both owner and song. No durable data is evicted by
// switching the active editor; a pending entry is removed only by its owner.
export class MusicNoteSongWorkIndex<T> {
  private readonly rows = new Map<string,{uid:string;sourceId:string;value:T}>();
  private key(uid:string,sourceId:string){return JSON.stringify([uid,sourceId]);}
  get(uid:string,sourceId:string){return this.rows.get(this.key(uid,sourceId))?.value;}
  set(uid:string,sourceId:string,value:T){this.rows.set(this.key(uid,sourceId),{uid,sourceId,value});}
  delete(uid:string,sourceId:string){this.rows.delete(this.key(uid,sourceId));}
  deleteExact(uid:string,sourceId:string,expected:T){
    if(this.get(uid,sourceId)===expected)this.delete(uid,sourceId);
  }
  ids(uid:string){return [...this.rows.values()].filter(row=>row.uid===uid).map(row=>row.sourceId);}
  values(uid:string){return [...this.rows.values()].filter(row=>row.uid===uid).map(row=>row.value);}
}
