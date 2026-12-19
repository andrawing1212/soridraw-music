import fs from 'node:fs';
import { buildSync } from 'esbuild';

function assert(c, m) { if (!c) throw new Error(m); }
const out = buildSync({ entryPoints: ['src/services/gemini35LiteThinking.ts'], bundle: true, format: 'esm', write: false });
const mod = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const { applyLite35ThinkingLow } = mod;

const mk = (model) => ({ model, contents: 'x', config: { temperature: 1, responseMimeType: 'application/json', systemInstruction: 's' } });

// 3.5 Lite + 대상 context → LOW
const lite = mk('gemini-3.5-flash-lite');
const r = applyLite35ThinkingLow(lite, 'gemini-3.5-flash-lite', true);
assert(r.config.thinkingConfig.thinkingLevel === 'LOW', '3.5 Lite LOW 미지정');
assert(r.config.temperature === 1 && r.config.responseMimeType === 'application/json', '기존 config 필드 보존 실패');
assert(!('thinkingConfig' in lite.config), '입력 객체가 변경됨');
// 기존 thinkingConfig 필드 보존
const withBudget = { model: 'gemini-3.5-flash-lite', config: { thinkingConfig: { includeThoughts: false } } };
const r2 = applyLite35ThinkingLow(withBudget, 'gemini-3.5-flash-lite', true);
assert(r2.config.thinkingConfig.includeThoughts === false && r2.config.thinkingConfig.thinkingLevel === 'LOW', 'thinkingConfig 병합 실패');
// 다른 모델·비대상 context → 동일 객체(바이트 불변)
for (const model of ['gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3.7-flash', 'gemini-3.8-flash', 'gemini-4-hydrogen']) {
  const p = mk(model);
  const before = JSON.stringify(p);
  const o = applyLite35ThinkingLow(p, model, true);
  assert(o === p && JSON.stringify(o) === before, `${model} config 변경됨`);
}
// 3.6 Flash(Interactions 경로) + 대상 context → LOW, 비대상 context → 불변
const f36 = mk('gemini-3.6-flash');
const r36 = applyLite35ThinkingLow(f36, 'gemini-3.6-flash', true);
assert(r36.config.thinkingConfig.thinkingLevel === 'LOW' && r36.config.temperature === 1, '3.6 LOW 미지정');
assert(!('thinkingConfig' in f36.config), '3.6 입력 객체가 변경됨');
assert(applyLite35ThinkingLow(f36, 'gemini-3.6-flash', false) === f36, '3.6 비대상 context에서 변경됨');
const p3 = mk('gemini-3.5-flash-lite');
assert(applyLite35ThinkingLow(p3, 'gemini-3.5-flash-lite', false) === p3, '비대상 context에서 변경됨');
assert(applyLite35ThinkingLow(p3, 'gemini-3.1-flash-lite', true) === p3, '첫 모델이 3.1 Lite일 때 변경됨');

// 소스 연결 검사
const src = fs.readFileSync('src/services/geminiProxyClient.ts', 'utf8');
for (const t of [
  "from './gemini35LiteThinking'",
  '!adminTrialModels && (isInitialSongGenerationContext(context) || isSmallRepairContext(context))',
  'modelChain[0] || String(requestParams?.model',
]) assert(src.includes(t), `연결 토큰 누락: ${t}`);
const callIdx = src.indexOf('applyLite35ThinkingLow(\n');
assert(callIdx > src.indexOf('requestParams.model = modelChain[0];'), 'LOW 지정은 최종 첫 모델 확정 이후여야 함');
assert(callIdx < src.indexOf('const requestBody = {'), 'LOW 지정은 요청 본문 생성 이전이어야 함');
// 체인·제외 정책 회귀
const initial = src.match(/const INITIAL_SONG_MODEL_CHAIN = \[([\s\S]*?)\] as const;/);
assert([...initial[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).join() === 'gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.6-flash', '초기 체인 변경');
assert(src.includes('takeGeminiTrial(user.uid, context, manualModels)') && src.includes('adminSongTrial: true'), '관리자 시험 경로 변경');
assert(!/functions\//.test(fs.readFileSync('src/services/gemini35LiteThinking.ts', 'utf8')), 'functions 참조');
console.log('verify-221 PASS');
