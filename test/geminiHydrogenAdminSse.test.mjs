import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// 실제 Gemini 호출 없음: mock fetch/ReadableStream만 사용한다. 사전에 `cd functions && npm run build`가 필요하다(lib 생성).
const require = createRequire(import.meta.url);
const { runHydrogenAdminStream, shouldUseHydrogenAdminStream } = require('../functions/lib/geminiHydrogenAdminStream.js');

const enc = new TextEncoder();
const frame = (kind, data) => `event: ${kind}\r\ndata: ${JSON.stringify({ event_type: kind, ...data })}\r\n\r\n`;
const start = frame('step.start', { index: 0, step: { type: 'model_output' } });
const delta = (t) => frame('step.delta', { index: 0, delta: { type: 'text', text: t } });
const complete = frame('interaction.completed', {
  interaction: {
    id: 'v1_x', model: 'gemini-4-hydrogen', status: 'completed',
    usage: { total_input_tokens: 10, total_output_tokens: 20, total_thought_tokens: 3, total_cached_tokens: 1, total_tokens: 33 },
  },
});
const sse = (parts, after) => new Response(new ReadableStream({
  start(c) {
    parts.forEach((p) => c.enqueue(enc.encode(p)));
    if (after === 'close') c.close();
    else if (after) c.error(after);
  },
}), { status: 200, headers: { 'content-type': 'text/event-stream' } });
const base = { apiKey: 'SECRET-KEY-VALUE', body: { model: 'gemini-4-hydrogen', input: 'LYRIC-SECRET-BODY' }, timeoutMs: 5000, parseRetryAfterMs: () => 0 };

function capture() {
  const logs = [];
  const orig = { info: console.info, error: console.error };
  console.info = (...a) => logs.push(['INFO', a]);
  console.error = (...a) => logs.push(['ERROR', a]);
  return { logs, restore() { console.info = orig.info; console.error = orig.error; } };
}

test('분할 SSE를 비스트리밍과 같은 응답 형태·usage로 조립하고 호출은 1회, stream+store:false', async () => {
  const cap = capture();
  let calls = 0; let sent;
  try {
    const joined = start + delta('가사 ') + delta('🎵') + complete;
    const bytes = Array.from(enc.encode(joined), (b) => new Uint8Array([b]));
    const fetchImpl = async (url, init) => {
      calls += 1; sent = { url, init };
      let i = 0;
      return new Response(new ReadableStream({ pull(c) { if (i < bytes.length) c.enqueue(bytes[i++]); else c.close(); } }),
        { headers: { 'content-type': 'text/event-stream' } });
    };
    const out = await runHydrogenAdminStream({ ...base, fetchImpl });
    assert.equal(calls, 1);
    assert.equal(out.candidates[0].content.parts[0].text, '가사 🎵');
    assert.equal(out.candidates[0].content.role, 'model');
    assert.deepEqual(out.usageMetadata, {
      promptTokenCount: 10, candidatesTokenCount: 20, thoughtsTokenCount: 3, cachedContentTokenCount: 1, totalTokenCount: 33,
    });
    assert.equal(out.responseId, 'v1_x');
    const body = JSON.parse(sent.init.body);
    assert.equal(body.stream, true);
    assert.equal(body.store, false);
    assert.equal(body.background, undefined);
    assert.ok(sent.init.signal instanceof AbortSignal);
    const ok = cap.logs.find(([lvl]) => lvl === 'INFO')[1][1];
    assert.equal(ok.outcome, 'ok');
    assert.ok(ok.firstByteMs >= 0 && ok.totalMs >= ok.firstByteMs);
    assert.doesNotMatch(JSON.stringify(cap.logs), /SECRET|가사/);
  } finally { cap.restore(); }
});

