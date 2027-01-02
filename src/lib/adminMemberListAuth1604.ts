import type { AdminMemberAuthSnapshot } from './adminMemberAuthSnapshot1604';
import type { AppUserInfo } from '../types';

export const MAX_MANUAL_MEMBER_AUTH_LOOKUPS = 12;
export type ListAuthRecord = { exists: false } | { exists: true; providerIds: string[]; emailVerified: boolean };

export function toListAuthRecord(snapshot: AdminMemberAuthSnapshot): ListAuthRecord {
  return snapshot.exists
    ? { exists: true, providerIds: [...snapshot.providerIds], emailVerified: snapshot.emailVerified }
    : { exists: false };
}

export function applyListAuthRecord(user: AppUserInfo, record?: ListAuthRecord): AppUserInfo {
  // Display metadata only. Never replace a tombstone, role, permissions or member document.
  if (!record || user.authDeleted || user.authDeletedAt) return user;
  return { ...user, providerIds: record.exists ? record.providerIds : [],
    emailVerified: record.exists ? record.emailVerified : undefined };
}

export function selectMissingMemberAuthTargets(
  visibleUnknownUids: string[], checked: ReadonlyMap<string, ListAuthRecord>,
): string[] {
  return [...new Set(visibleUnknownUids)].filter(uid => !checked.has(uid)).slice(0, MAX_MANUAL_MEMBER_AUTH_LOOKUPS);
}

// Explicit one-shot request; no timers, batches, automatic retries or new writes.
// Abort on scope loss or first failure. Never deliver a late response.
export async function readMissingMemberAuth(
  targets: string[],
  valid: () => boolean,
  lookup: (uid: string) => Promise<AdminMemberAuthSnapshot>,
  accept: (uid: string, record: ListAuthRecord) => void,
): Promise<{ checked: number; failed: boolean }> {
  let checked = 0;
  for (const uid of [...new Set(targets)].slice(0, MAX_MANUAL_MEMBER_AUTH_LOOKUPS)) {
    if (!valid()) break;
    try {
      const snapshot = await lookup(uid);
      if (!valid()) break;
      if (snapshot.targetUid !== uid) return { checked, failed: true };
      accept(uid, toListAuthRecord(snapshot));
      checked++;
    } catch {
      return { checked, failed: true };
    }
  }
  return { checked, failed: false };
}
