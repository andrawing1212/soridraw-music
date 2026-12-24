// P0 candidate: actual Admin SDK transaction/ID-token handler, not exported by index.ts.
// No automatic admission, bootstrap, or production initialization.
import type { firestore, auth } from 'firebase-admin';
import { createHash } from 'node:crypto';
import { createFavoriteSearchTokenBuilder } from './musicNoteCanonicalSearchP0';
import { musicNoteLyricFingerprint, mergeRecentLyricHistory, assertRecentLyricHistoryBudget, readLyricOriginIds, mergeLyricOriginIds, assertLyricOriginReferencesKept } from './musicNoteCanonicalHistoryP0';

type Row = Record<string, any>;
type Dependencies = {
  db: firestore.Firestore;
  auth: auth.Auth;
  // Exact existing getResolvedGenre implementation must be supplied by the server bundle.
  getResolvedGenre: (song: Row) => string;
  now?: () => number;
  // Must be a trusted server-side authority check, never a client flag.
  admission: (uid: string, sourceId: string) => Promise<boolean>;
};
const allowed = new Set(['lyrics','koreanTitle','englishTitle','appliedKeywords','lyricGenerationHistoryV1','lyricOriginIdsV1','updatedAtMs','searchTokens']);
const id = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 180 && !v.includes('/') && v !== '.' && v !== '..';
const row = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const fail = (code: string): never => { throw new Error(code); };
const bytes = (v: unknown) => Buffer.byteLength(JSON.stringify(v), 'utf8');
const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');

export function prepareMusicNoteCanonicalPatchP0(song: Row, patch: Row, resolveGenre: (song: Row) => string, now = Date.now): Row {
  if (!row(patch) || !Object.keys(patch).length || Object.keys(patch).some(k => !allowed.has(k) || k === 'updatedAtMs' || k === 'searchTokens')) return fail('FENCE_PATCH_INVALID');
  for (const k of ['lyrics','appliedKeywords']) if (k in patch && !row(patch[k])) return fail('FENCE_PATCH_INVALID');
  for (const k of ['koreanTitle','englishTitle']) if (k in patch && typeof patch[k] !== 'string') return fail('FENCE_PATCH_INVALID');
  const updatedAtMs = Math.max(now(), Number(song.updatedAtMs || 0)+1);
  const updates: Row = {...patch,updatedAtMs,
    lyrics:{...(song.lyrics||{}),...(patch.lyrics||{})},
    appliedKeywords:{...(song.appliedKeywords||{}),...(patch.appliedKeywords||{})}};
  if ('lyricGenerationHistoryV1' in patch) {
    updates.lyricGenerationHistoryV1 = mergeRecentLyricHistory(song.lyricGenerationHistoryV1,patch.lyricGenerationHistoryV1);
    assertRecentLyricHistoryBudget(updates.lyricGenerationHistoryV1,{...song,...updates});
  }
  // #1603: 최초 원본 id 는 같은 transaction 이 읽은 song 과 병합한다. 먼저 기록된 id 는 불변이고, 충돌하거나 참조 entry 가 사라지면 거부한다.
  // (구버전/잘못된 payload 가 id 를 바꾸거나 지울 수 없다 — id 가 없는 payload 는 기존 값을 그대로 둔다.)
  if ('lyricOriginIdsV1' in patch || song.lyricOriginIdsV1 !== undefined) {
    try {
      const originIds = mergeLyricOriginIds(song.lyricOriginIdsV1, patch.lyricOriginIdsV1, song.lyricGenerationHistoryV1);
      assertLyricOriginReferencesKept(song.lyricOriginIdsV1, song.lyricGenerationHistoryV1, originIds, updates.lyricGenerationHistoryV1 ?? song.lyricGenerationHistoryV1);
      if ('lyricOriginIdsV1' in patch) updates.lyricOriginIdsV1 = originIds; else delete updates.lyricOriginIdsV1;
    } catch { return fail('FENCE_LYRIC_CONFLICT'); }
  }
  updates.searchTokens = createFavoriteSearchTokenBuilder(resolveGenre)({...song,...updates});
  return updates;
}

