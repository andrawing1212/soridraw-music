import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import {
  confirmedSchedulerAck069, patchArchivedSchedulerAck069, patchSchedulerAckFunction069,
} from './server-069-scheduler-ack-confirmation.mjs';

// Exact function text of the archived 971 entry's /schedule bridge (no network).
const archivedFunction069 = `async function scheduleExploreLikeAggregate103(
  env, expectedBatchId418 = '', expectedTrackIds448 = [],
) {
  const namespace = env?.EXPLORE_LIKE_BATCH_SCHEDULER;
  if (!namespace) throw new Error('Explore like scheduler binding unavailable');
  const id = namespace.idFromName(EXPLORE_LIKE_BATCH_SCHEDULER_NAME_103);
  const stub = namespace.get(id);
  const response = await stub.fetch('https://soridraw.internal/schedule', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expectedBatchId418, expectedTrackIds448 }),
  });
  if (!response.ok) throw new Error(\`Explore like scheduler rejected: \${response.status}\`);
  return response.json().catch(() => ({}));
}
`;
const patched = patchSchedulerAckFunction069(archivedFunction069);
const fn = runInNewContext(`const EXPLORE_LIKE_BATCH_SCHEDULER_NAME_103 = 'shared-like-batch';\n${patched.source}\nscheduleExploreLikeAggregate103`, { Error });
const invoke = async (payload, status = 200, invalidJson = false) => {
  const calls = [];
  const env = { EXPLORE_LIKE_BATCH_SCHEDULER: {
    idFromName(id) { return id; },
    get() { return { async fetch(url, options) {
      calls.push({ url, options });
      return { ok: status >= 200 && status < 300, status,
        async json() { if (invalidJson) throw Error('corrupt'); return payload; } };
    }}; },
  }};
  const result = await fn(env, 'l069_exact_fixture', ['songA']);
  return { result, calls };
};

test('confirmed-shaped 200 accepts one scheduling call and preserves request payload', async () => {
  const { result, calls } = await invoke({ ok: true, scheduledAt: 1200, newlyScheduled: true, activeRecovery194: true, settled: false });
  assert.equal(result.newlyScheduled, true);
  assert.equal(result.settled, false);
  assert.equal(calls.length, 1);
  assert.deepEqual(JSON.parse(calls[0].options.body), { expectedBatchId418:'l069_exact_fixture', expectedTrackIds448:['songA'] });
});
test('joined DO window is a schedule receipt, not a settlement claim', async () => {
  const { result } = await invoke({ ok: true, scheduledAt: 1200, newlyScheduled: false, activeRecovery194: true });
  assert.equal(result.newlyScheduled, false);
  assert.equal(result.settled, undefined);
});
test('200 with ok:false is not evidence of a scheduled queue', async () => {
  await assert.rejects(invoke({ ok: false, scheduledAt: 1200, newlyScheduled: true, activeRecovery194: true }), /ACK_UNCONFIRMED_069/);
});
test('200 without scheduledAt is not evidence of a scheduled queue', async () => {
  await assert.rejects(invoke({ ok: true, newlyScheduled: true, activeRecovery194: true }), /ACK_UNCONFIRMED_069/);
});
test('200 with malformed newlyScheduled is not evidence of schedule', async () => {
  await assert.rejects(invoke({ ok: true, scheduledAt: 1200, newlyScheduled: 'true', activeRecovery194: true }), /ACK_UNCONFIRMED_069/);
});
test('200 missing or false activeRecovery194 is not a confirmed scheduled queue', async () => {
  await assert.rejects(invoke({ ok: true, scheduledAt: 1200, newlyScheduled: true }), /ACK_UNCONFIRMED_069/);
  await assert.rejects(invoke({ ok: true, scheduledAt: 1200, newlyScheduled: false, activeRecovery194: false }), /ACK_UNCONFIRMED_069/);
  assert.equal(confirmedSchedulerAck069({ ok: true, scheduledAt: 1, newlyScheduled: true, activeRecovery194: false }), false);
});
test('malformed 200 JSON no longer silently becomes an accepted empty ACK', async () => {
  await assert.rejects(invoke(undefined, 200, true), /ACK_UNCONFIRMED_069/);
});
test('scheduler 503 remains an error and does not imply queue was never written', async () => {
  await assert.rejects(invoke({ queued: true }, 503), /rejected: 503/);
});
test('malformed and legacy ack object rejected by the pure predicate', () => {
  assert.equal(confirmedSchedulerAck069({ok:true,scheduledAt:1,newlyScheduled:false,activeRecovery194:true}), true);
  for (const bad of [null, [], {}, { ok:true, scheduledAt:1, activeRecovery194:true }, { ok:true, scheduledAt:0, newlyScheduled:true, activeRecovery194:true },
    {ok:true, scheduledAt:'1234', newlyScheduled:true, activeRecovery194:true}, {ok:true, scheduledAt:1, newlyScheduled:1, activeRecovery194:true}]) {
    assert.equal(confirmedSchedulerAck069(bad), false);
  }
});
test('patch changes only the scheduled response boundary', () => {
  assert.equal(patched.before.includes('return response.json().catch(() => ({}));'), true);
  assert.equal(patched.after.includes('ACK_UNCONFIRMED_069'), true);
  assert.equal(patched.source.replace(patched.after, patched.before), archivedFunction069);
});
test('unknown source and already patched function fail closed', () => {
  assert.throws(() => patchArchivedSchedulerAck069(archivedFunction069), /SOURCE_BLOB_HOLD/);
  assert.throws(() => patchSchedulerAckFunction069(patched.source), /RETURN_SHAPE_HOLD/);
});


// If executed from a complete repository checkout, apply the *pinned source*
// function to the actual two archived entries, not just to the fixture string.
// This is deliberately offline and does not execute or deploy a Worker.
for (const [label, relative, sha] of [
  ['preserved971', '../../preview-971b666f078a/cloudflare/explore-worker/canonical/preview-entry.js', '23b38dc0222ba3d6433e40d64450e90576f98127'],
  ['legacyCanonical', '../../../../cloudflare/explore-worker/canonical/preview-entry.js', 'ca1c975bd13aa22f245fc67009527e1c230873c1'],
]) {
  const url = new URL(relative, import.meta.url);
  test('full archived source pin and single-function patch: ' + label,
    { skip: !existsSync(url) && 'requires the complete GitHub repository checkout' }, () => {
    const original = readFileSync(url, 'utf8');
    const candidate = patchArchivedSchedulerAck069(original);
    const patch = patchSchedulerAckFunction069(original);
    assert.equal(candidate.sourceBlobSha, sha);
    assert.equal(candidate.bytes.toString('utf8'), patch.source);
    assert.equal(patch.source.replace(patch.after, patch.before), original);
    assert.equal(candidate.active466Verified, false);
    assert.equal(candidate.deployable, false);
    assert.match(patch.after, /LIKE_BATCH_SCHEDULER_ACK_UNCONFIRMED_069/);
    assert.throws(() => patchArchivedSchedulerAck069(candidate.bytes), /SOURCE_BLOB_HOLD/);
  });
}
