#!/usr/bin/env node
// S1(#1592) media Worker 라이브 코드 보존 판정기 — 오프라인 전용(클라우드 호출 없음).
// 라이브 코드(기존 GET 워크플로가 받은 활성 모듈, 또는 git show <배포 소스>)와 후보 소스를 비교해
// 후보를 배포하면 라이브에만 있는 코드나 설정이 사라지는지 판정한다.
//
// 판정(exit code)
//   0 PASS         : 라이브 전용 선언·문자열 0, 같은 이름 선언 본문 차이 0, runtime 차이 0
//   3 HOLD         : 라이브 전용 선언/문자열이 있거나 compatibility_date·flags가 다름 → 배포 금지
//   4 HOLD_REVIEW  : 위는 없지만 같은 이름 선언의 본문이 다름 → 사람이 changed/*.live.js·*.main.js를 검토해야 함
// PASS는 "최상위 선언 본문·문자열 리터럴·compatibility가 같다"는 뜻이다. 그 밖의 차이(바인딩 값·secret 등)는 이 판정 범위 밖이다.
//
// 사용
//   node scripts/verify-s1-media-live-parity.mjs --live <라이브.js> --candidate <후보.js> [--live-runtime <json>] [--out <폴더>]
//     --live-runtime: {"compatibility_date":"…","compatibility_flags":[…]} (활성 버전 script_runtime). 생략 시 runtime 비교는 '미확인'으로 HOLD.
//   node scripts/verify-s1-media-live-parity.mjs --self-test   (알려진 회귀 사례 고정 시험)
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const DECL = /^(?:export\s+default\b|(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|(?:export\s+)?(?:const|let|var|class)\s+([A-Za-z_$][\w$]*))/;

// 주석 제거는 보수적으로: 줄의 첫 비공백이 `//`인 줄 주석과, 줄 첫 비공백이 `/*`로 시작하는 블록 주석만 지운다.
// 줄 중간의 `//`·`/*`(정규식 리터럴 `///g`, 문자열 안 URL, 줄 끝 주석)는 코드로 남긴다.
// 줄 끝 주석만 다른 경우는 본문 차이(HOLD_REVIEW)로 보수적으로 처리된다. 거짓 PASS보다 거짓 HOLD를 택한다.
const stripComments = (source) => {
  const out = [];
  let inBlock = false;
  for (const line of source.split(/\r?\n/)) {
    const t = line.trimStart();
    if (inBlock) {
      const close = line.indexOf('*/');
      if (close < 0) continue;
      inBlock = false;
      const rest = line.slice(close + 2);
      if (rest.trim()) out.push(rest);
      continue;
    }
    if (t.startsWith('//')) continue;
    if (t.startsWith('/*')) {
      const close = t.indexOf('*/', 2);
      if (close < 0) { inBlock = true; continue; }
      const rest = t.slice(close + 2);
      if (rest.trim()) out.push(rest);
      continue;
    }
    out.push(line);
  }
  return out.join('\n');
};
const normalize = (text) => stripComments(text).replace(/\s+/g, ' ').trim();

// 0열에서 시작하는 최상위 선언 단위로 자른다(esbuild 번들·원본 소스 모두 최상위는 0열).
export function declarations(source) {
  const lines = source.split(/\r?\n/);
  const map = new Map();
  let current = null;
  let buffer = [];
  let anonymous = 0;
  const flush = () => {
    if (current) map.set(current, (map.has(current) ? `${map.get(current)}\n` : '') + buffer.join('\n'));
  };
  for (const line of lines) {
    const m = line.match(DECL);
    if (m) {
      flush();
      current = m[1] || m[2] || (line.startsWith('export default') ? 'export default' : `#${anonymous += 1}`);
      buffer = [line];
    } else if (current) buffer.push(line);
  }
  flush();
  return map;
}

export function stringLiterals(source) {
  const set = new Set();
  for (const m of stripComments(source).matchAll(/(['"])((?:\\.|(?!\1)[^\\\n])*)\1/g)) {
    if (m[2].length >= 2) set.add(m[2]);
  }
  return set;
}

// esbuild가 이름 충돌 시 붙이는 숫자 접미사(fetch2 등)를 같은 이름으로 본다.
const base = (name) => name.replace(/\d+$/, '');

export function compare(liveSource, candidateSource, liveRuntime, candidateRuntime) {
  const live = declarations(liveSource);
  const cand = declarations(candidateSource);
  const candByBase = new Map([...cand.keys()].map((k) => [base(k), k]));
  const resolve = (name) => (cand.has(name) ? name : candByBase.get(base(name)));
  const liveOnlyDeclarations = [];
  const changedDeclarations = [];
  for (const [name, body] of live) {
    if (name.startsWith('#')) continue;
    const match = resolve(name);
    if (!match) liveOnlyDeclarations.push(name);
    else if (normalize(body) !== normalize(cand.get(match))) changedDeclarations.push(name);
  }
  const candStrings = stringLiterals(candidateSource);
  const liveOnlyStrings = [...stringLiterals(liveSource)].filter((s) => !candStrings.has(s)).sort();
  let runtime = {status: 'UNVERIFIED', live: liveRuntime ?? null, candidate: candidateRuntime ?? null};
  if (liveRuntime && candidateRuntime) {
    const pick = (r) => ({date: String(r.compatibility_date || '').slice(0, 10), flags: [...(r.compatibility_flags || [])].sort()});
    runtime = {...runtime, status: JSON.stringify(pick(liveRuntime)) === JSON.stringify(pick(candidateRuntime)) ? 'SAME' : 'DIFFERENT'};
  }
  const hold = liveOnlyDeclarations.length > 0 || liveOnlyStrings.length > 0 || runtime.status !== 'SAME';
  const verdict = hold ? 'HOLD' : changedDeclarations.length ? 'HOLD_REVIEW' : 'PASS';
  return {verdict, liveOnlyDeclarations: liveOnlyDeclarations.sort(), liveOnlyStrings, changedDeclarations: changedDeclarations.sort(), runtime, live, cand, resolve};
}

function candidateRuntimeFromWrangler(repoRoot) {
  const cfg = JSON.parse(readFileSync(join(repoRoot, 'cloudflare/media-worker/wrangler.jsonc'), 'utf8'));
  return {compatibility_date: cfg.compatibility_date, compatibility_flags: cfg.compatibility_flags || []};
}

function selfTest() {
  // 1) 합성: 같은 이름 화살표 함수 본문 변경 → HOLD_REVIEW, 라이브 전용 소문자 문자열 → HOLD
  const main = "const handleCatalog = async (r) => {\n  if (r.a > 1) return 'ok';\n};\nconst FIELDS = ['color'];\n";
  const same = "// comment\nconst handleCatalog = async (r) => { if (r.a > 1) return 'ok'; };\nconst FIELDS = ['color'];\n";
  const rt = {compatibility_date: '2026-09-01', compatibility_flags: []};
  assert.equal(compare(same, main, rt, rt).verdict, 'PASS');
  const bodyChanged = "const handleCatalog = async (r) => {\n  if (r.a > 2) return 'ok';\n};\nconst FIELDS = ['color'];\n";
  const r1 = compare(bodyChanged, main, rt, rt);
  assert.equal(r1.verdict, 'HOLD_REVIEW');
  assert.deepEqual(r1.changedDeclarations, ['handleCatalog']);
  const extraString = "const handleCatalog = async (r) => {\n  if (r.a > 1) return 'ok';\n};\nconst FIELDS = ['color', 'colorTag'];\n";
  const r2 = compare(extraString, main, rt, rt);
  assert.equal(r2.verdict, 'HOLD');
  assert.deepEqual(r2.liveOnlyStrings, ['colorTag']);
  // 정규식 리터럴 안의 `//`를 줄 주석으로 잘라 뒤쪽 코드 차이를 숨기면 안 된다(리뷰 지적 사례).
  const reMain = "const f = (s) => s.replace(/\\//g, '_');\n";
  const reLive = "const f = (s) => s.replace(/\\//g, '_').replace(/=/g, '');\n";
  assert.notEqual(compare(reLive, reMain, rt, rt).verdict, 'PASS', 'REGEX_SLASH_HIDES_DIFF');
  assert.equal(compare(reLive, reMain, rt, rt).verdict, 'HOLD_REVIEW');
  const reColor = "const f = (s) => s.replace(/\\//g, '_'); const k = 'favoriteColorTag';\n";
  assert.deepEqual(compare(reColor, reMain, rt, rt).liveOnlyStrings, ['favoriteColorTag']);
  // 줄 전체 주석·블록 주석은 무시, 줄 끝 주석 차이는 보수적으로 HOLD_REVIEW
  assert.equal(compare('// note\n/* a\n b */\n' + reMain, reMain, rt, rt).verdict, 'PASS');
  assert.equal(compare(reMain.replace(';\n', '; // tail\n'), reMain, rt, rt).verdict, 'HOLD_REVIEW');
  // 여러 줄 선언 본문 안의 줄 전체·블록 주석은 의미 없는 차이로 무시한다.
  const multiMain = "const inspect = (value) => {\n  const status = value ? 'ready' : 'idle';\n  return status;\n};\n";
  const multiWithComments = "const inspect = (value) => {\n  // 내부 줄 주석\n  /* 내부 블록\n     두 번째 줄 */\n  const status = value ? 'ready' : 'idle';\n  return status;\n};\n";
  assert.equal(compare(multiWithComments, multiMain, rt, rt).verdict, 'PASS', 'MULTILINE_INTERNAL_COMMENTS_SHOULD_BE_IGNORED');
  // 선언 본문 내부의 줄 끝 주석은 보수적으로 본문 차이로 남겨 리뷰를 요구한다.
  const multiTailComment = multiMain.replace("  return status;", "  return status; // trailing annotation");
  assert.equal(compare(multiTailComment, multiMain, rt, rt).verdict, 'HOLD_REVIEW', 'MULTILINE_TAIL_COMMENT_REQUIRES_REVIEW');
  // 알려진 범위 한계: 템플릿 리터럴의 줄 시작 // 는 코드가 아닌 주석으로 잘못 제거될 수 있다.
  // 이 판정기는 파서가 아니므로 템플릿 내용 차이까지 PASS 안전 증명으로 취급하면 안 된다.
  const templateMain = "const template = `first\\n  // reference A\\nlast`;\\n";
  const templateLive = "const template = `first\\n  // reference B\\nlast`;\\n";
  assert.equal(compare(templateLive, templateMain, rt, rt).verdict, 'PASS', 'KNOWN_TEMPLATE_COMMENT_BLIND_SPOT');

  // 2) runtime 차이·미확인 → HOLD
  assert.equal(compare(same, main, {...rt, compatibility_flags: ['nodejs_compat']}, rt).verdict, 'HOLD');
  assert.equal(compare(same, main, null, rt).runtime.status, 'UNVERIFIED');
  assert.equal(compare(same, main, null, rt).verdict, 'HOLD');
  // 3) 실제 회귀 사례(#1584 댓글): 정식 배포 소스 preview 71e11ad vs main 253f7bd02 소스 → 반드시 HOLD, 색상 필드 4개 검출
  const live = execFileSync('git', ['show', '71e11ad842faf7f6841f919e83c4f0c4af355169:cloudflare/media-worker/src/index.js'], {encoding: 'utf8', maxBuffer: 64 << 20});
  // 입력은 모두 커밋 고정: 이후 main 역이식(색상 보존 추가)이나 다른 브랜치 체크아웃과 무관하게 같은 사례를 시험한다.
  const MAIN_BASE = '253f7bd02cfb41f6e1c4aa91cfe24ddedba46bd0';
  const gitShow = (path) => execFileSync('git', ['show', `${MAIN_BASE}:${path}`], {encoding: 'utf8', maxBuffer: 64 << 20});
  const mainSource = gitShow('cloudflare/media-worker/src/index.js');
  const mainCfg = JSON.parse(gitShow('cloudflare/media-worker/wrangler.jsonc'));
  const sameRuntime = {compatibility_date: mainCfg.compatibility_date, compatibility_flags: mainCfg.compatibility_flags || []};
  const real = compare(live, mainSource, sameRuntime, sameRuntime);
  assert.equal(real.verdict, 'HOLD', 'KNOWN_COLOR_REGRESSION_NOT_DETECTED');
  for (const field of ['favoriteColorTag', 'colorTag', 'colorTags', 'favoriteColorTags']) {
    assert(real.liveOnlyStrings.includes(field), `색상 필드 미검출: ${field}`);
  }
  assert(real.liveOnlyStrings.includes('inspect-exact') || real.liveOnlyStrings.some((s) => s.includes('inspect-exact')), 'inspect-exact 미검출');
  console.log(`S1_MEDIA_PARITY_KNOWN_REGRESSION_71e11ad_VS_MAIN=HOLD liveOnlyStrings=${real.liveOnlyStrings.length} liveOnlyDeclarations=${real.liveOnlyDeclarations.length} changed=${real.changedDeclarations.length}`);
  console.log(`  색상 필드 검출: favoriteColorTag, colorTag, colorTags, favoriteColorTags / 라이브 전용 선언: ${real.liveOnlyDeclarations.join(', ')}`);
  console.log('S1_MEDIA_PARITY_SELF_TEST=PASS');
}

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : '';
};

if (process.argv.includes('--self-test')) {
  selfTest();
  process.exit(0);
}

assert(arg('--live') && arg('--candidate'), '--live <파일> --candidate <파일> 이 필요합니다');
const liveSource = readFileSync(arg('--live'), 'utf8');
const candidateSource = readFileSync(arg('--candidate'), 'utf8');
const liveRuntime = arg('--live-runtime') ? JSON.parse(readFileSync(arg('--live-runtime'), 'utf8')) : null;
const result = compare(liveSource, candidateSource, liveRuntime, candidateRuntimeFromWrangler(process.cwd()));
const out = arg('--out') || join(tmpdir(), `soridraw-s1-media-parity-${Date.now()}`);
mkdirSync(join(out, 'changed'), {recursive: true});
mkdirSync(join(out, 'live-only'), {recursive: true});
for (const name of result.changedDeclarations) {
  const safe = name.replace(/[^\w$-]/g, '_');
  writeFileSync(join(out, 'changed', `${safe}.live.js`), result.live.get(name));
  writeFileSync(join(out, 'changed', `${safe}.main.js`), result.cand.get(result.resolve(name)));
}
for (const name of result.liveOnlyDeclarations) writeFileSync(join(out, 'live-only', `${name.replace(/[^\w$-]/g, '_')}.js`), result.live.get(name));
const report = {
  verdict: result.verdict,
  liveOnlyDeclarations: result.liveOnlyDeclarations,
  liveOnlyStrings: result.liveOnlyStrings,
  changedDeclarations: result.changedDeclarations,
  runtime: result.runtime,
  scope: '최상위 선언 본문(줄 단위 주석·공백 정규화), 일반 따옴표 문자열 리터럴, compatibility_date/flags. 템플릿 리터럴 내부에서 첫 비공백이 // 인 줄은 주석으로 오인해 차이를 놓칠 수 있음(거짓 PASS 가능). 바인딩 값·secret은 범위 밖',
};
writeFileSync(join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 1));
console.log(`[S1 media parity] 기록: ${out}`);
const message = {
  PASS: 'S1_MEDIA_PARITY=PASS (최상위 선언 본문·문자열·compatibility 동일. 바인딩은 별도 확인)',
  HOLD: 'S1_MEDIA_PARITY=HOLD (라이브 전용 코드/문자열 또는 runtime 차이·미확인 → 배포 금지)',
  HOLD_REVIEW: 'S1_MEDIA_PARITY=HOLD_REVIEW (같은 이름 선언 본문 차이 → changed/ 검토 전 배포 금지)',
}[result.verdict];
console.log(message);
process.exit({PASS: 0, HOLD: 3, HOLD_REVIEW: 4}[result.verdict]);
