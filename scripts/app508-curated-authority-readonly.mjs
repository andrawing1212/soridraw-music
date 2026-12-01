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


async function schema() {
  // D1 REST uses POST for this one metadata SELECT. No catalog/data mutation.
  const sql = "SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE (tbl_name IN ('tracks','curated_picks','track_stats') AND type IN ('table','index','trigger')) OR (type='trigger' AND (LOWER(sql) LIKE '%curated_picks%' OR LOWER(sql) LIKE '%tracks%')) ORDER BY type,name";
  const response = await fetch(account + '/d1/database/' + canonicalDb + '/query', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({sql}),
  });
  assert(response.ok, 'D1 schema SELECT HTTP ' + response.status);
  const doc = await response.json();
  const rows = doc.result?.[0]?.results;
  assert(doc.success === true && doc.result.length === 1 && doc.result[0].success === true && Array.isArray(rows));
  assert(['tracks','curated_picks','track_stats'].every(name => rows.some(row => row.type === 'table' && row.name === name)));
  console.log('CURATED_SCHEMA=' + JSON.stringify(rows));
}
async function buckets() {
  const list = await get('/r2/buckets?per_page=100');
  assert(Array.isArray(list?.buckets), 'R2 bucket inventory');
  console.log('CURATED_BUCKETS=' + JSON.stringify(list.buckets.map(b => b.name).filter(n => /^soridraw-(?:profile-media|explore)/.test(n))));
}
const results = await Promise.allSettled([schema(), buckets()]);
for (const value of results) if (value.status === 'rejected') console.error(value.reason.message);
assert(results.every(value => value.status === 'fulfilled'), 'read-only preflight evidence incomplete');
