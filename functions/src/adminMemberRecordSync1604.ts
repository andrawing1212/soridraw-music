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

// Read order matters. The member document is read first (the transaction holds it),
// and Auth is read only after that. A verification reset changes Auth before it
// writes the document, so a value read here can never be older than a reset that
// the document does not show yet. A retried transaction reads Auth again.
type SyncDb = {runTransaction<T>(body: (tx: any) => Promise<T>): Promise<T>};
export async function syncMemberAuthRecord<Snapshot extends {exists:boolean}>(
  db: SyncDb,
  ref: unknown,
  readAuth: (readAt: number) => Promise<Snapshot>,
  now: () => number,
): Promise<{kind:'auth-missing'|'missing'|'stale'|'unchanged'|'update'; snapshot: Snapshot}> {
  return db.runTransaction(async tx => {
    const target = await tx.get(ref);
    const readAt = now();
    const snapshot = await readAuth(readAt);
    if (!snapshot.exists) return {kind:'auth-missing' as const, snapshot};
    const decision = planMemberAuthSync(target.data(), snapshot as unknown as AuthFields, readAt);
    if (decision.kind === 'update') tx.update(ref, decision.fields);
    // Record the check even without a change, so a concurrent older transaction
    // conflicts and reads Auth again instead of committing an older value.
    if (decision.kind === 'unchanged') tx.update(ref, {adminAuthRecordedAt: readAt});
    return {kind: decision.kind, snapshot};
  });
}

// Agent classification lives outside users/{uid}: user managers may write member
// documents directly under the current Rules. This path has no Rules match, so
// only Admin SDK code (the callable) can read or write it.
export const MEMBER_AGENT_REGISTRY_PATH = 'admin_private/member_agent_accounts';
export const MAX_MEMBER_AGENT_ACCOUNTS = 500;
export const agentUidsOf = (data: Record<string, any> | undefined): string[] => Object.keys(data?.accounts || {}).sort();
export function planAgentClassification(
  data: Record<string, any> | undefined, targetUid: string, agent: boolean, by: string, at: number,
): {kind:'unchanged'|'full'} | {kind:'update'; accounts: Record<string, {by:string; at:number}>} {
  const accounts: Record<string, {by:string; at:number}> = {...(data?.accounts || {})};
  if (Object.prototype.hasOwnProperty.call(accounts, targetUid) === agent) return {kind:'unchanged'};
  if (!agent) delete accounts[targetUid];
  else if (Object.keys(accounts).length >= MAX_MEMBER_AGENT_ACCOUNTS) return {kind:'full'};
  else accounts[targetUid] = {by, at};
  return {kind:'update', accounts};
}
