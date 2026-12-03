// Existing Actions Cloudflare credential, read-only version adapter.
// No actual deployment, journal mutation, fence or approval is fabricated.
// Read port shapes match createController511. All write ports fail closed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sha=x=>createHash('sha256').update(x).digest('hex');
const ACCOUNT='e1a30fc9ef497fda1d34f4ab3dc1da45';
const ROOT='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/workers';
const SOURCE='0c65c73665c516c7ab548b1634ae10430be2598a';
const pins={'soridraw-explore-preview':'f9d0076b-e3b6-4743-b06f-a6ac4aa4f473','soridraw-explore-api':'b19828b2-e6d4-4b70-8b5b-2afe2bccfc32'};
const knownCore={'soridraw-explore-preview':['preview-entry.mjs','1a04794f666e524734f548ec153c062401bfbd4024ff9dbb45fab036b40c41f4'],'soridraw-explore-api':['production-main.mjs','6c67fce027f438d6e9b68a4e4ec22621c5fe19d94e408d6251c106360b7150e0']};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const nameRx=/^[a-zA-Z0-9_-]{1,128}$/;
const need=(v,why)=>{if(!v)throw Error('APP511_READONLY_HOLD_'+why);};
const bind=(meta)=>{const a=meta.resources?.bindings;need(Array.isArray(a),'BINDINGS');need(new Set(a.map(x=>x.name)).size===a.length,'DUPLICATE_BINDING');return a;};
const dbId=x=>x.database_id??x.id??x.uuid;
const bucket=x=>x.bucket_name??x.bucket;
const flag=(bs,key)=>{const x=bs.find(b=>b.name===key);return !x?'ABSENT':x.type==='plain_text'&&['0','1'].includes(x.text??x.value)?String(x.text??x.value):'UNKNOWN';};
const fail=async()=>{throw Error('APP511_WRITE_PORT_NOT_CONNECTED');};
export function makeReadonlyPorts511({request=fetch,token,readSourceHead}){
 need(typeof request==='function'&&typeof token==='string'&&token.length>10,'AUTH');
 async function get(path){
  // Internal callers supply only known management GET paths. No D1 query,
  // data-plane fetch, secret read, health probe, deployment or TEST app call.
  need(/^\/(?:scripts(?:\/[a-zA-Z0-9_-]+\/(?:deployments\?per_page=1|settings|schedules|versions\/[a-f0-9-]+))?|workers\/[a-zA-Z0-9_-]+\/versions\/[a-f0-9-]+\?include=modules)$/.test(path),'PATH');
  const response=await request(ROOT+path,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(30000)});
  need(response.ok,'HTTP_'+response.status);const j=await response.json();need(j?.success===true&&j.result!=null,'RESPONSE');return j;
 }
 async function active(name){
  need(nameRx.test(name),'NAME');
  const d=(await get('/scripts/'+name+'/deployments?per_page=1')).result.deployments?.[0],v=d?.versions;
  need(uuid.test(d?.id)&&Array.isArray(v)&&v.length===1&&uuid.test(v[0].version_id)&&Number(v[0].percentage)===100,'ACTIVE_IDENTITY');
  return {version:v[0].version_id,deployment:d.id};
 }
 async function observeVersion(name,version){
  need(Object.hasOwn(pins,name)&&uuid.test(version),'VERSION_SCOPE');
  const [m,b,s]=await Promise.all([get('/scripts/'+name+'/versions/'+version),get('/workers/'+name+'/versions/'+version+'?include=modules'),get('/scripts/'+name+'/schedules')]);
  const meta=m.result,raw=b.result.modules;
  need(meta.id===version&&Array.isArray(raw)&&raw.length&&new Set(raw.map(x=>x.name)).size===raw.length,'VERSION_INVENTORY');
  const modules=raw.map(x=>{need(typeof x.content_base64==='string'&&x.content_base64.length,'MODULE_BYTES');return {name:x.name,sha256:sha(Buffer.from(x.content_base64,'base64'))};});
  need(meta.resources?.script_runtime&&Array.isArray(s.result.schedules),'RUNTIME_SCHEDULES');
  return {version,modules,bindings:bind(meta),runtime:meta.resources.script_runtime,schedules:s.result.schedules.map(x=>x.cron)};
 }
 async function observeLive(name){
  need(Object.hasOwn(pins,name),'LIVE_SCOPE');
  const first=await active(name),snapshot=await observeVersion(name,first.version),after=await active(name);
  need(first.version===after.version&&first.deployment===after.deployment,'CONCURRENT_DEPLOYMENT');
  return {...snapshot,...first};
 }
 async function inventory(){
  const page=await get('/scripts');const raw=page.result;
  need(Array.isArray(raw)&&raw.length>0&&raw.length<=100,'INVENTORY_LIMIT');
  const names=raw.map(x=>x.id);need(names.every(n=>nameRx.test(n))&&new Set(names).size===names.length,'INVENTORY_NAMES');
  need(Object.keys(pins).every(n=>names.includes(n)),'KNOWN_WORKER_MISSING');
  // If pagination is indicated but not exhausted, never claim completeness.
  const info=page.result_info;
  const listedAll=info?.total_count===undefined?null:Number(info.total_count)===names.length;
  const targets=await Promise.all(Object.keys(pins).map(observeLive));
  for(let i=0;i<targets.length;i++){
   const n=Object.keys(pins)[i],s=targets[i],[core,hash]=knownCore[n];
   need(s.version===pins[n]&&s.modules.find(m=>m.name===core)?.sha256===hash,'PIN_DRIFT');
  }
  const db=targets[0].bindings.find(b=>b.name==='DB'),r2=targets[0].bindings.find(b=>b.name==='PROFILE_MEDIA'),scheduler=targets[0].bindings.find(b=>b.name==='EXPLORE_LIKE_BATCH_SCHEDULER');
  need(db?.type==='d1'&&dbId(db)&&r2?.type==='r2_bucket'&&bucket(r2)&&scheduler?.namespace_id,'SHARED_RESOURCE_ID');
  const rows=[];
  for(const name of names.sort()){
   // Metadata only: includes dormant/legacy scripts, not invoking the TEST app.
   // GET settings is advisory for non-targets, not proof of deployed version.
   try{
    const a=await active(name),s=(await get('/scripts/'+name+'/versions/'+a.version)).result;
    need(s.id===a.version,'VERSION_ID');
    const bs=bind(s),end=await active(name);need(end.version===a.version&&end.deployment===a.deployment,'INVENTORY_DRIFT');
    const sharedD1=bs.some(x=>x.type==='d1'&&dbId(x)===dbId(db));
    const sharedR2=bs.some(x=>x.type==='r2_bucket'&&bucket(x)===bucket(r2));
    const sharedDO=bs.some(x=>x.type==='durable_object_namespace'&&x.namespace_id===scheduler.namespace_id);
    const serviceTargets=bs.filter(x=>x.type==='service').map(x=>x.service??x.script_name??null);
    rows.push({name,version:a.version,sharedD1,sharedR2,sharedDO,serviceTargets,admission:flag(bs,'SORIDRAW_CATALOG_ALL_WRITERS_READY_103'),knownCandidateTarget:Object.hasOwn(pins,name)});
   }catch(e){rows.push({name,unknown:true,reason:String(e.message).startsWith('APP511_READONLY_HOLD_')?e.message:'UNREADABLE'});}
  }
  const candidates=rows.filter(x=>x.sharedD1||x.sharedR2||x.sharedDO);
  return {observedScripts:names.length,listedAll,targets:targets.map((s,i)=>({name:Object.keys(pins)[i],version:s.version,deployment:s.deployment,moduleCount:s.modules.length,bindingCount:s.bindings.length})),potentialWriters:candidates,otherServiceBindings:rows.filter(x=>x.serviceTargets?.length).map(x=>({name:x.name,targets:x.serviceTargets})),unreadable:rows.filter(x=>x.unknown),writerClosure:false,oldFlightsDrained:false,externalApiWriterExclusion:false};
 }
 async function inspectLegacyPath(){
  // Exact versions from #47182879133. Read management metadata/source only;
  // never call the legacy TEST hostname or any Worker/service endpoint.
  const legacy='soridraw-explore-test',legacyPin='fc9763d0-017e-4865-a172-ff92881de41e',prod='soridraw-explore-api';
  const names=[legacy,prod],expected=[legacyPin,pins[prod]];
  const read=async(name,version)=>{
   const first=await active(name);need(first.version===version,'LEGACY_PIN_DRIFT');
   const [m,b]=await Promise.all([get('/scripts/'+name+'/versions/'+version),get('/workers/'+name+'/versions/'+version+'?include=modules')]);
   const modules=b.result.modules;
   need(m.result.id===version&&Array.isArray(modules)&&modules.length&&new Set(modules.map(x=>x.name)).size===modules.length,'LEGACY_SOURCE_INVENTORY');
   const source=modules.map(x=>{need(typeof x.content_base64==='string'&&x.content_base64.length,'MODULE_BYTES');return {name:x.name,source:Buffer.from(x.content_base64,'base64').toString('utf8')};});
   const after=await active(name);need(first.version===after.version&&first.deployment===after.deployment,'LEGACY_CONCURRENT_DRIFT');
   return {meta:m.result,source,version};
  };
  const [old,production]=await Promise.all(names.map((n,i)=>read(n,expected[i])));
  const ts=(await import('node:module')).createRequire(import.meta.url)(process.env.APP511_TYPESCRIPT_PATH);
  const parse=m=>{const f=ts.createSourceFile(m.name,m.source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);need(!f.parseDiagnostics.length,'ACTIVE_SOURCE_SYNTAX');return f;};
  const watch=['syncExploreCatalogTrack066','handleMusicNotePublicationSingleWrite016','handleMusicNoteVisibility047','handleMusicNotePublicationBatch048','handleVisibilityR2CoreLegacy017','requestTrackCatalogMutation103','reconcilePublicationProjection103'];
  const found=new Set(),callers=new Map(),routeLiterals=new Set();
  for(const mod of old.source){
   const f=parse(mod);
   const walk=(n,owner='module')=>{
    if(ts.isFunctionDeclaration(n)&&n.name){owner=n.name.text;if(watch.includes(owner))found.add(owner);}
    if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&watch.includes(n.expression.text)){
     const key=n.expression.text;const set=callers.get(key)||new Set();set.add(owner);callers.set(key,set);
    }
    if(ts.isStringLiteralLike(n)&&['/v1/publications','/v1/me/music-note-publications/batch','/v1/music-note-publication-content'].includes(n.text))routeLiterals.add(n.text);
    ts.forEachChild(n,x=>walk(x,owner));
   };walk(f);
  }
  const testServices=bind(production.meta).filter(b=>b.type==='service'&&(b.service??b.script_name)===legacy).map(b=>b.name);
  const references=[];
  for(const mod of production.source){
   const f=parse(mod);
   const walk=(n,owner='module')=>{
    if(ts.isFunctionDeclaration(n)&&n.name)owner=n.name.text;
    else if(ts.isMethodDeclaration(n)&&n.name&&ts.isIdentifier(n.name))owner=n.name.text;
    if(ts.isPropertyAccessExpression(n)&&testServices.includes(n.name.text)){
     references.push({binding:n.name.text,module:mod.name,owner:/^[\w$]+$/.test(owner)?owner:'module'});
    }
    ts.forEachChild(n,x=>walk(x,owner));
   };walk(f);
  }
  const legacyCode=old.source.map(m=>m.source).join('\n');
  const summary={status:'APP511_LEGACY_SHARED_WRITER_SOURCE_OBSERVATION',worker:legacy,version:legacyPin,moduleCount:old.source.length,legacyCatalogWriterDeclared:found.has('syncExploreCatalogTrack066'),legacyCatalogCallers:[...(callers.get('syncExploreCatalogTrack066')||[])].sort(),publicationHandlers:watch.slice(1,5).filter(n=>found.has(n)),routeLiterals:[...routeLiterals].sort(),new103WriterDeclared:found.has('requestTrackCatalogMutation103'),new103RecoveryDeclared:found.has('reconcilePublicationProjection103'),admissionFlagInSource:legacyCode.includes('SORIDRAW_CATALOG_ALL_WRITERS_READY_103'),productionTestServiceBindings:testServices,productionReferences:[...new Map(references.map(x=>[JSON.stringify(x),x])).values()],cloudWrites:0,appEndpointRequests:0,writerClosure:false};
  console.log(JSON.stringify(summary));
  return summary;
 }
 return {inventory,inspectLegacyPath,observeLive,observeVersion,readSourceHead,readJournal:async()=>null,compareAndSwapJournal:fail,verifyApproval:async()=>null,verifyPreconditions:async()=>false,readAdmissionFence:async()=>null,acquireAuthority:async()=>null,assertAuthority:async()=>false,releaseAuthority:fail,stage:fail,activate:fail,smoke:async()=>false,proveOperationAck:async()=>null};
}
export function assessWriterClosure511(observation){
 const outsiders=observation.potentialWriters.filter(x=>!x.knownCandidateTarget);
 const blockers=['EXCLUSIVE_DEPLOYMENT_AUTHORITY_UNPROVEN','PERSISTENT_JOURNAL_NOT_CONNECTED','DURABLE_ADMISSION_FENCE_UNPROVEN','LEGACY_IN_FLIGHT_DRAIN_UNPROVEN','EXTERNAL_API_WRITERS_UNEXCLUDED','EXACT_RUNTIME_DATE_UNPROVEN','DIRECTOR_APPROVAL_REQUIRED'];
 if(outsiders.length)blockers.push('OTHER_SHARED_RESOURCE_WRITERS_UNCLASSIFIED');
 if(observation.listedAll!==true||observation.unreadable.length)blockers.push('INVENTORY_COMPLETENESS_UNPROVEN');
 return {status:'HOLD',blockers,otherPotentialWriters:outsiders.map(x=>x.name),readOnly:true,releaseAllowed:false};
}
export async function inspectLive511(){
 need(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_REF==='refs/heads/qa/app511-active-worker-bridge-1539'&&process.env.GITHUB_RUN_ATTEMPT==='1','WORKFLOW_SCOPE');
 const readSourceHead=async()=>{
  const res=await fetch('https://api.github.com/repos/andrawing1212/soridraw-music/git/ref/heads/preview',{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+process.env.GITHUB_TOKEN,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(20000)});
  need(res.ok,'GITHUB_REF');return (await res.json()).object?.sha;
 };
 need(await readSourceHead()===SOURCE,'SOURCE_DRIFT');
 const p=makeReadonlyPorts511({token:process.env.CLOUDFLARE_API_TOKEN,readSourceHead});
 if(process.argv[2]==='--legacy-source-readonly'){
  await p.inspectLegacyPath();
  need(await readSourceHead()===SOURCE,'SOURCE_DRIFT');
  console.log('APP511_LEGACY_WRITER_INSPECTION_COMPLETE;RELEASE=HOLD;CLOUD_WRITES=0');return;
 }
 const observation=await p.inventory();
 const result=assessWriterClosure511(observation);
 need(await readSourceHead()===SOURCE,'SOURCE_DRIFT');
 // Read ports genuinely connected. Write/authority/approval ports deliberately
 // remain unavailable; no claim that a credential possesses write permission.
 console.log(JSON.stringify({status:'APP511_EXISTING_AUTH_READ_PORTS_PASS',targets:observation.targets,cloudWrites:0,writePermissionTested:false}));
 console.log(JSON.stringify({status:'APP511_SHARED_WRITER_INVENTORY',...observation}));
 console.log(JSON.stringify({...result,status:'APP511_LIVE_RELEASE_HOLD',cloudWrites:0}));
}
if(['--live-readonly','--legacy-source-readonly'].includes(process.argv[2]))await inspectLive511();
