// Unregistered adapter for trusted Firestore document-change delivery.
// Not a callable, trigger, or production migration. No user content retained.
import { settleTrustedMemberActivity } from './memberActivityLedger1604';
import type { firestore } from 'firebase-admin';

type NoteSnapshot = { exists: boolean; ref: { path: string }; data(): Record<string, unknown> | undefined };
type NoteChange = { id: string; before: NoteSnapshot; after: NoteSnapshot };

export async function settleCanonicalNoteChange(db: firestore.Firestore, change: NoteChange) {
  // A single immutable delivery identity, scoped to the canonical favorites doc.
  // No client-provided uid or result payload; caller must be the trusted trigger.
  const path = change.before.ref.path;
  if (!/^favorites\/[^/]+$/.test(path) || path !== change.after.ref.path || !change.id) {
    throw new Error('Invalid canonical note change');
  }
  const read = (snapshot: NoteSnapshot) => {
    if (!snapshot.exists) return null;
    const value = snapshot.data();
    if (!value || typeof value.uid !== 'string' || !value.uid) throw new Error('Missing canonical note owner');
    // Copy only the fields required to classify active membership.
    const {uid, saved, favoriteRemoved, hidden, favoriteHidden, deletedAt, trashedAt, favoriteRemovedAt, unlikedAt, unsavedAt} = value;
    return {uid, saved, favoriteRemoved, hidden, favoriteHidden, deletedAt: Boolean(deletedAt), trashedAt: Boolean(trashedAt),
      favoriteRemovedAt: Boolean(favoriteRemovedAt), unlikedAt: Boolean(unlikedAt), unsavedAt: Boolean(unsavedAt)};
  };
  const before = read(change.before);
  const after = read(change.after);
  if (!before && !after) throw new Error('Empty canonical note change');
  if (before && after && before.uid !== after.uid) throw new Error('Canonical note owner changed');
  const uid = (before || after)!.uid as string;
  return settleTrustedMemberActivity(db, { kind: 'note', id: JSON.stringify([path, change.id]), uid, before, after });
}
