import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const tr = f => ts.transpileModule(readFileSync(f,'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
// 상대 import(./geminiAdminTrial)를 data URL로 치환해 단독 로드한다.
const trialUrl = 'data:text/javascript;base64,' + Buffer.from(tr('src/services/geminiAdminTrial.ts')).toString('base64');
const diagJs = tr('src/services/geminiAdminDiagnostic.ts').replace("'./geminiAdminTrial'", `'${trialUrl}'`);
const D = await import('data:text/javascript;base64,' + Buffer.from(diagJs).toString('base64'));
const T = await import(trialUrl);
const off = D.DIAG_DEFAULT_OPTIONS;
const all = { thinkingLowest: true, promptMinimal: true, lyricRulesMinimal: true, schemaMinimal: true };
const M = 'gemini-4-hydrogen';
const build = o => D.buildDiagnosticRequest(M, 'neoclassical', 'short theme', o);

test('기본값은 모두 OFF이고 추론 옵션을 보내지 않는다', () => {
  assert.deepEqual({ ...off }, { thinkingLowest: false, promptMinimal: false, lyricRulesMinimal: false, schemaMinimal: false });
  assert.deepEqual(build(off).body, {});
  assert.equal(build(off).request.config.thinkingConfig, undefined);
});

test('요청 크기: 최소 조건이 기본보다 작다', () => {
  const a = build(off).sizes, b = build(all).sizes;
  console.log('default', a, 'minimal', b);
  assert.ok(b.requestBytes < a.requestBytes);
  assert.ok(b.systemInstructionChars < a.systemInstructionChars);
  assert.ok(b.schemaChars < a.schemaChars);
});

test('토글 독립성: 한 토글은 자기 부분만 바꾼다', () => {
  const base = build(off), si = r => r.request.config.systemInstruction, sc = r => JSON.stringify(r.request.config.responseSchema);
  const p = build({ ...off, promptMinimal: true });
  assert.notEqual(si(p), si(base)); assert.equal(sc(p), sc(base));
  assert.ok(si(p).includes('LYRIC RULES:'));
  const l = build({ ...off, lyricRulesMinimal: true });
  assert.ok(!si(l).includes('LYRIC RULES:')); assert.ok(si(l).includes('MUSIC CONDITIONS:')); assert.equal(sc(l), sc(base));
  const s = build({ ...off, schemaMinimal: true });
  assert.notEqual(sc(s), sc(base)); assert.equal(si(s), si(base));
  const t = build({ ...off, thinkingLowest: true });
  assert.deepEqual(t.body, { adminDiagThinking: 'lowest' }); assert.equal(si(t), si(base)); assert.equal(sc(t), sc(base));
});

test('1회 소비·자동 복원·후속 호출 없음', async () => {
  let calls = 0;
  const transport = async () => { calls++; return { httpStatus: 200, ok: true, code: null, adminDiag: null }; };
  const r = await D.runGeminiDiagnostic({ uid: 'u', model: M, genre: '', topic: '', options: all }, transport);
  assert.equal(r.state, 'done'); assert.equal(calls, 1);
  assert.equal(T.hasGeminiTrial('u'), false); // 토큰 소비·해제됨
  assert.equal(r.serverDiag, null); // adminDiag 없음 허용
  assert.equal(r.httpStatus, 200);
});

test('실패해도 재시도 없이 복원되고, 잘못된 모델·사용자는 호출하지 않는다', async () => {
  let calls = 0;
  const bad = async () => { calls++; throw Object.assign(new Error('secret body'), { code: 'X' }); };
  const r = await D.runGeminiDiagnostic({ uid: 'u', model: M, genre: 'g', topic: 't', options: off }, bad);
  assert.equal(calls, 1); assert.equal(r.ok, false); assert.equal(T.hasGeminiTrial('u'), false);
  assert.ok(!JSON.stringify(r).includes('secret body'));
  for (const input of [{ uid: '', model: M }, { uid: 'u', model: 'gemini-3.5-flash-lite' }]) {
    const x = await D.runGeminiDiagnostic({ ...input, genre: '', topic: '', options: off }, bad);
    assert.equal(x.state, 'blocked');
  }
  assert.equal(calls, 1);
});

test('동시 실행 차단(단일 호출)', async () => {
  let calls = 0, release;
  const slow = () => new Promise(res => { calls++; release = () => res({ httpStatus: 200, ok: true, code: null, adminDiag: null }); });
  const p1 = D.runGeminiDiagnostic({ uid: 'u', model: M, genre: '', topic: '', options: off }, slow);
  await new Promise(r => setTimeout(r, 5));
  const p2 = await D.runGeminiDiagnostic({ uid: 'u', model: M, genre: '', topic: '', options: off }, slow);
  assert.equal(p2.reason, 'already-running'); release(); await p1; assert.equal(calls, 1);
});

test('adminDiag 정규화: 본문성 필드 제외, 잘못된 값 null', () => {
  assert.equal(D.parseServerDiag(undefined), null);
  const d = D.parseServerDiag({ path: 'stream', model: M, requestBytes: 100, firstByteMs: 5, text: 'LYRICS BODY', lyrics: 'x',
    events: { total: 3, byType: { a: 1, b: 'x' } }, usage: { totalTokenCount: 9, junk: 'y' }, totalMs: -1, outcome: 'ok', httpStatus: 200, code: null });
  assert.equal(d.requestBytes, 100); assert.equal(d.totalMs, null); assert.deepEqual(d.events.byType, { a: 1 });
  assert.deepEqual(d.usage, { totalTokenCount: 9 });
  assert.ok(!JSON.stringify(d).includes('LYRICS BODY'));
});

test('저장 경로 미사용·로그 미출력(소스 점검)', () => {
  const src = readFileSync('src/services/geminiAdminDiagnostic.ts', 'utf8');
  assert.ok(!/firestore|localStorage|indexedDB|console\./i.test(src));
  assert.ok(!/from '\.\/geminiService'/.test(src));
});
