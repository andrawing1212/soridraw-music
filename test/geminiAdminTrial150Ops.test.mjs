import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// 정적·순수 함수 검사(운영 00030 기준선): 유료 Gemini 호출 없음.
const src = fs.readFileSync('functions/src/index.ts', 'utf8');
const latency = fs.readFileSync('functions/scripts/apply-gemini-latency.cjs', 'utf8');
const build = fs.readFileSync('functions/scripts/build-secured-index.cjs', 'utf8');

const block = src.slice(
  src.indexOf('const GEMINI_FUNCTION_TIMEOUT_MS'),
  src.indexOf('const acquireGeminiRequestGuard'),
);
const clamp = new Function(
  block.replace(/: number/g, '').replace(/\(requestStartedAt\)/, '(requestStartedAt)')
    + '\nreturn { getGeminiAdminTrialAttemptTimeoutMs, GEMINI_FUNCTION_TIMEOUT_MS };',
)();

test('함수 timeoutSeconds는 180초 그대로', () => {
  assert.match(src, /export const generateGeminiContent = onRequest\(\s*\{\s*region: "us-central1",\s*timeoutSeconds: 180,/);
  assert.equal(clamp.GEMINI_FUNCTION_TIMEOUT_MS, 180_000);
});

test('시험 시도 대기는 150초 상한, 앞단 시간을 빼고 20초 여유 보장', (t) => {
  const now = 1_000_000;
  t.mock.method(Date, 'now', () => now + 2_000);
  assert.equal(clamp.getGeminiAdminTrialAttemptTimeoutMs(now), 150_000);
  Date.now.mock.mockImplementation(() => now + 10_000);
  assert.equal(clamp.getGeminiAdminTrialAttemptTimeoutMs(now), 150_000);
  Date.now.mock.mockImplementation(() => now + 30_000);
  assert.equal(clamp.getGeminiAdminTrialAttemptTimeoutMs(now), 130_000);
  // 어떤 경우에도 시도 종료 시각 + 20초 <= 180초
  for (const elapsed of [0, 5_000, 12_000, 40_000, 100_000, 170_000, 400_000]) {
    Date.now.mock.mockImplementation(() => now + elapsed);
    const ms = clamp.getGeminiAdminTrialAttemptTimeoutMs(now);
    assert.ok(ms >= 1_000 && ms <= 150_000);
    if (elapsed <= 159_000) assert.ok(elapsed + ms + 20_000 <= 180_000, `elapsed ${elapsed}`);
  }
});

test('시험 분기: 플래그·정책·컨텍스트·모델 3종·단일 체인·관리자만 허용', () => {
  assert.match(src, /const adminSongTrial = req\.body\?\.adminSongTrial === true;/);
  assert.match(src, /req\.body\?\.latencyPolicy !== "bounded-v1"/);
  assert.match(src, /context === "generateSong" \|\| context\.startsWith\("generateSong v2"\)/);
  assert.match(src, /\["gemini-4-hydrogen", "gemini-3\.8-flash", "gemini-3\.6-flash"\]\.includes\(model\)/);
  assert.match(src, /modelChain\.length !== 1 \|\| modelChain\[0\] !== model/);
  assert.match(src, /code: "INVALID_GEMINI_TRIAL"/);
  assert.match(src, /requireAdminCaller\(\{ auth: \{ uid \}, data: \{\} \}, "appSettings"\)/);
  assert.match(src, /code: "GEMINI_TRIAL_ADMIN_ONLY"/);
  // 시험 분기는 가드(호출 상한·분당 한도) 획득 이전에 검증하고, 가드 로직 자체는 건드리지 않는다.
  assert.ok(src.indexOf('const adminSongTrial') < src.indexOf('apiKey = await acquireGeminiRequestGuard'));
  assert.match(src, /GEMINI_MAX_REQUESTS_PER_SESSION = 5;/);
});

test('시험 분기가 3.8 단독 120초 정책보다 우선하고 플래그 없으면 기존 호출 그대로', () => {
  const trialCall = 'adminSongTrial\n          ? getGeminiAdminTrialAttemptTimeoutMs(requestStartedAt)\n          : getGeminiAttemptTimeoutMs(latencyPolicy, context, attemptModel, runtimeServerModelChain.length === 1);';
  assert.equal(latency.split(trialCall).length - 1, 1);
  // 기존 정책 함수·값은 그대로(3.8 단독 120초, 3.7 체인 제외, 모델별 상한).
  assert.match(build, /"gemini-3\.8-flash": 120_000,/);
  assert.match(build, /"gemini-3\.8-flash": 55_000,/);
  assert.match(src, /GEMINI_EXCLUDED_CHAIN_MODELS = new Set\(\["gemini-3\.7-flash"\]\)/);
  assert.doesNotMatch(src, /adminSongTrial[^;\n]*gemini-3\.7/);
});

test('함수 timeout·재시도·쿨다운 상수는 변경하지 않음', () => {
  assert.match(src, /GEMINI_MAX_REQUESTS_PER_MINUTE = 12;/);
  assert.match(src, /GEMINI_MAX_ACTIVE_REQUESTS = 2;/);
  assert.match(src, /GEMINI_GUARD_STALE_MS = 3 \* 60 \* 1000;/);
  assert.match(latency, /GEMINI_37_BUSY_SKIP_MS = 45_000;/);
  assert.match(latency, /GEMINI_36_BUSY_SKIP_MS = 5 \* 60_000;/);
});
