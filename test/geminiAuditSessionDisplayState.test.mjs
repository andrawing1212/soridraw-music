import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Test only the presentation classifier, without Firebase, keys, real Gemini,
// browser storage or user data.
const source = readFileSync(new URL('../src/services/geminiAuditSessionDisplayState.ts', import.meta.url), 'utf8');
const emitted = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const { getGeminiAuditDisplayState, GEMINI_AUDIT_QUIET_WARNING_MS } =
  await import('data:text/javascript;base64,' + Buffer.from(emitted).toString('base64'));

const base = {
  id: 's1', operation: '곡 생성', status: 'running',
  startedAt: new Date(100000).toISOString(), calls: [], modelSkips: [],
};

test('terminal user-visible outcomes always override stale threshold', () => {
  assert.equal(getGeminiAuditDisplayState({ ...base, status: 'success' }, 990000000), 'success');
  assert.equal(getGeminiAuditDisplayState({ ...base, status: 'failed' }, 990000000), 'failed');
});

test('an active operation remains running while there is recent auditable activity', () => {
  assert.equal(getGeminiAuditDisplayState(base, 100000 + GEMINI_AUDIT_QUIET_WARNING_MS - 1), 'running');
  assert.equal(getGeminiAuditDisplayState({
    ...base,
    calls: [{ startedAt: new Date(102000).toISOString(), durationMs: 500 }],
  }, 102500 + GEMINI_AUDIT_QUIET_WARNING_MS - 1), 'running');
});

test('old unfinished generation with a terminal failed Gemini call is not shown as endlessly spinning', () => {
  const failedAttempt = {
    ...base,
    calls: [{
      model: 'gemini-3.8-flash', status: 'failed',
      startedAt: new Date(101000).toISOString(), durationMs: 1600,
    }],
  };
  assert.equal(getGeminiAuditDisplayState(
    failedAttempt, 102600 + GEMINI_AUDIT_QUIET_WARNING_MS), 'unconfirmed');
  // A failed single attempt does NOT imply the complete multi-attempt song failed.
  assert.equal(getGeminiAuditDisplayState(failedAttempt, 103000), 'running');
});

test('multi-step songs with new skip/fallback activity do not become falsely stale', () => {
  const session = {
    ...base,
    modelSkips: [{ createdAt: new Date(100000 + 7 * 60000).toISOString() }],
  };
  assert.equal(getGeminiAuditDisplayState(session, 100000 + 8 * 60000), 'running');
  assert.equal(getGeminiAuditDisplayState(session, 100000 + 12 * 60000), 'unconfirmed');
});

test('corrupt start time and orphaned terminal timestamp are not billed or marked as success', () => {
  assert.equal(getGeminiAuditDisplayState({ ...base, startedAt: 'bad-date' }), 'unconfirmed');
  assert.equal(getGeminiAuditDisplayState({ ...base, endedAt: new Date(103000).toISOString() }), 'unconfirmed');
});

test('admin screen consumes unconfirmed badge, explanation and refresh tick without saving any data', () => {
  const admin = readFileSync(new URL('../src/pages/AdminGeminiAuditPage.tsx', import.meta.url), 'utf8');
  assert.match(admin, /getGeminiAuditDisplayState\(session\)/);
  assert.match(admin, /종료 상태 미확인/);
  assert.match(admin, /종료 여부를 확인할 수 없습니다/);
  assert.match(admin, /window\.setInterval\(handleUpdate, 60_000\)/);
  assert.match(admin, /window\.clearInterval\(ticker\)/);
  assert.doesNotMatch(admin, /updateDoc\(|setDoc\(|firebase deploy/);
});
