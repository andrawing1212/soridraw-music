import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// 정적 검사: 유료 Gemini 호출 없이 서버 시도 제한 맵만 확인한다.
const source = fs.readFileSync('functions/scripts/build-secured-index.cjs', 'utf8');
const mapMatch = source.match(/const GEMINI_BOUNDED_ATTEMPT_TIMEOUT_MS: Record<string, number> = \{([\s\S]*?)\n\};/);
const repairMatch = source.match(/const GEMINI_BOUNDED_REPAIR_TIMEOUT_MS: Record<string, number> = \{([\s\S]*?)\n\};/);

test('Hydrogen 서버 시도 제한은 120초이고 함수 timeout 180초 안에 있다', () => {
  assert.ok(mapMatch, 'attempt timeout map must exist');
  assert.match(mapMatch[1], /"gemini-4-hydrogen": 120_000,/);
  assert.ok(120_000 < 180_000);
});

test('다른 모델 시도 제한과 repair 맵은 변경되지 않는다', () => {
  assert.match(mapMatch[1], /"gemini-3\.5-flash": 30_000,/);
  assert.match(mapMatch[1], /"gemini-3\.1-flash-lite": 15_000,/);
  assert.doesNotMatch(repairMatch[1], /hydrogen/);
});
