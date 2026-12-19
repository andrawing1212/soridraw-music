import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const tr = f => ts.transpileModule(readFileSync(f,'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const trialUrl = 'data:text/javascript;base64,' + Buffer.from(tr('src/services/geminiAdminTrial.ts')).toString('base64');
const diagJs = tr('src/services/geminiAdminDiagnostic.ts').replace("'./geminiAdminTrial'", `'${trialUrl}'`);
const D = await import('data:text/javascript;base64,' + Buffer.from(diagJs).toString('base64'));
const T = await import(trialUrl);
const off = D.DIAG_DEFAULT_OPTIONS;
const M = 'gemini-4-hydrogen';

// 실제 곡 생성 요청과 같은 모양(대형 지시문·중첩 schema·thinkingConfig)의 합성 본문. 키 순서는 프록시 클라이언트와 동일.
const rules = 'LYRIC SOURCE PRIORITY (MANDATORY):\n- ' + 'lyric rule text. '.repeat(300);
const system = ['You are a professional music composer and lyricist.', 'TITLE RULES (CRITICAL):\n- ' + 'title rule. '.repeat(500), rules, 'REFERENCE PRINCIPLES:\n- ' + 'x'.repeat(2000)].join('\n\n');
const schema = { type: 'OBJECT', description: 'd', properties: {
  title: { type: 'STRING', description: 'x' }, extra: { type: 'STRING' },
  lyrics: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, optionalCue: { type: 'STRING' } }, required: ['name'] } } },
  required: ['title', 'lyrics'] };
const realBody = (trial) => ({
  request: { model: M, contents: 'u'.repeat(1200), config: { systemInstruction: system, responseMimeType: 'application/json', responseSchema: schema, thinkingConfig: { thinkingLevel: 'MEDIUM' } } },
  ...(trial ? { adminSongTrial: true } : {}),
  sessionId: 's1', context: 'generateSong', fallbackAttempt: 1, modelChain: [M],
  latencyPolicy: 'bounded-v1', thinkingPolicy: 'p',
});

test('모두 OFF면 실제 요청과 바이트 동일(시험 요청·일반 요청 모두)', () => {
  for (const trial of [true, false]) {
    const real = JSON.stringify(realBody(trial));
    const b = D.buildDiagnosticBody(real, M, off);
    assert.equal(b.json, JSON.stringify(realBody(true)));   // 진단은 항상 시험 토큰 요청 모양
    if (trial) assert.equal(b.json, real);
    assert.equal(b.sizes.requestBytes, new TextEncoder().encode(JSON.stringify(realBody(true).request)).length);
    assert.equal(b.sizes.systemInstructionChars, system.length);
  }
});

test('변형은 각각 독립적으로 자기 부분만 바꾼다', () => {
  const real = JSON.stringify(realBody(true));
  const base = JSON.parse(D.buildDiagnosticBody(real, M, off).json);
  const get = o => JSON.parse(D.buildDiagnosticBody(real, M, { ...off, ...o }).json);
  const p = get({ promptMinimal: true });
  assert.equal(p.request.contents.length, D.DIAG_CONTENTS_LIMIT);
  assert.deepEqual(p.request.config, base.request.config);
  const l = get({ lyricRulesMinimal: true });
  assert.ok(!l.request.config.systemInstruction.includes('LYRIC SOURCE PRIORITY'));
  assert.ok(l.request.config.systemInstruction.includes('TITLE RULES') && l.request.config.systemInstruction.includes('REFERENCE PRINCIPLES'));
  assert.equal(l.request.contents, base.request.contents);
  assert.ok(D.buildDiagnosticBody(real, M, { ...off, lyricRulesMinimal: true }).sizes.removedRuleChars > 4000);
  const s = get({ schemaMinimal: true });
  assert.deepEqual(s.request.config.responseSchema.required, ['title', 'lyrics']);
  assert.deepEqual(Object.keys(s.request.config.responseSchema.properties), ['title', 'lyrics']);
  assert.deepEqual(Object.keys(s.request.config.responseSchema.properties.lyrics.items.properties), ['name']);
  assert.equal(s.request.config.systemInstruction, base.request.config.systemInstruction);
  const t = get({ thinkingLowest: true });
  assert.equal(t.request.config.thinkingConfig.thinkingLevel, 'LOW'); assert.equal(t.adminDiagThinking, 'lowest');
  assert.equal(t.request.config.systemInstruction, base.request.config.systemInstruction);
  assert.equal(base.adminDiagThinking, undefined);
  const t2 = JSON.parse(D.buildDiagnosticBody(real, 'gemini-3.8-flash', { ...off, thinkingLowest: true }).json);
  assert.equal(t2.request.config.thinkingConfig, undefined);
});

