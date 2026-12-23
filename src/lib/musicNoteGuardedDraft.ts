export const SORIDRAW_MUSIC_NOTE_DETAIL_DRAFT_031 = true;

export type MusicNoteDetailPendingDraft = {
  key: string;
  uid: string;
  sourceId: string;
  baseVersion: number;
  updatedAtMs: number;
  updates: Record<string, any>;
  lyricExpectedFingerprint?: string;
  // Values of the edited title keys as the user saw them when editing began. Lets a later
  // open tell "another device changed this" from "our own earlier send landed".
  baseValues?: Record<string, any>;
  // 제목 편집을 시작한 시점에 서버가 가진 titleRevision(알 수 없으면 없음). 저장은 이 값 + 1 을 조건으로 보낸다.
  baseTitleRevision?: number;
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
export type MusicNoteFenceAttempt = { operationId: string; expectedEpoch: number };
export type MusicNoteDraftSettlement = {
  key: [string,string,string];
  uid: null;
  ownerUid: string;
  sourceId: string;
  attemptId: string;
  fenceAttempt?: MusicNoteFenceAttempt;
  state: 'sending' | 'settled' | 'rejected';
  // Wall-clock time the request was journaled. Absent on receipts written by older builds.
  sentAtMs?: number;
  publicationPending?: boolean;
  publicationStage?: 'started' | 'done';
  proof?: 'ack' | 'observed';
  snapshot: MusicNoteDetailPendingDraft;
  sentUpdates: Record<string,any>;
  // Lyric-only remainder of a split draft. Restored into the active guarded
  // slot in the SAME transaction that records the non-lyric ACK, so a crash or
  // lost ACK can never drop it. Absent for ordinary settlements.
  residual?: MusicNoteDetailPendingDraft;
};
type DraftPair = { legacy?: MusicNoteDetailPendingDraft; guarded?: GuardedEnvelope; settlement?: MusicNoteDraftSettlement; migrationFailed?: true };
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
// Separate hidden key: neither APP377 direct reads nor its UID enumeration
// can consume a draft whose server request has already been attempted.
const settlementKeyFor=(uid:string,sourceId:string):[string,string,string]=>['detail-settlement-v1',uid,sourceId];
// Store only the exact attempt ID as an exceptional fallback when IndexedDB
// cannot record a definitive rejection. Never store draft content here.
const rejectionKey=(uid:string,sourceId:string)=>'soridraw:detail-rejected-v1:'+JSON.stringify([uid,sourceId]);
const hasRejectionProof=(receipt:MusicNoteDraftSettlement):boolean=>{
  try{return localStorage.getItem(rejectionKey(receipt.ownerUid,receipt.sourceId))===receipt.attemptId;}catch{return false;}
};
const removeRejectionProof=(uid:string,sourceId:string,attemptId:string)=>{
  try{const key=rejectionKey(uid,sourceId);if(localStorage.getItem(key)===attemptId)localStorage.removeItem(key);}catch{/* optional fallback */}
};
// A projection ACK is separate from the canonical ACK. The exact attempt
// ID is sufficient; no lyrics, options or user data are stored in fallback.
const projectionProofKey=(uid:string,sourceId:string)=>'soridraw:detail-projection-done-v1:'+JSON.stringify([uid,sourceId]);
const withRejectionProof=(receipt?:MusicNoteDraftSettlement):MusicNoteDraftSettlement|undefined=>{
  if(!receipt)return receipt;
  if(receipt.state==='sending'&&hasRejectionProof(receipt))return {...receipt,state:'rejected'};
  if(receipt.publicationStage==='done')return receipt;
  try{
    if(localStorage.getItem(projectionProofKey(receipt.ownerUid,receipt.sourceId))===receipt.attemptId)
      return {...receipt,publicationStage:'done'};
  }catch{/* absence is not proof */}
  return receipt;
};
const removeProjectionProof=(uid:string,sourceId:string,attemptId:string)=>{
  try{const key=projectionProofKey(uid,sourceId);if(localStorage.getItem(key)===attemptId)localStorage.removeItem(key);}catch{/* exact old attempt cannot authorize a new one */}
};
export const musicNoteDraftNeedsPublication = (draft: DraftSnapshot): boolean =>
  draft.lyricExpectedFingerprint !== undefined &&
  ['lyrics', 'koreanTitle', 'englishTitle', 'appliedKeywords'].some(key => Object.hasOwn(draft.updates, key));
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
      return { ...pair, legacy: undefined, guarded };
    } catch {
      try { store.transaction.abort(); } catch { /* already aborted */ }
      return { ...pair, migrationFailed: true };
    }
  }
  return pair;
};
const loadPair = async (store: IDBObjectStore, uid: string, sourceId: string): Promise<DraftPair> => {
  const [legacy, guarded, settlement] = await Promise.all([
    requestValue(store.get(keyFor(uid, sourceId))),
    requestValue(store.get(guardedKeyFor(uid, sourceId))),
    requestValue(store.get(settlementKeyFor(uid,sourceId))),
  ]);
  return normalizePair(store, { legacy, guarded, settlement:withRejectionProof(settlement) });
};
export const MUSIC_NOTE_TITLE_KEYS: readonly string[] = ['title', 'koreanTitle', 'englishTitle', 'displayGenre'];
const titleValue = (value: unknown): string => (typeof value === 'string' ? value : '');
// Title keys that an older receipt / held draft carried but the newer edit does not include.
// The newer edit always wins; these keys are never merged back, only reported to the user.
export function droppedMusicNoteTitleKeys(replacedUpdates: Record<string, any> | null | undefined, newUpdates: Record<string, any>): string[] {
  return Object.keys(replacedUpdates || {}).filter(key => MUSIC_NOTE_TITLE_KEYS.includes(key) && !Object.hasOwn(newUpdates, key));
}
// A title-only receipt/draft whose canonical title keys still show the values the user started from
// is untouched even when the document version differs: the version a list row carried is not always the
// canonical updatedAtMs, and an unrelated field (heart, folder) bumps it. The version stays the proof
// for every non-title or fenced draft.
export function musicNoteCanonicalUntouchedForTitleReceipt(canonical: Record<string, any> | null | undefined, snapshot: { baseVersion?: number; updates: Record<string, any>; baseValues?: Record<string, any>; lyricExpectedFingerprint?: unknown }, canonicalVersion: number): boolean {
  if (Number(snapshot.baseVersion) > 0 && canonicalVersion === Number(snapshot.baseVersion)) return true;
  return Object.keys(snapshot.updates || {}).length > 0 && musicNoteTitleBaseCompatible(canonical, snapshot);
}
// A title-only draft is still compatible with the server when every key either already shows the draft
// value or still shows an accepted start value (undefined and '' are the same start value).
export function musicNoteTitleBaseCompatible(hydrated: Record<string, any> | null | undefined, draft: { updates: Record<string, any>; baseValues?: Record<string, any>; lyricExpectedFingerprint?: unknown }): boolean {
  if (!draft.baseValues || draft.lyricExpectedFingerprint !== undefined) return false;
  return Object.keys(draft.updates).every(key => MUSIC_NOTE_TITLE_KEYS.includes(key)
    && (titleValue(hydrated?.[key]) === titleValue(draft.updates[key])
      || ([] as any[]).concat(draft.baseValues?.[key] ?? []).map(titleValue).includes(titleValue(hydrated?.[key]))));
}
// A title-only, non-fenced receipt that never produced an ACK is an independent obligation:
// a newer, separately persisted title edit may exist next to it. Its request can no longer be
// changed or cancelled here; it is only ever retired (never replayed) once it is provably old.
export const isDetachableMusicNoteReceipt = (receipt?: MusicNoteDraftSettlement): boolean => Boolean(receipt
  && (receipt.state === 'sending' || receipt.state === 'rejected') && !receipt.residual && !receipt.publicationPending
  && receipt.snapshot.lyricExpectedFingerprint === undefined
  && Object.keys(receipt.snapshot.updates || {}).length > 0
  && Object.keys(receipt.snapshot.updates).every(key => MUSIC_NOTE_TITLE_KEYS.includes(key)));
