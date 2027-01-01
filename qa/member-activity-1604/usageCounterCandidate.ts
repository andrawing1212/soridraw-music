// ISOLATED candidate. Not imported by the client, Functions entrypoint or Rules.
// Only server-confirmed events may be supplied; client deltas are not trusted.
import { isMusicNoteItemActive } from '../../src/lib/musicNoteSavedState.ts';

type Note = Record<string, unknown> | null;
export type UsageEvent =
  | { kind: 'note'; id: string; uid: string; before: Note; after: Note }
  | { kind: 'generation'; id: string; uid: string; confirmedResultIds: string[] };
export type UsageSnapshot = {
  // Trusted new-account initialization only, before its first canonical event.
  mode: 'fresh' | 'legacy';
  generatedDelta: number;
  savedDelta: number;
};

export const deriveUsageDelta = (event: UsageEvent) => {
  if (!event.uid || !event.id) throw new Error('missing trusted event identity');
  if (event.kind === 'note') {
    if (event.before && event.before.uid !== event.uid || event.after && event.after.uid !== event.uid) {
      throw new Error('note owner mismatch');
    }
    return {
      generatedDelta: 0,
      savedDelta: Number(isMusicNoteItemActive(event.after)) - Number(isMusicNoteItemActive(event.before)),
    };
  }
  if (!Array.isArray(event.confirmedResultIds) || event.confirmedResultIds.some((id) => typeof id !== 'string' || !id.trim())) {
    throw new Error('invalid confirmed results');
  }
  return {
    generatedDelta: new Set(event.confirmedResultIds).size,
    savedDelta: 0,
  };
};

// Adapter must atomically read and write the aggregate and receipt together;
// stable event identity must survive retries. An uninitialized/legacy account
// must NOT receive an exact total or have its historical counters rewritten.
type UsageTransaction = {
  read: (uid: string, receiptId: string) => Promise<{ snapshot: UsageSnapshot | null; received: boolean }>;
  write: (uid: string, receiptId: string, snapshot: UsageSnapshot) => void;
};
type RunTransaction = <T>(fn: (transaction: UsageTransaction) => Promise<T>) => Promise<T>;

export const settleUsageCandidate = async (event: UsageEvent, runTransaction: RunTransaction) => {
  const delta = deriveUsageDelta(event);
  if (!delta.generatedDelta && !delta.savedDelta) return 'unchanged';
  const receiptId = event.kind + ':' + event.id;
  return runTransaction(async (tx) => {
    const { snapshot, received } = await tx.read(event.uid, receiptId);
    if (received) return 'duplicate';
    if (!snapshot) return 'uninitialized'; // fail closed; no implicit legacy baseline
    const next = {
      ...snapshot,
      generatedDelta: snapshot.generatedDelta + delta.generatedDelta,
      savedDelta: snapshot.savedDelta + delta.savedDelta,
    };
    // No clamping. A delayed create may arrive after delete; the signed sum
    // eventually converges. Do not display an exact total until settled.
    tx.write(event.uid, receiptId, next);
    return 'applied';
  });
};
