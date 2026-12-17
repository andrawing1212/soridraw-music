import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// 정적 검사: 유료 Gemini 호출 없이 서버 소스의 Hydrogen 정책만 확인한다.
const index = fs.readFileSync('functions/src/index.ts', 'utf8');
const build = fs.readFileSync('functions/scripts/build-secured-index.cjs', 'utf8');
const start = index.indexOf('const callGeminiInteraction = async');
const body = index.slice(start, index.indexOf('\n};\n', start));
const map = build.match(/const GEMINI_BOUNDED_ATTEMPT_TIMEOUT_MS: Record<string, number> = \{([\s\S]*?)\n\};/);

test('Hydrogen 시도 제한 120초, 다른 모델 제한 유지', () => {
  assert.ok(map);
  assert.match(map[1], /"gemini-4-hydrogen": 120_000,/);
  assert.match(map[1], /"gemini-3\.8-flash": 35_000,/);
  assert.match(map[1], /"gemini-3\.7-flash": 55_000,/);
});

test('Hydrogen thinking_level은 low 고정, 다른 모델은 요청값/medium', () => {
  assert.ok(start >= 0);
  assert.match(body, /model === "gemini-4-hydrogen"\s*\? "low"/);
  assert.match(body, /\["low", "medium", "high"\]\.includes\(requestedThinkingLevel\)/);
  assert.doesNotMatch(body, /thinking_budget\s*[:=]|\.thinking_budget|"minimal"/);
});
