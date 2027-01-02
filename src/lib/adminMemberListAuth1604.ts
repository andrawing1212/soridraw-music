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

// Explicit one-shot request; no timers, automatic retries or new writes.
// Collect results without publishing per-member UI state. Keep partial success
// only for the still-valid scope, and let the caller publish the map once.
export async function readMissingMemberAuth(
  targets: string[],
  valid: () => boolean,
  lookup: (uid: string) => Promise<AdminMemberAuthSnapshot>,
): Promise<{ records: Map<string, ListAuthRecord>; failed: boolean }> {
  const records = new Map<string, ListAuthRecord>();
  for (const uid of [...new Set(targets)].slice(0, MAX_MANUAL_MEMBER_AUTH_LOOKUPS)) {
    if (!valid()) return { records: new Map(), failed: false };
    try {
      const snapshot = await lookup(uid);
      if (!valid()) return { records: new Map(), failed: false };
      if (snapshot.targetUid !== uid) return { records, failed: true };
      records.set(uid, toListAuthRecord(snapshot));
    } catch {
      return { records: valid() ? records : new Map(), failed: true };
    }
  }
  return { records: valid() ? records : new Map(), failed: false };
}