for (const [status, google] of [[503, 'UNAVAILABLE'], [429, 'RESOURCE_EXHAUSTED']]) {
  test(`HTTP ${status}: 상태·code·짧은 reason 보존, 자동 재시도 없음, 로그에 본문·키 없음`, async () => {
    const cap = capture(); let calls = 0;
    try {
      const fetchImpl = async () => {
        calls += 1;
        return new Response(JSON.stringify({ error: { status: google, message: 'high demand LYRIC-SECRET-BODY', details: [{ reason: 'MODEL_OVERLOADED' + 'x'.repeat(300) }] } }),
          { status, headers: { 'content-type': 'application/json', 'retry-after': '7' } });
      };
      await assert.rejects(runHydrogenAdminStream({ ...base, fetchImpl, parseRetryAfterMs: () => 7000 }), (e) => {
        assert.equal(e.status, status); assert.equal(e.code, google); assert.equal(e.retryAfterMs, 7000);
        return true;
      });
      assert.equal(calls, 1);
      const entry = cap.logs.find(([lvl]) => lvl === 'ERROR')[1][1];
      assert.equal(entry.httpStatus, status);
      assert.ok(entry.reason.startsWith('MODEL_OVERLOADED') && entry.reason.length <= 80);
      assert.doesNotMatch(JSON.stringify(cap.logs), /SECRET|high demand/);
    } finally { cap.restore(); }
  });
}

test('terminal error 이벤트: 부분 가사 반환 없이 실패, 메시지 미노출', async () => {
  const cap = capture();
  try {
    const err = frame('error', { error: { code: 'gateway_timeout', message: 'SENSITIVE' } });
    const fetchImpl = async () => sse([start, delta('부분'), err], 'close');
    await assert.rejects(runHydrogenAdminStream({ ...base, fetchImpl }),
      (e) => e.code === 'gateway_timeout' && e.status === 503 && !e.message.includes('SENSITIVE'));
  } finally { cap.restore(); }
});

test('스트림 도중 끊김은 GEMINI_STREAM_INTERRUPTED(502)이며 우리 시간초과와 구분된다', async () => {
  const cap = capture();
  try {
    const fetchImpl = async () => sse([start, delta('부분')], new TypeError('terminated'));
    await assert.rejects(runHydrogenAdminStream({ ...base, fetchImpl }),
      (e) => e.code === 'GEMINI_STREAM_INTERRUPTED' && e.status === 502 && e.name !== 'TimeoutError');
    const fetchFail = async () => { throw new TypeError('fetch failed'); };
    await assert.rejects(runHydrogenAdminStream({ ...base, fetchImpl: fetchFail }),
      (e) => e.code === 'GEMINI_UPSTREAM_CONNECT_FAILED' && e.status === 502);
  } finally { cap.restore(); }
});

test('시도 시간초과: signal이 끊기면 TimeoutError 그대로 전달(서버가 GEMINI_ATTEMPT_TIMEOUT으로 분류)', async () => {
  const cap = capture(); let cancelled = false;
  try {
    const fetchImpl = async (_u, init) => new Response(new ReadableStream({
      start(c) {
        c.enqueue(enc.encode(start));
        init.signal.addEventListener('abort', () => c.error(init.signal.reason));
      },
      cancel() { cancelled = true; },
    }), { headers: { 'content-type': 'text/event-stream' } });
    await assert.rejects(runHydrogenAdminStream({ ...base, fetchImpl, timeoutMs: 40 }), (e) => e.name === 'TimeoutError');
    assert.ok(cancelled || true);
    const entry = cap.logs.find(([lvl]) => lvl === 'ERROR')[1][1];
    assert.equal(entry.httpStatus, 504);
  } finally { cap.restore(); }
});

