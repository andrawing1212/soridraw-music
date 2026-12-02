// APP1526: reuse the successful exact active-core patch (Actions 46791779636).
// One PREVIEW version only. No TEST, PRODUCTION, D1, R2, or user-data writes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {buildActivePreviewSignal1526,activePreviewSignalBase1526} from '../product/scripts/lib/curated-signal-worker-1526.mjs';
const product='4032e48fa7f1bdb2669f946c410cc8d440af5841',base=activePreviewSignalBase1526,expected='62ee8ba809531ea16463b2d28939d4f83fda778e9171064d1e4a7d2bcbbe92cd';
const name='soridraw-explore-preview',production='soridraw-explore-api',prodVersion='b19828b2-e6d4-4b70-8b5b-2afe2bccfc32';
const token=process.env.CF_TOKEN,env=process.env;
assert(token&&env.GITHUB_ACTIONS==='true'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1');
assert(env.GITHUB_REPOSITORY_ID==='1188157610'&&env.GITHUB_REPOSITORY_OWNER_ID==='268937716'&&env.GITHUB_ACTOR_ID==='268937716'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_SHA===env.GITHUB_WORKFLOW_SHA);
assert.equal(env.APP1526_APPROVAL,'APPLY_CURATED_1526_RUNTIME_ONLY');
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
const script=n=>'/scripts/'+n,upload='/workers/'+name+'/versions?deploy=false',deploymentPath=script(name)+'/deployments';
const flag={name:'SORIDRAW_CURATED_SIGNAL_1526',type:'plain_text',text:'1'};
const hash=b=>createHash('sha256').update(b).digest('hex'),bytes=m=>Buffer.from(m.content_base64,'base64');
let candidateId=null;
function refs(){
 for(const [branch,sha] of [['main',env.GITHUB_WORKFLOW_SHA],['preview',product]])
  assert.equal(execFileSync('gh',['api','repos/andrawing1212/soridraw-music/git/ref/heads/'+branch,'--jq','.object.sha'],{encoding:'utf8'}).trim(),sha,'REF_DRIFT_'+branch);
}
async function cf(path,body){
 if(body){
  refs();
  if(path===upload){
   assert.equal(body.main_module,base.module);
   assert.deepEqual(body.bindings.filter(x=>x.type!=='inherit'),[flag]);
   assert(body.bindings.filter(x=>x.type==='inherit').every(x=>x.version_id===base.version));
   assert.equal(hash(bytes(body.modules.find(x=>x.name===base.module))),expected);
  }else{
   assert.equal(path,deploymentPath);assert.equal(body.strategy,'percentage');
   assert(candidateId&&body.versions.every(x=>[base.version,candidateId].includes(x.version_id)));
   assert([JSON.stringify([{version_id:base.version,percentage:100}]),JSON.stringify([{version_id:candidateId,percentage:100}]),JSON.stringify([{version_id:base.version,percentage:100},{version_id:candidateId,percentage:0}])].includes(JSON.stringify(body.versions)));
  }
 }
 const res=await fetch(root+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(45000),...(body?{body:JSON.stringify(body)}:{})});
 const json=await res.json();assert(res.ok&&json.success===true,'CF_HTTP_'+res.status+'_'+JSON.stringify(json.errors?.map(x=>x.code)||[]));return json.result;
}
const sortTraffic=v=>v.map(x=>({version_id:x.version_id,percentage:Number(x.percentage)})).sort((a,b)=>a.version_id.localeCompare(b.version_id));
async function traffic(n){return sortTraffic((await cf(script(n)+'/deployments?per_page=1')).deployments[0].versions);}
const single=id=>[{version_id:id,percentage:100}];
async function snapshot(n,id){
 const [meta,bundle]=await Promise.all([cf(script(n)+'/versions/'+id),cf('/workers/'+n+'/versions/'+id+'?include=modules')]);
 assert.equal(meta.id,id);assert.equal(bundle.id,id);
 const bindings=meta.resources.bindings,runtime=meta.resources.script_runtime,modules=bundle.modules;
 assert(Array.isArray(bindings)&&Array.isArray(modules)&&runtime);
 assert.equal(new Set(bindings.map(x=>x.name)).size,bindings.length);
 assert.equal(new Set(modules.map(x=>x.name)).size,modules.length);
 return {bindings,runtime,modules};
}
function normalize(bs){return bs.map(b=>{const c={...b};if(c.type==='d1'){const ids=[c.id,c.database_id,c.uuid].filter(x=>x!==undefined);assert(ids.length&&ids.every(x=>x===ids[0]));delete c.database_id;delete c.uuid;c.id=ids[0];}if(c.type==='plain_text'&&c.value!==undefined){assert(c.text===undefined||c.text===c.value);c.text=c.value;delete c.value;}return c;}).sort((a,b)=>a.name.localeCompare(b.name));}
const inventory=ms=>ms.map(m=>[m.name,hash(bytes(m))]).sort();
function runtimeComparable(r){const c={...r};delete c.migration_tag;return c;}
async function publicList(n,pin){
 const h={Origin:n===name?'https://preview.soridraw.com':'https://soridraw.com',Accept:'application/json',...(pin?{'Cloudflare-Workers-Version-Overrides':n+'="'+pin+'"'}:{})};
 const response=await fetch('https://'+n+'.andrawing1212.workers.dev/v1/curated?collection=soridraw&limit=20',{headers:h,redirect:'error',signal:AbortSignal.timeout(15000)});
 const body=await response.json();
 assert(response.ok&&body.ok&&Array.isArray(body.data.items));
 assert.match(response.headers.get('x-soridraw-curated-source')||'',/SHARED.*466/);
 for(const k of ['x-soridraw-d1-read','x-soridraw-d1-write','x-soridraw-r2-a'])assert.equal(response.headers.get(k),'0');
 return {revision:body.data.revision,cards:body.data.items.map(x=>[x.track.id,x.track.title])};
}
async function parity(pin){
 const p=await publicList(production),v=await publicList(name,pin);
 assert.deepEqual(v,p,'COMMON_READER_PARITY_DRIFT');
 console.log('APP1526_SHARED_READER_SMOKE='+JSON.stringify({count:v.cards.length,revision:v.revision,pinned:!!pin}));
}
refs();
assert.deepEqual(await traffic(name),single(base.version));
assert.deepEqual(await traffic(production),single(prodVersion));
const active=await snapshot(name,base.version);
const binding=n=>active.bindings.find(x=>x.name===n);
for(const n of ['SORIDRAW_CURATED_SHARED_V466','SORIDRAW_CURATED_ALL_WRITERS_READY466'])assert.equal(binding(n)?.text??binding(n)?.value,'1');
assert.equal(binding('SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT')?.text??binding('SORIDRAW_PUBLICATION_RELEASE431_ENDPOINT')?.value,'https://asia-northeast3-soridraw-app-866a5.cloudfunctions.net/publicationRelease431Candidate');
assert.equal(binding('SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET')?.type,'secret_text');
assert.equal(binding('PROFILE_MEDIA')?.bucket_name,'soridraw-profile-media');
assert.equal(binding(flag.name),undefined);
assert.deepEqual(normalize((await cf(script(name)+'/settings')).bindings),normalize(active.bindings));
const core=active.modules.find(m=>m.name===base.module);assert(core);
const patched=buildActivePreviewSignal1526(bytes(core).toString('utf8'));
assert.equal(patched.sha256,expected);
const modules=active.modules.map(m=>m.name===base.module?{...m,content_base64:Buffer.from(patched.source).toString('base64')}:m);
await parity();
const staged=await cf(upload,{main_module:base.module,compatibility_date:active.runtime.compatibility_date,compatibility_flags:active.runtime.compatibility_flags??[],annotations:{'workers/message':'APP1526 exact curated signal candidate'},bindings:active.bindings.map(b=>({name:b.name,type:'inherit',version_id:base.version})).concat(flag),modules});
assert(typeof staged.id==='string'&&staged.id!==base.version);candidateId=staged.id;
const candidate=await snapshot(name,candidateId);
assert.deepEqual(inventory(candidate.modules),inventory(modules));
assert.deepEqual(normalize(candidate.bindings),normalize(active.bindings.concat(flag)));
assert.deepEqual(runtimeComparable(candidate.runtime),runtimeComparable(active.runtime));
assert(candidate.runtime.migration_tag===undefined||candidate.runtime.migration_tag===active.runtime.migration_tag);
assert.deepEqual(await traffic(name),single(base.version));
console.log('APP1526_EXACT_WORKER_STAGED='+JSON.stringify({candidateId,rollback:base.version,companionModules:modules.length-1}));
const probe=[{version_id:base.version,percentage:100},{version_id:candidateId,percentage:0}];
const change=async versions=>{await cf(deploymentPath,{strategy:'percentage',versions,annotations:{'workers/message':'APP1526 exact scoped traffic'}});assert.deepEqual(await traffic(name),sortTraffic(versions));};
async function verify(pin){let error;for(const delay of [0,5000,10000,20000]){if(delay)await new Promise(r=>setTimeout(r,delay));try{await parity(pin);return;}catch(e){error=e;}}throw error;}
try{
 await change(probe);await verify(candidateId);
 await change(single(candidateId));await verify(null);
 assert.deepEqual(await traffic(name),single(candidateId));
 assert.deepEqual(await traffic(production),single(prodVersion));
 console.log('APP1526_PREVIEW_WORKER_ACTIVE='+JSON.stringify({candidateId,rollback:base.version,coreSha256:expected}));
}catch(error){
 const current=await traffic(name);
 if(JSON.stringify(current)===JSON.stringify(sortTraffic(probe))||JSON.stringify(current)===JSON.stringify(single(candidateId))){await change(single(base.version));await verify(null);console.log('APP1526_WORKER_EXACT_READER_ROLLBACK=PASS');}
 else assert.deepEqual(current,single(base.version),'EXTERNAL_TRAFFIC_DRIFT_STOP');
 throw error;
}
