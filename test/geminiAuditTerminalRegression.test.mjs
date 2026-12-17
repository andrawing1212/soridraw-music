import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

// 회귀 검사: #2022의 재현 fixture 재사용. 실제 geminiAuditLog.ts / geminiAuditSessionDisplayState.ts 모듈과,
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
  const listeners = new Map();
  const window = { localStorage: storage, dispatchEvent: (e) => events.push(e.type), addEventListener: (type, fn) => listeners.set(type, fn) };
  const exports = {};
  let n = 0;
  new Function('exports', 'window', 'CustomEvent', 'console', 'crypto', js(read('../src/services/geminiAuditLog.ts')))(
    exports, window, class { constructor(t) { this.type = t; } }, console,
    { randomUUID: () => `t${++counter}-${++n}` });
  return { api: exports, map, pagehide: () => listeners.get('pagehide')?.() };
}
const only = (api) => api.getGeminiAuditSessions();

// App.tsx의 실제 runWithTimeout(const 화살표 함수)을 그대로 추출
function loadRealRunWithTimeout(audit) {
  const app = read('../src/App.tsx');
  const start = app.indexOf('const runWithTimeout = async <T,>(');
  assert.ok(start >= 0);
  const end = app.indexOf('\n  };', start) + 5;
  const code = js(app.slice(start, end).replace('const runWithTimeout', 'exports.runWithTimeout'));
  const ex = {};
  new Function('exports', 'setTimeout', 'clearTimeout', 'markGeminiAuditSessionAbandoned', code)(ex, setTimeout, clearTimeout, audit.markGeminiAuditSessionAbandoned);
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

test('UI timeout marks pending audit abandoned', async () => {
  const { api } = loadAudit();
  const runWithTimeout = loadRealRunWithTimeout(api);
  // 모의 fetch: 영구 pending (모바일 절전/네트워크 정지 모사). 타임아웃/AbortSignal 없음(geminiProxyClient.ts L481 fetch와 동일 조건)
  const translate = loadRealTranslate(api, () => new Promise(() => {}));
  await assert.rejects(
    runWithTimeout(onAuditSession => translate('제목', '가사', 'English', undefined, onAuditSession), 20, 'lyrics-language-timeout'),
    /lyrics-language-timeout/,
  );
  const [s] = only(api);
  assert.equal(s.operation, '제목·가사 번역');
  assert.equal(s.status, 'abandoned');
  assert.equal(s.endReason, 'ui_timeout');
  assert.equal(s.endedAt, undefined);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(only(api)[0].status, 'abandoned');
});

test('late success replaces abandoned status', async () => {
  const { api } = loadAudit();
  const runWithTimeout = loadRealRunWithTimeout(api);
  let release;
  const translate = loadRealTranslate(api, () => new Promise((res) => { release = () => res({ text: '{"title":"T","lyrics":"L"}' }); }));
  await assert.rejects(runWithTimeout(onAuditSession => translate('제목', '가사', 'English', undefined, onAuditSession), 20, 'lyrics-language-timeout'));
  assert.equal(only(api)[0].status, 'abandoned');
  release();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(only(api)[0].status, 'success', '늦은 성공은 기존 코드에서도 terminal로 반영됨 → 문제는 "영구 미settle"과 "UI 실패 vs 감사 성공" 불일치');
});

test('late failure replaces abandoned status', async () => {
  const { api } = loadAudit();
  const runWithTimeout = loadRealRunWithTimeout(api);
  let fail;
  const translate = loadRealTranslate(api, () => new Promise((_, rej) => { fail = () => rej(new Error('late 503')); }));
  await assert.rejects(runWithTimeout(onAuditSession => translate('제목', '가사', 'English', undefined, onAuditSession), 20, 'x-timeout'));
  fail();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(only(api)[0].status, 'failed');
});

test('normalization exception closes audit and budget', async () => {
  const { api } = loadAudit();
  const svc = read('../src/services/geminiService.ts');
  const ast = ts.createSourceFile('geminiService.ts', svc, ts.ScriptTarget.Latest, true);
  const node = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'generateSong');
  assert.ok(node);
  const fn = node.getText(ast).replace('export async function', 'async function');
  const budgets = new Set();
  const deps = {
    startGeminiAuditSession: api.startGeminiAuditSession,
    finishGeminiAuditSession: api.finishGeminiAuditSession,
    beginGeminiGenerationRequestBudget: id => budgets.add(id),
    endGeminiGenerationRequestBudget: id => budgets.delete(id),
    normalizeArgs: () => { throw new TypeError('malformed generateSong args'); },
  };
  const names = Object.keys(deps);
  const generateSong = new Function(...names, js(fn) + '; return generateSong;')(...names.map(k => deps[k]));
  await assert.rejects(generateSong({genre:'x'}), /malformed generateSong args/);
  assert.equal(only(api)[0].status, 'failed');
  assert.equal(budgets.size, 0);
});

test('title setup exception closes audit', async () => {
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
  assert.equal(await run('제목', '설명'), 'The Sound of Circling Back');
  assert.equal(only(api)[0].status, 'failed');
});

test('all audit starts immediately enter try', () => {
  const lines = read('../src/services/geminiService.ts').split('\n');
  const unsafe = [];
  lines.forEach((line, i) => {
    if (!/= startGeminiAuditSession\(/.test(line)) return;
    for (let j = i + 1; j < lines.length; j++) {
      if (/^\s*try \{/.test(lines[j])) { if (j - i > 1) unsafe.push(`${line.match(/\('([^']+)'\)/)[1]}:gap=${j - i}`); return; }
    }
  });
  // 현재 상태 고정: 수정 후(모두 try/finally 내부로 이동)에는 이 목록이 빈 배열이 되어야 한다.
  assert.deepEqual(unsafe, []);
});

test('pagehide marks only owned sessions, late terminal wins once', () => {
  const {api, map, pagehide} = loadAudit();
  const id = api.startGeminiAuditSession('곡 생성');
  const foreign = {...only(api)[0], id:'other-tab'};
  map.set('soridraw_gemini_audit_v1', JSON.stringify([...only(api), foreign]));
  pagehide();
  const find = key => only(api).find(x => x.id === key);
  assert.equal(find(id).status, 'abandoned');
  assert.equal(find(id).endReason, 'page_left');
  assert.equal(find('other-tab').status, 'running');
  api.recordGeminiAuditCall({sessionId:id, context:'test', model:'m', status:'success', startedAtMs:Date.now()});
  api.finishGeminiAuditSession(id,'success');
  api.finishGeminiAuditSession(id,'failed');
  assert.equal(find(id).status,'success');
  assert.equal(find(id).calls.length,1);
  pagehide();
  assert.equal(find(id).status,'success');
});
