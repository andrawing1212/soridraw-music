import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

// Real TypeScript audit module, isolated DOM/storage boundaries. No user data,
// Gemini request or Firebase call.
const source = readFileSync(new URL('../src/services/geminiAuditLog.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

let harnessCounter = 0;
function auditHarness(map = new Map()) {
  const namespace = 'synthetic-tab-' + ++harnessCounter + '-';
  const events = [];
  const warnings = [];
  let failWrite = false;
  let failAccess = false;
  let failRemove = false;
  let nextId = 0;
  const storage = {
    getItem(key) { return map.get(key) ?? null; },
    setItem(key, value) {
      if (failWrite) throw new Error('QuotaExceededError');
      map.set(key, String(value));
    },
    removeItem(key) {
      if (failRemove) throw new Error('SecurityError');
      map.delete(key);
    },
  };
  const window = {
    get localStorage() {
      if (failAccess) throw new Error('SecurityError');
      return storage;
    },
    dispatchEvent(event) { events.push(event.type); },
  };
  const exports = {};
  new Function('exports', 'window', 'CustomEvent', 'console', 'crypto', compiled)(
    exports, window, class { constructor(type) { this.type = type; } },
    { warn(...args) { warnings.push(args); } },
    { randomUUID() { return namespace + ++nextId; } },
  );
  return {
    api: exports,
    map, events, warnings,
    setFailWrite(value) { failWrite = value; },
    setFailAccess(value) { failAccess = value; },
    setFailRemove(value) { failRemove = value; },
  };
}

function logSuccess(api, id, prompt = 120, output = 30) {
  api.recordGeminiAuditCall({
    sessionId: id,
    context: 'generateSong',
    model: 'gemini-3.6-flash',
    status: 'success',
    startedAtMs: Date.now() - 15,
    response: { usageMetadata: {
      promptTokenCount: prompt,
      candidatesTokenCount: output,
      totalTokenCount: prompt + output,
    } },
  });
}

test('success calls are not lost when an audit append cannot fit in local storage', () => {
  const h = auditHarness();
  const id = h.api.startGeminiAuditSession('곡 생성');
  h.setFailWrite(true);
  logSuccess(h.api, id);
  h.api.finishGeminiAuditSession(id, 'success', { resultLabel: '3.6 song' });
  const result = h.api.getGeminiAuditSessions()[0];
  assert.equal(result.status, 'success');
  assert.equal(result.calls.length, 1);
  assert.equal(h.api.summarizeGeminiAuditSession(result).callCount, 1);
  assert.equal(h.api.summarizeGeminiAuditSession(result).totalTokens, 150);
  assert.equal(JSON.parse(h.map.get('soridraw_gemini_audit_v1'))[0].calls.length, 0,
    'persistent start snapshot is stale while storage writes are rejected');
  assert.ok(h.warnings.length >= 1);
  h.setFailWrite(false);
  h.api.finishGeminiAuditSession(id, 'success', { resultLabel: '3.6 song' });
  assert.equal(h.api.getGeminiAuditSessions()[0].calls.length, 1);
  assert.equal(JSON.parse(h.map.get('soridraw_gemini_audit_v1'))[0].calls.length, 0,
    'a recovered tab must not replay an old snapshot into shared storage');
});

test('privacy or disabled localStorage still records calls in current tab only', () => {
  const h = auditHarness();
  h.setFailAccess(true);
  const id = h.api.startGeminiAuditSession('곡 생성');
  logSuccess(h.api, id, 5, 2);
  h.api.finishGeminiAuditSession(id, 'success');
  const result = h.api.getGeminiAuditSessions()[0];
  assert.equal(result.status, 'success');
  assert.equal(result.calls.length, 1);
  assert.equal(h.api.summarizeGeminiAuditSession(result).totalTokens, 7);
  assert.equal(h.map.size, 0);
  assert.ok(h.events.includes(h.api.GEMINI_AUDIT_EVENT));
  h.api.clearGeminiAuditSessions();
  assert.equal(h.api.getGeminiAuditSessions().length, 0);
});

test('failed persistent clear cannot resurrect deleted audit history', () => {
  const h = auditHarness();
  const id = h.api.startGeminiAuditSession('곡 생성');
  logSuccess(h.api, id);
  h.api.finishGeminiAuditSession(id, 'success');
  h.setFailRemove(true);
  h.api.clearGeminiAuditSessions();
  assert.deepEqual(h.api.getGeminiAuditSessions(), []);
  assert.equal(h.map.size, 1, 'failed removal keeps old disk value but not visible history');
  h.setFailRemove(false);
  const replacement = h.api.startGeminiAuditSession('new');
  assert.equal(h.api.getGeminiAuditSessions().length, 1);
  assert.equal(h.api.getGeminiAuditSessions()[0].id, replacement);
  assert.equal(JSON.parse(h.map.get('soridraw_gemini_audit_v1'))[0].id, id,
    'after a denied clear, old disk contents are untouched until another explicit clear');
});

test('successful localStorage continues to persist ordinary audit without fallback', () => {
  const h = auditHarness();
  const id = h.api.startGeminiAuditSession('곡 생성');
  logSuccess(h.api, id, 10, 4);
  h.api.finishGeminiAuditSession(id, 'success');
  const persistent = JSON.parse(h.map.get('soridraw_gemini_audit_v1'))[0];
  assert.equal(persistent.calls.length, 1);
  assert.equal(persistent.status, 'success');
  assert.equal(h.api.summarizeGeminiAuditSession(persistent).totalTokens, 14);
  assert.equal(h.warnings.length, 0);
});

test('a recovered tab never overwrites another tab\'s newly recorded calls', () => {
  const shared = new Map();
  const a = auditHarness(shared);
  const b = auditHarness(shared);
  const first = a.api.startGeminiAuditSession('곡 생성 A');
  a.setFailWrite(true);
  logSuccess(a.api, first);
  a.api.finishGeminiAuditSession(first, 'success');
  const second = b.api.startGeminiAuditSession('곡 생성 B');
  logSuccess(b.api, second, 22, 11);
  b.api.finishGeminiAuditSession(second, 'success');

  a.setFailWrite(false);
  // Storage changed in B: A must prefer B and never write its older snapshot.
  const seen = a.api.getGeminiAuditSessions();
  assert.ok(seen.some(session => session.id === second && session.calls.length === 1));
  assert.equal(JSON.parse(shared.get('soridraw_gemini_audit_v1'))
    .find(session => session.id === second).calls.length, 1);
  a.api.finishGeminiAuditSession(first, 'success');
  const onDisk = JSON.parse(shared.get('soridraw_gemini_audit_v1'));
  assert.equal(onDisk.find(session => session.id === second).calls.length, 1);
});

test('a recovered tab cannot resurrect records another tab explicitly cleared', () => {
  const shared = new Map();
  const a = auditHarness(shared);
  const b = auditHarness(shared);
  const id = a.api.startGeminiAuditSession('곡 생성 A');
  a.setFailWrite(true);
  logSuccess(a.api, id);
  b.api.clearGeminiAuditSessions();
  a.setFailWrite(false);
  assert.deepEqual(a.api.getGeminiAuditSessions(), []);
  a.api.finishGeminiAuditSession(id, 'success');
  assert.equal(shared.has('soridraw_gemini_audit_v1'), false);
});
