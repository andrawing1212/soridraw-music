import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = readFileSync(resolve(import.meta.dirname || new URL('.', import.meta.url).pathname, '../src/services/exploreLikeExitFirstSend413.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const exports = {};
runInNewContext(compiled, { exports });
const { selectExploreLikeExitFirstSend413: select, ownsExploreLikeMarkedFetch413: owns } = exports;
const UID = 'userA';
const OP1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OP2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const click = (more = {}) => ({
  trackId: 'songA', operationId: OP1, updatedAt: 1000, queuedAt: 1000,
  retryCount: 0, baseLiked: false, desiredLiked: true, ...more,
});
const choose = (rows, operations = { songA: OP1 }, input = {}) => select({
  uid: UID, activeUid: UID, outbox: rows, explicitOperations: operations, ...input,
});

test('explicit current-document click selects immediate exit first-send before normal 30s', () => {
  assert.equal(choose({ songA: click() }).length, 1);
  assert.equal(choose({ songA: click() })[0].operationId, OP1);
});
test('route/navigation or account switch never selects a row', () => {
  assert.equal(choose({ songA: click() }, {}).length, 0);
  assert.equal(choose({ songA: click() }, { songA: OP1 }, { activeUid: 'userB' }).length, 0);
});
test('already attempted prefetch replay and ambiguous POST are excluded from exit', () => {
  assert.equal(choose({ songA: click({ canonicalInFlight416: true, sendPhase431: 'prefetch' }) }).length, 0);
  assert.equal(choose({ songA: click({ canonicalInFlight416: true, sendPhase431: 'ambiguous' }) }).length, 0);
  assert.equal(choose({ songA: click({ retryCount: 1 }) }).length, 0);
});
test('replaced newer cross-tab operation cannot be sent by older document', () => {
  assert.equal(choose({ songA: click({ operationId: OP2, desiredLiked: false }) }).length, 0);
});
test('missing, malformed or old legacy operationId cannot be revived on page exit', () => {
  assert.equal(choose({ songA: click({ operationId: undefined }) }).length, 0);
  assert.equal(choose({ songA: click({ operationId: 'legacy' }) }).length, 0);
  assert.equal(choose({ songA: click({ updatedAt: 0 }) }).length, 0);
  assert.equal(choose({ songA: click(), songB: { ...click(), trackId: 'wrong' } }).length, 1);
});
test('proven net-zero is skipped; uncertain remote predecessor stays eligible', () => {
  const same = click({ baseLiked: true, desiredLiked: true });
  assert.equal(choose({ songA: same }).length, 0);
  assert.equal(choose({ songA: { ...same, privatePredecessorUncertain416: true } }).length, 1);
});
test('first-send batch is deterministic and capped at 50 changed tracks', () => {
  const rows = {};
  const ops = {};
  for (let n = 0; n < 52; n++) {
    const id = 'song' + String(n).padStart(2, '0');
    rows[id] = click({ trackId: id, queuedAt: 10 + n });
    ops[id] = OP1;
  }
  const result = choose(rows, ops);
  assert.equal(result.length, 50);
  assert.equal(result[0].trackId, 'song00');
  assert.equal(result[49].trackId, 'song49');
});
test('fetch ownership requires exact persisted ambiguous marker', () => {
  const row = click();
  const marked = { ...row, canonicalInFlight416: true, sendPhase431: 'ambiguous', ambiguousAt431: 1001 };
  assert.equal(owns([row], { songA: marked }), true);
  assert.equal(owns([row], { songA: row }), false);
  assert.equal(owns([row], { songA: { ...marked, sendPhase431: 'prefetch' } }), false);
});
test('missing or replaced newer same-track row rejects stale captured POST', () => {
  const row = click();
  const marked = { ...row, canonicalInFlight416: true, sendPhase431: 'ambiguous', ambiguousAt431: 1001 };
  assert.equal(owns([row], {}), false);
  assert.equal(owns([row], { songA: { ...marked, operationId: OP2 } }), false);
  assert.equal(owns([row], { songA: { ...marked, updatedAt: 1002 } }), false);
  assert.equal(owns([row], { songA: { ...marked, desiredLiked: false } }), false);
});
test('batch with any lost/changed row fails closed; no unrelated writes', () => {
  const a = click();
  const b = { ...click(), trackId: 'songB', operationId: OP2 };
  const mark = row => ({ ...row, canonicalInFlight416: true, sendPhase431: 'ambiguous', ambiguousAt431: 1001 });
  assert.equal(owns([a, b], { songA: mark(a), songB: mark(b) }), true);
  assert.equal(owns([a, b], { songA: mark(a) }), false);
  assert.equal(owns([a, b], { songA: mark(a), songB: mark({ ...b, operationId: OP1 }) }), false);
});
