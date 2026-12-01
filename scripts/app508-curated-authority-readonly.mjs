import assert from 'node:assert/strict';

const canonicalDb = '217ef5b1-5d80-4f7c-afc7-9e07eb05c06b';
const account = 'https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45';
const token = process.env.CF_TOKEN;
assert(token, 'existing read credential unavailable');

async function get(path) {
  const response = await fetch(account + path, {
    method: 'GET',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  assert(response.ok, 'Cloudflare Worker GET HTTP ' + response.status);
  const payload = await response.json();
  assert(payload.success === true, 'Cloudflare Worker metadata unavailable');
  return payload.result;
}



import { createHash } from 'node:crypto';

const result = await fetch(account + '/r2/buckets?per_page=100', {
  method: 'GET', redirect: 'error', signal: AbortSignal.timeout(20000),
  headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
});
assert(result.ok, 'R2 inventory HTTP ' + result.status);
const payload = await result.json();
const names = payload.result?.buckets?.map(x => x.name);
assert(payload.success && Array.isArray(names) && names.length < 100 &&
    !payload.result?.cursor && !payload.result_info?.cursor &&
    payload.result_info?.is_truncated !== true && payload.result?.is_truncated !== true &&
    Number(payload.result_info?.total_pages ?? 1) === 1, 'R2 inventory pagination unresolved');
const eligible = names.filter(n => /^soridraw-profile-media-[a-z0-9-]+$/.test(n) && n.includes('prod'));
console.log('R2_BUCKET_INVENTORY_COMPLETE=' + names.length + ' APP477_PRODUCTION_MATCHES=' + JSON.stringify(eligible));

const version = '7597cf2c-02ff-44f9-83b3-24a9c1fa3e3e';
const snapshot = await get('/workers/workers/soridraw-explore-api/versions/' + version + '?include=modules');
assert.equal(snapshot.id,version);
const module = snapshot.modules.find(x => x.name === 'production-main.mjs');
const text = Buffer.from(module.content_base64,'base64').toString('utf8');
assert.equal(createHash('sha256').update(text).digest('hex'),'d3ac4acff3dda96da1bb893afe3396d72694bea6209f52e3fe2c5adf9dd94e1c');
const matches = snapshot.modules.map(mod => {
  const body = Buffer.from(mod.content_base64,'base64').toString('utf8');
  return {module:mod.name,
    projectsShared:body.includes('RELEASE_SHARED_LIKE_SCHEDULER') && body.includes('EXPLORE_LIKE_BATCH_SCHEDULER') && body.includes('composeSharedScheduler'),
    routesRepair:body.includes('/curated-repair-468/reserve') && body.includes('/curated-repair-468/ack'),
    composesProduction: /composeSharedScheduler\s*\(\s*[\w$]+\s*\)/.test(body),
  };
});
console.log('PRODUCTION_SCHEDULER_SOURCE=' + JSON.stringify(matches.filter(x => x.projectsShared || x.composesProduction)));
assert(matches.some(x => x.projectsShared && x.routesRepair) && matches.some(x => x.composesProduction), 'scheduler composition unresolved');
