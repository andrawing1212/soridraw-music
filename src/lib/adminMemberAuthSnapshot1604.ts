// Read-only response validation for the selected admin detail session.
// No localStorage or Firestore persistence of live Auth metadata.
export type AdminMemberAuthSnapshot =
  | { targetUid: string; checkedAt: number; exists: false }
  | { targetUid: string; checkedAt: number; exists: true; providerIds: string[]; emailVerified: boolean; disabled: boolean; createdAt: number | null; lastSignInAt: number | null };

export const parseAdminMemberAuthSnapshot = (data: unknown, targetUid: string): AdminMemberAuthSnapshot | null => {
  if (!data || typeof data !== 'object') return null;
  const row = data as Record<string, unknown>;
  const validTime = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
  if (row.targetUid !== targetUid || !validTime(row.checkedAt)) return null;
  const base = { targetUid, checkedAt: row.checkedAt };
  if (row.exists === false) return { ...base, exists: false };
  if (row.exists !== true || !Array.isArray(row.providerIds) || !row.providerIds.every(x => typeof x === 'string')
      || typeof row.emailVerified !== 'boolean' || typeof row.disabled !== 'boolean'
      || (row.createdAt !== null && !validTime(row.createdAt)) || (row.lastSignInAt !== null && !validTime(row.lastSignInAt))) return null;
  return { ...base, exists: true, providerIds: row.providerIds, emailVerified: row.emailVerified, disabled: row.disabled,
    createdAt: row.createdAt as number | null, lastSignInAt: row.lastSignInAt as number | null };
};