const settlementBlocks = (pair: DraftPair): boolean => Boolean(pair.settlement
  && (pair.settlement.state!=='settled'||pair.settlement.publicationPending)
  && !(isDetachableMusicNoteReceipt(pair.settlement) && pair.legacy && !pair.guarded && !isGuarded(pair.legacy)));
const pairHasConflict = (pair: DraftPair): boolean => Boolean(pair.migrationFailed || settlementBlocks(pair) || (pair.guarded && (pair.legacy || pair.guarded.conflicts.length)));
const visibleDraft = (pair: DraftPair): MusicNoteDetailPendingDraft | null => {
  const draft = pair.guarded?.draft || pair.legacy || (pair.settlement && (pair.settlement.state !== 'settled' || pair.settlement.publicationPending) ? pair.settlement.snapshot : undefined);
  return draft ? { ...draft, ...(pairHasConflict(pair) ? { storageConflict: true as const } : {}) } : null;
};

export type MusicNoteDraftInspection = {status:'ready'; draft:MusicNoteDetailPendingDraft|null; settlement?:MusicNoteDraftSettlement; hasActiveDraft?:boolean} | {status:'unavailable'};

// A committed, empty local read is not a storage error. Do not conflate
// another tab's cleanup with an unavailable database or an aborted migration.
export const inspectMusicNoteDetailDraft = async (uid: string, sourceId: string): Promise<MusicNoteDraftInspection> => {
  const safeUid = String(uid || '').trim();
  const safeSourceId = String(sourceId || '').trim();
  if (!safeUid || !safeSourceId) return {status:'unavailable'};
  return withDraftStore<MusicNoteDraftInspection>({status:'unavailable'},
    async store => {
      const pair=await loadPair(store,safeUid,safeSourceId);
      return {status:'ready',draft:visibleDraft(pair),...(pair.settlement?{settlement:pair.settlement,hasActiveDraft:Boolean(pair.legacy||pair.guarded)}:{})};
    });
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
  baseValues?: Record<string, any>,
  baseTitleRevision?: number,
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
    ...(baseValues && Object.keys(clean(baseValues) || {}).length ? { baseValues: clean(baseValues) } : {}),
    ...(Number.isSafeInteger(baseTitleRevision) && (baseTitleRevision as number) >= 0 ? { baseTitleRevision } : {}),
  };
  return withDraftStore<MusicNoteDraftWriteResult>('unavailable', async store => {
    const pair = await loadPair(store, safeUid, safeSourceId);
    if (pair.migrationFailed || (pair.settlement && (pair.settlement.state!=='settled'||pair.settlement.publicationPending)
      && !(isDetachableMusicNoteReceipt(pair.settlement) && !isGuarded(record) && !pair.guarded))) return 'conflict';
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
      if(row?.uid===null&&row.ownerUid===safeUid&&row.key?.[0]==='detail-settlement-v1'&&row.snapshot?.uid===safeUid&&row.sourceId===row.snapshot.sourceId){
        const pair=pairs.get(row.sourceId)||{};
        pair.settlement=withRejectionProof(row);
        pairs.set(row.sourceId,pair);
        continue;
      }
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

// Move the exact admitted draft out of both replayable keys BEFORE the
// canonical request. If this transaction aborts, no server write is allowed.
// The durable sending state covers tab death, lost ACK and receipt-write failure.
// 일반(가사 보호 아님) 임시본에서 보류된 제목 부분(타기기 최신 확정·서버가 먼저 승인한 저장과의 충돌)만 남기는 잔여 임시본.
// 나머지(비제목) 부분이 먼저 자기 영수증으로 저장되고, 확정되면 이 제목 잔여분이 활성 임시본(보류 상태)으로 복원된다.
const isTitleOnlyResidual = (residual: MusicNoteDetailPendingDraft, expected: DraftSnapshot): boolean =>
  !isGuarded(residual) && !isGuarded(expected as MusicNoteDetailPendingDraft)
  && Object.keys(residual.updates || {}).length > 0 && Object.keys(residual.updates).every(key => MUSIC_NOTE_TITLE_KEYS.includes(key));
export const beginMusicNoteDraftSettlement = async (uid:string,sourceId:string,expected:DraftSnapshot,sentUpdates:Record<string,any>,expectedEpoch?:number,residual?:MusicNoteDetailPendingDraft):Promise<string>=>{
  if(residual&&(expectedEpoch!==undefined||residual.uid!==uid||residual.sourceId!==sourceId||!(isGuarded(residual)||isTitleOnlyResidual(residual,expected))||!Object.keys(clean(residual.updates)||{}).length))throw Error('music-note-split-invalid-residual');
  if(expectedEpoch!==undefined&&(!Number.isSafeInteger(expectedEpoch)||expectedEpoch<0||expected.lyricExpectedFingerprint===undefined))throw Error('music-note-fence-invalid-epoch');
  const attemptId=crypto.randomUUID();
  const result=await withDraftStore<MusicNoteDraftWriteResult>('unavailable',async store=>{
    const pair=await loadPair(store,uid,sourceId);
    const current=pair.guarded?.draft||pair.legacy;
    if(pairHasConflict(pair)||!current||!sameMusicNoteDraft(current,expected))return 'conflict';
    // Retiring an earlier detachable receipt (overwritten below) is only allowed once its request
    // can no longer be in flight; the caller checks the same rule first and defers without error.
    if(pair.settlement&&pair.settlement.state!=='settled'&&pair.settlement.state!=='rejected'&&!musicNoteSendingQuietElapsed(pair.settlement,Date.now()))return 'conflict';
    const settlement:MusicNoteDraftSettlement={key:settlementKeyFor(uid,sourceId),uid:null,ownerUid:uid,sourceId,attemptId,sentAtMs:Date.now(),...(expectedEpoch===undefined?{}:{fenceAttempt:{operationId:attemptId,expectedEpoch}}),...(residual?{residual:clean(residual)}:{}),state:'sending',publicationPending:musicNoteDraftNeedsPublication({...current, updates: sentUpdates}),snapshot:current,sentUpdates:clean(sentUpdates)};
    store.put(settlement);
    store.delete(pair.guarded?.key||current.key);
    return 'stored';
  });
  requireMusicNoteDraftStored(result);
  return attemptId;
};

// Persist the ACK (or verified observed effect) separately from cleanup.
// A failed cleanup leaves a non-replayable settled receipt. A failed receipt
// write leaves sending, which is also non-replayable.
export const acknowledgeMusicNoteDraftSettlement=async(uid:string,sourceId:string,attemptId:string,proof:'ack'|'observed'='ack',publicationDone=false):Promise<MusicNoteDraftWriteResult>=>{
  return withDraftStore<MusicNoteDraftWriteResult>('unavailable',async store=>{
    const receipt:MusicNoteDraftSettlement|undefined=await requestValue(store.get(settlementKeyFor(uid,sourceId)));
    if(!receipt||receipt.attemptId!==attemptId||receipt.ownerUid!==uid||receipt.sourceId!==sourceId)return 'conflict';
    if(receipt.state==='rejected'&&proof!=='observed')return 'conflict';
    if(publicationDone&&receipt.publicationPending&&withRejectionProof(receipt)?.publicationStage!=='done')return 'conflict';
    if(receipt.state==='settled'&&(!publicationDone||!receipt.publicationPending))return 'stored';
    if(receipt.residual){
      // Never replace an independent active row: retain both as a conflict.
      const pair=await loadPair(store,uid,sourceId);
      const residual=receipt.residual;
      if(pair.guarded)store.put(retainConflict(pair.guarded,residual));
      else if(pair.legacy&&!sameMusicNoteDraft(pair.legacy,residual))store.put(retainConflict(makeEnvelope(pair.legacy),residual));
      else store.put(isGuarded(residual)?makeEnvelope(residual):residual);
    }
    const {residual:_restored,...settledReceipt}=receipt;
    store.put({...settledReceipt,state:'settled',proof:receipt.proof||proof,...(publicationDone?{publicationPending:false,publicationStage:'done' as const}:{})});
    return 'stored';
  });
};
// The write-ahead marker is committed before the first network POST.
// A lost ACK may resume only the exact existing content-only obligation;
// never reset or replay the canonical original mutation.
export const beginMusicNoteDraftPublication=async(uid:string,sourceId:string,attemptId:string):Promise<MusicNoteDraftWriteResult>=>
  withDraftStore<MusicNoteDraftWriteResult>('unavailable',async store=>{
    const receipt:MusicNoteDraftSettlement|undefined=await requestValue(store.get(settlementKeyFor(uid,sourceId)));
    if(!receipt||receipt.ownerUid!==uid||receipt.sourceId!==sourceId||receipt.attemptId!==attemptId||receipt.state==='rejected'||!receipt.publicationPending)return 'conflict';
    const stage=withRejectionProof(receipt)?.publicationStage;
    if(stage==='done')return 'conflict';
    if(stage==='started')return 'stored';
    store.put({...receipt,publicationStage:'started'});
    return 'stored';
  });

// Only a verified pre-mutation server rejection may reopen the projection lane.
// The canonical receipt, sent updates and publication obligation remain intact.
export const reopenRejectedMusicNoteDraftPublication=async(uid:string,sourceId:string,attemptId:string):Promise<MusicNoteDraftWriteResult>=>
  withDraftStore<MusicNoteDraftWriteResult>('unavailable',async store=>{
    const receipt:MusicNoteDraftSettlement|undefined=await requestValue(store.get(settlementKeyFor(uid,sourceId)));
    if(!receipt||receipt.ownerUid!==uid||receipt.sourceId!==sourceId||receipt.attemptId!==attemptId||receipt.state==='rejected'||!receipt.publicationPending||withRejectionProof(receipt)?.publicationStage!=='started')return 'conflict';
    const {publicationStage: _rejectedStage,...pending}=receipt;
    store.put(pending);
    return 'stored';
  });

export const confirmMusicNoteDraftPublication=async(uid:string,sourceId:string,attemptId:string):Promise<MusicNoteDraftWriteResult>=>{
  const result=await withDraftStore<MusicNoteDraftWriteResult>('unavailable',async store=>{
    const receipt:MusicNoteDraftSettlement|undefined=await requestValue(store.get(settlementKeyFor(uid,sourceId)));
    if(!receipt||receipt.ownerUid!==uid||receipt.sourceId!==sourceId||receipt.attemptId!==attemptId||receipt.state==='rejected'||!receipt.publicationPending)return 'conflict';
    if(receipt.publicationStage!=='done')store.put({...receipt,publicationStage:'done'});
    return 'stored';
  });
  if(result==='unavailable'){
    try{localStorage.setItem(projectionProofKey(uid,sourceId),attemptId);return 'stored';}catch{/* both unavailable: started remains fenced */}
  }
  return result;
};
export const cleanupMusicNoteDraftSettlement=async(uid:string,sourceId:string,attemptId:string):Promise<MusicNoteDraftClearResult>=>{
  const result=await withDraftStore<MusicNoteDraftClearResult>('unavailable',async store=>{
    const receipt:MusicNoteDraftSettlement|undefined=await requestValue(store.get(settlementKeyFor(uid,sourceId)));
    if(!receipt)return 'cleared';
    if(receipt.attemptId!==attemptId||receipt.state!=='settled'||receipt.publicationPending||receipt.ownerUid!==uid||receipt.sourceId!==sourceId)return 'stale';
    store.delete(receipt.key);
    return 'cleared';
  });
  if(result==='cleared')removeProjectionProof(uid,sourceId,attemptId);
  return result;
};
// Only an explicit fresh canonical read may resolve an uncertain effect.
// Compare the actual transmitted fields, not just the old lyric fingerprint.
// Exact equality is sufficient to avoid replay, not proof of an ACK.
export const musicNoteSettlementEffectPresent=(receipt:MusicNoteDraftSettlement,canonical:Record<string,any>):boolean=>{
  if(!canonical||receipt.ownerUid!==String(canonical.uid||canonical.ownerUid||''))return false;
  if(Number(canonical.updatedAtMs||0)<receipt.snapshot.baseVersion)return false;
  const updates=receipt.sentUpdates||{};
  if(!Object.keys(updates).length)return false;
  const equal=(a:any,b:any)=>stableJson(clean(a))===stableJson(clean(b));
  return Object.entries(updates).every(([key,value])=>{
    if(receipt.snapshot.lyricExpectedFingerprint!==undefined&&(key==='lyrics'||key==='appliedKeywords')&&value&&typeof value==='object'&&!Array.isArray(value)){
      return Object.entries(value).every(([field,expected])=>equal(canonical[key]?.[field],expected));
    }
    return equal(canonical[key],value);
  });
};
// A request that left a dead page can still reach the server for a short time.
// Only after this quiet window may a fresh server read-back that shows the
// canonical document untouched prove that the 'sending' request never landed.
export const MUSIC_NOTE_SENDING_QUIET_MS=120_000;
// Rules(후보)가 운영에 강제 적용된 것이 "확인된 뒤"에만 true 로 바꾸는 배포 단계 스위치. false 인 동안은 기존 quiet 창을 유지한다.
// 순서: ① 이 값 false 인 클라이언트 먼저 배포 → ② 운영 Functions/Worker 제목 쓰기 경로 읽기 전용 확인 → ③ (별도 승인) Rules 강제
//       → ④ Rules 적용 확인 후 true 인 클라이언트 릴리스.
// 되돌리기: true 릴리스가 나간 뒤에는 Rules 를 단독으로 되돌리지 않는다(서버 보호가 사라진 채 quiet 창도 없어 지연 도착 이전 요청+즉시
//   재전송이 다시 열린다). 클라이언트(false)를 먼저 또는 동시에 되돌린다. 캐시에 남은 true 클라이언트가 있을 수 있으므로 호스팅 되돌리기만으로
//   안전을 보장하지 않는다 — false 로 고친 새 버전을 앞으로 내보내고(forward fix) 앱 업데이트 안내(app-version.json)로 교체를 유도한다.
// ④ 단계: 운영 Rules 강제가 확인된 뒤 ON(이 값 true). Rules 를 단독으로 되돌리지 않는다 — 문제 시 이 값을 false 로 고친 새 버전을 앞으로 내보낸다.
export const MUSIC_NOTE_TITLE_REVISION_RULES_ENFORCED: boolean = true;
// 서버 titleRevision 조건 저장(Rules 강제 후)에서는 base revision 을 가진 제목 전용 영수증의 늦은 도착이 다른 저장을
// 덮어쓸 수 없다(이미 +1 된 문서와 비교해 거절). 그런 영수증은 시간 창 없이 바로 정산·재전송할 수 있다.
// Rules 강제 전(기본)에는 기존 quiet 창을 그대로 쓴다.
export const isRevisionProtectedMusicNoteTitleReceipt=(receipt:MusicNoteDraftSettlement):boolean=>
  MUSIC_NOTE_TITLE_REVISION_RULES_ENFORCED&&Number.isSafeInteger(receipt.snapshot?.baseTitleRevision)
  &&Object.keys(receipt.sentUpdates||{}).length>0&&Object.keys(receipt.sentUpdates).every(key=>MUSIC_NOTE_TITLE_KEYS.includes(key));
export const musicNoteSendingQuietElapsed=(receipt:MusicNoteDraftSettlement,nowMs:number):boolean=>
  receipt.state==='sending'&&(!(Number(receipt.sentAtMs)>0)||nowMs-Number(receipt.sentAtMs)>=MUSIC_NOTE_SENDING_QUIET_MS||isRevisionProtectedMusicNoteTitleReceipt(receipt));
// A known canonical rejection (as opposed to an uncertain transport error)
// may restore its own exact snapshot; never replace a competing active row.
export const recordRejectedMusicNoteDraftSettlement=async(uid:string,sourceId:string,attemptId:string):Promise<MusicNoteDraftWriteResult>=>{
  const result=await withDraftStore<MusicNoteDraftWriteResult>('unavailable',async store=>{
    const receipt:MusicNoteDraftSettlement|undefined=await requestValue(store.get(settlementKeyFor(uid,sourceId)));
    if(!receipt||receipt.attemptId!==attemptId||receipt.ownerUid!==uid||receipt.sourceId!==sourceId||receipt.state==='settled')return 'conflict';
    if(receipt.state==='rejected')return 'stored';
    store.put({...receipt,state:'rejected'});
    return 'stored';
  });
  if(result==='unavailable'){
    try{localStorage.setItem(rejectionKey(uid,sourceId),attemptId);return 'stored';}catch{/* Both stores unavailable: retain the sending fence. */}
  }
  return result;
};
export const restoreRejectedMusicNoteDraftSettlement=async(uid:string,sourceId:string,attemptId:string):Promise<MusicNoteDraftWriteResult>=>{
  const result=await withDraftStore<MusicNoteDraftWriteResult>('unavailable',async store=>{
    const pair=await loadPair(store,uid,sourceId),receipt=pair.settlement;
    if(!receipt||receipt.attemptId!==attemptId||receipt.state!=='rejected'||pair.legacy||pair.guarded||pair.migrationFailed)return 'conflict';
    store.put(isGuarded(receipt.snapshot)?makeEnvelope(receipt.snapshot):receipt.snapshot);
    store.delete(receipt.key);
    return 'stored';
  });
  if(result==='stored')removeRejectionProof(uid,sourceId,attemptId);
  return result;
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
