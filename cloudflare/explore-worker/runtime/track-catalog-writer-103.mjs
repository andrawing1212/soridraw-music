// One existing Durable Object instance per track. The journal contains only
// exact marker keys which may have been written, never a catalog listing.
// The shared switch requires all producers to bind to one existing authority
// and in-flight legacy writes to drain. Keep that binding during repair drain.
const JOURNAL_KEY = 'track-catalog-mutation-103';
const RETRY_MIN_MS = 15_000;
const RETRY_MAX_MS = 15 * 60_000;

export const catalogWriterEnabled103 = env => env?.SORIDRAW_CATALOG_ALL_WRITERS_READY_103 === '1';
export const catalogWriterName103 = trackId => 'track-catalog-103:' + trackId;

export function catalogWriterTrackId103(value) {
  return typeof value === 'string' && value.length <= 512 && value.trim() === value ? value : '';
}

// Turning off admission must not consume the last recovery alarm. While
// legacy writers may be active, keep the exact pending plan parked rather than
// touching shared R2. Only already-pending instances incur a bounded wake.
// Rollback must retain this class/namespace until these journals are drained.
export async function parkTrackCatalogMutation103(storage, now = Date.now()) {
  if (!(await storage.get(JOURNAL_KEY))) return false;
  await storage.setAlarm(now + RETRY_MAX_MS);
  return true;
}

export async function runTrackCatalogMutation103(storage, driver, trackId, likeChange) {
  const pending = await storage.get(JOURNAL_KEY);
  if (!trackId) {
    if (!pending) return;
    trackId = pending.trackId;
  }
  if (pending && pending.trackId !== trackId) throw Error('TRACK_CATALOG_JOURNAL_IDENTITY');

  const checkpoint = async (possibleKeys, possiblyRemoved) => {
    const failures = Math.min(6, (pending?.failures ?? -1) + 1);
    const next = {trackId, possibleKeys, possiblyRemoved, failures};
    const retryAt = Date.now() + Math.min(RETRY_MAX_MS, RETRY_MIN_MS * 2 ** failures);
    await storage.transaction(async tx => {
      await tx.put(JOURNAL_KEY, next);
      await tx.setAlarm(retryAt);
    });
  };
  let armed = false;
  try {
    const {previous, next} = await driver.read(trackId, pending ? undefined : likeChange);
    const previousKeys = driver.keys(trackId, previous?.markerKeys ?? []);
    const nextKeys = driver.keys(trackId, next.markerKeys);
    const possibleKeys = driver.keys(trackId, pending?.possibleKeys ?? []);
    const possiblyRemoved = new Set(driver.keys(trackId, pending?.possiblyRemoved ?? []));
    // A real count reversal can end at the already indexed count. Preserve
    // its newer canonical version so a delayed earlier window cannot move it.
    const changed = previous?.signature !== next.signature ||
      (next.public && previous?.likeUpdatedAt !== next.likeUpdatedAt);
    if (!pending && !changed) return;

    const before = new Set(previousKeys);
    const desired = new Set(nextKeys);
    // Drop keys from an interrupted plan before replacing its journal. The
    // old alarm still covers a crash here. No history of superseded plans
    // accumulates when a track changes again during storage trouble.
    const abandoned = possibleKeys.filter(key => !before.has(key) && !desired.has(key));
    if (abandoned.length) await driver.remove(abandoned);

    const obsolete = previousKeys.filter(key => !desired.has(key));
    await checkpoint([...new Set([...previousKeys, ...nextKeys])],
      [...new Set([...obsolete, ...previousKeys.filter(key => possiblyRemoved.has(key))])]);
    armed = true;

    // Publish the private tombstone before deleting its pointers. The feed
    // visibility guard can then hide the track even if pointer cleanup waits.
    if (changed && !next.public) await driver.commit(next);

    // Await every started operation before another mutation can enter.
    const writes = await Promise.allSettled(nextKeys
      .filter(key => !before.has(key) || possiblyRemoved.has(key))
      .map(key => driver.add(key, next)));
    const failure = writes.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
    if (obsolete.length) await driver.remove(obsolete);
    if (changed && next.public) await driver.commit(next);
    // This per-track instance has only the journal. With the Worker's
    // compatibility date, deleteAll removes its alarm and storage metadata.
    await storage.deleteAll();
  } catch (error) {
    if (!armed) await checkpoint(pending?.possibleKeys ?? [], pending?.possiblyRemoved ?? []);
    throw Object.assign(Error(String(error?.message || error), {cause: error}), {catalogRetryArmed: true});
  }
}
