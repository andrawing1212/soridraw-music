// APP1526: reuse the successful exact active-core patch (Actions 46791779636).
// One PREVIEW version only. No TEST, PRODUCTION, D1, R2, or user-data writes.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
// Dependencies are resolved only from the pinned product checkout.
const requireProduct=createRequire(new URL('../product/package.json',import.meta.url));
const product='4032e48fa7f1bdb2669f946c410cc8d440af5841';
const expected='62ee8ba809531ea16463b2d28939d4f83fda778e9171064d1e4a7d2bcbbe92cd';
const metadataBinding={name:'APP1526_EXECUTION_VERSION',type:'version_metadata'};
const proofHeader='x-soridraw-app1526-execution';
const challengeHeader='x-soridraw-app1526-challenge';
const sha256=b=>createHash('sha256').update(b).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const single=id=>[{version_id:id,percentage:100}];
const sortTraffic=v=>v.map(x=>({version_id:x.version_id,percentage:Number(x.percentage)})).sort((a,b)=>a.version_id.localeCompare(b.version_id));
function proofValue(version,nonce){return version+':'+nonce;}
function checkExecution(headers,version,nonce){
 const received=headers.get(proofHeader);
 if(version===null) assert.equal(received,null,'STALE_CANDIDATE_RESPONSE');
 else assert.equal(received,proofValue(version,nonce),'ACTUAL_EXECUTION_VERSION_NOT_PROVEN');
}
// The only new runtime code is this wrapper around the exact existing fetch.
// No separate endpoint, storage, logging, polling, or normal response change.
function attachExecutionProof(source,ts){
 const ast=ts.createSourceFile('worker.mjs',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 assert.equal(ast.parseDiagnostics.length,0,'PATCH_SOURCE_SYNTAX');
 const defaults=ast.statements.filter(node=>ts.isExportAssignment(node)&&!node.isExportEquals);
 const aliases=ast.statements.flatMap(node=>ts.isExportDeclaration(node)&&!node.moduleSpecifier&&node.exportClause&&ts.isNamedExports(node.exportClause)
  ?node.exportClause.elements.filter(e=>e.name.text==='default').map(e=>({node,e})):[]);
 assert.equal(defaults.length+aliases.length,1,'EXACT_DEFAULT_EXPORT_REQUIRED');
 let expr,before,after;
 if(defaults.length){
  const node=defaults[0];expr=node.expression.getText(ast);
  before=source.slice(0,node.getStart(ast));after=source.slice(node.end);
 }else{
  const {node,e}=aliases[0];assert(e.propertyName&&ts.isIdentifier(e.propertyName),'EXACT_DEFAULT_ALIAS_REQUIRED');
  expr=e.propertyName.getText(ast);before=source.slice(0,node.getStart(ast));
  const remaining=node.exportClause.elements.filter(x=>x!==e).map(x=>x.getText(ast));
  after=(remaining.length?'export { '+remaining.join(', ')+' };\n':'')+source.slice(node.end);
 }
 assert(!source.includes('__app1526OriginalWorker'),'PROOF_NAME_COLLISION');
 const wrapped=before+'const __app1526OriginalWorker = '+expr+';\nexport default { ...__app1526OriginalWorker, async fetch(request,env,ctx){\n'+
  '  const response=await __app1526OriginalWorker.fetch(request,env,ctx);\n'+
  '  const nonce=request.headers.get("'+challengeHeader+'");\n'+
  '  if(request.method!=="GET"||new URL(request.url).pathname!=="/v1/curated"||!nonce||!/^[a-f0-9]{48}$/.test(nonce)) return response;\n'+
  '  const id=env.APP1526_EXECUTION_VERSION?.id;\n'+
  '  if(typeof id!=="string"||!/^[a-f0-9-]{36}$/.test(id)) return response;\n'+
  '  const headers=new Headers(response.headers);headers.set("'+proofHeader+'",id+":"+nonce);headers.set("Cache-Control","no-store");\n'+
  '  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});\n'+
  '} };\n'+after;
 assert.equal(ts.createSourceFile('worker.mjs',wrapped,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS).parseDiagnostics.length,0);
 return wrapped;
}
// Recovery does not trust mutable HEADs, nor just version percentages.
// Only this run's unique deployment receipt/annotation and exact traffic may be restored.
function ownedDeployment(row,ownedId,marker,ownedTraffic){
 return !!row&&typeof row.id==='string'&&!!ownedId&&row.id===ownedId&&
  row.annotations?.['workers/message']===marker&&same(sortTraffic(row.versions),sortTraffic(ownedTraffic));
}
async function selfTest(){
 const ts=requireProduct('typescript');
 const original='export default {fetch:async()=>new Response("ok",{headers:{"x-existing":"yes"}}),scheduled(){return 42}};';
 const source=attachExecutionProof(original,ts);
 const aliasSource=attachExecutionProof('const worker={fetch:async()=>new Response("alias")}; const kept=7; export {worker as default,kept};',ts);
 const alias=await import('data:text/javascript;base64,'+Buffer.from(aliasSource).toString('base64'));
 assert.equal(alias.kept,7);assert.equal(await (await alias.default.fetch(new Request('https://example.invalid/'),{})).text(),'alias');
 const mod=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const id='12345678-1234-1234-1234-123456789abc',nonce='a'.repeat(48);
 const req=new Request('https://example.invalid/v1/curated',{headers:{[challengeHeader]:nonce}});
 const old=await (await import('data:text/javascript;base64,'+Buffer.from(original).toString('base64'))).default.fetch(req,{});
 assert.throws(()=>checkExecution(old.headers,id,nonce));
 const response=await mod.default.fetch(req,{APP1526_EXECUTION_VERSION:{id}});
 checkExecution(response.headers,id,nonce);
 assert.throws(()=>checkExecution(response.headers,id,'b'.repeat(48)));
 assert.throws(()=>checkExecution(response.headers,'00000000-0000-0000-0000-000000000000',nonce));
 assert.throws(()=>checkExecution(response.headers,null,nonce));
 assert.equal(response.headers.get('x-existing'),'yes');
 assert.equal(await response.text(),'ok');
 const plain=await mod.default.fetch(new Request('https://example.invalid/v1/curated'),{APP1526_EXECUTION_VERSION:{id}});
 checkExecution(plain.headers,null,nonce);assert.equal(plain.headers.get('cache-control'),null);
 assert.equal(mod.default.scheduled(),42);
 const marker='APP1526 scoped run 123 candidate',traffic=single(id);
 const row={id:'deployment1',annotations:{'workers/message':marker},versions:traffic};
 assert(ownedDeployment(row,'deployment1',marker,traffic));
 assert(!ownedDeployment({...row,id:'foreign'},'deployment1',marker,traffic));
 assert(!ownedDeployment({...row,annotations:{}},'deployment1',marker,traffic));
 assert(!ownedDeployment({...row,versions:single('foreign')},'deployment1',marker,traffic));
 assert(!ownedDeployment(row,null,marker,traffic));
 // Worker forward traffic has its own 9-minute deadline. The 20-minute
 // step leaves time for pending requests, owned rollback and smoke checks.
 console.log('APP1528_EXECUTION_NONCE_VERSION_AND_OWNED_ROLLBACK=PASS');
}
if(process.argv.includes('--self-test')){await selfTest();process.exit(0);}
const {buildActivePreviewSignal1526,activePreviewSignalBase1526:base}=await import('../product/scripts/lib/curated-signal-worker-1526.mjs');
const name='soridraw-explore-preview',production='soridraw-explore-api',prodVersion='b19828b2-e6d4-4b70-8b5b-2afe2bccfc32';
const token=process.env.CF_TOKEN,env=process.env;
assert(token&&env.GITHUB_ACTIONS==='true'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1');
assert(env.GITHUB_REPOSITORY_ID==='1188157610'&&env.GITHUB_REPOSITORY_OWNER_ID==='268937716'&&env.GITHUB_ACTOR_ID==='268937716'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_SHA===env.GITHUB_WORKFLOW_SHA);
assert.equal(env.APP1526_APPROVAL,'APPLY_CURATED_1526_RUNTIME_ONLY');
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
const script=n=>'/scripts/'+n,upload='/workers/'+name+'/versions?deploy=false',deploymentPath=script(name)+'/deployments';
const flag={name:'SORIDRAW_CURATED_SIGNAL_1526',type:'plain_text',text:'1'};
const hash=b=>createHash('sha256').update(b).digest('hex'),bytes=m=>Buffer.from(m.content_base64,'base64');
let candidateId=null,finalDigest=null,owned=null;
const forwardDeadline=Date.now()+9*60_000;
function forwardBudget(){assert(Date.now()<forwardDeadline,'FORWARD_BUDGET_EXPIRED_ROLLBACK');}
const runMarker='APP1526 scoped run '+env.GITHUB_RUN_ID+'-'+env.GITHUB_RUN_ATTEMPT;
function refs(){
 for(const [branch,sha] of [['main',env.GITHUB_WORKFLOW_SHA],['preview',product]])
  assert.equal(execFileSync('gh',['api','repos/andrawing1212/soridraw-music/git/ref/heads/'+branch,'--jq','.object.sha'],{encoding:'utf8',timeout:15000}).trim(),sha,'REF_DRIFT_'+branch);
}
async function cf(path,body,{recovery=false}={}){
 if(body){
  if(!recovery){forwardBudget();refs();forwardBudget();}
  else {
   // No HEAD gate for exact owned recovery. Never bypass gates for upload
   // or forward traffic. Re-read live deployment just before restoration.
   assert.equal(path,deploymentPath);
   assert.deepEqual(body.versions,single(base.version));
   const live=await deployment(name);
   assert(owned&&ownedDeployment(live,owned.id,owned.marker,owned.versions),'EXTERNAL_TRAFFIC_DRIFT_STOP');
  }
  if(path===upload){
   assert.equal(body.main_module,base.module);
   assert.deepEqual(body.bindings.filter(x=>x.type!=='inherit'),[flag,metadataBinding]);
   assert(body.bindings.filter(x=>x.type==='inherit').every(x=>x.version_id===base.version));
   assert(finalDigest);
   assert.equal(hash(bytes(body.modules.find(x=>x.name===base.module))),finalDigest);
  }else{
   assert.equal(path,deploymentPath);assert.equal(body.strategy,'percentage');
   assert(candidateId&&body.versions.every(x=>[base.version,candidateId].includes(x.version_id)));
   assert([JSON.stringify([{version_id:base.version,percentage:100}]),JSON.stringify([{version_id:candidateId,percentage:100}]),JSON.stringify([{version_id:base.version,percentage:100},{version_id:candidateId,percentage:0}])].includes(JSON.stringify(body.versions)));
  }
 }
 const res=await fetch(root+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(45000),...(body?{body:JSON.stringify(body)}:{})});
 const json=await res.json();assert(res.ok&&json.success===true,'CF_HTTP_'+res.status+'_'+JSON.stringify(json.errors?.map(x=>x.code)||[]));return json.result;
}
async function deployment(n){const row=(await cf(script(n)+'/deployments?per_page=1')).deployments[0];assert(row&&typeof row.id==='string');return row;}
async function traffic(n){return sortTraffic((await deployment(n)).versions);}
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
async function publicList(n,pin,executedVersion=null){
 const nonce=randomBytes(24).toString('hex');
 const h={[challengeHeader]:nonce,Origin:n===name?'https://preview.soridraw.com':'https://soridraw.com',Accept:'application/json',...(pin?{'Cloudflare-Workers-Version-Overrides':n+'="'+pin+'"'}:{})};
 const response=await fetch('https://'+n+'.andrawing1212.workers.dev/v1/curated?collection=soridraw&limit=20',{headers:h,redirect:'error',signal:AbortSignal.timeout(15000)});
 checkExecution(response.headers,executedVersion,nonce);
 const body=await response.json();
 assert(response.ok&&body.ok&&Array.isArray(body.data.items));
 assert.match(response.headers.get('x-soridraw-curated-source')||'',/SHARED.*466/);
 for(const k of ['x-soridraw-d1-read','x-soridraw-d1-write','x-soridraw-r2-a'])assert.equal(response.headers.get(k),'0');
 return {revision:body.data.revision,cards:body.data.items.map(x=>[x.track.id,x.track.title])};
}
async function parity(pin,executedVersion=null){
 const p=await publicList(production),v=await publicList(name,pin,executedVersion);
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
assert.equal(binding(metadataBinding.name),undefined);
assert.deepEqual(normalize((await cf(script(name)+'/settings')).bindings),normalize(active.bindings));
const core=active.modules.find(m=>m.name===base.module);assert(core);
const patched=buildActivePreviewSignal1526(bytes(core).toString('utf8'));
assert.equal(patched.sha256,expected);
const provenSource=attachExecutionProof(patched.source,requireProduct('typescript'));
finalDigest=sha256(provenSource);
const modules=active.modules.map(m=>m.name===base.module?{...m,content_base64:Buffer.from(provenSource).toString('base64')}:m);
await parity();
const staged=await cf(upload,{main_module:base.module,compatibility_date:active.runtime.compatibility_date,compatibility_flags:active.runtime.compatibility_flags??[],annotations:{'workers/message':'APP1526 exact curated signal candidate'},bindings:active.bindings.map(b=>({name:b.name,type:'inherit',version_id:base.version})).concat(flag,metadataBinding),modules});
assert(typeof staged.id==='string'&&staged.id!==base.version);candidateId=staged.id;
const candidate=await snapshot(name,candidateId);
assert.deepEqual(inventory(candidate.modules),inventory(modules));
assert.deepEqual(normalize(candidate.bindings),normalize(active.bindings.concat(flag,metadataBinding)));
assert.deepEqual(runtimeComparable(candidate.runtime),runtimeComparable(active.runtime));
assert(candidate.runtime.migration_tag===undefined||candidate.runtime.migration_tag===active.runtime.migration_tag);
assert.deepEqual(await traffic(name),single(base.version));
console.log('APP1526_EXACT_WORKER_STAGED='+JSON.stringify({candidateId,rollback:base.version,companionModules:modules.length-1}));
const probe=[{version_id:base.version,percentage:100},{version_id:candidateId,percentage:0}];
const initial=await deployment(name);
assert.deepEqual(sortTraffic(initial.versions),single(base.version));
const change=async(versions,phase)=>{
 const marker=runMarker+' '+phase;
 const previous=await deployment(name);
 if(owned) assert(ownedDeployment(previous,owned.id,owned.marker,owned.versions),'EXTERNAL_TRAFFIC_DRIFT_STOP');
 else assert.equal(previous.id,initial.id,'BASE_DEPLOYMENT_DRIFT');
 const request={strategy:'percentage',versions,annotations:{'workers/message':marker}};
 // Handle a lost POST response by reading the unique run marker and exact
 // target traffic. Never adopt someone else's deployment.
 try{
  const receipt=await cf(deploymentPath,request);
  assert(typeof receipt.id==='string');
  owned={id:receipt.id,marker,versions};
 }catch(error){
  const live=await deployment(name);
  if(ownedDeployment(live,live.id,marker,versions))owned={id:live.id,marker,versions};
  throw error;
 }
 assert(ownedDeployment(await deployment(name),owned.id,marker,versions),'DEPLOYMENT_RECEIPT_DRIFT');
};
async function verify(pin,executedVersion,recovery=false){let error;for(const delay of [0,5000,10000,20000]){if(!recovery)forwardBudget();if(delay)await new Promise(r=>setTimeout(r,delay));if(!recovery)forwardBudget();try{await parity(pin,executedVersion);if(!recovery)forwardBudget();return;}catch(e){error=e;}}throw error;}
try{
 await change(probe,'candidate');await verify(candidateId,candidateId);
 await change(single(candidateId),'active');await verify(null,candidateId);
 forwardBudget();refs();
 assert(ownedDeployment(await deployment(name),owned.id,owned.marker,owned.versions));
 assert.deepEqual(await traffic(production),single(prodVersion));
 console.log('APP1526_PREVIEW_WORKER_ACTIVE='+JSON.stringify({candidateId,rollback:base.version,coreSha256:expected,proofWrappedSha256:finalDigest}));
}catch(error){
 const current=await deployment(name);
 if(owned&&ownedDeployment(current,owned.id,owned.marker,owned.versions)){
  const restored=await cf(deploymentPath,{strategy:'percentage',versions:single(base.version),annotations:{'workers/message':runMarker+' rollback'}},{recovery:true});
  assert(typeof restored.id==='string');
  const live=await deployment(name);
  assert(ownedDeployment(live,restored.id,runMarker+' rollback',single(base.version)));
  await verify(null,null,true);
  console.log('APP1526_WORKER_EXACT_READER_ROLLBACK=PASS');
 }else assert.equal(current.id,initial.id,'EXTERNAL_TRAFFIC_DRIFT_STOP');
 throw error;
}
