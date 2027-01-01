// #1604 — unregistered, server-side exact-counter adapter candidate.
// Never call from clients; trigger/job admission, trusted account initialization,
// Rules, retention and deploy need separate approval. No exports from index.ts.
import { createHash } from 'node:crypto';
import type { firestore } from 'firebase-admin';

type NoteState = Record<string, unknown> | null;
export type TrustedUsageEvent =
  | { kind: 'note'; id: string; uid: string; before: NoteState; after: NoteState }
  | { kind: 'generation'; id: string; uid: string; confirmedResultIds: string[] };
type UsageLedger = { mode: 'fresh' | 'legacy'; generatedDelta: number; savedDelta: number };
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

// Same current-state definition as src/lib/musicNoteSavedState.ts. Direct parity
// tests protect the client/server boundary. No creative content is examined.
export function activityNoteIsActive(item: NoteState): boolean {
  if (!item || typeof item !== 'object') return false;
  if (item.favoriteRemoved === true || item.saved === false || item.hidden === true ||
    item.favoriteHidden === true || item.deletedAt || item.trashedAt) return false;
  if (item.saved === true || item.favoriteRemoved === false) return true;
  return !Boolean(item.favoriteRemovedAt || item.unlikedAt || item.unsavedAt);
}
export function deriveTrustedActivity(event: TrustedUsageEvent) {
  if (typeof event.uid !== 'string' || !event.uid || event.uid.length > 128 || event.uid.includes('/') || event.uid === '.' || event.uid === '..' || /^__.*__$/.test(event.uid) || typeof event.id !== 'string' || !event.id || event.id.length > 2048) {
    throw new Error('Invalid trusted event identity');
  }
  const receiptId = sha256(JSON.stringify([event.kind, event.id]));
  let generatedDelta = 0;
  let savedDelta = 0;
  let payload: unknown;
  if (event.kind === 'note') {
    if ((event.before && event.before.uid !== event.uid) || (event.after && event.after.uid !== event.uid)) {
      throw new Error('Note owner mismatch');
    }
    const before = activityNoteIsActive(event.before);
    const after = activityNoteIsActive(event.after);
    savedDelta = Number(after) - Number(before);
    payload = [before, after];
  } else if (event.kind === 'generation') {
    if (!Array.isArray(event.confirmedResultIds) || event.confirmedResultIds.some(id => typeof id !== 'string' || !id.trim())) {
      throw new Error('Invalid confirmed result identity');
    }
    const ids = [...new Set(event.confirmedResultIds)].sort();
    if (!ids.length) throw new Error('Missing confirmed generation results');
    generatedDelta = ids.length;
    payload = ids;
  } else {
    throw new Error('Unknown trusted event kind');
  }
  return {
    receiptId,
    fingerprint: sha256(JSON.stringify([event.uid, event.kind, event.id, payload])),
    generatedDelta,
    savedDelta,
  };
}
function validLedger(data: firestore.DocumentData | undefined): data is UsageLedger {
  return !!data && (data.mode === 'fresh' || data.mode === 'legacy') &&
    Number.isSafeInteger(data.generatedDelta) && Number.isSafeInteger(data.savedDelta) &&
    data.generatedDelta >= 0;
}

// Database is injected so the exact transaction is testable with a synthetic
// adapter. Firebase retries are safe because both receipt and aggregate are in
// one transaction. Missing initial ledger throws (not a successful event ACK).
export async function settleTrustedMemberActivity(
  db: firestore.Firestore,
  event: TrustedUsageEvent,
): Promise<'unchanged' | 'duplicate' | 'applied'> {
  const delta = deriveTrustedActivity(event);
  if (!delta.generatedDelta && !delta.savedDelta) return 'unchanged';
  const ledgerRef = db.collection('member_usage_v2').doc(event.uid);
  const receiptRef = ledgerRef.collection('receipts').doc(delta.receiptId);
  return db.runTransaction(async tx => {
    const receiptSnapshot = await tx.get(receiptRef);
    if (receiptSnapshot.exists) {
      if (receiptSnapshot.data()?.fingerprint !== delta.fingerprint) throw new Error('Trusted event identity conflict');
      return 'duplicate';
    }
    const aggregate = await tx.get(ledgerRef);
    const current = aggregate.data();
    if (!aggregate.exists || !validLedger(current)) throw new Error('Trusted ledger not initialized');
    const generatedDelta = current.generatedDelta + delta.generatedDelta;
    const savedDelta = current.savedDelta + delta.savedDelta;
    if (!Number.isSafeInteger(generatedDelta) || !Number.isSafeInteger(savedDelta)) throw new Error('Ledger overflow');
    // Allow signed out-of-order delta, never clamp. This field is not an exact
    // display promise until delivery backlog and trusted initialization verified.
    tx.update(ledgerRef, { generatedDelta, savedDelta });
    tx.create(receiptRef, { fingerprint: delta.fingerprint });
    return 'applied';
  });
}
