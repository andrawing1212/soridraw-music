import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// 정적 검사: 운영 기준선에서 3.7 서버 체인 제외(main #2036과 동일 동작). 유료 호출 없음.
const src = fs.readFileSync('functions/src/index.ts', 'utf8');

test('3.7은 서버 폴백 체인에서 제외되고 단독 요청은 400 GEMINI_MODEL_EXCLUDED', () => {
  assert.match(src, /GEMINI_EXCLUDED_CHAIN_MODELS = new Set\(\["gemini-3\.7-flash"\]\)/);
  assert.match(src, /GEMINI_ALLOWED_MODELS\.has\(model\) && !GEMINI_EXCLUDED_CHAIN_MODELS\.has\(model\)/);
  assert.match(src, /GEMINI_EXCLUDED_CHAIN_MODELS\.has\(primaryModel\) \? \[\] : \[primaryModel\]/);
  assert.match(src, /code: "GEMINI_MODEL_EXCLUDED"/);
});

test('3.8·Hydrogen·3.6·Lite 허용 유지, 3.7도 허용 목록에는 남김(구버전 클라이언트 400 방지)', () => {
  const set = src.slice(src.indexOf('const GEMINI_ALLOWED_MODELS'), src.indexOf('const GEMINI_EXCLUDED_CHAIN_MODELS'));
  for (const m of ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']) {
    assert.ok(set.includes(`"${m}"`), m);
  }
});

test('체인 정규화 동작: 3.7 건너뛰기', () => {
  const start = src.indexOf('const normalizeGeminiServerModelChain');
  const body = src.slice(start, src.indexOf('\n};\n', start) + 3)
    .replace(/\(primaryModel: string, rawChain: any\): string\[\]/, '(primaryModel, rawChain)')
    .replace(/\(item: any\)/g, '(item)').replace(/\(model: string\)/g, '(model)');
  const fn = new Function('GEMINI_ALLOWED_MODELS', 'GEMINI_EXCLUDED_CHAIN_MODELS', 'GEMINI_MAX_REQUESTS_PER_SESSION',
    `${body}\nreturn normalizeGeminiServerModelChain;`)(
    new Set(['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']),
    new Set(['gemini-3.7-flash']), 5);
  assert.deepEqual(fn('gemini-3.7-flash', ['gemini-3.6-flash']), ['gemini-3.6-flash']);
  assert.deepEqual(fn('gemini-3.7-flash', []), []);
  assert.deepEqual(fn('gemini-3.8-flash', ['gemini-3.7-flash', 'gemini-3.6-flash']), ['gemini-3.8-flash', 'gemini-3.6-flash']);
  assert.deepEqual(fn('gemini-3.8-flash', []), ['gemini-3.8-flash']);
});