export function createMusicNotePrivateLyricSaveP0(deps: Dependencies) {
  return async (authorization: string | undefined, body: unknown): Promise<Row> => {
    const bearer = /^Bearer ([^\s]+)$/.exec(authorization || '');
    if (!bearer) return fail('FENCE_AUTH_REQUIRED');
    const principal = await deps.auth.verifyIdToken(bearer[1], true).catch(() => fail('FENCE_AUTH_REQUIRED'));
    if (!row(body) || Object.prototype.hasOwnProperty.call(body,'uid') || !id(principal.uid) || !id(body.sourceId)) return fail('FENCE_BAD_REQUEST');
    const uid = principal.uid, sourceId = body.sourceId;
    const action = body.action;
    if (action !== 'eligibility' && action !== 'save') return fail('FENCE_BAD_REQUEST');
    const allowedRequest = action === 'save' ? ['action','sourceId','operationId','expectedEpoch','expectedFingerprint','patch'] : ['action','sourceId'];
    if (Object.keys(body).some(k => !allowedRequest.includes(k)) || bytes(body) > 256000) return fail('FENCE_BAD_REQUEST');
    const operationId = body.operationId, expectedEpoch = body.expectedEpoch, expectedFingerprint = body.expectedFingerprint;
    const patch = action === 'save' ? body.patch : null;
    if (action === 'save' && (!id(operationId) || !Number.isSafeInteger(expectedEpoch) || expectedEpoch < 0 || typeof expectedFingerprint !== 'string' || !expectedFingerprint || !row(patch) || Object.keys(patch).some(k => !allowed.has(k) || k === 'updatedAtMs' || k === 'searchTokens'))) return fail('FENCE_BAD_REQUEST');
    const immutablePatch = patch === null ? null : JSON.parse(JSON.stringify(patch));
    const requestDigest = action === 'save' ? hash({uid, id:sourceId, op:operationId, expectedEpoch, expectedFingerprint, patch:immutablePatch}) : '';
    if (!await deps.admission(uid,sourceId)) return fail('FENCE_UNAVAILABLE');
    const gateRef = deps.db.collection('_musicNoteSongFences').doc(sourceId);
    const songRef = deps.db.collection('favorites').doc(sourceId);
    return deps.db.runTransaction(async tx => {
      const gate = (await tx.get(gateRef)).data();
      if (!gate || gate.uid !== uid || gate.sourceId !== sourceId || gate.allWritersVerified !== true || !Number.isSafeInteger(gate.epoch) || gate.epoch < 0 || !['private','public'].includes(gate.visibility)) return fail('FENCE_UNAVAILABLE');
      if (action === 'save' && gate.lastLyric?.operationId === operationId) {
        if (gate.lastLyric.requestDigest !== requestDigest) return fail('FENCE_REPLAY_MISMATCH');
        return {...gate.lastLyric.ack,replayed:true};
      }
      if (gate.pending || gate.visibility !== 'private') return fail('FENCE_NOT_PRIVATE');
      const song = (await tx.get(songRef)).data();
      if (!song || song.uid !== uid || song.hidden === true || song.favoriteHidden === true || song.sharedReadOnly === true || song.deletedAt || song.trashedAt || song.favoriteRemoved === true || song.saved === false) return fail('FENCE_SONG_UNAVAILABLE');
      if (action === 'eligibility') return {uid,sourceId,epoch:gate.epoch};
      if (gate.epoch !== expectedEpoch || gate.epoch >= Number.MAX_SAFE_INTEGER || musicNoteLyricFingerprint(song) !== expectedFingerprint) return fail('FENCE_LYRIC_CONFLICT');
      // The canonical builder must reuse the existing history, keyword merge and search index rules.
      const updates = prepareMusicNoteCanonicalPatchP0(song, immutablePatch, deps.getResolvedGenre, deps.now);
      if (!row(updates) || Object.keys(updates).some(k => !allowed.has(k)) || !Number.isSafeInteger(updates.updatedAtMs) || updates.updatedAtMs <= Number(song.updatedAtMs || 0)) return fail('FENCE_PATCH_INVALID');
      // #1603: Admin SDK 는 Rules 를 우회한다. 클라이언트와 같은 단조 titleRevision 규칙을 이 경로에서도 지켜야
      // 후보 Rules 강제 후에도 한/영 제목이 revision 보호 없이 바뀌지 않는다(같은 transaction 안에서 읽은 문서 기준).
      if (['koreanTitle', 'englishTitle'].some(k => Object.prototype.hasOwnProperty.call(updates, k))) {
        const currentRevision = Number.isSafeInteger(song.titleRevision) && (song.titleRevision as number) >= 0 ? (song.titleRevision as number) : 0;
        updates.titleRevision = currentRevision + 1;
      }
      const committedUpdates = JSON.parse(JSON.stringify(updates));
      if (bytes(committedUpdates) > 120000) return fail('FENCE_ACK_CAPACITY');
      const epoch = gate.epoch + 1;
      const ack = {ok:true,uid,sourceId,operationId,epoch,outcome:'committed',committedUpdates};
      tx.update(songRef, committedUpdates);
      tx.set(gateRef,{...gate,epoch,lastLyric:{operationId,requestDigest,ack}});
      return ack;
    });
  };
}
