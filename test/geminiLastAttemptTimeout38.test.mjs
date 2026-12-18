import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// 정적·순수 함수 검사: Gemini 호출 없이 빌드 스크립트의 시도 제한 정책만 확인한다.
const build = fs.readFileSync('functions/scripts/build-secured-index.cjs', 'utf8');
const latency = fs.readFileSync('functions/scripts/apply-gemini-latency.cjs', 'utf8');

const start = build.indexOf('const GEMINI_BOUNDED_ATTEMPT_TIMEOUT_MS');
const end = build.indexOf('\nconst callGeminiInteraction = async', start);
assert.ok(start >= 0 && end > start, 'timeout helper block not found');
const js = build.slice(start, end)
  .replace(/: Record<string, number>/g, '')
  .replace(/\(context: string\): boolean =>/g, '(context) =>')
  .replace(/latencyPolicy: GeminiLatencyPolicy,/g, 'latencyPolicy,')
  .replace(/context: string,\n/g, 'context,\n')
  .replace(/model: string,\n/g, 'model,\n')
  .replace(/\): number =>/g, ') =>');
const { getGeminiAttemptTimeoutMs: timeout, GEMINI_BOUNDED_ATTEMPT_TIMEOUT_MS: attemptMap } =
  new Function(`${js}\nreturn { getGeminiAttemptTimeoutMs, GEMINI_BOUNDED_ATTEMPT_TIMEOUT_MS };`)();

test('3.8 단독(마지막 시도) 곡 생성 본 요청은 120초', () => {
  assert.equal(timeout('bounded-v1', 'generateSong', 'gemini-3.8-flash', true), 120_000);
  assert.equal(timeout('bounded-v1', 'generateSongCompactFallback', 'gemini-3.8-flash', true), 120_000);
  assert.equal(timeout('bounded-v1', 'generateSong v2 initial', 'gemini-3.8-flash', true), 120_000);
});

test('뒤에 넘어갈 모델이 있으면 3.8은 기존 35초 유지(자동 순서 불변)', () => {
  assert.equal(timeout('bounded-v1', 'generateSong', 'gemini-3.8-flash', false), 35_000);
  assert.equal(timeout('bounded-v1', 'generateSong', 'gemini-3.8-flash'), 35_000);
});

test('번역·교정 등 본 요청이 아니면 마지막 시도여도 기존 값 유지', () => {
  assert.equal(timeout('bounded-v1', 'translateTitleAndLyrics', 'gemini-3.8-flash', true), 35_000);
  assert.equal(timeout('bounded-v1', 'repairV1FinalProductionCues', 'gemini-3.8-flash', true), 0);
  assert.equal(timeout('bounded-v1', 'repairV1FinalProductionCues', 'gemini-3.5-flash', true), 15_000);
});

test('다른 모델과 정책 미사용 요청은 변경 없음', () => {
  assert.equal(timeout('bounded-v1', 'generateSong', 'gemini-3.6-flash', true), 120_000);
  assert.equal(timeout('bounded-v1', 'generateSong', 'gemini-4-hydrogen', true), 120_000);
  assert.equal(timeout('bounded-v1', 'generateSong', 'gemini-3.1-flash-lite', true), 15_000);
  assert.equal(timeout('bounded-v1', 'generateSong', 'gemini-3.7-flash', true), 55_000);
  assert.equal(timeout(null, 'generateSong', 'gemini-3.8-flash', true), 0);
});

test('두 호출 지점 모두 마지막 시도 여부를 전달', () => {
  const flag = 'getGeminiAttemptTimeoutMs(latencyPolicy, context, attemptModel, index === runtimeServerModelChain.length - 1)';
  assert.equal(build.split(flag).length - 1, 1);
  assert.equal(latency.split(flag).length - 1, 2);
  assert.doesNotMatch(latency, /getGeminiAttemptTimeoutMs\(latencyPolicy, context, attemptModel\);/);
});

test('중복 호출 방지 잠금이 가장 긴 시도 제한보다 김', () => {
  const lease = Number((latency.match(/GEMINI_SERVER_INFLIGHT_LEASE_MS = ([0-9_]+);/) || [])[1]?.replace(/_/g, ''));
  const maxAttempt = Math.max(...Object.values(attemptMap), 120_000);
  assert.ok(lease > maxAttempt, `lease ${lease} <= ${maxAttempt}`);
});
