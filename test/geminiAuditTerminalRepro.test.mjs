import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

// 재현 전용(제품 파일 수정 없음). 실제 geminiAuditLog.ts / geminiAuditSessionDisplayState.ts 모듈과,
// App.tsx·geminiService.ts에서 소스 텍스트 그대로 잘라낸 실제 함수 본문을 모의 브라우저/모의 fetch 위에서 평가한다.
// 실제 Gemini·Firebase·네트워크 호출 없음.
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const js = (src) => ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function sliceFunction(source, startMarker) {
  const start = source.indexOf(startMarker);
  assert.ok(start >= 0, `source marker not found: ${startMarker}`);
  // 파라미터 목록의 '{'(타입)를 피하려고 본문 시작 '{\n'을 찾는다.
  const bodyOpen = source.indexOf('{\n', start);
  let depth = 0;
  for (let i = bodyOpen; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error('unbalanced: ' + startMarker);
}

let counter = 0;
function loadAudit() {
  const map = new Map();
  const events = [];
  const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
  const window = { localStorage: storage, dispatchEvent: (e) => events.push(e.type) };
  const exports = {};
  let n = 0;
  new Function('exports', 'window', 'CustomEvent', 'console', 'crypto', js(read('../src/services/geminiAuditLog.ts')))(
    exports, window, class { constructor(t) { this.type = t; } }, console,
    { randomUUID: () => `t${++counter}-${++n}` });
  return { api: exports, map };
}
const only = (api) => api.getGeminiAuditSessions();

// App.tsx의 실제 runWithTimeout(const 화살표 함수)을 그대로 추출
function loadRealRunWithTimeout() {
  const app = read('../src/App.tsx');
  const start = app.indexOf('const runWithTimeout = async <T,>(');
  assert.ok(start >= 0);
  const end = app.indexOf('\n  };', start) + 5;
  const code = js(app.slice(start, end).replace('const runWithTimeout', 'exports.runWithTimeout'));
  const ex = {};
  new Function('exports', 'setTimeout', 'clearTimeout', code)(ex, setTimeout, clearTimeout);
  return ex.runWithTimeout;
}

// geminiService.ts의 실제 translateTitleAndLyrics 본문 + 모의 의존성
function loadRealTranslate(audit, generateContentWithModelFallback) {
  const svc = read('../src/services/geminiService.ts');
  const fn = sliceFunction(svc, 'export async function translateTitleAndLyrics(').replace('export async function', 'async function');
  const deps = {
    startGeminiAuditSession: audit.startGeminiAuditSession,
    finishGeminiAuditSession: audit.finishGeminiAuditSession,
    GEMINI_TEXT_MODEL_CHAIN: ['gemini-3.5-flash-lite'],
    getAuditedAI: () => ({}),
    generateContentWithModelFallback,
    handleGeminiError: (e) => { throw e; },
    englishLyricSectionLabels: (s) => s,
    Type: { OBJECT: 'OBJECT', STRING: 'STRING' },
  };
  const names = Object.keys(deps);
  return new Function(...names, `${js(fn)}; return translateTitleAndLyrics;`)(...names.map((k) => deps[k]));
}

test('경로1-A: runWithTimeout은 내부 작업을 취소하지 않아, 영구 pending이면 감사 세션이 running으로 영구 잔류', async () => {
  const { api } = loadAudit();
  const runWithTimeout = loadRealRunWithTimeout();
  // 모의 fetch: 영구 pending (모바일 절전/네트워크 정지 모사). 타임아웃/AbortSignal 없음(geminiProxyClient.ts L481 fetch와 동일 조건)
  const translate = loadRealTranslate(api, () => new Promise(() => {}));
  await assert.rejects(
    runWithTimeout(translate('제목', '가사', 'English'), 20, 'lyrics-language-timeout'),
    /lyrics-language-timeout/,
  );
  const [s] = only(api);
  assert.equal(s.operation, '제목·가사 번역');
  assert.equal(s.status, 'running', 'UI는 타임아웃으로 끝났지만 감사 세션은 running');
  assert.equal(s.endedAt, undefined);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(only(api)[0].status, 'running', '시간이 지나도 영원히 종료되지 않음');
});

test('경로1-B: 타임아웃 후 늦게 settle되면 terminal은 기록됨(유효한 늦은 결과는 감사상 보존) — 단 그 사이 running', async () => {
  const { api } = loadAudit();
  const runWithTimeout = loadRealRunWithTimeout();
  let release;
  const translate = loadRealTranslate(api, () => new Promise((res) => { release = () => res({ text: '{"title":"T","lyrics":"L"}' }); }));
  await assert.rejects(runWithTimeout(translate('제목', '가사', 'English'), 20, 'lyrics-language-timeout'));
  assert.equal(only(api)[0].status, 'running');
  release();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(only(api)[0].status, 'success', '늦은 성공은 기존 코드에서도 terminal로 반영됨 → 문제는 "영구 미settle"과 "UI 실패 vs 감사 성공" 불일치');
});

test('경로1-C: 타임아웃 후 settle 실패도 terminal(failed)로 기록됨', async () => {
  const { api } = loadAudit();
  const runWithTimeout = loadRealRunWithTimeout();
  let fail;
  const translate = loadRealTranslate(api, () => new Promise((_, rej) => { fail = () => rej(new Error('late 503')); }));
  await assert.rejects(runWithTimeout(translate('제목', '가사', 'English'), 20, 'x-timeout'));
  fail();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(only(api)[0].status, 'failed');
});

test('경로2: generateSong에서 normalizeArgs 동기 throw 시 finish 미호출 → running 잔류 + 예산 Map 누수', async () => {
  const { api } = loadAudit();
  const svc = read('../src/services/geminiService.ts');
  // 실제 generateSong의 선두(시작 ~ outer try 직전)를 그대로 추출하고 닫는 괄호만 붙인다.
  const head = svc.slice(svc.indexOf('export async function generateSong('), svc.indexOf('\n  try {\n    const generated = route'));
  assert.ok(head.includes('startGeminiAuditSession') && head.includes('normalizeArgs'));
  const budgets = new Set();
  const deps = {
    startGeminiAuditSession: api.startGeminiAuditSession,
    beginGeminiGenerationRequestBudget: (id) => budgets.add(id),
    normalizeArgs: () => { throw new TypeError('malformed generateSong args'); },
    resolveGenerationEngineRoute: () => 'v1',
  };
  const names = Object.keys(deps);
  const code = js(head.replace('export async function', 'async function') + "\n  return 'unreachable';\n}");
  const generateSong = new Function(...names, `${code}; return generateSong;`)(...names.map((k) => deps[k]));
  await assert.rejects(generateSong({ genre: 'x' }), /malformed generateSong args/);
  const [s] = only(api);
  assert.equal(s.operation, '곡 생성');
  assert.equal(s.status, 'running', 'finishGeminiAuditSession 미호출');
  assert.equal(s.endedAt, undefined);
  assert.equal(budgets.size, 1, 'beginBudget은 호출됐으나 finally(endBudget)는 try 밖이라 실행되지 않음(메모리 Map 누수)');
});

test('경로2-b: translateKoreanTitleToEnglish — getAuditedAI(미로그인 throw)가 try 밖이라 running 잔류', async () => {
  const { api } = loadAudit();
  const svc = read('../src/services/geminiService.ts');
  const fn = sliceFunction(svc, 'export async function translateKoreanTitleToEnglish(').replace('export async function', 'async function');
  const deps = {
    startGeminiAuditSession: api.startGeminiAuditSession,
    finishGeminiAuditSession: api.finishGeminiAuditSession,
    GEMINI_TEXT_MODEL_CHAIN: ['m'],
    getAuditedAI: () => { throw new Error('로그인이 필요합니다.'); }, // getAI()의 실제 동작(auth.currentUser 없음)
    generateContentWithModelFallback: async () => ({ text: 'x' }),
  };
  const names = Object.keys(deps);
  const run = new Function(...names, `${js(fn)}; return translateKoreanTitleToEnglish;`)(...names.map((k) => deps[k]));
  await assert.rejects(run('제목', '설명'), /로그인/);
  assert.equal(only(api)[0].status, 'running');
});

test('경로2-c(정적): 감사 세션 시작~try 사이 비-trivial 코드가 있는 지점 목록 고정', () => {
  const lines = read('../src/services/geminiService.ts').split('\n');
  const unsafe = [];
  lines.forEach((line, i) => {
    if (!/= startGeminiAuditSession\(/.test(line)) return;
    for (let j = i + 1; j < lines.length; j++) {
      if (/^\s*try \{/.test(lines[j])) { if (j - i > 1) unsafe.push(`${line.match(/\('([^']+)'\)/)[1]}:gap=${j - i}`); return; }
    }
  });
  // 현재 상태 고정: 수정 후(모두 try/finally 내부로 이동)에는 이 목록이 빈 배열이 되어야 한다.
  assert.deepEqual(unsafe, ['언어 혼합 필수 재작성:gap=201', '곡 생성:gap=9', '한국어 제목 영어 변환:gap=11']);
});

test('경로3: 페이지 이탈(새로고침/탭 종료)은 running을 영구 남긴다 — pagehide/unload 처리 없음', () => {
  const { api, map } = loadAudit();
  const id = api.startGeminiAuditSession('곡 생성');
  api.recordGeminiAuditCall({ sessionId: id, context: 'c', model: 'gemini-3.8-flash', status: 'failed', startedAtMs: Date.now(), durationMs: 1600, error: new Error('503') });
  const persisted = JSON.parse(map.get('soridraw_gemini_audit_v1'));
  assert.equal(persisted[0].status, 'running');
  assert.equal(persisted[0].calls[0].model, 'gemini-3.8-flash');
  assert.equal(persisted[0].calls[0].status, 'failed');
  assert.equal(persisted[0].calls[0].durationMs, 1600);
  // 영상 사례와 같은 형태(부모 running + 3.8 호출 1.6초 FAIL). APP449는 5분 후 '미확인' 표시만 한다.
  const display = js(read('../src/services/geminiAuditSessionDisplayState.ts'));
  const ex = {}; new Function('exports', 'require', display)(ex, () => ({}));
  assert.equal(ex.getGeminiAuditDisplayState(persisted[0], Date.parse(persisted[0].startedAt) + 60_000), 'running');
  assert.equal(ex.getGeminiAuditDisplayState(persisted[0], Date.now() + 10 * 60_000), 'unconfirmed');
  const sources = ['../src/services/geminiAuditLog.ts', '../src/services/geminiService.ts', '../src/services/geminiProxyClient.ts'].map(read).join('\n');
  assert.ok(!/pagehide|beforeunload|visibilitychange/.test(sources), '감사/Gemini 서비스에 이탈 처리 없음');
  assert.ok(!/AbortController|signal:/.test(read('../src/services/geminiProxyClient.ts')), 'proxy fetch에 AbortSignal/타임아웃 없음');
});
