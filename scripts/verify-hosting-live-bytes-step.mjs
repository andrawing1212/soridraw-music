// Runs the real "Verify public version and index bytes" step with a fake curl (no network).
// Usage: node scripts/verify-hosting-live-bytes-step.mjs   (BASH_PATH overrides the bash binary)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const workflow = readFileSync(new URL('../.github/workflows/direct-production-hosting-trusted.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const section = workflow.split('- name: Verify public version and index bytes\n')[1];
const step = section.split('        run: |\n')[1].split('\n').map((line) => line.slice(10)).join('\n');
assert.ok(step.includes('${VERIFY_TIMEOUT_SECONDS:-300}'), 'production time limit must stay 300 seconds');

const fakeCurl = `
curl() {
  local url="" out="" path host file
  while (($#)); do
    case "$1" in
      -o) out="$2"; shift ;;
      https://*) url="$1" ;;
    esac
    shift
  done
  echo "$url" >> "$RUNNER_TEMP/requests"
  path="\${url#https://}"; host="\${path%%/*}"; path="\${path#*/}"; path="\${path%%\\?*}"
  file="$RUNNER_TEMP/release/dist/\${path//%20/ }"
  local count; count=$(wc -l < "$RUNNER_TEMP/requests")
  case "$SCENARIO" in
    stale-then-fresh) if ((count <= 2)); then echo old > "$out"; return 0; fi ;;
    error-then-fresh) if ((count <= 2)); then return 22; fi ;;
    always-stale) echo old > "$out"; return 0 ;;
    always-error) return 22 ;;
    one-file) if [[ "$host" == soridraw.web.app && "$path" == assets/middle%20file.js ]]; then echo old > "$out"; return 0; fi ;;
  esac
  cp "$file" "$out"
}
if [[ "$SCENARIO" == find-error ]]; then find() { return 1; }; fi
`;

const files = { 'app-version.json': '{"v":2}', 'index.html': '<p>new</p>', 'assets/a.js': 'a', 'assets/middle file.js': 'm', 'assets/z.js': 'z' };

function run(scenario) {
  const dir = mkdtempSync(join(tmpdir(), 'hosting-verify-')).replace(/\\/g, '/');
  try {
    mkdirSync(`${dir}/release/dist/assets`, { recursive: true });
    for (const [name, content] of Object.entries(files)) writeFileSync(`${dir}/release/dist/${name}`, content);
    writeFileSync(`${dir}/requests`, '');
    writeFileSync(`${dir}/step.sh`, fakeCurl + step);
    const started = Date.now();
    const result = spawnSync(process.env.BASH_PATH || 'bash', ['-e', `${dir}/step.sh`], {
      encoding: 'utf8',
      timeout: 120000,
      env: { ...process.env, RUNNER_TEMP: dir, GITHUB_SHA: 'abc', SCENARIO: scenario, VERIFY_TIMEOUT_SECONDS: '4', VERIFY_RETRY_INTERVAL_SECONDS: '1' },
    });
    const requests = readFileSync(`${dir}/requests`, 'utf8').split('\n').filter(Boolean);
    assert.equal(new Set(requests).size, requests.length, `${scenario}: every request URL must be unique`);
    return { code: result.status, output: result.stdout + result.stderr, requests, seconds: (Date.now() - started) / 1000 };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const perHost = 2 + Object.keys(files).length;
const cases = [
  ['all-fresh', (r) => { assert.equal(r.code, 0, r.output); assert.equal(r.requests.length, perHost * 2); }],
  ['stale-then-fresh', (r) => { assert.equal(r.code, 0, r.output); assert.equal(r.requests.length, perHost * 2 + 2); }],
  ['error-then-fresh', (r) => { assert.equal(r.code, 0, r.output); assert.equal(r.requests.length, perHost * 2 + 2); }],
  ['always-stale', (r) => { assert.equal(r.code, 1, r.output); assert.match(r.output, /FAILED: host=soridraw\.com file=\/app-version\.json \(bytes differ\)/); assert.ok(r.seconds >= 3, `${r.seconds}s`); }],
  ['always-error', (r) => { assert.equal(r.code, 1, r.output); assert.match(r.output, /FAILED: host=soridraw\.com file=\/app-version\.json \(request failed\)/); }],
  ['one-file', (r) => { assert.equal(r.code, 1, r.output); assert.match(r.output, /FAILED: host=soridraw\.web\.app file=\/assets\/middle%20file\.js \(bytes differ\)/); }],
  ['find-error', (r) => { assert.equal(r.code, 1, r.output); assert.equal(r.requests.length, 0); }],
];
for (const [scenario, check] of cases) {
  const result = run(scenario);
  check(result);
  console.log(`PASS ${scenario} (exit ${result.code}, ${result.requests.length} requests, ${result.seconds.toFixed(1)}s)`);
}
