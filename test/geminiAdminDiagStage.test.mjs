import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// 실제 Gemini 호출 없음: mock fetch/ReadableStream만 사용한다. 사전에 `cd functions && npm run build`가 필요하다(lib 생성).
const require = createRequire(import.meta.url);
const {
  runHydrogenAdminStream, createAdminDiag, beginAdminDiagAttempt, finalizeAdminDiag,
} = require('../functions/lib/geminiHydrogenAdminStream.js');
const { consumeGeminiInteractionSse } = require('../functions/lib/geminiInteractionSse.js');

const enc = new TextEncoder();
const frame = (kind, data) => `event: ${kind}\r\ndata: ${JSON.stringify({ event_type: kind, ...data })}\r\n\r\n`;
const start = frame('step.start', { index: 0, step: { type: 'model_output' } });
const delta = (t) => frame('step.delta', { index: 0, delta: { type: 'text', text: t } });
const stop = frame('step.stop', { index: 0 });
const complete = frame('interaction.completed', {
  interaction: {
    id: 'v1_x', model: 'gemini-4-hydrogen', status: 'completed',
    usage: { total_input_tokens: 10, total_output_tokens: 20, total_thought_tokens: 3, total_cached_tokens: 1, total_tokens: 33 },
  },
});
const base = {
  apiKey: 'SECRET-KEY-VALUE',
  body: { model: 'gemini-4-hydrogen', input: 'LYRIC-SECRET-BODY', system_instruction: 'SYS-SECRET', generation_config: { thinking_level: 'low' } },
  timeoutMs: 5000,
  parseRetryAfterMs: () => 0,
};
const capture = () => {
  const logs = [];
  const orig = { info: console.info, error: console.error };
  console.info = (...a) => logs.push(['INFO', a]);
  console.error = (...a) => logs.push(['ERROR', a]);
  return { logs, restore() { console.info = orig.info; console.error = orig.error; } };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const secretFree = (value) => assert.doesNotMatch(JSON.stringify(value), /SECRET|LYRIC|SYS-|가사|부분/);

test('분할 SSE: 이벤트 종류별 개수·text delta 시각·terminal·usage 매핑·본문 미포함', async () => {
  const cap = capture();
  try {
    const joined = start + delta('가사 ') + delta('🎵') + stop + complete;
    const bytes = Array.from(enc.encode(joined), (b) => new Uint8Array([b]));
    const fetchImpl = async () => {
      let i = 0;
      return new Response(new ReadableStream({
        async pull(c) { if (i < bytes.length) { c.enqueue(bytes[i++]); if (i % 40 === 0) await sleep(2); } else c.close(); },
      }), { headers: { 'content-type': 'text/event-stream' } });
    };
    const diag = createAdminDiag('gemini-4-hydrogen');
    await runHydrogenAdminStream({ ...base, fetchImpl, diag });
    assert.equal(diag.path, 'stream');
    assert.equal(diag.events.total, 5);
    assert.deepEqual(diag.events.byType, { 'step.start': 1, 'step.delta': 2, 'step.stop': 1, 'interaction.completed': 1 });
    assert.equal(diag.textDeltaCount, 2);
    assert.equal(diag.textChars, '가사 🎵'.length);
    assert.ok(diag.firstByteMs >= 0 && diag.firstTextDeltaMs >= diag.firstByteMs);
    assert.ok(diag.lastTextDeltaMs >= diag.firstTextDeltaMs);
    assert.ok(diag.terminalMs >= diag.lastTextDeltaMs && diag.totalMs >= diag.terminalMs);
    assert.deepEqual(diag.usage, { input: 10, output: 20, thought: 3, total: 33 });
    assert.equal(diag.thinkingLevelSent, 'low');
    assert.equal(diag.outcome, 'ok');
    assert.equal(diag.httpStatus, 200);
    assert.equal(diag.code, null);
    assert.equal(diag.model, 'gemini-4-hydrogen');
    assert.ok(diag.requestBytes > 0);
    assert.equal(diag.systemInstructionChars, 'SYS-SECRET'.length);
    secretFree(diag);
    const ok = cap.logs.find(([lvl]) => lvl === 'INFO')[1][1];
    assert.equal(ok.events, 5);
    assert.equal(ok.textDeltaCount, 2);
    assert.deepEqual(ok.usage, { input: 10, output: 20, thought: 3, total: 33 });
    secretFree(cap.logs);
  } finally { cap.restore(); }
});

test('delta 없이 시간 초과: 그 시점까지의 중간 값을 반환·로그', async () => {
  const cap = capture();
  try {
    const fetchImpl = async (_u, init) => new Response(new ReadableStream({
      start(c) {
        c.enqueue(enc.encode(start));
        init.signal.addEventListener('abort', () => c.error(init.signal.reason));
      },
    }), { headers: { 'content-type': 'text/event-stream' } });
    const diag = createAdminDiag('gemini-4-hydrogen');
    await assert.rejects(runHydrogenAdminStream({ ...base, fetchImpl, timeoutMs: 60, diag }), (e) => e.name === 'TimeoutError');
    assert.equal(diag.outcome, 'timeout');
    assert.equal(diag.httpStatus, 504);
    assert.equal(diag.code, 'TimeoutError');
    assert.equal(diag.events.total, 1);
    assert.equal(diag.firstTextDeltaMs, -1);
    assert.equal(diag.lastTextDeltaMs, -1);
    assert.equal(diag.terminalMs, -1);
    assert.equal(diag.textDeltaCount, 0);
    assert.ok(diag.firstByteMs >= 0 && diag.totalMs >= 40);
    assert.equal(diag.usage, null);
    const err = cap.logs.find(([lvl]) => lvl === 'ERROR')[1][1];
    assert.equal(err.events, 1);
    assert.equal(err.firstTextDeltaMs, -1);
    secretFree([diag, cap.logs]);
  } finally { cap.restore(); }
});

test('delta 수신 후 시간 초과(completed 미수신): delta 시각·글자 수 보존, terminal -1', async () => {
  const cap = capture();
  try {
    const fetchImpl = async (_u, init) => new Response(new ReadableStream({
      start(c) {
        c.enqueue(enc.encode(start + delta('부분 가사')));
        init.signal.addEventListener('abort', () => c.error(init.signal.reason));
      },
    }), { headers: { 'content-type': 'text/event-stream' } });
    const diag = createAdminDiag('gemini-4-hydrogen');
    await assert.rejects(runHydrogenAdminStream({ ...base, fetchImpl, timeoutMs: 50, diag }), (e) => e.name === 'TimeoutError');
    assert.equal(diag.textDeltaCount, 1);
    assert.equal(diag.textChars, '부분 가사'.length);
    assert.ok(diag.firstTextDeltaMs >= 0);
    assert.equal(diag.terminalMs, -1);
    assert.equal(diag.outcome, 'timeout');
    secretFree([diag, cap.logs]);
  } finally { cap.restore(); }
});

test('HTTP 오류·terminal error·끊김도 outcome/httpStatus/code 기록, 이벤트 종류 수 상한', async () => {
  const cap = capture();
  try {
    const d1 = createAdminDiag('gemini-4-hydrogen');
    await assert.rejects(runHydrogenAdminStream({
      ...base, diag: d1,
      fetchImpl: async () => new Response(JSON.stringify({ error: { status: 'UNAVAILABLE', message: 'LYRIC-SECRET-BODY' } }),
        { status: 503, headers: { 'content-type': 'application/json' } }),
    }));
    assert.equal(d1.outcome, 'error'); assert.equal(d1.httpStatus, 503); assert.equal(d1.code, 'UNAVAILABLE');
    assert.ok(d1.firstByteMs >= 0);

    const d2 = createAdminDiag('gemini-4-hydrogen');
    const err = frame('error', { error: { code: 'gateway_timeout', message: 'SENSITIVE' } });
    await assert.rejects(runHydrogenAdminStream({
      ...base, diag: d2,
      fetchImpl: async () => new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode(start + err)); c.close(); } }),
        { headers: { 'content-type': 'text/event-stream' } }),
    }));
    assert.equal(d2.code, 'gateway_timeout'); assert.equal(d2.events.byType.error, 1);

    const d3 = createAdminDiag('gemini-4-hydrogen');
    const many = Array.from({ length: 30 }, (_, i) => frame(`weird.type${i}`, {})).join('');
    await runHydrogenAdminStream({
      ...base, diag: d3,
      fetchImpl: async () => new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode(start + many + delta('x') + complete)); c.close(); } }),
        { headers: { 'content-type': 'text/event-stream' } }),
    });
    assert.ok(Object.keys(d3.events.byType).length <= 21);
    assert.ok(d3.events.byType.other >= 1);
    secretFree([d1, d2, d3, cap.logs]);
  } finally { cap.restore(); }
});

