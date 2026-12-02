// Director-approved APP511: exact recovery to the already verified shared Reader.
// No upload, D1/R2 mutation, Function call, Rules change, or user-data deletion.
// Existing APP468 repair tickets remain readable by the prior Reader.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {isDeepStrictEqual} from 'node:util';
const worker='soridraw-explore-preview',prod='soridraw-explore-api';
const on='b4ac6a14-fb99-487d-bd10-d141434d1070',off='f9d0076b-e3b6-4743-b06f-a6ac4aa4f473',prodPin='b19828b2-e6d4-4b70-8b5b-2afe2bccfc32';
const onHash='c02f773ef20bd991b4b91b26fee9cd898922127f69eca2f549fb5f3a91a74c9c',offHash='1a04794f666e524734f548ec153c062401bfbd4024ff9dbb45fab036b40c41f4';
const added=['SORIDRAW_CURATED_SIGNAL_1526','APP1526_EXECUTION_VERSION'];
const path='/scripts/'+worker+'/deployments',single=id=>[{version_id:id,percentage:100}];
const hash=m=>createHash('sha256').update(Buffer.from(m.content_base64,'base64')).digest('hex');
const traffic=row=>row.versions.map(x=>({version_id:x.version_id,percentage:Number(x.percentage)})).sort((a,b)=>a.version_id.localeCompare(b.version_id));
const owns=(row,receipt,marker,id)=>!!receipt&&row.id===receipt&&row.annotations?.['workers/message']===marker&&isDeepStrictEqual(traffic(row),single(id));
const val=b=>b?.text??b?.value;
function normalize(bs){return bs.map(b=>{const c={...b};if(c.type==='d1'){const ids=[c.id,c.database_id,c.uuid].filter(x=>x!==undefined);assert(ids.length&&ids.every(x=>x===ids[0]));delete c.database_id;delete c.uuid;c.id=ids[0];}if(c.type==='plain_text'&&c.value!==undefined){assert(c.text===undefined||c.text===c.value);c.text=c.value;delete c.value;}return c;}).sort((a,b)=>a.name.localeCompare(b.name));}
function comparable(r){const c={...r};delete c.migration_tag;return c;}
function verifyDelta(active,prior){
 assert.equal(active.core,onHash);assert.equal(prior.core,offHash);
 assert.deepEqual(active.companions,prior.companions);
 assert.deepEqual(comparable(active.runtime),comparable(prior.runtime));
 assert(active.runtime.migration_tag===undefined||prior.runtime.migration_tag===undefined||active.runtime.migration_tag===prior.runtime.migration_tag);
 const find=(x,k)=>x.bindings.find(b=>b.name===k);
 assert.equal(val(find(active,added[0])),'1');assert.equal(find(active,added[1])?.type,'version_metadata');
 for(const k of added)assert.equal(find(prior,k),undefined);
 assert(isDeepStrictEqual(normalize(active.bindings.filter(b=>!added.includes(b.name))),normalize(prior.bindings)),'UNRELATED_BINDING_DRIFT');
 for(const x of [active,prior]){
  assert.equal(val(find(x,'SORIDRAW_CURATED_SHARED_V466')),'1');
  assert.equal(val(find(x,'SORIDRAW_CURATED_ALL_WRITERS_READY466')),'1');
  assert.equal(find(x,'PROFILE_MEDIA')?.bucket_name,'soridraw-profile-media');
 }
}
if(process.argv.includes('--self-test')){
 const bindings=[{name:'SORIDRAW_CURATED_SHARED_V466',text:'1'},{name:'SORIDRAW_CURATED_ALL_WRITERS_READY466',text:'1'},{name:'PROFILE_MEDIA',bucket_name:'soridraw-profile-media'}];
 const prior={core:offHash,companions:[['x','y']],runtime:{compatibility_date:'2026-01-01'},bindings};
 const active={...prior,core:onHash,bindings:[...bindings,{name:added[0],text:'1'},{name:added[1],type:'version_metadata'}]};
 verifyDelta(active,prior);
 assert.throws(()=>verifyDelta({...active,companions:[]},prior));
 assert.throws(()=>verifyDelta({...active,bindings:[...active.bindings,{name:'unexpected'}]},prior));
 assert.throws(()=>verifyDelta(active,{...prior,bindings:[...bindings,{name:added[0],text:'1'}]}));
 const row={id:'own',versions:single(off),annotations:{'workers/message':'run'}};
 assert(owns(row,'own','run',off));assert(!owns(row,'foreign','run',off));assert(!owns(row,'own','run',on));
 console.log('APP511_EXACT_PRIOR_READER_DELTA_AND_OWNED_RECOVERY=PASS');process.exit(0);
}
const e=process.env;
assert(e.CF_TOKEN&&e.GITHUB_ACTIONS==='true'&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&e.GITHUB_RUN_ATTEMPT==='1');
assert(e.GITHUB_REPOSITORY_ID==='1188157610'&&e.GITHUB_REPOSITORY_OWNER_ID==='268937716'&&e.GITHUB_ACTOR_ID==='268937716');
assert(e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_SHA===e.GITHUB_WORKFLOW_SHA);
assert.equal(e.APP511_APPROVAL,'DISABLE_CURATED_1526_SIGNAL_ONLY');
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
function mainRef(){assert.equal(execFileSync('gh',['api','repos/andrawing1212/soridraw-music/git/ref/heads/main','--jq','.object.sha'],{encoding:'utf8',timeout:15000}).trim(),e.GITHUB_WORKFLOW_SHA);}
async function get(p){
 const r=await fetch(root+p,{headers:{Authorization:'Bearer '+e.CF_TOKEN},redirect:'error',signal:AbortSignal.timeout(30000)});
 const j=await r.json();assert(r.ok&&j.success===true,'CF_GET_'+r.status);return j.result;
}
async function deployment(n){const row=(await get('/scripts/'+n+'/deployments?per_page=1')).deployments[0];assert(row?.id);return row;}
async function snapshot(id){
 const [meta,bundle]=await Promise.all([get('/scripts/'+worker+'/versions/'+id),get('/workers/'+worker+'/versions/'+id+'?include=modules')]);
 assert.equal(meta.id,id);assert.equal(bundle.id,id);
 const modules=bundle.modules,bindings=meta.resources.bindings,runtime=meta.resources.script_runtime;
 assert(Array.isArray(modules)&&Array.isArray(bindings)&&runtime);
 assert.equal(new Set(modules.map(m=>m.name)).size,modules.length);assert.equal(new Set(bindings.map(b=>b.name)).size,bindings.length);
 const core=modules.filter(m=>m.name==='preview-entry.mjs');assert.equal(core.length,1);
 const companions=modules.filter(m=>m.name!=='preview-entry.mjs').map(m=>[m.name,hash(m)]).sort();assert.equal(companions.length,14);
 return {core:hash(core[0]),companions,bindings,runtime};
}
async function publicList(n,expected){
 const nonce=randomBytes(24).toString('hex');
 const response=await fetch('https://'+n+'.andrawing1212.workers.dev/v1/curated?collection=soridraw&limit=20',{headers:{Origin:n===worker?'https://preview.soridraw.com':'https://soridraw.com',Accept:'application/json','x-soridraw-app1526-challenge':nonce},redirect:'error',signal:AbortSignal.timeout(15000)});
 assert.equal(response.headers.get('x-soridraw-app1526-execution'),expected?expected+':'+nonce:null,'UNEXPECTED_EXECUTION_PROOF');
 const body=await response.json();assert(response.ok&&body.ok&&Array.isArray(body.data.items));
 assert.match(response.headers.get('x-soridraw-curated-source')||'',/SHARED.*466/);
 for(const k of ['x-soridraw-d1-read','x-soridraw-d1-write','x-soridraw-r2-a'])assert.equal(response.headers.get(k),'0');
 return {revision:body.data.revision,cards:body.data.items.map(x=>[x.track.id,x.track.title])};
}
async function smoke(expected){
 let error;for(const delay of [0,5000,10000,20000]){
  if(delay)await new Promise(r=>setTimeout(r,delay));
  try{const [a,b]=await Promise.all([publicList(worker,expected),publicList(prod,null)]);assert.deepEqual(a,b);console.log('APP511_SHARED_READER_PARITY='+JSON.stringify({count:a.cards.length,revision:a.revision,signal:expected?'ON':'OFF'}));return;}
  catch(err){error=err;}
 }throw error;
}
const marker='APP511 signal off run '+e.GITHUB_RUN_ID+'-'+e.GITHUB_RUN_ATTEMPT;
async function switchExact(target,expectedRow,annotation,recovery=false){
 assert(target===off||recovery&&target===on);
 if(!recovery)mainRef();
 const live=await deployment(worker);
 assert.equal(live.id,expectedRow.id,'EXTERNAL_DEPLOYMENT_DRIFT');
 assert.deepEqual(traffic(live),traffic(expectedRow));
 if(recovery)assert(owns(live,expectedRow.id,marker,off));
 const body={strategy:'percentage',versions:single(target),annotations:{'workers/message':annotation}};
 let receipt;
 try{const r=await fetch(root+path,{method:'POST',headers:{Authorization:'Bearer '+e.CF_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(45000)});const j=await r.json();assert(r.ok&&j.success===true&&j.result?.id,'CF_DEPLOY_'+r.status);receipt=j.result.id;}
 catch(err){const row=await deployment(worker);if(owns(row,row.id,annotation,target))receipt=row.id;else throw err;}
 const row=await deployment(worker);assert(owns(row,receipt,annotation,target),'DEPLOYMENT_RECEIPT_DRIFT');return row;
}
mainRef();
const initial=await deployment(worker);
assert.deepEqual(traffic(initial),single(on));
assert.deepEqual(traffic(await deployment(prod)),single(prodPin));
const [active,prior]=await Promise.all([snapshot(on),snapshot(off)]);
verifyDelta(active,prior);
assert(isDeepStrictEqual(normalize((await get('/scripts/'+worker+'/settings')).bindings),normalize(active.bindings)),'UPLOADED_SETTINGS_DRIFT');
await smoke(on);
try{
 const restored=await switchExact(off,initial,marker);
 await smoke(null);
 const final=await deployment(worker);assert(owns(final,restored.id,marker,off));
 assert.deepEqual(traffic(await deployment(prod)),single(prodPin));
 // The script settings endpoint describes the latest uploaded script, not
 // necessarily the deployed version after a traffic-only rollback. Re-read
 // the exact active version's immutable metadata, modules and bindings.
 const actual=await snapshot(off);
 verifyDelta(active,actual);
 assert(isDeepStrictEqual(normalize(actual.bindings),normalize(prior.bindings)),'ACTIVE_VERSION_BINDING_DRIFT');
 assert(owns(await deployment(worker),restored.id,marker,off),'ACTIVE_VERSION_DEPLOYMENT_DRIFT');
 console.log('APP511_CURATED_PUBLISHER_OFF_EXACT_READER=PASS '+off);
}catch(error){
 const row=await deployment(worker);
 if(owns(row,row.id,marker,off)){
  await switchExact(on,row,marker+' recover',true);await smoke(on);console.log('APP511_EXACT_OWNED_RECOVERY=PASS');
 }else assert.equal(row.id,initial.id,'EXTERNAL_TRAFFIC_DRIFT_STOP');
 throw error;
}