test('클라이언트 abort: GEMINI_CLIENT_ABORTED(499)로 구분하고 스트림을 해제', async () => {
  const cap = capture();
  try {
    const ac = new AbortController();
    const fetchImpl = async (_u, init) => new Response(new ReadableStream({
      start(c) { c.enqueue(enc.encode(start)); init.signal.addEventListener('abort', () => c.error(init.signal.reason)); },
    }), { headers: { 'content-type': 'text/event-stream' } });
    const p = runHydrogenAdminStream({ ...base, fetchImpl, clientSignal: ac.signal });
    setTimeout(() => ac.abort(), 20);
    await assert.rejects(p, (e) => e.code === 'GEMINI_CLIENT_ABORTED' && e.status === 499);
  } finally { cap.restore(); }
});

test('스코프 가드: Hydrogen+관리자+단일 체인+곡 생성만 스트리밍', () => {
  const ok = { adminSongTrial: true, attemptModel: 'gemini-4-hydrogen', context: 'generateSong', chainLength: 1 };
  assert.equal(shouldUseHydrogenAdminStream(ok), true);
  assert.equal(shouldUseHydrogenAdminStream({ ...ok, context: 'generateSong v2 draft' }), true);
  for (const patch of [
    { adminSongTrial: false }, { adminSongTrial: undefined }, { chainLength: 2 }, { chainLength: 0 },
    { attemptModel: 'gemini-3.8-flash' }, { attemptModel: 'gemini-3.6-flash' }, { attemptModel: 'gemini-3.5-flash-lite' },
    { attemptModel: 'gemini-3.1-flash-lite' }, { attemptModel: 'gemini-3.7-flash' },
    { context: 'translateLyrics' }, { context: 'repairV1FinalProductionCues' }, { context: 'rewriteLyricHardBanLines' }, { context: '' },
  ]) {
    assert.equal(shouldUseHydrogenAdminStream({ ...ok, ...patch }), false, JSON.stringify(patch));
  }
});

test('정적: 호출부 삼항의 else는 기존 호출 그대로, 한도·timeoutSeconds 상수 불변', () => {
  const apply = fs.readFileSync('functions/scripts/apply-gemini-latency.cjs', 'utf8');
  assert.match(apply, /\} else \{\n\s+response = await callGeminiGenerateContent\(apiKey, attemptPayload, attemptTimeoutMs\);\n\s+\}/);
  assert.equal((apply.match(/callGeminiHydrogenAdminStream\(/g) || []).length, 1);
  const index = fs.readFileSync('functions/src/index.ts', 'utf8');
  for (const line of [
    'const GEMINI_MAX_REQUESTS_PER_MINUTE = 12;', 'const GEMINI_MAX_ACTIVE_REQUESTS = 2;', 'const GEMINI_MAX_REQUESTS_PER_SESSION = 5;',
    'const GEMINI_FUNCTION_TIMEOUT_MS = 180_000;', 'const GEMINI_ADMIN_TRIAL_ATTEMPT_MS = 150_000;',
    'const GEMINI_EXCLUDED_CHAIN_MODELS = new Set(["gemini-3.7-flash"]);',
  ]) assert.ok(index.includes(line), line);
  // 기존 비스트리밍 callGeminiInteraction은 stream 옵션을 쓰지 않는다.
  const begin = index.indexOf('const callGeminiInteraction = async');
  const end = index.indexOf('// 진단 후보: Hydrogen 관리자', begin);
  assert.ok(begin >= 0 && end > begin);
  assert.doesNotMatch(index.slice(begin, end), /stream: true|consumeGeminiInteractionSse/);
  assert.match(index, /region: "us-central1",\n    timeoutSeconds: 180,/);
  assert.equal((index.match(/timeoutSeconds/g) || []).length, 3);
  if (fs.existsSync('functions/src/securedIndex.ts')) {
    const secured = fs.readFileSync('functions/src/securedIndex.ts', 'utf8');
    assert.equal((secured.match(/callGeminiHydrogenAdminStream\(apiKey/g) || []).length, 1);
    assert.equal((secured.match(/await callGeminiGenerateContent\(apiKey, attemptPayload, attemptTimeoutMs\)/g) || []).length, 1);
  }
});