test('onEvent 콜백 예외는 스트림 처리에 영향이 없다', async () => {
  const body = enc.encode(start + delta('a') + complete);
  const res = new Response(new ReadableStream({ start(c) { c.enqueue(body); c.close(); } }), { headers: { 'content-type': 'text/event-stream' } });
  const out = await consumeGeminiInteractionSse(res, 'gemini-4-hydrogen', undefined, () => { throw new Error('boom'); });
  assert.equal(out.text, 'a');
});

test('비스트리밍 요약: 3.8 lowest는 low, 기본은 medium(본문 불변), 3.6은 no-op, Hydrogen은 low', () => {
  const sys = (v) => (typeof v === 'string' ? v : '');
  const mk = () => ({ model: 'gemini-3.8-flash', contents: 'LYRIC-SECRET', config: { systemInstruction: 'SYS-SECRET', maxOutputTokens: 100 } });

  const plain = mk(); const before = JSON.stringify(plain);
  const d0 = createAdminDiag('gemini-3.8-flash');
  beginAdminDiagAttempt(d0, plain, 'gemini-3.8-flash', null, sys);
  assert.equal(JSON.stringify(plain), before);
  assert.equal(d0.thinkingLevelSent, 'medium');
  assert.equal(d0.path, 'non-stream');
  assert.equal(d0.systemInstructionChars, 'SYS-SECRET'.length);
  assert.ok(d0.requestBytes > 0);

  const low = mk();
  const d1 = createAdminDiag('gemini-3.8-flash');
  beginAdminDiagAttempt(d1, low, 'gemini-3.8-flash', 'lowest', sys);
  assert.equal(low.config.thinkingConfig.thinkingLevel, 'low');
  assert.equal(d1.thinkingLevelSent, 'low');

  const p36 = { ...mk(), model: 'gemini-3.6-flash' }; const b36 = JSON.stringify(p36);
  const d2 = createAdminDiag('gemini-3.6-flash');
  beginAdminDiagAttempt(d2, p36, 'gemini-3.6-flash', 'lowest', sys);
  assert.equal(JSON.stringify(p36), b36);
  assert.equal(d2.thinkingLevelSent, null);

  const ph = { ...mk(), model: 'gemini-4-hydrogen' }; const bh = JSON.stringify(ph);
  const d3 = createAdminDiag('gemini-4-hydrogen');
  beginAdminDiagAttempt(d3, ph, 'gemini-4-hydrogen', 'lowest', sys);
  assert.equal(JSON.stringify(ph), bh);
  assert.equal(d3.thinkingLevelSent, 'low');

  const ok = finalizeAdminDiag(d1, { response: { usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 6, thoughtsTokenCount: 1, totalTokenCount: 12 } } });
  assert.equal(ok.outcome, 'ok'); assert.equal(ok.httpStatus, 200); assert.ok(ok.totalMs >= 0);
  assert.deepEqual(ok.usage, { input: 5, output: 6, thought: 1, total: 12 });
  assert.equal(ok.events.total, -1); assert.equal(ok.firstTextDeltaMs, -1); assert.equal(ok.textDeltaCount, -1);
  const bad = finalizeAdminDiag(d0, { error: Object.assign(new Error('LYRIC-SECRET x'), { code: 'UNAVAILABLE' }), status: 503 });
  assert.equal(bad.outcome, 'error'); assert.equal(bad.httpStatus, 503); assert.equal(bad.code, 'UNAVAILABLE'); assert.equal(bad.usage, null);
  secretFree([d0, d1, d2, d3, ok, bad]);
  assert.deepEqual(Object.keys(ok).sort(), [
    'code', 'events', 'firstByteMs', 'firstTextDeltaMs', 'httpStatus', 'lastTextDeltaMs', 'model', 'outcome', 'path',
    'requestBytes', 'systemInstructionChars', 'terminalMs', 'textChars', 'textDeltaCount', 'thinkingLevelSent', 'totalMs', 'usage',
  ]);
});

