import assert from 'node:assert/strict';

const account = 'https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45';
const token = process.env.CF_TOKEN;
assert(token, 'existing Cloudflare credential unavailable');
const bucket = 'soridraw-profile-media-production-curated';
const path = '/r2/buckets';
const headers = { Authorization: 'Bearer ' + token, Accept: 'application/json' };
async function request(route, init = {}) {
  const res = await fetch(account + route, { redirect:'error', signal:AbortSignal.timeout(15000), headers,
    ...init });
  const data = await res.json().catch(() => null);
  assert(res.ok && data?.success === true, route.replace(/[?].*/, '') + ' HTTP ' + res.status
    + ' API ' + (data?.errors || []).map(e => Number(e.code)).join(','));
  return data;
}
const list = await request(path + '?per_page=100');
assert(Array.isArray(list.result?.buckets) && list.result.buckets.length < 100 &&
  !list.result?.cursor && !list.result_info?.cursor && list.result_info?.is_truncated !== true
  && list.result?.is_truncated !== true && Number(list.result_info?.total_pages ?? 1) === 1);
if (!list.result.buckets.some(x => x.name === bucket)) {
  await request(path, { method:'POST', headers:{ ...headers, 'Content-Type':'application/json' },
    body:JSON.stringify({ name:bucket, storageClass:'Standard' }) });
  console.log('APP1521_CURATED_BUCKET_CREATED');
}
const meta = (await request(path + '/' + bucket)).result;
assert.equal(meta.name,bucket);
assert.equal(meta.storage_class ?? meta.storageClass,'Standard');
const publicUrl = await request(path + '/' + bucket + '/domains/managed');
assert.equal(publicUrl.result?.enabled,false);
const custom = await request(path + '/' + bucket + '/domains/custom');
const domains = custom.result?.domains ?? custom.result;
assert(Array.isArray(domains) && domains.length === 0);
console.log('APP1521_CURATED_PRIVATE_STANDARD_BUCKET_VERIFIED=' + bucket);
