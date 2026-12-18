const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const src = fs.readFileSync(path.join(__dirname, "..", "src", "index.ts"), "utf8");

test("gemini-3.7-flash는 서버 폴백 체인에서 제외된다", () => {
  assert.match(src, /GEMINI_EXCLUDED_CHAIN_MODELS = new Set\(\["gemini-3\.7-flash"\]\)/);
  assert.match(src, /GEMINI_ALLOWED_MODELS\.has\(model\) && !GEMINI_EXCLUDED_CHAIN_MODELS\.has\(model\)/);
  assert.match(src, /code: "GEMINI_MODEL_EXCLUDED"/);
});

test("모델 가용성 진단 목록에서 3.7이 빠진다", () => {
  const diag = src.slice(src.indexOf('diagnostic === "model-availability"'), src.indexOf("const requestPayload = req.body?.request"));
  assert.ok(!diag.includes("gemini-3.7-flash"));
  assert.ok(diag.includes("gemini-3.8-flash"));
});

test("3.8·Hydrogen·3.6 허용은 유지된다", () => {
  const set = src.slice(src.indexOf("const GEMINI_ALLOWED_MODELS"), src.indexOf("const GEMINI_MAX_REQUEST_BYTES"));
  for (const m of ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]) {
    assert.ok(set.includes(`"${m}"`), m);
  }
});
