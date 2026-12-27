// #1604 운영 soridraw-media 단일 모듈에 GET /v1/suno-share/{code} 만 추가하는 정확 패치 (후보, 네트워크 없음).
// 검토용 후보: 업로드·배포하지 않고 어떤 workflow 에서도 호출하지 않는다. DOCS/SUNO_SHARE_EXACT_PATCH.md
// 사용: node scripts/media-worker-suno-share-exact-patch.mjs <활성 모듈> <sunoShareResolve.js(LF)> <출력 파일>
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const ACTIVE_SHA256 = '8f1032cb689926b351db713cb60d7f196c5db6b9f010bf050169fe78b9c7a322';
// #2354 head 35676986a 의 cloudflare/media-worker/src/sunoShareResolve.js (blob f805f4939)
export const MODULE_SHA256 = '79a4cb7106dd59e014e7637725dfae794cc6d08b0e60daac2c7078ab15df2d54';
export const PATCHED_SHA256 = '775f90be00e89c45a279a23eb5d1da0cae69b5f36c0bdac265a9eb2e7ada2f93';
export const sha256 = (v) => createHash('sha256').update(v).digest('hex');

const moduleBlock = (source) => {
  assert(!/^\s*import\s/m.test(source), 'sunoShareResolve.js 는 import 가 없어야 함');
  assert.equal(source.split('export const createSunoShareLookup').length, 2);
  assert.equal((source.match(/^export /gm) || []).length, 1, 'export 가 1개가 아님');
  const body = source.replace('export const createSunoShareLookup', 'const createSunoShareLookup');
  return `// ../../src/sunoShareResolve.js\nvar createSunoShareLookup = /* @__PURE__ */ (() => {\n${body}return createSunoShareLookup;\n})();\n\n`;
};

// 운영 번들의 식별자에 맞춘 연결부: 번들러가 index.js 의 text 를 text2 로 바꿨다.
const HANDLER = `var lookupSunoShare = createSunoShareLookup();
var handleSunoShare = async (request, env, origin, url) => {
  if (!origin) return jsonResponse({ ok: false, code: "ORIGIN_REQUIRED" }, 403);
  try {
    await verifyAppCheckToken(text2(request.headers.get("X-Firebase-AppCheck")), env);
  } catch {
    return jsonResponse({ ok: false, code: "APP_CHECK_REQUIRED" }, 401, origin);
  }
  const result = await lookupSunoShare(
    url.pathname.slice("/v1/suno-share/".length),
    text2(request.headers.get("CF-Connecting-IP"))
  );
  return jsonResponse(result.body, result.status, origin);
};
`;

const ROUTE = `    if (request.method === "GET" && url.pathname.startsWith("/v1/suno-share/")) {
      return handleSunoShare(request, env, origin, url);
    }
`;

export const insertions = (moduleSource) => [
  { anchor: '// ../../src/index.js\n', text: moduleBlock(moduleSource) },
  { anchor: 'var index_default = {\n', text: HANDLER },
  { anchor: '    if (request.method === "POST" && url.pathname === "/v1/archive/resolve") {\n', text: ROUTE },
];

export function patch(active, moduleSource) {
  assert(!active.includes('suno-share') && !active.includes('SunoShare'), '이미 패치된 모듈');
  let out = active;
  for (const { anchor, text } of insertions(moduleSource)) {
    assert.equal(out.split(anchor).length, 2, `anchor 가 고유하지 않음: ${anchor.trim()}`);
    out = out.replace(anchor, () => text + anchor);
  }
  // 삽입분만 제거하면 원본과 동일해야 한다.
  let back = out;
  for (const { text } of insertions(moduleSource)) back = back.replace(text, () => '');
  assert.equal(back, active, '삽입 외 변경 발생');
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [activePath, modulePath, outPath] = process.argv.slice(2);
  const bytes = readFileSync(activePath);
  assert.equal(sha256(bytes), ACTIVE_SHA256, '활성 모듈 SHA-256 불일치 — 중단');
  const moduleSource = readFileSync(modulePath, 'utf8');
  assert.equal(sha256(Buffer.from(moduleSource)), MODULE_SHA256, '모듈 SHA-256 불일치 — 중단');
  const result = Buffer.from(patch(bytes.toString('utf8'), moduleSource), 'utf8');
  assert.equal(sha256(result), PATCHED_SHA256, '패치 결과 SHA-256 불일치 — 중단');
  writeFileSync(outPath, result);
  console.log(`OLD ${bytes.length} ${sha256(bytes)}`);
  console.log(`MODULE ${sha256(Buffer.from(moduleSource))}`);
  console.log(`PATCHED ${result.length} ${sha256(result)} (+${result.length - bytes.length}B)`);
}
