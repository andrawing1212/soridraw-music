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
const stages = [
  ['preview','soridraw-explore-preview','46ee1e86-19a4-4ddc-966d-1f65704606ea','soridraw-profile-media-preview'],
  ['test','soridraw-explore-test','b76770b7-eb12-44f3-b693-2fb3b8471b3c','soridraw-profile-media-test'],
  ['production','soridraw-explore-api','7597cf2c-02ff-44f9-83b3-24a9c1fa3e3e','soridraw-profile-media'],
];
const flags = ['SORIDRAW_CURATED_WRITER_SHADOW471','SORIDRAW_CURATED_SHARED_V466','SORIDRAW_CURATED_ALL_WRITERS_READY466'];
const legacy = 'internal/explore/curated-v307/soridraw-40.json';
const shared = 'internal/explore/shared-curated-v466/soridraw-40.json';
const dedicated = 'soridraw-profile-media-production-curated';
async function read(url, options) {
  const r=await request(url,options);
  const j=await r.json();
  assert(r.ok && j.success===true, 'Cloudflare status ' + r.status);
  return j.result;
}
async function checkWorker([name, worker, pin]) {
  const base=api+'/workers/scripts/'+worker;
  const d=await read(base+'/deployments');
  const v=d.deployments[0].versions;
  assert(v.length===1 && v[0].percentage===100 && v[0].version_id===pin, name+' active drift');
  const meta=await read(base+'/versions/'+pin);
  const b=Object.fromEntries(meta.resources.bindings.map(x=>[x.name,x]));
  assert.equal(b.SORIDRAW_ENVIRONMENT?.text,name);
  assert.equal(b.DB?.id??b.DB?.database_id??b.DB?.uuid, db);
  assert(flags.every(x=>!b[x] || String(b[x].text??b[x].value)==='0'), name+' flags');
  assert.equal(b.RATE_DB?.type,'d1',name+' RATE_DB');
  const repair=b[name==='production'?'RELEASE_SHARED_LIKE_SCHEDULER':'EXPLORE_LIKE_BATCH_SCHEDULER'];
  console.log('LIVE_WRITER_PREFLIGHT='+JSON.stringify({name, flagsOff:true,
    className:repair?.class_name??null, owner:repair?.script_name??null, namespacePresent:Boolean(repair?.namespace_id)}));
}
async function catalog() {
  const run=sql=>read(api+'/d1/database/'+db+'/query',{method:'POST',body:JSON.stringify({sql})});
  const sql="SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE (tbl_name IN ('tracks','curated_picks','track_stats') AND type IN ('table','index','trigger')) OR (type='trigger' AND (LOWER(sql) LIKE '%curated_picks%' OR LOWER(sql) LIKE '%tracks%')) ORDER BY type,name";
  const rs=await run(sql);
  assert.equal(sha(JSON.stringify(rs[0].results)+'\n'),'7b3f779af0fe97dc96e1ae09bb775832dbcd97c3e74d38bf405d748277b9881d','production catalog drift');
  console.log('CANONICAL_CATALOG_PRISTINE=YES');
  const now=Date.now();
  const q="SELECT cp.track_id,cp.updated_at,cp.curator_role,cp.sort_order,cp.starts_at,cp.ends_at,t.title FROM curated_picks cp JOIN tracks t ON t.id=cp.track_id WHERE cp.collection_key='soridraw' AND t.is_public=1 AND LOWER(t.status)='published' AND (cp.starts_at IS NULL OR cp.starts_at<="+now+") AND (cp.ends_at IS NULL OR cp.ends_at>"+now+") ORDER BY cp.sort_order ASC,cp.updated_at DESC,cp.track_id ASC LIMIT 40";
  return (await run(q))[0].results;
}
async function tokenId() {
  for (const uri of [api+'/tokens/verify',origin+'/user/tokens/verify']) {
    const r=await request(uri);
    const d=await r.json().catch(()=>null);
    if (r.ok && d?.success && typeof d.result?.id==='string') return d.result.id;
  }
  return null;
}
async function s3Head(id,bucket,key) {
  const endpoint=account+'.r2.cloudflarestorage.com';
  const path='/'+bucket+'/'+key;
  const stamp=new Date().toISOString().replace(/[:-]|\.\d+/g,'');
  const day=stamp.slice(0,8);
  const scope=day+'/auto/s3/aws4_request';
  const signed='host;x-amz-content-sha256;x-amz-date';
  const payload=sha('');
  const canonical=['HEAD',path,'','host:'+endpoint+'\nx-amz-content-sha256:'+payload+'\nx-amz-date:'+stamp+'\n',signed,payload].join('\n');
  const signingKey=hmac(hmac(hmac(hmac('AWS4'+sha(token),day),'auto'),'s3'),'aws4_request');
  const signature=hmac(signingKey,['AWS4-HMAC-SHA256',stamp,scope,sha(canonical)].join('\n')).toString('hex');
  const a='AWS4-HMAC-SHA256 Credential='+id+'/'+scope+', SignedHeaders='+signed+', Signature='+signature;
  return (await fetch('https://'+endpoint+path,{method:'HEAD', redirect:'error', signal:AbortSignal.timeout(15000),
    headers:{Authorization:a,'x-amz-date':stamp,'x-amz-content-sha256':payload}})).status;
}
const writeInputs=[...stages.map(([n,w,p,b])=>[n,b,legacy]), ['dedicated',dedicated,legacy], ['shared','soridraw-profile-media',shared]];
const work=await Promise.allSettled([
  ...stages.map(checkWorker),
  (async()=>{
    const canonical=await catalog();
    const compact=rows=>JSON.stringify(rows.map(x=>[x.track_id,x.title]));
    console.log('CANONICAL_VISIBLE='+canonical.length);
    await Promise.all(writeInputs.map(async ([name,bucket,key])=>{
      const r=await request(api+'/r2/buckets/'+bucket+'/objects/'+encodeURIComponent(key));
      const body=r.ok?await r.json().catch(()=>null):null;
      const cards=body?.payload?.data?.items;
      const parity=Array.isArray(cards) && compact(canonical)===compact(cards.map(x=>({track_id:x.track?.id,title:x.track?.title})));
      console.log('R2_EXISTING_OBJECT='+JSON.stringify({name,status:r.status,etag:Boolean(r.headers.get('etag')),cards:cards?.length??null,canonicalParity:parity}));
    }));
  })(),
  (async()=>{
    const id=await tokenId();
    if(!id) return console.log('EXISTING_S3_AUTH=NO_TOKEN_ID');
    await Promise.all(writeInputs.map(async ([name,bucket,key])=>{
      const status=await s3Head(id,bucket,key);
      console.log('EXISTING_S3_HEAD='+JSON.stringify({name,status}));
    }));
  })(),
]);
for(const x of work) if(x.status==='rejected') console.error(x.reason?.message);
assert(work.every(x=>x.status==='fulfilled'),'release preflight incomplete');
