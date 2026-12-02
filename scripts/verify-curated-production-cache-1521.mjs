import assert from 'node:assert/strict';
import ts from 'typescript';
import { acknowledgeCuratedRepair468, confirmCuratedRepair468, drainCuratedRepair468,
  reserveCuratedRepair468 } from '../cloudflare/explore-worker/runtime/curated-projection-repair-468.mjs';

export async function verifyProductionCacheRepair1521(source) {
  const file = ts.createSourceFile('candidate.mjs', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const names = new Set(['dedicatedCuratedBucket1521', 'curatedBucket307',
    'materializeCuratedR2FromBase307', 'runCuratedRepair468']);
  const functions = new Map();
  function visit(node) {
    if ((ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node) || ts.isMethodDeclaration(node))
        && names.has(node.name?.text)) {
      assert(!functions.has(node.name.text), node.name.text);
      functions.set(node.name.text, (ts.isVariableDeclaration(node) ? 'const ' : '') + node.getText(file));
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert.equal(functions.size, names.size);

  const stores = new Map();
  const storage = {
    async get(k) { return structuredClone(stores.get(k)); },
    async put(k, v) { stores.set(k, structuredClone(v)); },
    async delete(k) { stores.delete(k); },
    async transaction(fn) { return fn(this); },
  };
  let clock = 1000;
  const initialTicket = await reserveCuratedRepair468(storage, ['visible'], clock);
  await confirmCuratedRepair468(storage, initialTicket.generation, clock);
  clock += 5000;
  const rows = [
    { track_id: 'visible', is_public: 1, status: 'published', track_title: 'canonical title' },
    { track_id: 'private', is_public: 0, status: 'published', track_title: null },
  ];
  const targets = [];
  let shared = 0;
  let lastDrain;
  function bucket() {
    let etag = 0;
    let value;
    return {
      blocked: false, value: () => value && JSON.parse(value),
      async get() { return value && { etag: String(etag), text: async () => value }; },
      async put(key, next, options) {
        assert.equal(key, 'legacy-key');
        assert(options.onlyIf);
        if (this.blocked) return null;
        if (value) assert.equal(options.onlyIf.etagMatches, String(etag));
        else assert.equal(options.onlyIf.get('If-None-Match'), '*');
        etag += 1;
        value = next;
        return { etag: String(etag) };
      },
    };
  }
  const preview = bucket(), production = bucket();
  production.blocked = true;
  const env = { SORIDRAW_ENVIRONMENT: 'preview', CURATED_PRODUCTION_CACHE_1521: production, EXPLORE_CACHE: preview,
    DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: rows }) }) }) } };
  const prerequisites = {
    SORIDRAW_CURATED_COLLECTION_307: 'soridraw',
    SORIDRAW_CURATED_R2_KEY_307: 'legacy-key',
    curatedWriterShadowEnabled471: () => true,
    curatedSharedWriterEnabled471: () => true,
    clearCuratedEdge307: async (url) => { targets.push(url.hostname); },
    readCanonicalCurated466: async () => rows,
    canonicalCuratedIds466: (items) => items.map(x => x.track_id),
    visibleCuratedIds466: (items) => items.filter(x => x.is_public).map(x => x.track_id),
    drainCuratedRepair468: async (s, fn) => (lastDrain = await drainCuratedRepair468(s, fn, clock)),
    reconcileCuratedShared466: async () => { shared += 1; return { ok: true }; },
    baseWorker: { async fetch(req) {
      assert.equal(new URL(req.url).pathname, '/v1/tracks/visible');
      return Response.json({ data: { track: { id: 'visible', title: 'stale title', likeCount: 7 } } });
    } },
  };
  // Standalone source and the deployed esbuild bundle use different identifiers
  // for the same delegated public-detail Worker.
  prerequisites.preview_entry_default2 = prerequisites.baseWorker;
  const setup = new Function(...Object.keys(prerequisites),
    [...names].slice(0, 3).map(name => functions.get(name) + ';').join('\n')
    + '\nreturn {curatedBucket307, ' + functions.get('runCuratedRepair468') + '};');
  const runner = setup(...Object.values(prerequisites));
  assert.equal(runner.curatedBucket307(env), preview);
  assert.equal(runner.curatedBucket307({ ...env, SORIDRAW_ENVIRONMENT: 'production' }), production);
  const alarm = { env, ctx: { storage }, run: runner.runCuratedRepair468 };

  await alarm.run();
  assert.equal(lastDrain.retrying, true);
  assert.equal(shared, 0);
  assert.equal(production.value(), undefined);
  assert.equal((await confirmCuratedRepair468(storage, initialTicket.generation, clock)).confirmed, true);
  production.blocked = false;
  clock = lastDrain.nextWakeAt ?? clock + 3600000;
  await alarm.run();
  assert.equal(lastDrain.repaired, true);
  assert.equal(shared, 1);
  assert.equal((await acknowledgeCuratedRepair468(storage, initialTicket.generation)).acknowledged, false);
  const cards = production.value().payload.data.items;
  assert.deepEqual(cards.map(x => x.track), [{ id: 'visible', title: 'canonical title', likeCount: 7 }]);
  assert(targets.includes('soridraw-explore-api.andrawing1212.workers.dev'));
}
