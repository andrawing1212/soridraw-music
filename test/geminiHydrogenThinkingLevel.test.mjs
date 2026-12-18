import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// 정적 검사: 유료 Gemini 호출 없이 소스의 thinking_level 정책만 확인한다.
const source = fs.readFileSync('functions/src/index.ts', 'utf8');
const start = source.indexOf('const callGeminiInteraction = async');
const end = source.indexOf('\n};\n', start);
const body = source.slice(start, end);

test('Hydrogen은 low, 3.8은 서버 정책 low일 때만 low, 그 외 모델은 medium', () => {
  assert.ok(start >= 0 && end > start, 'callGeminiInteraction must be located');
  assert.match(body, /thinking_level: model === "gemini-4-hydrogen"\s*\? "low"\s*: model === "gemini-3\.8-flash" && String\(config\?\.thinkingConfig\?\.thinkingLevel \|\| ""\)\.trim\(\)\.toLowerCase\(\) === "low"\s*\? "low"\s*: "medium",/);
  assert.equal((body.match(/thinking_level/g) || []).length, 1);
});

test('Hydrogen 120초 시도 제한은 유지된다', () => {
  const build = fs.readFileSync('functions/scripts/build-secured-index.cjs', 'utf8');
  assert.match(build, /"gemini-4-hydrogen": 120_000,/);
});
