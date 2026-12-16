import assert from 'node:assert/strict';
import test from 'node:test';
import {
  inspectPinnedContentRecipe102,
  patchPinned466ContentOnly102,
} from './server-102-worker466-pinned-offline.mjs';

test('pinned PREVIEW patch102 is parsed without executing its filesystem writer', () => {
  const receipt = inspectPinnedContentRecipe102();
  assert.equal(receipt.contentPairs, 15);
  assert.equal(receipt.excludedUnrelatedPairs, 2);
  assert.equal(receipt.route, true);
  assert.equal(receipt.readOnly, true);
  assert.equal(receipt.deployable, false);
});
test('unknown, inherited and non-string environments are rejected', () => {
  for (const environment of ['test', 'constructor', '__proto__', null, {}]) {
    assert.throws(() => patchPinned466ContentOnly102(environment, Buffer.alloc(0)), /CONTENT102_ENV_HOLD/);
  }
});
test('text and non-byte inputs cannot reach patch recipe', () => {
  for (const value of ['body', null, {}, [1, 2, 3]]) {
    assert.throws(() => patchPinned466ContentOnly102('production', value), /CONTENT102_BYTES_HOLD/);
  }
});
test('both exact 466 environments reject unpinned bytes before touching recipe', () => {
  for (const environment of ['preview', 'production']) {
    for (const bytes of [Buffer.alloc(0), Buffer.from('handleMusicNotePublicationContent511'), Buffer.from([255])]) {
      assert.throws(() => patchPinned466ContentOnly102(environment, bytes), /CONTENT102_CORE_PIN_HOLD/);
    }
  }
});
// A positive test must run in the authorized private environment with the
// exact 466 archived output and pinned PREVIEW 102 source; no public fixture.
