import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Transpile only this pure presentation helper; no app modules, auth, network or data.
const source = readFileSync(new URL('../src/services/geminiUserErrorText.ts', import.meta.url), 'utf8');
const emitted = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const { geminiUserErrorText } = await import('data:text/javascript;base64,' + Buffer.from(emitted).toString('base64'));

test('known proxy failures are explained in Korean without assuming unsupported model', () => {
  const invalid = geminiUserErrorText({ status: 400, code: 'INVALID_GEMINI_REQUEST', message: 'HTTP 400 INVALID_GEMINI_REQUEST Unsupported Gemini request' });
  assert.match(invalid, /모델 또는 곡 생성 요청 형식/);
  assert.match(invalid, /다른 모델/);
  assert.doesNotMatch(invalid, /HTTP 400|Unsupported Gemini/);
  assert.match(geminiUserErrorText('HTTP 503 GEMINI_UPSTREAM_UNAVAILABLE') || '', /일시적으로/);
  assert.match(geminiUserErrorText({ status: 503, code: 'GEMINI_UPSTREAM_UNAVAILABLE' }) || '', /다른 모델/);
  assert.match(geminiUserErrorText({ status: 429, code: 'GEMINI_RATE_LIMITED' }) || '', /요청 한도/);
  assert.match(geminiUserErrorText('HTTP 404 GEMINI_MODEL_NOT_FOUND') || '', /모델을.*찾을 수 없습니다/);
});

test('unrelated errors stay untouched for existing failure and auth guards', () => {
  assert.equal(geminiUserErrorText({ message: 'GEMINI_KEY_NOT_FOUND' }), null);
  assert.equal(geminiUserErrorText('HTTP 400 random error'), null);
  assert.equal(geminiUserErrorText({ status: 503, code: 'other' }), null);
  assert.equal(geminiUserErrorText(new Error('unknown runtime failure')), null);
});

test('Studio and audit screens use shared explanation and never treat successful missing audit as free calls', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const audit = readFileSync(new URL('../src/pages/AdminGeminiAuditPage.tsx', import.meta.url), 'utf8');
  assert.match(app, /const readableGeminiError = geminiUserErrorText\(error\)/);
  assert.match(app, /errorMessage = readableGeminiError/);
  assert.match(app, /errorMessage: \(geminiUserErrorText\(error\)/);
  assert.match(audit, /const readableProxyError = geminiUserErrorText\(clean\)/);
  assert.match(audit, /unreportedSuccess = session\.status === 'success' && summary\.callCount === 0/);
  assert.match(audit, /실제 호출 횟수나 비용이 0이라는 의미는 아닙니다/);
  assert.match(audit, /기록된 호출/);
});
