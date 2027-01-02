// Only the explicit Auth snapshot's display metadata can be saved.
type AuthFields = {providerIds:string[];emailVerified:boolean};
export function planMemberAuthSync(data:Record<string, any>|undefined, snapshot:AuthFields, startedAt:number):
  {kind:'missing'|'stale'|'unchanged'}|{kind:'update';fields:AuthFields & {adminAuthRecordedAt:number}} {
  if (!data || data.authDeleted || data.authDeletedAt || data.authDeletedAtMs) return {kind:'missing'};
  const resetAt = Number(data.emailVerificationResetAtMs || data.emailVerificationResetAt?.toMillis?.() || 0);
  if (resetAt >= startedAt || Number(data.adminAuthRecordedAt || 0) > startedAt) return {kind:'stale'};
  const current = Array.isArray(data.providerIds) ? [...new Set(data.providerIds)].sort() : [];
  const next = [...new Set(snapshot.providerIds)].sort();
  if (JSON.stringify(current) === JSON.stringify(next) && data.emailVerified === snapshot.emailVerified) return {kind:'unchanged'};
  return {kind:'update',fields:{providerIds:next,emailVerified:snapshot.emailVerified,adminAuthRecordedAt:startedAt}};
}