test('정적 스코프 가드: adminDiag는 adminSongTrial에서만, 응답은 조건부 spread, 기존 호출·한도 불변', () => {
  const index = fs.readFileSync('functions/src/index.ts', 'utf8');
  assert.ok(index.includes('const adminDiag: AdminDiag | null = adminSongTrial ? createAdminDiag(model) : null;'));
  assert.ok(index.includes('adminSongTrial && req.body?.adminDiagThinking === "lowest" ? "lowest" : null'));
  assert.equal((index.match(/\.\.\.\(adminDiag \? \{ adminDiag: finalizeAdminDiag\(/g) || []).length, 3);
  assert.ok(index.includes('const GEMINI_ADMIN_TRIAL_ATTEMPT_MS = 150_000;'));
  assert.ok(index.includes('const GEMINI_FUNCTION_TIMEOUT_MS = 180_000;'));
  assert.equal((index.match(/timeoutSeconds/g) || []).length, 3);
  const apply = fs.readFileSync('functions/scripts/apply-gemini-latency.cjs', 'utf8');
  assert.match(apply, /\} else \{\n\s+response = await callGeminiGenerateContent\(apiKey, attemptPayload, attemptTimeoutMs\);\n\s+\}/);
  assert.equal((apply.match(/beginAdminDiagAttempt\(adminDiag,/g) || []).length, 1);
  assert.match(apply, /if \(adminDiag\) \{\n\s+beginAdminDiagAttempt/);
  const sse = fs.readFileSync('functions/src/geminiInteractionSse.ts', 'utf8');
  assert.doesNotMatch(sse, /console\./);
  if (fs.existsSync('functions/src/securedIndex.ts')) {
    const secured = fs.readFileSync('functions/src/securedIndex.ts', 'utf8');
    assert.equal((secured.match(/beginAdminDiagAttempt\(adminDiag,/g) || []).length, 1);
    assert.equal((secured.match(/callGeminiHydrogenAdminStream\(apiKey, attemptPayload, attemptTimeoutMs, clientAbort\.signal, adminDiag\)/g) || []).length, 1);
    assert.equal((secured.match(/await callGeminiGenerateContent\(apiKey, attemptPayload, attemptTimeoutMs\)/g) || []).length, 1);
  }
});
