import assert from 'node:assert/strict';
import test from 'node:test';
import { deriveUsageDelta, settleUsageCandidate } from './usageCounterCandidate.ts';

const uid = 'synthetic-user';
const note = { uid, saved: true };
const event = (id, before, after) => ({ kind: 'note', id, uid, before, after });
function store(mode = 'fresh') {
  let snapshot = mode ? { mode, generatedDelta: 0, savedDelta: 0 } : null;
  const receipts = new Set();
  let chain = Promise.resolve();
  let fail = false;
  const run = (fn) => {
    const job = chain.then(async () => {
      let pending;
      const result = await fn({
        read: async (_, key) => ({ snapshot, received: receipts.has(key) }),
        write: (_, key, next) => { pending = [key, next]; },
      });
      if (fail) { fail = false; throw new Error('synthetic abort'); }
      if (pending) { receipts.add(pending[0]); snapshot = pending[1]; }
      return result;
    });
    chain = job.catch(() => {});
    return job;
  };
  return { run, value: () => snapshot, failNext: () => { fail = true; } };
}

test('canonical shared and own note, unsave/restore, trash and permanent deletion', () => {
  for (const [before, after, expected] of [
    [null, note, 1], [null, { ...note, sharedReadOnly: true }, 1],
    [note, { ...note, title: 'changed' }, 0],
    [note, { ...note, favoriteRemoved: true }, -1],
    [{ ...note, favoriteRemoved: true }, note, 1],
    [note, { ...note, trashedAt: 100 }, -1],
    [{ ...note, trashedAt: 100 }, note, 1],
    [{ ...note, trashedAt: 100 }, null, 0], [note, null, -1],
  ]) assert.equal(deriveUsageDelta(event('e', before, after)).savedDelta, expected);
});
test('duplicate delivery across independent workers and failed atomic attempt', async () => {
  const s = store();
  const e = event('create', null, note);
  s.failNext();
  await assert.rejects(settleUsageCandidate(e, s.run));
  assert.equal(s.value().savedDelta, 0);
  assert.deepEqual(await Promise.all([settleUsageCandidate(e, s.run), settleUsageCandidate(e, s.run)]), ['applied', 'duplicate']);
  assert.equal(s.value().savedDelta, 1);
});
test('out-of-order create/delete converges without clamping', async () => {
  const s = store();
  await settleUsageCandidate(event('delete', note, null), s.run);
  assert.equal(s.value().savedDelta, -1);
  await settleUsageCandidate(event('create', null, note), s.run);
  assert.equal(s.value().savedDelta, 0);
});
test('confirmed immutable generation batch is idempotent; no baseline invented', async () => {
  const e = { kind: 'generation', id: 'generation-job', uid, confirmedResultIds: ['a', 'a', 'b'] };
  const s = store('legacy');
  await settleUsageCandidate(e, s.run);
  await settleUsageCandidate(e, s.run);
  assert.deepEqual(s.value(), { mode: 'legacy', generatedDelta: 2, savedDelta: 0 });
  const uninitialized = store(null);
  assert.equal(await settleUsageCandidate(e, uninitialized.run), 'uninitialized');
  assert.equal(uninitialized.value(), null);
});
test('reject cross-owner and invalid confirmed result ids', () => {
  assert.throws(() => deriveUsageDelta(event('bad', null, { uid: 'other' })));
  assert.throws(() => deriveUsageDelta({ kind: 'generation', id: 'bad', uid, confirmedResultIds: [''] }));
});
