import assert from 'node:assert/strict';
import test from 'node:test';
import { patchPinned466SchedulerAck069 } from './server-069-worker466-pinned-offline.mjs';

test('unknown and inherited environments fail closed', () => {
  for (const env of ['test', 'constructor', '__proto__', null, {}]) {
    assert.throws(() => patchPinned466SchedulerAck069(env, Buffer.alloc(0)), /ENV_HOLD/);
  }
});
test('input must be bytes, not decoded text', () => {
  assert.throws(() => patchPinned466SchedulerAck069('preview', 'source'), /BYTES_HOLD/);
});
test('both environments reject any unpinned source before transformation', () => {
  for (const env of ['preview', 'production']) {
    for (const bytes of [Buffer.alloc(0), Buffer.from('async function scheduleExploreLikeAggregate103() {}'), Buffer.from([255])]) {
      assert.throws(() => patchPinned466SchedulerAck069(env, bytes), /CORE_PIN_HOLD/);
    }
  }
});
// Positive exact-core tests must run in the existing approved private environment.
// No fixture pin overrides, no secrets, no private bytes in this repository.
