import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// 정적·순수 함수 검사: 유료 Gemini 호출 없이 3.8 단독 곡 생성 정책만 확인한다.
const build = fs.readFileSync('functions/scripts/build-secured-index.cjs', 'utf8');
const latency = fs.readFileSync('functions/scripts/apply-gemini-latency.cjs', 'utf8');

const start = build.indexOf('const GEMINI_BOUNDED_ATTEMPT_TIMEOUT_MS');
const end = build.indexOf('\nconst callGeminiInteraction = async', start);
assert.ok(start >= 0 && end > start, 'timeout helper block not found');
// 운영 패치(apply-gemini-latency 3.7 wait ceiling)와 같은 값 치환을 먼저 반영한다.
const js = build.slice(start, end)
  .replace('"gemini-3.8-flash": 55_000,\n  "gemini-3.7-flash": 55_000,', '"gemini-3.8-flash": 35_000,\n  "gemini-3.7-flash": 35_000,')
  .replace(/: Record<string, number>/g, '')
  .replace(/\(context: string\): boolean =>/g, '(context) =>')
  .replace(/latencyPolicy: GeminiLatencyPolicy,/g, 'latencyPolicy,')
  .replace(/context: string,\n/g, 'context,\n')
  .replace(/model: string,\n/g, 'model,\n')
  .replace(/\): number =>/g, ') =>');
const timeout = new Function(`${js}\nreturn getGeminiAttemptTimeoutMs;`)();

test('3.8 단독 선택 곡 생성 본 요청은 120초', () => {
  assert.equal(timeout('bounded-v1', 'generateSong', 'gemini-3.8-flash', true), 120_000);
  assert.equal(timeout('bounded-v1', 'generateSong v2 clean-room', 'gemini-3.8-flash', true), 120_000);
  assert.equal(timeout('bounded-v1', 'generateSongCompactFallback', 'gemini-3.8-flash', true), 120_000);
});

test('모델이 2개 이상인 체인(자동 순서 포함)에서 3.8은 기존 35초', () => {
  assert.equal(timeout('bounded-v1', 'generateSong', 'gemini-3.8-flash', false), 35_000);
  assert.equal(timeout('bounded-v1', 'generateSong', 'gemini-3.8-flash'), 35_000);
});

test('번역·보정은 단독이어도 기존 값, 다른 모델·정책 미사용도 불변', () => {
  assert.equal(timeout('bounded-v1', 'translateTitleAndLyrics', 'gemini-3.8-flash', true), 35_000);
  assert.equal(timeout('bounded-v1', 'repairV1FinalProductionCues', 'gemini-3.8-flash', true), 0);
  assert.equal(timeout('bounded-v1', 'generateSong', 'gemini-3.6-flash', true), 45_000);
  assert.equal(timeout('bounded-v1', 'generateSong', 'gemini-3.7-flash', true), 35_000);
  assert.equal(timeout('bounded-v1', 'generateSong', 'gemini-4-hydrogen', true), 120_000);
  assert.equal(timeout(null, 'generateSong', 'gemini-3.8-flash', true), 0);
});

test('세 호출 지점 모두 단독 체인 여부를 전달', () => {
  const flag = 'getGeminiAttemptTimeoutMs(latencyPolicy, context, attemptModel, runtimeServerModelChain.length === 1)';
  assert.equal(build.split(flag).length - 1, 1);
  assert.equal(latency.split(flag).length - 1, 2);
  assert.doesNotMatch(latency, /getGeminiAttemptTimeoutMs\(latencyPolicy, context, attemptModel\);/);
});

test('곡 생성 본 요청 low 추론이 3.6과 3.8에 적용', () => {
  assert.match(latency, /\(attemptModel === "gemini-3\.6-flash" \|\| attemptModel === "gemini-3\.8-flash"\)\n\s*&& isInitialSongContext;/);
});
