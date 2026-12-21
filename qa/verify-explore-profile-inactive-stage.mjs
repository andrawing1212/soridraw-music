// Offline only. The success fixture tests the protocol, never satisfies the live inventory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { patchCore, compose, stage } from './explore-profile-inactive-stage.mjs';
import { ACTIVE_466_PROFILES } from './server-466-like-count-stage-pins.mjs';

const profile = ACTIVE_466_PROFILES.production;
const plan = JSON.parse(readFileSync('scripts/app511-pinned-release-plan.json', 'utf8')).plan.production;
const base = execFileSync('git', ['cat-file', 'blob', '8f800e685b30a035dfc50dabe11db131bf638a22'],
  { maxBuffer: 4000000, encoding: 'utf8' });
const expected = readFileSync('cloudflare/explore-worker/canonical/preview-worker.js', 'utf8');
const original = '227e329c-a1e2-40fb-b7c9-116a490ab3c2';
const candidate = '11111111-1111-1111-1111-111111111111';
const deployment = '0490582f-b454-4133-ab39-4b3644ff3925';
const script = '/scripts/soridraw-explore-api';
const versions = '/workers/soridraw-explore-api/versions/';
const encode = text => Buffer.from(text).toString('base64');

test('097 → 098 reproduces both reviewed deltas and preserves unrelated bytes', () => {
  const before = '// 466 한글 $&\n';
  const after = '\n// unrelated\n';
  assert.ok(patchCore(before + base + after) === before + expected + after);
});
test('missing, changed, duplicate anchors, double patch and invalid JS all fail closed', () => {
  const anchor = 'async function handleProfileMediaBatchUpload248(';
  assert.throws(() => patchCore(base.replace(anchor, '')), /ANCHOR/);
  assert.throws(() => patchCore(base.replace('let baselineBatch251 = null;', 'let baselineBatch251 = 0;')), /ANCHOR/);
  assert.throws(() => patchCore(base + anchor), /ANCHOR/);
  assert.throws(() => patchCore(expected), /ALREADY_PATCHED/);
  assert.throws(() => patchCore(base + '\nconst = ;'), /CORE_SYNTAX/);
});

function fixture(fault) {
  const bindings = plan.proposedBindings.filter(b => b.type === 'inherit')
    .map(b => ({ name: b.name, type: 'plain_text', text: '0' }));
  const modules = profile.inventory.map(m => ({
    name: m.name, content_type: 'application/javascript+module', content_base64: encode(m.name),
  }));
  const live = { id: deployment, versions: [{ version_id: original, percentage: 100 }] };
  const calls = { posts: 0, finalRead: false };
  async function get(path) {
    if (path === script + '/deployments?per_page=1') {
      calls.finalRead = calls.posts > 0;
      if (fault === 'traffic' && calls.posts) live.versions[0].percentage = 90;
      if (fault === 'id') live.id = candidate;
      return { deployments: [live] };
    }
    if (path === script + '/deployments/' + deployment) return live;
    if (path === script + '/settings') return { bindings };
    if (path === script + '/schedules') return [];
    if (path === script + '/versions?per_page=100') return [{ id: original }];
    for (const id of [original, candidate]) {
      if (path === script + '/versions/' + id) {
        const runtime = { compatibility_date: plan.compatibilityDate, compatibility_flags: [] };
        if (id === original) runtime.migration_tag = 'test';
        const copy = structuredClone(bindings);
        if (fault === 'bindings' && id === candidate) copy[0].text = '1';
        return { id, resources: { bindings: copy, script_runtime: runtime, script: { named_handlers: [], handlers: ['fetch'] } } };
      }
      if (path === versions + id + '?include=modules') {
        const copy = structuredClone(id === original ? modules : calls.body.modules);
        if (fault === 'companion' && id === candidate) copy[0].content_base64 = encode('bad');
        if (fault === 'encoding') copy[0].content_base64 += '!';
        return { id, main_module: 'entry.mjs', modules: copy };
      }
    }
    throw Error('unexpected GET');
  }
  async function register(body) {
    calls.posts++;
    calls.body = body;
    if (fault === 'lost') throw Error('lost response');
    return { id: candidate };
  }
  return { get, register, calls };
}
const fakePatch = modules => modules.map(m => m.name === 'production-main.mjs' ? { ...m, content_base64: encode('new') } : m);

test('single inactive registration, inherit only, original and candidate readback', async () => {
  const api = fixture();
  assert.equal(await stage(api, fakePatch), candidate);
  const { body, posts, finalRead } = api.calls;
  assert.equal(posts, 1);
  assert.ok(finalRead);
  assert.equal(body.main_module, 'entry.mjs');
  assert.equal(body.modules.length, 15);
  assert.equal(body.bindings.length, 32);
  for (const b of body.bindings) assert.deepEqual(b, { name: b.name, type: 'inherit', version_id: original });
});
for (const [fault, reason, posts] of [
  ['id', /ACTIVE_DRIFT/, 0], ['encoding', /MODULE_ENCODING/, 0], ['inventory', /ACTIVE_INVENTORY/, 0],
  ['lost', /lost response/, 1], ['companion', /CANDIDATE_DRIFT/, 1],
  ['bindings', /CANDIDATE_DRIFT/, 1], ['traffic', /ACTIVE_DRIFT/, 1],
]) {
  test('stop without retry: ' + fault, async () => {
    const api = fixture(fault);
    await assert.rejects(stage(api, fault === 'inventory' ? compose : fakePatch), reason);
    assert.equal(api.calls.posts, posts);
    if (posts) assert.ok(api.calls.finalRead);
  });
}
