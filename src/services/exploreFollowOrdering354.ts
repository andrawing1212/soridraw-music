type Payload354 = { data?: Record<string, unknown> & { followProtocol?: number; followRevision?: number; revision?: number } };
type Request354 = (path: string, init?: RequestInit) => Promise<Payload354>;
type Pending354 = { following: boolean; id: string; revision: number };
const revisions354 = new Map<string, number>();
const pending354 = new Map<string, Pending354>();
const queues354 = new Map<string, Promise<unknown>>();
const primedAt722 = new Map<string, number>();
const FIRST_VIEW_REVISION_MAX_AGE_722 = 60_000;

// An authenticated follow-state snapshot can identify the ordered protocol,
// but a revision cached before another device's mutation is not write authority.
// Only an exact newer snapshot, outside a live pair queue and local outbox,
// may retire an uncertain operation whose expected revision is now obsolete.
export const primeExploreFollowRevision722 = (
  viewerUid: string, targetUid: string, protocol: unknown, revision: unknown,
): void => {
  const viewer = String(viewerUid || '').trim();
  const target = String(targetUid || '').trim();
  if (!viewer || !target || viewer === target || protocol !== 354 ||
      !Number.isSafeInteger(revision) || Number(revision) < 0) return;
  const key = JSON.stringify([viewer, target]);
  if (queues354.has(key)) return;
  const exactRevision=Number(revision);
  const known=revisions354.get(key);
  const pending=pending354.get(key);
  if (known!==undefined && exactRevision<known) return;
  if (pending) {
    // The caller rejects a pending local outbox and an overtaken GET.
    // A newer settled pair revision makes the old request's CAS impossible.
    // Do not replay, rebase or issue a replacement mutation from this read.
    if (exactRevision<=pending.revision) return;
    pending354.delete(key);
  }
  if (known===exactRevision && !pending) return;
  revisions354.set(key, exactRevision);
  primedAt722.set(key, Date.now());
};

// Legacy retains its original single request and no extra body/read. Negotiate
// ordering only when the armed server explicitly rejects an unordered write.
// Serialize one pair on this device, retain an uncertain operation for retry,
// and never rebase a server revision conflict into a new write automatically.
export const requestOrderedExploreFollow354 = (
  viewerUid: string, targetUid: string, following: boolean, request: Request354,
): Promise<Payload354> => {
  const key = JSON.stringify([viewerUid, targetUid]);
  const path = `/v1/profiles/${encodeURIComponent(targetUid)}/follow`;
  const primedAt = primedAt722.get(key);
  if (primedAt !== undefined && !pending354.has(key) &&
      (Date.now() - primedAt < 0 || Date.now() - primedAt >= FIRST_VIEW_REVISION_MAX_AGE_722)) {
    primedAt722.delete(key);
    revisions354.delete(key);
  }
  const ordered = () => {
    const task = (queues354.get(key) || Promise.resolve()).catch(() => {}).then(async () => {
      const send = async (operation: Pending354) => {
        try {
          const payload = await request(path, {
            method: operation.following ? 'PUT' : 'DELETE',
            body: JSON.stringify({ followOperationId: operation.id, followExpectedRevision: operation.revision }),
          });
          const revision = payload?.data?.revision;
          if (!Number.isSafeInteger(revision) || Number(revision) <= operation.revision) {
            throw new Error('팔로우 응답 순서를 확인하지 못했습니다. 다시 시도해 주세요.');
          }
          revisions354.set(key, Number(revision));
          primedAt722.delete(key);
          pending354.delete(key);
          return payload;
        } catch (error) {
          if ((error as { code?: string })?.code === 'RATE_LIMITED') pending354.delete(key);
          if (['FOLLOW_REVISION_CONFLICT', 'FOLLOW_OPERATION_CONFLICT'].includes(String((error as { code?: string })?.code))) {
            pending354.delete(key);
            revisions354.delete(key);
            primedAt722.delete(key);
          }
          throw error;
        }
      };
      const pending = pending354.get(key);
      if (pending) {
        const payload = await send(pending);
        if (pending.following === following) return payload;
      }
      // Only a new ordered mutation gets one exact current pair read. A page
      // entry hint or last local ACK can be stale after a PC/mobile alternation.
      // Keep the original ID on uncertain replay above; never auto-rebase a
      // conflicting write, bypass CAS, or infer membership from public counts.
      const payload = await request(`/v1/profiles/${encodeURIComponent(targetUid)}/follow-state`, {cache:'no-store'});
      const revision = payload?.data?.followRevision;
      if (payload?.data?.followProtocol !== 354 || !Number.isSafeInteger(revision) || Number(revision) < 0) {
        throw new Error('팔로우 저장 정보를 확인하지 못했습니다. 다시 시도해 주세요.');
      }
      const knownRevision=revisions354.get(key);
      if (knownRevision!==undefined && Number(revision)<knownRevision) {
        throw Object.assign(new Error('팔로우 상태가 변경되었습니다. 다시 확인해 주세요.'),{code:'FOLLOW_REVISION_CONFLICT'});
      }
      revisions354.set(key, Number(revision));
      primedAt722.delete(key);
      const operation = { following, id: crypto.randomUUID().replaceAll('-', '_'), revision: revisions354.get(key)! };
      pending354.set(key, operation);
      return send(operation);
    });
    queues354.set(key, task);
    void task.finally(() => { if (queues354.get(key) === task) queues354.delete(key); }).catch(() => {});
    return task;
  };
  if (!revisions354.has(key) && !pending354.has(key)) {
    // APP785: advertise *capability*, never a server-authoritative receipt.
    // Older servers ignore this standard Accept parameter and retain the
    // exact existing legacy single-write behavior (no new HTTP request).
    // A QA-verified compatible server may reject it with FOLLOW_ORDER_REQUIRED
    // BEFORE writing; only then do we fetch the revision and send ordered.
    // Accept is CORS-safelisted; unlike a custom header it requires no extra
    // preflight solely for this signal.
    return request(path, {
      method: following ? 'PUT' : 'DELETE',
      headers: { Accept: 'application/json; soridraw-follow=ordered-354' },
    }).catch(error => {
      if ((error as { code?: string })?.code !== 'FOLLOW_ORDER_REQUIRED') throw error;
      return ordered();
    });
  }
  return ordered();
};
