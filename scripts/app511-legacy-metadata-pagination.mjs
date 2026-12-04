// APP511: complete the previously truncated legacy-object metadata list.
// No object invocations, storage contents, alarm execution, or mutations.
// Unfenced observation is NOT a sealed work inventory or settlement proof.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const account='e1a30fc9ef497fda1d34f4ab3dc1da45';
const root='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers';
const worker='soridraw-explore-test',version='fc9763d0-017e-4865-a172-ff92881de41e';
const source='971b666f078a310b79971da518b18a4fde4d26af';
const path='/scripts/'+worker;
assert(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_REF==='refs/heads/qa/app511-active-worker-bridge-1539'&&process.env.GITHUB_RUN_ATTEMPT==='1');
const token=process.env.CLOUDFLARE_API_TOKEN;assert(token?.length>10,'AUTH');
let calls=0;
async function get(p){
 assert(++calls<=16,'CALL_LIMIT');
 const res=await fetch(root+p,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(15000)});
 assert(res.ok,'GET_HTTP_'+res.status);
 const j=await res.json();assert(j.success===true,'MANAGEMENT_RESPONSE');return j;
}
async function head(){
 const r=await fetch('https://api.github.com/repos/andrawing1212/soridraw-music/git/ref/heads/preview',{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+process.env.GITHUB_TOKEN,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
 assert(r.ok,'HEAD_GET');return (await r.json()).object?.sha;
}
async function pin(){
 const d=(await get(path+'/deployments?per_page=1')).result?.deployments?.[0];
 assert(d&&d.versions.length===1&&d.versions[0].version_id===version&&Number(d.versions[0].percentage)===100,'LEGACY_PIN_DRIFT');
 return d.id;
}
assert.equal(await head(),source,'SOURCE_DRIFT');
const before=await pin();
const meta=(await get(path+'/versions/'+version)).result;
assert.equal(meta.id,version);
const bindings=meta.resources.bindings.filter(x=>x.name==='EXPLORE_LIKE_BATCH_SCHEDULER'&&x.type==='durable_object_namespace');
assert.equal(bindings.length,1,'NAMESPACE');
const ns=bindings[0].namespace_id;assert(/^[a-f0-9]{32}$/.test(ns),'NAMESPACE_ID');
const seen=new Map(),cursors=new Set(),totals=new Set();let cursor=null,pages=0,terminal=false;
for(;pages<10;){
 const params=new URLSearchParams({limit:'100'});if(cursor)params.set('cursor',cursor);
 const page=await get('/durable_objects/namespaces/'+ns+'/objects?'+params.toString());pages++;
 assert(Array.isArray(page.result)&&page.result.length<=100,'PAGE_LIMIT');
 for(const x of page.result){assert(typeof x.id==='string'&&typeof x.hasStoredData==='boolean'&&!seen.has(x.id),'OBJECT_SHAPE_OR_DUPLICATE');seen.set(x.id,x.hasStoredData);}
 const info=page.result_info||{};if(Number.isSafeInteger(info.total_count))totals.add(info.total_count);
 const next=info.cursors?.after||info.cursor||null;
 if(!next){terminal=true;break;}
 assert(typeof next==='string'&&next.length<=4096&&!cursors.has(next),'CURSOR_DRIFT');
 cursors.add(next);cursor=next;
}
assert.equal(await pin(),before,'DEPLOYMENT_DRIFT');assert.equal(await head(),source,'SOURCE_DRIFT');
const complete=terminal&&totals.size<=1&&(!totals.size||totals.has(seen.size));
const digest=createHash('sha256').update(JSON.stringify([...seen].sort(([a],[b])=>a.localeCompare(b)))).digest('hex');
console.log(JSON.stringify({status:'APP511_LEGACY_METADATA_PAGINATION',version,pages,observedObjects:seen.size,storedDataObjects:[...seen.values()].filter(Boolean).length,terminal,reportedTotals:[...totals],enumerationComplete:complete,inventoryDigest:digest,continuouslyFenced:false,alarmStateKnown:false,acceptedWorkSettled:false,cloudWrites:0,objectInvocations:0,storageReads:0,releaseAllowed:false}));
if(!complete)process.exitCode=2;
