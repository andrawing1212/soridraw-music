// #1604 배포 절차 모의 시험. Cloudflare·GitHub·운영 Worker·wrangler 는 모두 대역이며 외부 호출 0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { patch, sha256 } from '../scripts/media-worker-suno-share-exact-patch.mjs';
import {
  APPROVAL_PREFIX, CANDIDATE_VERSION, CONFIRM, OLD_VERSION, PINS, UPLOAD_MESSAGE, activate, apply, assertSettingsPreserved, context, guard, loadManifest,
  preflight, preflightReuse, restoreIfNeeded,
} from '../scripts/media-worker-suno-share-deploy.mjs';

const lf = (url) => readFileSync(new URL(url, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const moduleSource = lf('../cloudflare/media-worker/src/sunoShareResolve.js');
const active = [
  '// ../../src/index.js', 'var index_default = {', '  async fetch(request, env) {',
  '    if (request.method === "POST" && url.pathname === "/v1/archive/resolve") {', '    }', '  }', '};', '',
].join('\n');
const pins = { ...PINS, activeSha: sha256(active), patchedSha: sha256(patch(active, moduleSource)) };
const NEW = '11111111-2222-4333-8444-555555555555';
const OTHER = '99999999-2222-4333-8444-555555555555';
const SECRET = 'must-never-appear';

const clone = (v) => JSON.parse(JSON.stringify(v));

/** 가짜 Cloudflare + 운영 Worker + wrangler. */
function world(overrides = {}) {
  const manifest = loadManifest();
  const w = {
    deployed: [{ version_id: OLD_VERSION, percentage: 100 }],
    versions: { [OLD_VERSION]: { code: active, bindings: clone(manifest.bindings), runtime: { compatibility_date: '2026-09-01', compatibility_flags: [] } } },
    settings: { compatibility_date: '2026-09-01', compatibility_flags: [], usage_model: 'standard', logpush: false, bindings: clone(manifest.bindings) },
    calls: [], wranglerCalls: [], logs: [], brokenNewRoute: false, ...overrides,
  };
  const api = (result) => Response.json({ success: true, result });
  w.fetch = async (input, init = {}) => {
    const url = new URL(input);
    assert.equal(init.method ?? 'GET', 'GET', '읽기 외 직접 호출 금지');
    w.calls.push(url.hostname + url.pathname);
    if (url.hostname === 'api.cloudflare.com') {
      const path = url.pathname.replace(/^\/client\/v4\/accounts\/[0-9a-f]+/, '');
      if (path.endsWith('/deployments')) {
        if (w.deploymentsDown?.(w)) return Response.json({ success: false }, { status: 503 });
        return api({ deployments: [{ versions: clone(w.deployed) }] });
      }
      if (path.endsWith('/settings')) return api(clone(w.settings));
      if (path === '/workers/scripts/soridraw-media/versions') return api({ items: clone(w.uploads) });
      let m = /^\/workers\/workers\/soridraw-media\/versions\/([\w-]+)$/.exec(path);
      if (m) {
        return api({ ...w.versionMeta, ...w.versions[m[1]].meta, id: m[1], main_module: 'index.js',modules: [{ name: 'index.js', content_base64: Buffer.from(w.versions[m[1]].code).toString('base64') }, ...(w.extraModules || [])] });
      }
      m = /^\/workers\/scripts\/soridraw-media\/versions\/([\w-]+)$/.exec(path);
      if (m) return api({ id: m[1], ...w.versions[m[1]].legacy, resources:{ bindings: clone(w.versions[m[1]].bindings), script_runtime: w.versions[m[1]].runtime } });
      throw new Error('unexpected api ' + path);
    }
    assert.equal(url.hostname, 'soridraw-media.andrawing1212.workers.dev');
    const code = w.versions[w.deployed[0].version_id].code;
    if (url.pathname === '/health') {
      return Response.json({ ok: true, r2Binding: true, catalogBinding: true, catalogSchemaVersion: 4, catalogAuthorityMode: 'shared-catalog', catalogWriterFence518: { sourceInstalled: true, canonicalEnabled: false } });
    }
    if (url.pathname === '/v1/catalog/musicNote') return Response.json({ ok: false }, { status: 401 });
    if (url.pathname === '/v1/suno-share/x' && code.includes('suno-share')) {
      if (w.brokenNewRoute) w.onBrokenRoute?.(w);
      return w.brokenNewRoute ? Response.json({}, { status: 500 }) : Response.json({ ok: false, code: 'APP_CHECK_REQUIRED' }, { status: 401 });
    }
    return Response.json({ ok: false }, { status: 404 });
  };
  w.wrangler = async (args, cwd) => {
    w.wranglerCalls.push(args.slice(0, 3).join(' '));
    if (args[1] === 'upload') {
      assert(args.includes('--no-bundle'));
      const config = JSON.parse(readFileSync(join(cwd, 'wrangler.json'), 'utf8'));
      assert.equal(config.keep_vars, true);
      assert(!JSON.stringify(config).includes('MEDIA_SIGNING_SECRET'));
      w.versions[NEW] = { code: readFileSync(join(cwd, 'index.js'), 'utf8'), bindings: clone(w.versions[OLD_VERSION].bindings), runtime: { compatibility_date: '2026-09-01', compatibility_flags: [] } };
      w.afterUpload?.(w);
      return { status: 0, output: `Uploaded soridraw-media\nWorker Version ID: ${NEW}\n` };
    }
    const id = args[2].split('@')[0];
    const failure = w.deployFailure?.(w, id);
    if (failure) return failure;
    w.deployed = [{ version_id: id, percentage: 100 }];
    return { status: 0, output: 'ok' };
  };
  return w;
}

async function run(w, fn, extra = {}) {
  const stateDir = mkdtempSync(join(tmpdir(), 'suno-deploy-'));
  const ctx = context({
    env: { CLOUDFLARE_API_TOKEN: SECRET, CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32) },
    fetchImpl: w.fetch, wrangler: w.wrangler, sleep: async () => {}, log: (l) => w.logs.push(l),
    pins, moduleSource, stateDir, ...extra,
  });
  try {
    return await fn(ctx);
  } finally {
    assert(!w.logs.join('\n').includes(SECRET));
    rmSync(stateDir, { recursive: true, force: true });
  }
}

const full = async (ctx) => { await preflight(ctx); await apply(ctx); };
const onlyOld = (w) => assert.deepEqual(w.deployed, [{ version_id: OLD_VERSION, percentage: 100 }]);

test('preflight passes read only; apply uploads at 0% then activates', async () => {
  const w = world();
  await run(w, async (ctx) => {
    await preflight(ctx);
    assert.deepEqual(w.wranglerCalls, []);
    await apply(ctx);
    assert.equal(await restoreIfNeeded(ctx), 'not-needed');
  });
  assert.deepEqual(w.deployed, [{ version_id: NEW, percentage: 100 }]);
  assert.deepEqual(w.wranglerCalls, ['versions upload --no-bundle', `versions deploy ${NEW}@100%`]);
});

const binding = (w, name) => w.settings.bindings.find((b) => b.name === name);
const preflightStops = {
  '다른 활성 버전': (w) => { w.deployed = [{ version_id: OTHER, percentage: 100 }]; },
  '분할 트래픽': (w) => { w.deployed = [{ version_id: OLD_VERSION, percentage: 90 }, { version_id: OTHER, percentage: 10 }]; },
  '활성 모듈 SHA 불일치': (w) => { w.versions[OLD_VERSION].code += '\n'; },
  '추가 모듈': (w) => { w.extraModules = [{ name: 'extra.js', content_base64: '' }]; },
  '추가 binding': (w) => { w.settings.bindings.push({ name: 'X', type: 'plain_text', text: '1' }); },
  'binding 누락': (w) => { w.settings.bindings.pop(); },
  '타입 불일치': (w) => { binding(w, 'MEDIA_SIGNING_SECRET').type = 'plain_text'; },
  'R2 대상 불일치': (w) => { binding(w, 'MEDIA').bucket_name = 'soridraw-media-preview'; },
  'R2 대상 미확인': (w) => { delete binding(w, 'MEDIA').bucket_name; },
  '평문값 불일치': (w) => { binding(w, 'ALLOWED_ORIGINS').text = 'https://evil.example'; },
  '예상 밖 속성': (w) => { binding(w, 'CATALOG').jurisdiction = 'eu'; },
  'compatibility_date 미확인': (w) => { delete w.settings.compatibility_date; },
  'compatibility_flags 미확인': (w) => { delete w.settings.compatibility_flags; },
  'compatibility_flags 불일치': (w) => { w.settings.compatibility_flags = ['nodejs_compat']; },
  '버전 runtime 미확인': (w) => { delete w.versions[OLD_VERSION].runtime; },
  '버전 binding 불일치': (w) => { w.versions[OLD_VERSION].bindings.pop(); },
  '버전 compatibility_flags 누락': (w) => { delete w.versions[OLD_VERSION].runtime.compatibility_flags; delete w.settings.compatibility_flags; },
  '버전 compatibility_flags null': (w) => { w.versions[OLD_VERSION].runtime.compatibility_flags = null; },
  '버전 compatibility_flags 타입 오류': (w) => { w.versions[OLD_VERSION].runtime.compatibility_flags = ''; },
};
for (const [name, mutate] of Object.entries(preflightStops)) {
  test(`preflight stops: ${name}`, async () => {
    const w = world();
    mutate(w);
    await run(w, (ctx) => assert.rejects(preflight(ctx)));
    assert.deepEqual(w.wranglerCalls, []);
    assert(!w.logs.join().includes('PREFLIGHT=PASS'));
  });
}

test('preflight stops on empty manifest value before any network call', async () => {
  const w = world();
  const manifest = loadManifest();
  manifest.bindings[0].text = null;
  await run(w, (ctx) => assert.rejects(preflight(ctx), /미확인/), { manifest });
  assert.deepEqual(w.calls, []);
});

test('preflight stops when the patched SHA differs', async () => {
  const w = world();
  await run(w, (ctx) => assert.rejects(preflight(ctx), /패치 결과 SHA-256/), { pins: { ...pins, patchedSha: PINS.patchedSha } });
  assert.deepEqual(w.wranglerCalls, []);
});

test('mismatch messages never contain binding values', async () => {
  const w = world();
  binding(w, 'FIREBASE_WEB_APP_ID').text = 'leaky-value';
  await run(w, (ctx) => assert.rejects(preflight(ctx), (e) => !e.message.includes('leaky-value')));
});

const noActivation = {
  '업로드 모듈 SHA 불일치': (w) => { w.versions[NEW].code += '\n'; },
  '업로드 binding 유실': (w) => { w.versions[NEW].bindings.pop(); },
  '업로드 compatibility 변경': (w) => { w.versions[NEW].runtime.compatibility_date = '2026-10-01'; },
  '업로드 compatibility_flags 누락': (w) => { delete w.versions[NEW].runtime.compatibility_flags; delete w.settings.compatibility_flags; },
  '업로드 compatibility_flags null': (w) => { w.versions[NEW].runtime.compatibility_flags = null; },
  '업로드 compatibility_flags 타입 오류': (w) => { w.versions[NEW].runtime.compatibility_flags = ''; },
  '업로드 compatibility_flags 추가': (w) => { w.versions[NEW].runtime.compatibility_flags = ['nodejs_compat']; },
  '설정 미보존': (w) => { w.settings.logpush = true; },
  '그 사이 다른 배포': (w) => { w.deployed = [{ version_id: OTHER, percentage: 100 }]; },
};
for (const [name, mutate] of Object.entries(noActivation)) {
  test(`no activation after upload: ${name}`, async () => {
    const w = world({ afterUpload: mutate });
    await run(w, (ctx) => assert.rejects(full(ctx)));
    assert.deepEqual(w.wranglerCalls, ['versions upload --no-bundle']);
    assert(!w.logs.join().includes('UPLOAD_VERIFIED'));
  });
}

test('post check failure restores OLD 100% and rechecks SHA', async () => {
  const w = world({ brokenNewRoute: true });
  await run(w, (ctx) => assert.rejects(full(ctx), /suno-share/));
  onlyOld(w);
  assert.equal(w.wranglerCalls.at(-1), `versions deploy ${OLD_VERSION}@100%`);
  assert(w.logs.some((l) => l.startsWith('AUTO_RESTORE_OLD=PASS')));
});

test('failed activation command restores OLD', async () => {
  const w = world({ deployFailure: (_, id) => (id === NEW ? { status: 1, output: '✘ [ERROR] boom' } : null) });
  await run(w, (ctx) => assert.rejects(full(ctx)));
  onlyOld(w);
  assert(w.logs.includes('WRANGLER ✘ [ERROR] boom'));
});

test('failed restore is reported for manual action', async () => {
  const w = world({ brokenNewRoute: true, deployFailure: (_, id) => (id === OLD_VERSION ? { status: 1, output: '' } : null) });
  await run(w, (ctx) => assert.rejects(full(ctx), /복원 deploy 실패/));
  assert(w.logs.some((l) => l.startsWith('AUTO_RESTORE_OLD=FAILED_MANUAL_RESTORE_REQUIRED')));
});

test('restore never overwrites an unrelated deployment', async () => {
  const w = world({ deployFailure: (self) => { self.deployed = [{ version_id: OTHER, percentage: 100 }]; return { status: 1, output: '' }; } });
  await run(w, (ctx) => assert.rejects(full(ctx), /덮어쓰지 않음/));
  assert.equal(w.wranglerCalls.length, 2);
  assert.equal(w.deployed[0].version_id, OTHER);
});

// 롤백 직전 활성 상태가 미확인이거나 예상 밖이면 쓰지 않는다. 두 번째 호출은 workflow 의 always() step 이다.
const unrestorable = {
  '제3 버전 + 조회 실패': { active: [{ version_id: OTHER, percentage: 100 }], down: true },
  'NEW 이지만 조회 실패': { down: true },
  '제3 버전 (조회 성공)': { active: [{ version_id: OTHER, percentage: 100 }] },
  '분할 트래픽': { active: [{ version_id: NEW, percentage: 90 }, { version_id: OTHER, percentage: 10 }] },
  'OLD/NEW 분할': { active: [{ version_id: NEW, percentage: 50 }, { version_id: OLD_VERSION, percentage: 50 }] },
};
for (const [name, { active: after, down }] of Object.entries(unrestorable)) {
  test(`restore writes nothing: ${name}`, async () => {
    let broken = false;
    const w = world({
      brokenNewRoute: true,
      onBrokenRoute: (self) => { broken = true; if (after) self.deployed = clone(after); },
      deploymentsDown: () => Boolean(down) && broken,
    });
    await run(w, async (ctx) => {
      await assert.rejects(full(ctx), /덮어쓰지 않음, 수동 복원 필요/);
      await assert.rejects(restoreIfNeeded(ctx), /덮어쓰지 않음, 수동 복원 필요/);
    });
    assert.deepEqual(w.wranglerCalls, ['versions upload --no-bundle', `versions deploy ${NEW}@100%`]);
    assert.deepEqual(w.deployed, after ?? [{ version_id: NEW, percentage: 100 }]);
    assert(w.logs.some((l) => l.startsWith('AUTO_RESTORE_OLD=FAILED_MANUAL_RESTORE_REQUIRED')));
    assert(!w.logs.some((l) => l.startsWith('AUTO_RESTORE_OLD=PASS')));
  });
}

test('restore retries a transient lookup failure and then restores OLD', async () => {
  let failures = 0;
  const w = world({
    brokenNewRoute: true,
    onBrokenRoute: (self) => { self.armed = true; },
    deploymentsDown: (self) => self.armed && (failures += 1) <= 2,
  });
  await run(w, (ctx) => assert.rejects(full(ctx), /suno-share/));
  onlyOld(w);
  assert(w.logs.some((l) => l.startsWith('AUTO_RESTORE_OLD=PASS')));
});

test('cancel safety step restores an interrupted activation', async () => {
  const w = world();
  await run(w, async (ctx) => {
    await preflight(ctx);
    const file = join(ctx.stateDir, 'state.json');
    const state = JSON.parse(readFileSync(file, 'utf8'));
    const { writeFileSync } = await import('node:fs');
    w.versions[NEW] = { code: patch(active, moduleSource), bindings: clone(w.settings.bindings), runtime: { compatibility_date: '2026-09-01', compatibility_flags: [] } };
    w.deployed = [{ version_id: NEW, percentage: 100 }];
    writeFileSync(file, JSON.stringify({ ...state, newVersion: NEW, activating: true }));
    writeFileSync(join(ctx.stateDir, 'upload', 'wrangler.json'), '{}');
    assert.equal(await restoreIfNeeded(ctx), 'restored');
  });
  onlyOld(w);
});

// ---------------------------------------------------------------------------
// 버전 응답의 compatibility_flags 생략(빈 목록) 판정
// ---------------------------------------------------------------------------
const omitFlags = (w, id = OLD_VERSION) => { delete w.versions[id].runtime.compatibility_flags; };

test('flags omitted + settings explicit []: preflight and apply pass', async () => {
  const w = world({ afterUpload: (self) => omitFlags(self, NEW) });
  omitFlags(w);
  await run(w, full);
  assert.deepEqual(w.deployed, [{ version_id: NEW, percentage: 100 }]);
  assert(w.logs.some((l) => l.startsWith('COMPAT_FLAGS_EVIDENCE')));
});

test('flags omitted + settings explicit []: restore to OLD passes', async () => {
  const w = world({ brokenNewRoute: true, afterUpload: (self) => omitFlags(self, NEW) });
  omitFlags(w);
  await run(w, (ctx) => assert.rejects(full(ctx), /suno-share/));
  onlyOld(w);
  assert(w.logs.some((l) => l.startsWith('AUTO_RESTORE_OLD=PASS')));
});

test('flags explicit [] matching the manifest needs no settings fallback', async () => {
  const w = world({ versionMeta: { compatibility_flags: [] } });
  await run(w, preflight);
  assert(!w.logs.some((l) => l.startsWith('COMPAT_FLAGS_EVIDENCE')));
});

const omittedStops = {
  '근거 없음(settings 도 생략)': [(w) => { delete w.settings.compatibility_flags; }, /생략 \+ settings 근거 없음/],
  'settings null': [(w) => { w.settings.compatibility_flags = null; }, /타입 오류\(null\)/],
  'settings 타입 오류': [(w) => { w.settings.compatibility_flags = ''; }, /타입 오류\(string\)/],
  'settings 항목 타입 오류': [(w) => { w.settings.compatibility_flags = [1]; }, /타입 오류/],
  'settings 불일치': [(w) => { w.settings.compatibility_flags = ['nodejs_compat']; }, /settings compatibility_flags 불일치/],
  'settings date 불일치': [(w) => { w.settings.compatibility_date = '2026-10-01'; }, /compatibility_date 불일치/],
  '모듈 메타 불일치': [(w) => { w.versionMeta = { compatibility_flags: ['nodejs_compat'] }; }, /모듈 메타 compatibility_flags 불일치/],
  '모듈 메타 null': [(w) => { w.versionMeta = { compatibility_flags: null }; }, /모듈 메타 compatibility_flags 타입 오류/],
};
for (const [name, [mutate, message]] of Object.entries(omittedStops)) {
  test(`flags omitted stops: ${name}`, async () => {
    const w = world();
    omitFlags(w);
    mutate(w);
    await run(w, (ctx) => assert.rejects(preflight(ctx), message));
    assert.deepEqual(w.wranglerCalls, []);
  });
}

test('flags omitted stops when the manifest expects a flag', async () => {
  const w = world();
  omitFlags(w);
  const manifest = { ...loadManifest(), compatibility_flags: ['nodejs_compat'] };
  await run(w, (ctx) => assert.rejects(preflight(ctx), /매니페스트는 비어 있지 않음/), { manifest });
});

// ---------------------------------------------------------------------------
// 같은 버전의 근거 대조: 모듈 메타 date, 버전 응답 ID
// ---------------------------------------------------------------------------
const contradictions = {
  '모듈 메타 date 모순': [{ meta: { compatibility_date: '2025-01-01' } }, /모듈 메타 compatibility_date 불일치/],
  '모듈 메타 date null': [{ meta: { compatibility_date: null } }, /모듈 메타 compatibility_date 타입 오류/],
  '모듈 메타 date 타입 오류': [{ meta: { compatibility_date: 20260901 } }, /모듈 메타 compatibility_date 타입 오류/],
  '버전 응답 ID 가 OTHER': [{ legacy: { id: OTHER } }, /버전 응답 ID 불일치/],
  '버전 응답 ID 누락': [{ legacy: { id: undefined } }, /버전 응답 ID 불일치/],
  '버전 응답 ID null': [{ legacy: { id: null } }, /버전 응답 ID 불일치/],
};
for (const [name, [override, message]] of Object.entries(contradictions)) {
  for (const omitted of [true, false]) {
    const label = `${name} (flags ${omitted ? '생략' : '명시'})`;
    test(`preflight stops before upload: ${label}`, async () => {
      const w = world();
      if (omitted) omitFlags(w);
      Object.assign(w.versions[OLD_VERSION], override);
      await run(w, (ctx) => assert.rejects(full(ctx), message));
      assert.deepEqual(w.wranglerCalls, []);
      onlyOld(w);
    });
    test(`no activation after upload: ${label}`, async () => {
      const w = world({ afterUpload: (self) => { if (omitted) omitFlags(self, NEW); Object.assign(self.versions[NEW], override); } });
      if (omitted) omitFlags(w);
      await run(w, (ctx) => assert.rejects(full(ctx), message));
      assert.deepEqual(w.wranglerCalls, ['versions upload --no-bundle']);
      onlyOld(w);
    });
  }
}

test('flags omitted + matching module meta date: preflight and apply pass', async () => {
  const meta = { compatibility_date: '2026-09-01' };
  const w = world({ afterUpload: (self) => { omitFlags(self, NEW); self.versions[NEW].meta = meta; } });
  omitFlags(w);
  w.versions[OLD_VERSION].meta = meta;
  await run(w, full);
  assert.deepEqual(w.deployed, [{ version_id: NEW, percentage: 100 }]);
});

// ---- 업로드 뒤 settings.annotations (Run 52183510891) ----
const BEFORE = { 'workers/message': 'earlier-note', 'workers/triggered_by': 'upload' };
const AFTER = { 'workers/message': UPLOAD_MESSAGE, 'workers/triggered_by': 'version_upload' };
const annotated = (before, after, extra = {}) => {
  const w = world({ afterUpload: (x) => { if (after === undefined) delete x.settings.annotations; else x.settings.annotations = clone(after); }, ...extra });
  if (before !== undefined) w.settings.annotations = clone(before);
  return w;
};

const acceptedAnnotations = {
  'message·triggered_by 변경': [BEFORE, AFTER],
  '기존 tag 가 사라짐': [{ ...BEFORE, 'workers/tag': 'v1' }, AFTER],
  '기존 annotations 없음': [undefined, AFTER],
  '변화 없음': [AFTER, AFTER],
};
for (const [name, [before, after]] of Object.entries(acceptedAnnotations)) {
  test(`upload annotations accepted: ${name}`, async () => {
    const w = annotated(before, after);
    await run(w, full);
    assert.deepEqual(w.deployed, [{ version_id: NEW, percentage: 100 }]);
    assert(!w.logs.join().includes('earlier-note'));
  });
}

const rejectedAnnotations = {
  '다른 message': [BEFORE, { ...AFTER, 'workers/message': 'someone else' }, /annotations\.workers\/message/],
  'message 없음': [BEFORE, { 'workers/triggered_by': 'version_upload' }, /annotations\.workers\/message/],
  'triggered_by 만 변경': [BEFORE, { ...BEFORE, 'workers/triggered_by': 'secret' }, /annotations\.workers\/message/],
  'tag 추가': [BEFORE, { ...AFTER, 'workers/tag': 'v2' }, /annotations\.workers\/tag/],
  'tag 변경': [{ ...BEFORE, 'workers/tag': 'v1' }, { ...AFTER, 'workers/tag': 'v2' }, /annotations\.workers\/tag/],
  'triggered_by 없음': [BEFORE, { 'workers/message': UPLOAD_MESSAGE }, /annotations\.workers\/triggered_by/],
  'triggered_by 빈 값': [BEFORE, { ...AFTER, 'workers/triggered_by': '' }, /annotations\.workers\/triggered_by/],
  'triggered_by 타입 오류': [BEFORE, { ...AFTER, 'workers/triggered_by': 1 }, /annotations\.workers\/triggered_by/],
  '모르는 키': [BEFORE, { ...AFTER, 'workers/alias': 'x' }, /annotations\.workers\/alias/],
  'annotations null': [BEFORE, null, /\[annotations\]/],
  'annotations 배열': [BEFORE, [], /\[annotations\]/],
  'annotations 문자열': [BEFORE, 'x', /\[annotations\]/],
  'annotations 삭제': [BEFORE, undefined, /annotations\.workers\/message/],
};
for (const [name, [before, after, message]] of Object.entries(rejectedAnnotations)) {
  test(`no activation after upload: annotations ${name}`, async () => {
    const w = annotated(before, after);
    await run(w, (ctx) => assert.rejects(full(ctx), message));
    onlyOld(w);
    assert.deepEqual(w.wranglerCalls, ['versions upload --no-bundle']);
  });
}

test('allowed annotations never hide another setting change', async () => {
  const w = world({ afterUpload: (x) => { x.settings.annotations = clone(AFTER); x.settings.logpush = true; } });
  w.settings.annotations = clone(BEFORE);
  await run(w, (ctx) => assert.rejects(full(ctx), /설정이 보존되지 않음: \[logpush\]/));
  assert.deepEqual(w.wranglerCalls, ['versions upload --no-bundle']);
});

test('annotations change before upload stops with no write', async () => {
  const w = annotated(BEFORE, AFTER);
  await run(w, async (ctx) => {
    await preflight(ctx);
    w.settings.annotations = clone(AFTER);
    await assert.rejects(apply(ctx), /설정이 보존되지 않음: \[annotations\]/);
  });
  assert.deepEqual(w.wranglerCalls, []);
});

test('post check failure with upload annotations still restores OLD and reports PASS', async () => {
  const w = annotated(BEFORE, AFTER, { brokenNewRoute: true });
  await run(w, (ctx) => assert.rejects(full(ctx), /suno-share/));
  onlyOld(w);
  assert(w.logs.some((l) => l.startsWith('AUTO_RESTORE_OLD=PASS')));
});

test('unknown annotation after activation fails the post check and writes OLD back', async () => {
  const w = annotated(BEFORE, AFTER, { deployFailure: (x, id) => { if (id === NEW) x.settings.annotations['workers/alias'] = 'x'; return null; } });
  await run(w, (ctx) => assert.rejects(full(ctx), /workers\/alias/));
  onlyOld(w);
  assert(w.logs.some((l) => l.startsWith('AUTO_RESTORE_OLD=FAILED_MANUAL_RESTORE_REQUIRED')));
});

// 형식 검사는 변화 여부와 무관하다. 업로드 전부터 잘못된 값은 preflight 에서 쓰기 0 으로 중단한다.
const malformed = {
  'null': [null, null],
  '배열': [[], []],
  '문자열': ['x', 'x'],
  '숫자형 triggered_by 유지': [{ ...BEFORE, 'workers/triggered_by': 7 }, { ...AFTER, 'workers/triggered_by': 7 }],
  '객체 tag 삭제': [{ ...BEFORE, 'workers/tag': {} }, AFTER],
  '숫자 tag 유지': [{ ...BEFORE, 'workers/tag': 1 }, { ...AFTER, 'workers/tag': 1 }],
  '숫자 message': [{ ...BEFORE, 'workers/message': 1 }, AFTER],
  '공백 triggered_by': [{ ...BEFORE, 'workers/triggered_by': '  ' }, AFTER],
};
for (const [name, [before, after]] of Object.entries(malformed)) {
  test(`preflight stops before upload: annotations ${name}`, async () => {
    const w = annotated(before, after);
    await run(w, (ctx) => assert.rejects(full(ctx), /annotations 형식 오류/));
    onlyOld(w);
    assert.deepEqual(w.wranglerCalls, []);
    assert(!w.logs.join().includes('PREFLIGHT=PASS'));
  });

  test(`no activation after upload: annotations 업로드 뒤 비정상 ${name}`, async () => {
    // 업로드 전은 정상, 업로드 뒤에만 비정상 값이 나타난다.
    const bad = after === AFTER ? before : after;
    const w = annotated(BEFORE, bad);
    await run(w, (ctx) => assert.rejects(full(ctx), /annotations/));
    onlyOld(w);
    assert.deepEqual(w.wranglerCalls, ['versions upload --no-bundle']);
  });
}

test('unchanged malformed annotations never count as preserved', () => {
  for (const annotations of [null, [], { 'workers/tag': {} }]) {
    assert.throws(() => assertSettingsPreserved({ annotations, bindings: [] }, { annotations, bindings: [] }, { afterUpload: true }), /형식 오류/);
  }
});

// ---------------------------------------------------------------------------
// 실행 차단
// ---------------------------------------------------------------------------
const goodEnv = { GITHUB_REF: 'refs/heads/main', MODE: 'apply', CONFIRM: CONFIRM.apply, APPROVAL_COMMENT_ID: '8128329826', GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 't' };
function github(over = {}) {
  const data = {
    '/issues/comments/8128329826': { issue_url: 'https://api.github.com/repos/o/r/issues/1604', user: { login: 'andrawing1212' }, body: `승인\r\n${APPROVAL_PREFIX}${CONFIRM.apply}\r\n` },
    '/environments/production-media-worker': { protection_rules: [{ type: 'required_reviewers', reviewers: [{}] }], deployment_branch_policy: { custom_branch_policies: true } },
    '/environments/production-media-worker/deployment-branch-policies': { total_count: 1, branch_policies: [{ name: 'main', type: 'branch' }] },
    ...over,
  };
  return async (url) => {
    const path = new URL(url).pathname.replace('/repos/o/r', '');
    return data[path] ? Response.json(data[path]) : Response.json({}, { status: 404 });
  };
}

test('guard passes only with every condition', async () => {
  await guard({ env: goodEnv, fetchImpl: github(), log() {} });
});

test('guard blocks candidate branches before any API call', async () => {
  for (const ref of ['refs/heads/orchestrator/x', 'refs/tags/main', 'refs/pull/1/merge', undefined]) {
    await assert.rejects(guard({ env: { ...goodEnv, GITHUB_REF: ref }, fetchImpl: () => assert.fail('no call') }), /main/);
  }
});

test('guard blocks wrong confirmation, approval comment or environment protection', async () => {
  const c = '/issues/comments/8128329826';
  const e = '/environments/production-media-worker';
  const base = { issue_url: '/issues/1604', user: { login: 'andrawing1212' }, body: APPROVAL_PREFIX + CONFIRM.apply };
  const cases = [
    [{ CONFIRM: 'yes' }, {}], [{ CONFIRM: CONFIRM['dry-run'] }, {}], [{ APPROVAL_COMMENT_ID: '' }, {}], [{ APPROVAL_COMMENT_ID: '1234567' }, {}],
    [{}, { [c]: { ...base, issue_url: '/issues/2356' } }],
    [{}, { [c]: { ...base, user: { login: 'someone' } } }],
    [{}, { [c]: { ...base, body: `확인 문구는 ${CONFIRM.apply} 입니다` } }],
    [{}, { [e]: { protection_rules: [], deployment_branch_policy: null } }],
    [{}, { [e]: undefined }],
    ...[
      {}, { total_count: 0, branch_policies: [] }, { total_count: 1, branch_policies: [] },
      { total_count: 2, branch_policies: [{ name: 'main', type: 'branch' }, { name: '*', type: 'branch' }] },
      { total_count: 2, branch_policies: [{ name: 'main', type: 'branch' }] },
      { branch_policies: [{ name: 'main', type: 'branch' }] },
      { total_count: '1', branch_policies: [{ name: 'main', type: 'branch' }] },
      { total_count: 1, branch_policies: [{ name: 'main' }] },
      { total_count: 1, branch_policies: [{ name: 'main', type: 'tag' }] },
      { total_count: 1, branch_policies: [{ name: 'release', type: 'branch' }] },
    ].map((body) => [{}, { [`${e}/deployment-branch-policies`]: body }]),
  ];
  for (const [env, data] of cases) {
    await assert.rejects(guard({ env: { ...goodEnv, ...env }, fetchImpl: github(data), log() {} }), undefined, JSON.stringify([env, data]));
  }
});

test('workflow is manual only, ref gated and environment protected', () => {
  const yml = lf('../.github/workflows/media-worker-suno-share-exact-patch.yml');
  const on = yml.slice(yml.indexOf('\non:\n') + 1, yml.indexOf('\npermissions:'));
  assert.deepEqual(on.match(/^  \S.*$/gm), ['  workflow_dispatch:']);
  assert.match(yml, /\n  patch:\n    needs: guard\n    if: github\.ref == 'refs\/heads\/main'\n/);
  assert.match(yml, /\n    environment: production-media-worker\n/);
  assert.deepEqual([...new Set(yml.match(/secrets\.[A-Z_]+/g))], ['secrets.CLOUDFLARE_MEDIA_WORKER_TOKEN']);
  assert(!/FIREBASE_SERVICE_ACCOUNT|wrangler(\.js)?"? deploy\b|: write/.test(yml));
});

// ---------------------------------------------------------------------------
// 기존 비활성 후보 재사용 (업로드 없음)
// ---------------------------------------------------------------------------
const CAND = CANDIDATE_VERSION;
const NOTE = { 'workers/message': UPLOAD_MESSAGE, 'workers/triggered_by': 'version_upload' };
/** 업로드가 끝난 뒤의 상태: 후보는 최신·비활성, settings 는 후보의 annotations 를 반영. */
function reusable(overrides = {}) {
  const w = world(overrides);
  w.versions[CAND] = {
    code: patch(active, moduleSource), bindings: clone(w.versions[OLD_VERSION].bindings),
    runtime: { compatibility_date: '2026-09-01', compatibility_flags: [] }, meta: { annotations: clone(NOTE) },
  };
  w.settings.annotations = clone(NOTE);
  w.uploads = [{ id: CAND, number: 7 }, { id: OLD_VERSION, number: 6 }];
  return w;
}
const reuse = async (ctx) => { await preflightReuse(ctx); await activate(ctx); };
const activateOnly = [`versions deploy ${CAND}@100%`];

test('reuse: preflight is read only, activate deploys the candidate without upload', async () => {
  const w = reusable();
  await run(w, async (ctx) => {
    await preflightReuse(ctx);
    assert.deepEqual(w.wranglerCalls, []);
    await activate(ctx);
    assert.equal(await restoreIfNeeded(ctx), 'not-needed');
  });
  assert.deepEqual(w.deployed, [{ version_id: CAND, percentage: 100 }]);
  assert.deepEqual(w.wranglerCalls, activateOnly);
});

const meta = (w) => w.versions[CAND].meta.annotations;
const reuseStops = {
  '다른 활성 버전': (w) => { w.deployed = [{ version_id: OTHER, percentage: 100 }]; },
  '후보가 이미 활성': (w) => { w.deployed = [{ version_id: CAND, percentage: 100 }]; },
  '분할 트래픽': (w) => { w.deployed = [{ version_id: OLD_VERSION, percentage: 90 }, { version_id: CAND, percentage: 10 }]; },
  'OLD 모듈 SHA 불일치': (w) => { w.versions[OLD_VERSION].code += '\n'; },
  '후보 모듈 SHA 불일치': (w) => { w.versions[CAND].code += '\n'; },
  '후보 binding 불일치': (w) => { w.versions[CAND].bindings.pop(); },
  '후보 compatibility date': (w) => { w.versions[CAND].runtime.compatibility_date = '2026-10-01'; },
  '후보 compatibility flags': (w) => { w.versions[CAND].runtime.compatibility_flags = ['nodejs_compat']; },
  '더 새 업로드 존재': (w) => { w.uploads.unshift({ id: OTHER, number: 8 }); },
  '목록 첫 항목이 최대 번호가 아님': (w) => { w.uploads.push({ id: OTHER, number: 8 }); },
  '목록에 후보 없음': (w) => { w.uploads.shift(); },
  '빈 버전 목록': (w) => { w.uploads = []; },
  '버전 번호 미확인': (w) => { delete w.uploads[0].number; },
  'settings annotations 없음': (w) => { delete w.settings.annotations; },
  '후보 annotations 없음': (w) => { delete w.versions[CAND].meta; },
  '후보 message 다름': (w) => { meta(w)['workers/message'] = 'x'; w.settings.annotations['workers/message'] = 'x'; },
  'settings message 다름': (w) => { w.settings.annotations['workers/message'] = 'x'; },
  'triggered_by 불일치': (w) => { w.settings.annotations['workers/triggered_by'] = 'upload'; },
  'settings 에만 tag': (w) => { w.settings.annotations['workers/tag'] = 'v1'; },
  '양쪽에 모르는 키': (w) => { meta(w)['workers/alias'] = 'x'; w.settings.annotations['workers/alias'] = 'x'; },
  '형식 오류': (w) => { meta(w)['workers/triggered_by'] = 1; w.settings.annotations['workers/triggered_by'] = 1; },
  'settings 설정 불일치': (w) => { w.settings.compatibility_date = '2026-10-01'; },
};
for (const [name, mutate] of Object.entries(reuseStops)) {
  test(`reuse preflight stops with no write: ${name}`, async () => {
    const w = reusable();
    mutate(w);
    const before = clone(w.deployed);
    await run(w, (ctx) => assert.rejects(reuse(ctx)));
    assert.deepEqual(w.wranglerCalls, []);
    assert.deepEqual(w.deployed, before);
    assert(!w.logs.join().includes('PREFLIGHT_REUSE=PASS'));
  });
}

const changedBeforeWrite = {
  '더 새 업로드': (w) => { w.uploads.unshift({ id: OTHER, number: 8 }); },
  '설정 변경': (w) => { w.settings.logpush = true; },
  'annotations 변경': (w) => { w.settings.annotations['workers/triggered_by'] = 'upload'; },
  '다른 배포': (w) => { w.deployed = [{ version_id: OTHER, percentage: 100 }]; },
};
for (const [name, mutate] of Object.entries(changedBeforeWrite)) {
  test(`reuse activate stops with no write after preflight: ${name}`, async () => {
    const w = reusable();
    await run(w, async (ctx) => {
      await preflightReuse(ctx);
      mutate(w);
      await assert.rejects(activate(ctx));
    });
    assert.deepEqual(w.wranglerCalls, []);
  });
}

test('reuse and upload paths refuse each other state files', async () => {
  const a = reusable();
  await run(a, async (ctx) => { await preflightReuse(ctx); await assert.rejects(apply(ctx), /preflight 직후가 아님/); });
  assert.deepEqual(a.wranglerCalls, []);
  const b = world();
  await run(b, async (ctx) => { await preflight(ctx); await assert.rejects(activate(ctx), /preflight-reuse 직후가 아님/); });
  assert.deepEqual(b.wranglerCalls, []);
});

test('reuse: post check failure restores OLD without upload', async () => {
  const w = reusable({ brokenNewRoute: true });
  await run(w, (ctx) => assert.rejects(reuse(ctx), /suno-share/));
  onlyOld(w);
  assert.deepEqual(w.wranglerCalls, [...activateOnly, `versions deploy ${OLD_VERSION}@100%`]);
  assert(w.logs.some((l) => l.startsWith('AUTO_RESTORE_OLD=PASS')));
});

test('reuse: any annotations change after activation restores OLD and asks for a human check', async () => {
  const w = reusable({ deployFailure: (x, id) => { if (id === CAND) x.settings.annotations['workers/triggered_by'] = 'deployment'; return null; } });
  await run(w, (ctx) => assert.rejects(reuse(ctx), /annotations/));
  onlyOld(w);
  assert(w.logs.some((l) => l.startsWith('AUTO_RESTORE_OLD=FAILED_MANUAL_RESTORE_REQUIRED')));
});

test('reuse: restore never overwrites an unrelated deployment', async () => {
  const w = reusable({ deployFailure: (x) => { x.deployed = [{ version_id: OTHER, percentage: 100 }]; return { status: 1, output: '' }; } });
  await run(w, (ctx) => assert.rejects(reuse(ctx), /덮어쓰지 않음/));
  assert.deepEqual(w.wranglerCalls, activateOnly);
  assert.equal(w.deployed[0].version_id, OTHER);
});

test('guard requires a separate approval line for the reuse modes', async () => {
  const c = '/issues/comments/8128329826';
  const body = { issue_url: '/issues/1604', user: { login: 'andrawing1212' } };
  for (const mode of ['reuse-dry-run', 'activate']) {
    const env = { ...goodEnv, MODE: mode, CONFIRM: CONFIRM[mode] };
    await guard({ env, fetchImpl: github({ [c]: { ...body, body: APPROVAL_PREFIX + CONFIRM[mode] } }), log() {} });
    await assert.rejects(guard({ env, fetchImpl: github(), log() {} }), /승인 줄/);
  }
  await assert.rejects(guard({ env: { ...goodEnv, MODE: 'constructor' }, fetchImpl: github(), log() {} }), /MODE/);
});

test('workflow runs no upload step in the reuse modes', () => {
  const yml = lf('../.github/workflows/media-worker-suno-share-exact-patch.yml');
  const steps = yml.split('\n      - ');
  const commandsFor = (mode) => steps
    .filter((step) => new RegExp(`if: .*inputs\\.mode == '${mode}'`).test(step))
    .map((step) => /media-worker-suno-share-deploy\.mjs (\S+)/.exec(step)?.[1]);
  assert.deepEqual(commandsFor('activate'), ['preflight-reuse', 'activate', 'restore-if-needed']);
  assert.deepEqual(commandsFor('reuse-dry-run'), ['preflight-reuse']);
  assert.deepEqual(commandsFor('apply'), ['preflight', 'apply', 'restore-if-needed']);
});

// ---- 귀속 불명확·버전 응답 모순 (PR #2361 리뷰 6528364381) ----
const oldMeta = (w, annotations) => { w.versions[OLD_VERSION].meta = { annotations: clone(annotations) }; };
const legacy = (w, id, annotations) => { w.versions[id].legacy = { annotations }; };
const ambiguous = {
  'OLD·후보·settings 모두 일치': [(w) => oldMeta(w, NOTE), /귀속 불명확/],
  'OLD 에도 같은 업로드 문구(triggered_by 만 다름)': [(w) => oldMeta(w, { ...NOTE, 'workers/triggered_by': 'upload' }), /귀속 불명확/],
  'OLD 버전 응답에만 업로드 문구': [(w) => legacy(w, OLD_VERSION, clone(NOTE)), /귀속 불명확/],
  'OLD 응답끼리 모순': [(w) => { oldMeta(w, { 'workers/message': 'a' }); legacy(w, OLD_VERSION, { 'workers/message': 'b' }); }, /OLD 버전 응답끼리 annotations 모순/],
  'OLD annotations 형식 오류': [(w) => legacy(w, OLD_VERSION, null), /OLD annotations 형식 오류/],
  '후보 응답끼리 message 모순': [(w) => legacy(w, CAND, { ...NOTE, 'workers/message': 'other' }), /후보 버전 응답끼리 annotations 모순/],
  '후보 응답끼리 triggered_by 모순': [(w) => legacy(w, CAND, { 'workers/triggered_by': 'upload' }), /후보 버전 응답끼리 annotations 모순/],
  '후보 버전 응답에만 다른 tag': [(w) => legacy(w, CAND, { 'workers/tag': 'v1' }), /annotations 불일치/],
  '후보 버전 응답 annotations 형식 오류': [(w) => legacy(w, CAND, []), /후보 annotations 형식 오류/],
};
for (const [name, [mutate, message]] of Object.entries(ambiguous)) {
  for (const [mode, fn] of [['reuse-dry-run', preflightReuse], ['activate', reuse]]) {
    test(`${mode} stops with no write: ${name}`, async () => {
      const w = reusable();
      mutate(w);
      await run(w, async (ctx) => {
        await assert.rejects(fn(ctx), message);
        assert.equal(await restoreIfNeeded(ctx), 'not-needed');
      });
      assert.deepEqual(w.wranglerCalls, []);
      onlyOld(w);
    });
  }
}

const unambiguous = {
  '후보 두 응답이 같음': (w) => legacy(w, CAND, clone(NOTE)),
  '후보 버전 응답은 일부 키 생략': (w) => legacy(w, CAND, { 'workers/message': UPLOAD_MESSAGE }),
  '후보 버전 응답은 빈 객체': (w) => legacy(w, CAND, {}),
  'OLD 는 다른 문구': (w) => { oldMeta(w, { 'workers/message': 'earlier', 'workers/triggered_by': 'upload' }); legacy(w, OLD_VERSION, { 'workers/message': 'earlier' }); },
};
for (const [name, mutate] of Object.entries(unambiguous)) {
  test(`reuse passes when only the candidate matches: ${name}`, async () => {
    const w = reusable();
    mutate(w);
    await run(w, reuse);
    assert.deepEqual(w.deployed, [{ version_id: CAND, percentage: 100 }]);
    assert.deepEqual(w.wranglerCalls, activateOnly);
  });
}

// ---- 후보 모듈 응답의 number·bindings 모순 (PR #2361 리뷰 6528895917) ----
const meta2 = (w, extra) => Object.assign(w.versions[CAND].meta, extra);
const metaBinding = (w, name, change) => {
  const bindings = clone(w.versions[OLD_VERSION].bindings);
  change(bindings.find((b) => b.name === name), bindings);
  meta2(w, { bindings });
};
const moduleContradictions = {
  'number 가 목록과 다름': [(w) => meta2(w, { number: 6 }), /number 가 버전 목록과 모순/],
  'number null': [(w) => meta2(w, { number: null }), /number 가 버전 목록과 모순/],
  'number 문자열': [(w) => meta2(w, { number: '7' }), /number 가 버전 목록과 모순/],
  'MEDIA 대상 다름': [(w) => metaBinding(w, 'MEDIA', (b) => { b.bucket_name = 'must-never-appear'; }), /binding MEDIA bucket_name 모순/],
  '평문값 다름': [(w) => metaBinding(w, 'ALLOWED_ORIGINS', (b) => { b.text = 'must-never-appear'; }), /binding ALLOWED_ORIGINS text 모순/],
  '타입 다름': [(w) => metaBinding(w, 'MEDIA_SIGNING_SECRET', (b) => { b.type = 'plain_text'; }), /이름·타입 모순/],
  '이름 누락': [(w) => metaBinding(w, 'MEDIA', (b, list) => { list.splice(list.indexOf(b), 1); }), /이름·타입 모순/],
  '추가 binding': [(w) => metaBinding(w, 'MEDIA', (b, list) => { list.push({ name: 'X', type: 'plain_text', text: '1' }); }), /이름·타입 모순/],
  'bindings null': [(w) => meta2(w, { bindings: null }), /binding 목록 형식 오류/],
  '업로드 문구가 버전 응답에만 있음': [(w) => { w.versions[CAND].meta.annotations = {}; legacy(w, CAND, clone(NOTE)); }, /후보 버전 annotations\.workers\/message/],
  '모듈 응답에 없는 triggered_by': [(w) => { delete w.versions[CAND].meta.annotations['workers/triggered_by']; legacy(w, CAND, clone(NOTE)); }, /annotations 불일치/],
};
for (const [name, [mutate, message]] of Object.entries(moduleContradictions)) {
  for (const [mode, fn] of [['reuse-dry-run', preflightReuse], ['activate', reuse]]) {
    test(`${mode} stops with no write: 모듈 응답 ${name}`, async () => {
      const w = reusable();
      mutate(w);
      await run(w, async (ctx) => {
        await assert.rejects(fn(ctx), (e) => message.test(e.message) && !e.message.includes('must-never-appear'));
        assert.equal(await restoreIfNeeded(ctx), 'not-needed');
      });
      assert.deepEqual(w.wranglerCalls, []);
      onlyOld(w);
    });
  }
}

const consistentMeta = {
  'number 일치': (w) => meta2(w, { number: 7 }),
  'bindings 일치': (w) => meta2(w, { bindings: clone(w.versions[OLD_VERSION].bindings) }),
  '값 생략(이름·타입만)': (w) => meta2(w, { bindings: w.versions[OLD_VERSION].bindings.map(({ name, type }) => ({ name, type })) }),
};
for (const [name, mutate] of Object.entries(consistentMeta)) {
  test(`reuse passes with consistent module response: ${name}`, async () => {
    const w = reusable();
    mutate(w);
    await run(w, reuse);
    assert.deepEqual(w.wranglerCalls, activateOnly);
  });
}
