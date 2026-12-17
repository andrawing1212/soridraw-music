import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// Execute the exact outbound proxy function with synthetic Auth, AppCheck and
// Fetch boundaries: never invoke a live endpoint or charge a model request.
const source = fs.readFileSync('src/services/geminiProxyClient.ts', 'utf8');
const start = source.indexOf('async function generateContentViaFirebase(params: any): Promise<any> {');
const end = source.indexOf('\n}\n', start) + 2;
assert.ok(start >= 0 && end > start, 'outbound proxy function must be located');
const functionSource = source.slice(start, end)
  .replace('async function generateContentViaFirebase(params: any): Promise<any>', 'async function generateContentViaFirebase(params)')
  .replace(/\(error as any\)/g, 'error');

const dependencies = [
  'console', 'auth', 'getFirebaseAppCheckToken', 'normalizeModelRequest',
  'readGeminiAutoModelFallback', 'readGeminiFixedModels',
  'normalizeRequestedModelChain', 'getPreFilteredCooldownSkips',
  'resolveAdaptiveSmallRepair', 'resolveLatencyModelChain', 'getGeminiModelCooldown',
  'avoidConcurrentModelProbe', 'dedupeModelSkips', 'recordGeminiAuditModelSkips',
  'acquireClientModelInFlight', 'fetch', 'CLOUD_FUNCTIONS_BASE_URL',
  'resolveGeminiFunctionName', 'GEMINI_LATENCY_POLICY', 'GEMINI_THINKING_POLICY',
  'getServerCooldownSkips', 'recordSessionModelOutcomes',
  'recordSlowSuccessModels', 'normalizeProxyError',
];
const factory = new Function(...dependencies, functionSource + '\nreturn generateContentViaFirebase;');

async function runCase({ auto, fixed = ['gemini-3.8-flash'], context = 'generateSong', cooldown = null }) {
  const outbound = [];
  const boundary = {
    console: { info() {}, warn() {} },
    auth: { currentUser: { uid: 'synthetic-user', async getIdToken() { return 'fake-token'; } } },
    async getFirebaseAppCheckToken() { return null; },
    normalizeModelRequest: (params) => ({ ...params }),
    readGeminiAutoModelFallback: () => auto,
    readGeminiFixedModels: () => fixed,
    normalizeRequestedModelChain: (meta, params) => [params.model, ...(meta.modelChain || [])],
    getPreFilteredCooldownSkips: () => [],
    resolveAdaptiveSmallRepair: () => null,
    resolveLatencyModelChain: (meta, params) => [params.model, ...(meta.modelChain || [])],
    getGeminiModelCooldown: (model) => typeof cooldown === 'function' ? cooldown(model) : cooldown,
    avoidConcurrentModelProbe: (models) => ({ modelChain: models, skips: [] }),
    dedupeModelSkips: (skips) => skips,
    recordGeminiAuditModelSkips() {},
    acquireClientModelInFlight: () => () => {},
    async fetch(url, options) {
      assert.equal(url, 'https://example.invalid/mock-function');
      outbound.push(JSON.parse(options.body));
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        async json() { return { ok: true, text: '{}' }; },
      };
    },
    CLOUD_FUNCTIONS_BASE_URL: 'https://example.invalid',
    resolveGeminiFunctionName: () => 'mock-function',
    GEMINI_LATENCY_POLICY: 'bounded-v1',
    GEMINI_THINKING_POLICY: 'synthetic-only',
    getServerCooldownSkips: () => [],
    recordSessionModelOutcomes() {},
    recordSlowSuccessModels() {},
    normalizeProxyError: () => new Error('unexpected proxy failure'),
  };
  const generate = factory(...dependencies.map((key) => boundary[key]));
  const params = {
    model: 'gemini-3.7-flash',
    __soridrawMeta: {
      context,
      modelChain: ['gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'],
    },
  };
  return { outbound, promise: generate(params) };
}

for (const context of [
  'generateSong', 'generateSong v2', 'generateSongCompactFallback',
  'languageMixLockedWholeRewrite', 'smallRepair',
]) {
  test('manual singleton is authoritative for ' + context, async () => {
    const { outbound, promise } = await runCase({ auto: false, context });
    await promise;
    assert.equal(outbound.length, 1);
    assert.deepEqual(outbound[0].modelChain, ['gemini-3.8-flash']);
    assert.equal(outbound[0].request.model, 'gemini-3.8-flash');
  });
}

test('fixed-model daily exhaustion makes zero outbound calls', async () => {
  const { outbound, promise } = await runCase({
    auto: false,
    cooldown: { reason: 'daily_quota_exhausted', remainingMs: 60_000 },
  });
  await assert.rejects(promise, (error) => error.status === 429 && /GEMINI_RATE_LIMITED/.test(error.message));
  assert.equal(outbound.length, 0);
});

test('automatic mode does not inherit the remembered manual model', async () => {
  const { outbound, promise } = await runCase({ auto: true });
  await promise;
  assert.equal(outbound.length, 1);
  assert.equal(outbound[0].request.model, 'gemini-3.7-flash');
  assert.ok(outbound[0].modelChain.length > 1);
});

test('ordered manual selection is authoritative across all paths', async () => {
  const fixed = ['gemini-3.1-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'];
  for (const context of ['generateSong', 'generateSong v2', 'generateSongCompactFallback', 'languageMixLockedWholeRewrite', 'smallRepair']) {
    const { outbound, promise } = await runCase({ auto: false, fixed, context });
    await promise;
    assert.equal(outbound.length, 1);
    assert.deepEqual(outbound[0].modelChain, fixed);
    assert.equal(outbound[0].request.model, fixed[0]);
  }
});
test('manual daily exhausted model skips to the next selected model only', async () => {
  const fixed = ['gemini-3.1-flash-lite', 'gemini-3.6-flash'];
  const { outbound, promise } = await runCase({ auto: false, fixed, cooldown: model => model === fixed[0] ? {reason:'daily_quota_exhausted'} : null });
  await promise;
  assert.deepEqual(outbound[0].modelChain, [fixed[1]]);
  assert.equal(outbound[0].request.model, fixed[1]);
});
test('all ordered manual models exhausted makes zero outbound calls', async () => {
  const { outbound, promise } = await runCase({ auto:false, fixed:['gemini-3.1-flash-lite','gemini-3.6-flash'], cooldown:{reason:'daily_quota_exhausted'} });
  await assert.rejects(promise, error => error.status === 429);
  assert.equal(outbound.length,0);
});
test('profile hydration and UI keep ordered local selection and disabled Hydrogen', () => {
  const prefs = fs.readFileSync('src/services/geminiModelPreferences.ts', 'utf8');
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  const myPage = fs.readFileSync('src/pages/MyPage.tsx', 'utf8');
  assert.ok(prefs.includes("'generationPreferences.fixedModels': entry.target.models"));
  assert.ok(app.includes('hydrateGeminiSelection(currentUser.uid, data.generationPreferences, isServerSnapshot && !docSnap.metadata.hasPendingWrites)'));
  assert.ok(app.includes('hydrateGeminiSelection(currentUser.uid, cachedUserProfileForRefresh.generationPreferences, false)'));
  assert.ok(myPage.includes('selected && current.models.length === 1'));
  assert.ok(myPage.includes("join(' → ')"));
  assert.ok(myPage.includes("name: 'Gemini 4 Hydrogen · 호환성 확인 후 제공', ready: false"));
  assert.ok(!myPage.includes('설정 저장 중…'));
});
