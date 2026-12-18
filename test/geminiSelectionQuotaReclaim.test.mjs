import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

// Real geminiModelPreferences + soridrawPersistentCache code, with Firebase
// stubbed and a localStorage that throws QuotaExceededError past a byte cap.
const root = fileURLToPath(new URL('..', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'gemini-quota-'));
const stubFirebase = join(dir, 'firebase.js');
const stubFirestore = join(dir, 'firestoreMeasured.js');
writeFileSync(stubFirebase, 'export const auth = { currentUser: { uid: "u1" } }; export const db = {};');
writeFileSync(stubFirestore, 'export const writes = []; export const doc = (...a) => a.join("/"); export const updateDoc = async (ref, data) => { writes.push([ref, data]); };');
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export * from ${JSON.stringify(join(root, 'src/services/geminiModelPreferences.ts'))};\nexport { writes } from ${JSON.stringify(stubFirestore)};`);
const out = join(dir, 'bundle.mjs');
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'neutral', outfile: out, logLevel: 'silent',
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /\/firebase$/ }, () => ({ path: stubFirebase }));
    b.onResolve({ filter: /firestoreMeasured$/ }, () => ({ path: stubFirestore }));
  } }],
});

class QuotaStorage {
  constructor(cap) { this.cap = cap; this.m = new Map(); }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  removeItem(k) { this.m.delete(k); }
  size() { let n = 0; for (const [k, v] of this.m) n += k.length + v.length; return n; }
  setItem(k, v) {
    const prev = this.m.has(k) ? k.length + this.m.get(k).length : 0;
    if (this.size() - prev + k.length + String(v).length > this.cap) {
      const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e;
    }
    this.m.set(k, String(v));
  }
}

const envelope = (sourceType, extra = {}) => JSON.stringify({ environment: 'production', sourceType, dirty: false, pendingMutationId: null, data: 'x'.repeat(4000), ...extra });

const setup = async (seed) => {
  const storage = new QuotaStorage(20000);
  for (const [k, v] of Object.entries(seed)) storage.m.set(k, v);
  globalThis.window = { localStorage: storage, location: { hostname: 'soridraw.com' }, dispatchEvent() {} };
  globalThis.CustomEvent = class { constructor(t, i) { this.type = t; this.detail = i?.detail; } };
  const mod = await import(pathToFileURL(out).href + '?t=' + Math.random());
  return { storage, mod };
};

const P = 'soridraw_cache_envelope_v1:production:u1:';

test('full storage: pending model choice is saved after dropping clean Explore feed/search caches only', async () => {
  const seed = {
    [P + 'feed']: envelope('explore_feed'),
    [P + 'search']: envelope('explore_search'),
    [P + 'like-outbox']: envelope('explore_like_outbox'),
    [P + 'dirty-feed']: envelope('explore_feed', { dirty: true }),
    'soridraw_favorites_cache_u1': 'y'.repeat(3600),
  };
  const { storage, mod } = await setup(seed);
  assert.throws(() => storage.setItem('probe', 'z'.repeat(500)));
  mod.stageGeminiSelection('u1', { auto: false, models: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] });
  const pending = storage.getItem('soridraw.geminiSelectionPending.v2.u1');
  assert.ok(pending, 'pending intent must be durable');
  assert.deepEqual(JSON.parse(pending).target.models, ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
  assert.equal(mod.readGeminiSelectionError('u1'), null);
  assert.equal(storage.getItem(P + 'feed'), null);
  assert.equal(storage.getItem(P + 'search'), null);
  assert.ok(storage.getItem(P + 'like-outbox'), 'like outbox must survive');
  assert.ok(storage.getItem(P + 'dirty-feed'), 'dirty envelope must survive');
  assert.ok(storage.getItem('soridraw_favorites_cache_u1'), 'Music Note cache must survive');
});

test('nothing disposable: keeps existing error behaviour and removes nothing', async () => {
  const seed = { [P + 'like-outbox']: envelope('explore_like_outbox'), [P + 'x']: envelope('explore_like_outbox'), [P + 'y']: envelope('explore_follow'), [P + 'z']: envelope('explore_follow'), big: 'q'.repeat(3500) };
  const { storage, mod } = await setup(seed);
  const before = storage.length;
  mod.stageGeminiSelection('u1', { auto: false, models: ['gemini-3.1-flash-lite'] });
  assert.equal(storage.getItem('soridraw.geminiSelectionPending.v2.u1'), null);
  assert.match(mod.readGeminiSelectionError('u1') || '', /미저장 설정/);
  assert.equal(storage.length, before);
});

test('storage with room: no cache is reclaimed', async () => {
  const { storage, mod } = await setup({ [P + 'feed']: envelope('explore_feed') });
  mod.stageGeminiSelection('u1', { auto: false, models: ['gemini-3.1-flash-lite'] });
  assert.ok(storage.getItem('soridraw.geminiSelectionPending.v2.u1'));
  assert.ok(storage.getItem(P + 'feed'));
});