test('캡처는 장전·적격(단일 수동 모델·곡 생성)일 때만, 1회, 메모리 한정', () => {
  T.armGeminiDiagCapture('u', false);
  T.captureGeminiDiagBody('u', 'generateSong', [M], realBody(false));
  assert.equal(T.readGeminiDiagCapture('u'), null);
  T.armGeminiDiagCapture('u', true);
  T.captureGeminiDiagBody('u', 'generateSongCompactFallback', [M], realBody(false));
  T.captureGeminiDiagBody('u', 'generateSong', [M, M], realBody(false));
  T.captureGeminiDiagBody('other', 'generateSong', [M], realBody(false));
  assert.equal(T.readGeminiDiagCapture('u'), null);
  T.captureGeminiDiagBody('u', 'generateSong', [M], realBody(false));
  assert.equal(T.readGeminiDiagCapture('u').model, M);
  assert.equal(T.readGeminiDiagCapture('other'), null);
  T.captureGeminiDiagBody('u', 'generateSong', [M], { ...realBody(false), sessionId: 'second' });
  assert.ok(!T.readGeminiDiagCapture('u').json.includes('second')); // 1회만
});

async function withCapture() { T.armGeminiDiagCapture('u', true); T.captureGeminiDiagBody('u', 'generateSong', [M], realBody(false)); }

test('캡처 없으면 호출하지 않는다', async () => {
  T.armGeminiDiagCapture('u', false);
  let calls = 0;
  const r = await D.runGeminiDiagnostic({ uid: 'u', options: off }, async () => { calls++; });
  assert.equal(r.reason, 'no-captured-request'); assert.equal(calls, 0);
});

test('1회 소비·재시도 없음·기존 150초 토큰 보존·응답 본문 미반환', async () => {
  await withCapture();
  T.setGeminiTrial('u', true);
  const before = T.snapshotGeminiTrial();
  let calls = 0, sent;
  const r = await D.runGeminiDiagnostic({ uid: 'u', options: { ...off, schemaMinimal: true } }, async body => {
    calls++; sent = body;
    return { httpStatus: 200, ok: true, code: null, adminDiag: null, text: 'SECRET LYRICS' };
  });
  assert.equal(calls, 1); assert.equal(r.state, 'done'); assert.equal(r.serverDiag, null);
  assert.equal(sent.adminSongTrial, true);
  assert.deepEqual(T.snapshotGeminiTrial(), before);           // 기존 토큰 만료시각까지 보존
  assert.ok(!JSON.stringify(r).includes('SECRET'));
  T.setGeminiTrial('u', false);
  await D.runGeminiDiagnostic({ uid: 'u', options: off }, async () => ({ httpStatus: 200, ok: true, code: null, adminDiag: null }));
  assert.equal(T.hasGeminiTrial('u'), false);                  // 없었다면 남기지 않음
});

test('실패해도 재시도하지 않고 오류 본문을 노출하지 않는다', async () => {
  await withCapture();
  let calls = 0;
  const r = await D.runGeminiDiagnostic({ uid: 'u', options: off }, async () => { calls++; throw Object.assign(new Error('secret body'), { code: 'X' }); });
  assert.equal(calls, 1); assert.equal(r.ok, false); assert.equal(r.code, 'X');
  assert.ok(!JSON.stringify(r).includes('secret body'));
});

test('동시 실행 차단', async () => {
  await withCapture();
  let calls = 0, release;
  const slow = () => new Promise(res => { calls++; release = () => res({ httpStatus: 200, ok: true, code: null, adminDiag: null }); });
  const p1 = D.runGeminiDiagnostic({ uid: 'u', options: off }, slow);
  await new Promise(r => setTimeout(r, 5));
  const p2 = await D.runGeminiDiagnostic({ uid: 'u', options: off }, slow);
  assert.equal(p2.reason, 'already-running'); release(); await p1; assert.equal(calls, 1);
});

test('adminDiag 정규화: 본문성 필드 제외, 잘못된 값 null', () => {
  assert.equal(D.parseServerDiag(undefined), null);
  const d = D.parseServerDiag({ path: 'stream', requestBytes: 100, text: 'LYRICS BODY', events: { total: 3, byType: { a: 1, b: 'x' } }, usage: { totalTokenCount: 9, junk: 'y' }, totalMs: -1 });
  assert.equal(d.requestBytes, 100); assert.equal(d.totalMs, null); assert.deepEqual(d.events.byType, { a: 1 });
  assert.ok(!JSON.stringify(d).includes('LYRICS BODY'));
});

test('소스 점검: 저장 경로·로그 없음, 기존 요청은 동일 객체를 직렬화·캡처', () => {
  const src = readFileSync('src/services/geminiAdminDiagnostic.ts', 'utf8') + readFileSync('src/services/geminiAdminTrial.ts', 'utf8');
  assert.ok(!/firestore|localStorage|sessionStorage|indexedDB|console\./i.test(src));
  const px = readFileSync('src/services/geminiProxyClient.ts', 'utf8');
  assert.ok(px.includes('captureGeminiDiagBody(user.uid, context, manualModels, requestBody);'));
  assert.ok(px.includes('body: JSON.stringify(requestBody),'));
});
