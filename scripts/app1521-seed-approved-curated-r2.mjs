import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';

const account = 'e1a30fc9ef497fda1d34f4ab3dc1da45';
const db = '217ef5b1-5d80-4f7c-afc7-9e07eb05c06b';
const origin = 'https://api.cloudflare.com/client/v4';
const api = origin + '/accounts/' + account;
const token = process.env.CF_TOKEN;
assert(token, 'existing token unavailable');
const sha = value => createHash('sha256').update(value).digest('hex');
const hmac = (key, value) => createHmac('sha256', key).update(value).digest();
const request = (url, opt = {}) => fetch(url, {
  redirect:'error', signal:AbortSignal.timeout(15000),
  headers:{Authorization:'Bearer ' + token, Accept:'application/json', 'Content-Type':'application/json'},
  ...opt,
});
const dedicated = 'soridraw-profile-media-production-curated';
const preview = 'soridraw-profile-media-preview';
const legacy = 'internal/explore/curated-v307/soridraw-40.json';
const production = api+'/workers/scripts/soridraw-explore-api';
const pinned = '7597cf2c-02ff-44f9-83b3-24a9c1fa3e3e';
const flags = ['SORIDRAW_CURATED_WRITER_SHADOW471','SORIDRAW_CURATED_SHARED_V466','SORIDRAW_CURATED_ALL_WRITERS_READY466'];
async function get(url, options) {
  const r=await request(url,options);
  const data=await r.json();
  assert(r.ok && data.success===true,'Cloudflare status '+r.status);
  return data.result;
}
async function tokenId() {
  for (const uri of [api+'/tokens/verify',origin+'/user/tokens/verify']) {
    const r=await request(uri);
    const d=await r.json().catch(()=>null);
    if (r.ok && d?.success && typeof d.result?.id==='string') return d.result.id;
  }
  return null;
}
async function seed(id,bucket,key,body) {
  const endpoint=account+'.r2.cloudflarestorage.com';
  const path='/'+bucket+'/'+key;
  const stamp=new Date().toISOString().replace(/[:-]|\.\d+/g,'');
  const day=stamp.slice(0,8);
  const scope=day+'/auto/s3/aws4_request';
  const signed='content-type;host;if-none-match;x-amz-content-sha256;x-amz-date';
  const payload=sha(body);
  const canonical=['PUT',path,'','content-type:application/json\nhost:'+endpoint+'\nif-none-match:*\nx-amz-content-sha256:'+payload+'\nx-amz-date:'+stamp+'\n',signed,payload].join('\n');
  const signingKey=hmac(hmac(hmac(hmac('AWS4'+sha(token),day),'auto'),'s3'),'aws4_request');
  const signature=hmac(signingKey,['AWS4-HMAC-SHA256',stamp,scope,sha(canonical)].join('\n')).toString('hex');
  const a='AWS4-HMAC-SHA256 Credential='+id+'/'+scope+', SignedHeaders='+signed+', Signature='+signature;
  return (await fetch('https://'+endpoint+path,{method:'PUT', body, redirect:'error', signal:AbortSignal.timeout(15000),
    headers:{Authorization:a,'Content-Type':'application/json','If-None-Match':'*','x-amz-date':stamp,'x-amz-content-sha256':payload}})).status;
}

async function checkPinned() {
  const deploy=await get(production+'/deployments');
  const versions=deploy.deployments[0].versions;
  assert(versions.length===1&&versions[0].version_id===pinned&&versions[0].percentage===100,'PRODUCTION version drift');
  const meta=await get(production+'/versions/'+pinned);
  const settings=await get(production+'/settings');
  assert.equal(meta.id,pinned);
  for(const rows of [meta.resources.bindings,settings.bindings])
    assert(!rows.some(x=>x.name==='CURATED_PRODUCTION_CACHE_1521'||flags.includes(x.name)&&String(x.text??x.value)!=='0'),
      'PRODUCTION curated state drift');
  return {active:meta.resources.bindings,settings:settings.bindings};
}
const base=(bucket,key)=>api+'/r2/buckets/'+bucket+'/objects/'+encodeURIComponent(key);
async function readObject(bucket) {
  const r=await request(base(bucket,legacy));
  assert(r.ok && r.headers.get('etag'), 'R2 object unreadable '+r.status);
  return r.json();
}
async function canonical() {
  const q="SELECT cp.track_id,t.is_public,t.status,t.title FROM curated_picks cp LEFT JOIN tracks t ON t.id=cp.track_id WHERE cp.collection_key='soridraw' AND (cp.starts_at IS NULL OR cp.starts_at<=?) AND (cp.ends_at IS NULL OR cp.ends_at>?) ORDER BY cp.sort_order ASC,cp.updated_at DESC,cp.track_id ASC LIMIT 40";
  const now=Date.now();
  const rb=await get(api+'/d1/database/'+db+'/query',{method:'POST',body:JSON.stringify({sql:q,params:[now,now]})});
  assert(rb.length===1 && rb[0].success===true);
  return rb[0].results;
}
function matches(object,rows) {
  assert.equal(object?.schemaVersion,1);
  assert.equal(object?.collection,'soridraw');
  assert(object.payload?.ok===true && object.payload.data?.collection==='soridraw');
  assert.deepEqual(object.memberIds,rows.map(x=>x.track_id));
  const visible=rows.filter(x=>Number(x.is_public)===1&&String(x.status).toLowerCase()==='published');
  assert.deepEqual(object.payload.data.items.map(x=>[x.track?.id,x.track?.title]),visible.map(x=>[x.track_id,x.title]));
  return visible.length;
}

const {active,settings}=await checkPinned();
const databases=await get(api+'/d1/database?per_page=100');
assert(Array.isArray(databases), 'database inventory');
const rateNames=databases.map(x=>x.name).filter(x=>/rate|throttl/.test(x));
console.log('PROD_RATE_PREFLIGHT='+JSON.stringify({activeType:active.find(b=>b.name==='RATE_DB')?.type??null,
  settingsType:settings.find(b=>b.name==='RATE_DB')?.type??null,
  alternativeBindingNames:active.map(b=>b.name).filter(n=>/RATE/.test(n)), rateNames}));
const [reference, rows, id]=await Promise.all([readObject(preview),canonical(),tokenId()]);
assert(id,'Existing S3 authorization cannot be established');
const visible=matches(reference,rows);
await checkPinned();
const status=await seed(id,dedicated,legacy,JSON.stringify(reference));
assert(status===200||status===412,'conditional seed HTTP '+status);
const [actual,current]=await Promise.all([readObject(dedicated),canonical()]);
assert.equal(matches(actual,current),visible);
console.log('DEDICATED_CURATED_R2='+JSON.stringify({created:status===200,verifiedCount:visible,orderAndTitlesMatch:true,publicReadersUnchanged:true}));
