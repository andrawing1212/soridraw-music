// Source-only isolation candidate for the pinned legacy Worker. No uploader.
 // All ingress is denied (including GET, since reads may materialize caches).
 // During DRAIN the existing alarm is retained, but only a separately proven
 // global admission barrier may authorize executing it. It can drain shared
 // queues, not merely TEST-origin rows. No live authority implementation here.
import assert from 'node:assert/strict';
import {runOwnedCurated511} from './app511-owned-curated-handoff.mjs';
import {inspectLegacyHandoff511} from './app511-legacy-inspection.mjs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const hash=s=>createHash('sha256').update(s).digest('hex');
const pin='fc9763d0-017e-4865-a172-ff92881de41e';
const name='soridraw-explore-test';
const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
const helper=String.raw`
function legacyIsolationDenied511() {
 return Response.json({ok:false,error:{code:"LEGACY_WRITER_ISOLATED"}},{status:503,headers:{"Cache-Control":"no-store"}});
}
// The synthetic authority port has NO production binding or live adapter.
// In its absence preserve alarms; never run the shared queue.
async function legacyIsolationAlarm511(object,invoke) {
 const port=object.env?.APP511_LEGACY_DRAIN_AUTHORITY;
 // This is an abstract trusted port; never accept a public request header,
 // a plain-text flag, a caller-supplied JSON boolean, or a URL as authority.
 // A real implementation must provide a fenced lease held through oldAlarm
 // and independently prove all producers stopped. NOT deployable today.
 const lease=port&&typeof port.acquire==="function"&&typeof port.release==="function"
  ?await port.acquire(object.ctx.id.toString()).catch(()=>null):null;
 if(!lease){
  const next=Date.now()+900000;
  const existing=await object.ctx.storage.getAlarm();
  if(existing===null||existing<next)await object.ctx.storage.setAlarm(next);
  return;
 }
 try{
  await invoke();
 }catch(error){
  const next=Date.now()+900000;
  const existing=await object.ctx.storage.getAlarm();
  if(existing===null||existing<next)await object.ctx.storage.setAlarm(next);
  throw error;
 }finally{await port.release(lease);}
}
`;
function tsFor(){return createRequire(import.meta.url)(process.env.APP511_TYPESCRIPT_PATH||'typescript');}
export function prepareLegacyAdapter511(source,owned=false,inspection=false){
 assert(!inspection||owned,'INSPECTION_REQUIRES_PINNED_OWNER');
 if(owned)assert.equal(hash(source),'897bfd8b7793f34ed74ea16d2249798c6529a48170c4b338f508521f756fd5f3','PINNED_HANDOFF_SOURCE');
 const ts=tsFor(),parse=s=>{const f=ts.createSourceFile('legacy.mjs',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);assert.equal(f.parseDiagnostics.length,0,'SOURCE_PARSE');return f;};
 const f=parse(source);
 const exp=f.statements.filter(n=>ts.isExportDeclaration(n)&&n.exportClause&&ts.isNamedExports(n.exportClause)).flatMap(n=>n.exportClause.elements);
 const exports=exp.filter(n=>n.name.text==='ExploreLikeBatchScheduler103');
 assert.equal(exports.length,1,'SCHEDULER_EXPORT');
 const className=(exports[0].propertyName??exports[0].name).text;
 const classes=f.statements.filter(n=>ts.isClassDeclaration(n)&&n.name?.text===className);
 for(const statement of f.statements.filter(ts.isVariableStatement))for(const d of statement.declarationList.declarations){
  if(d.name.getText(f)===className&&d.initializer&&ts.isClassExpression(d.initializer))classes.push(d.initializer);
 }
 assert.equal(classes.length,1,'EXACT_LEGACY_SCHEDULER');
 const klass=classes[0],method=(owner,n)=>owner.members.filter(m=>ts.isMethodDeclaration(m)&&m.name.getText(f)===n);
 const fetches=method(klass,'fetch'),alarms=method(klass,'alarm');
 assert.equal(fetches.length,1,'SCHEDULER_FETCH');assert.equal(alarms.length,1,'SCHEDULER_ALARM');
 const defaults=exp.filter(n=>n.name.text==='default');assert.equal(defaults.length,1,'DEFAULT_EXPORT');
 const entryName=defaults[0].propertyName?.text;assert(entryName,'DEFAULT_ENTRY_NAME');
 const entryDecl=f.statements.filter(ts.isVariableStatement).flatMap(n=>n.declarationList.declarations).filter(n=>n.name.getText(f)===entryName);
 assert.equal(entryDecl.length,1,'DEFAULT_DECL');const obj=entryDecl[0].initializer;
 assert(ts.isObjectLiteralExpression(obj),'DEFAULT_OBJECT');
 assert(obj.properties.every(x=>ts.isMethodDeclaration(x)||ts.isPropertyAssignment(x)),'ENTRY_PROPERTY_SHAPE');
 const handlers=obj.properties.map(x=>x.name?.getText(f));
 assert(handlers.includes('fetch'),'ENTRY_FETCH');
 // All exported event handlers must be explicitly accounted for, not
 // unknown RPC/queue handlers silently retained. Existing class exports
 // other than the one scheduler are a hard HOLD.
 assert(handlers.every(x=>['fetch','scheduled','queue'].includes(x)),'UNKNOWN_ENTRY_HANDLER');
 const external=exp.map(n=>n.name.text);assert(external.every(n=>n==='default'||n==='ExploreLikeBatchScheduler103'),'UNKNOWN_EXPORT');
 assert(klass.members.every(m=>!ts.isGetAccessor(m)&&!ts.isSetAccessor(m)),'UNKNOWN_ACCESSOR');
 const edits=[];
 // DO RPC can invoke public methods without fetch. Privatize internal
 // methods and direct this.method references, refusing dynamic dispatch.
 const internal=klass.members.filter(m=>ts.isMethodDeclaration(m)&&!['fetch','alarm'].includes(m.name.getText(f)));
 assert(internal.every(m=>ts.isIdentifier(m.name)&&!m.modifiers?.some(x=>x.kind===ts.SyntaxKind.StaticKeyword)),'INTERNAL_METHOD_SHAPE');
 const names=new Set(internal.map(m=>m.name.text));
 assert.equal(names.size,internal.length,'DUPLICATE_METHOD');
 for(const m of internal)edits.push({at:m.name.getStart(f),end:m.name.getStart(f),replacement:'#'});
 const scan=(n,inClass=false)=>{
  inClass=inClass||n===klass;
  if(ts.isPropertyAccessExpression(n)&&names.has(n.name.text)){
   assert(inClass&&n.expression.kind===ts.SyntaxKind.ThisKeyword,'EXTERNAL_INTERNAL_METHOD_REFERENCE');
   edits.push({at:n.name.getStart(f),end:n.name.getStart(f),replacement:'#'});
  }
  if(inClass&&ts.isElementAccessExpression(n)&&n.expression.kind===ts.SyntaxKind.ThisKeyword)throw Error('DYNAMIC_INTERNAL_METHOD_ACCESS');
  ts.forEachChild(n,x=>scan(x,inClass));
 };scan(f);
 for(const x of obj.properties){
  assert(ts.isMethodDeclaration(x)&&x.body,'ENTRY_METHOD');
  const n=x.name.getText(f);
  edits.push({at:x.body.getStart(f)+1,end:x.body.getStart(f)+1,replacement:n==='fetch'?' return legacyIsolationDenied511(); ':' throw Error("LEGACY_EVENT_FENCED"); '});
 }
 const fm=fetches[0];assert(fm.body);
 edits.push({at:fm.body.getStart(f)+1,end:fm.body.getStart(f)+1,replacement:' return legacyIsolationDenied511(); '});
 const am=alarms[0];assert(am.body);
 const begin=am.body.getStart(f)+1,end=am.body.end-1,old=source.slice(begin,end);
 // Keep legacy alarm body byte-identical. A storage failure is NOT silently
 // treated as successful completion. No additional DO class or migration.
 if(owned)assert(names.has('runCuratedRepair468'),'CURATED_OWNER_MISSING');
 edits.push({at:begin,end:begin,replacement:(owned?
  ' return this.ctx.blockConcurrencyWhile(()=>runOwnedCurated511(this, env=>new '+className+'(this.ctx,env).#runCuratedRepair468())); ':'')+' return legacyIsolationAlarm511(this, async()=>{'});
 edits.push({at:end,end,replacement:'\n });'});
 assert(!source.includes('legacyIsolationDenied511')&&!source.includes('legacyIsolationAlarm511'),'HELPER_COLLISION');
 if(inspection){
  assert(!source.includes('app511InspectHandoff')&&!source.includes('inspectLegacyHandoff511'),'INSPECTION_COLLISION');
  edits.push({at:klass.end-1,end:klass.end-1,replacement:'\n async app511InspectHandoff(grant){return inspectLegacyHandoff511(this,grant);}\n'});
 }
 const ordered=edits.sort((a,b)=>b.at-a.at);
 let candidate=source;
 for(const e of ordered)candidate=candidate.slice(0,e.at)+e.replacement+candidate.slice(e.end);
 const prefix=(inspection?inspectLegacyHandoff511.toString()+'\n':'')+(owned?runOwnedCurated511.toString()+'\n'+helper:helper);
 candidate=prefix+'\n'+candidate;
 parse(candidate);
 // Exact undo verifies no other legacy bytes changed.
 let undo=candidate.slice(prefix.length+1);
 for(const e of [...ordered].reverse())undo=undo.slice(0,e.at)+undo.slice(e.at+e.replacement.length);
 assert.equal(undo,source,'EXACT_REVERSE');
 // Exact inverse already proves only guard insertions and private markers.
 assert(old.length>0,'OLD_ALARM_EMPTY');
 return {candidate,originalSha:hash(source),candidateSha:hash(candidate),className:'ExploreLikeBatchScheduler103',entryName,handlers,privatizedRpcMethods:[...names].sort(),liveDeployable:false};
}
export async function verifyAdapterPolicy511(){
 const fake=String.raw`class ExploreLikeBatchScheduler103 extends Base {
 async fetch(r){this.calls.push('new-write');return new Response('ok')}
 async runOld(){this.calls.push('old-alarm');if(this.fail)throw Error('legacy-fail')}
 async alarm(){await this.runOld()}
}
var entry={async fetch(){throw Error('legacy-write')},async scheduled(){throw Error('legacy-cron')}};
export {ExploreLikeBatchScheduler103,entry as default};
`;
 const p=prepareLegacyAdapter511(fake),body=p.candidate.replace(/export \{ExploreLikeBatchScheduler103,entry as default\};/,'globalThis.out={ExploreLikeBatchScheduler103,entry};');
 class Base{constructor(ctx,env){this.ctx=ctx;this.env=env;this.calls=[];}}
 const c=vm.createContext({Base,Response,Date,Error});vm.runInContext(body,c);
 const {entry,ExploreLikeBatchScheduler103:Scheduler}=c.out;
 for(const method of ['GET','POST','PUT','DELETE','OPTIONS','PATCH'])assert.equal((await entry.fetch(new Request('https://fixture.invalid',{method}))).status,503);
 await assert.rejects(()=>entry.scheduled(),/LEGACY_EVENT_FENCED/);
 const state={pending:{accepted:'prior-work'},alarm:null},storage={getAlarm:async()=>state.alarm,setAlarm:async n=>{state.alarm=n;}};
 const ctx={storage,id:{toString:()=> 'synthetic-old-object'}};
 let x=new Scheduler(ctx,{});
 assert.equal((await x.fetch(new Request('https://fixture.invalid/schedule',{method:'POST'}))).status,503);
 assert.equal(typeof x.runOld,'undefined');
 await x.alarm();assert.equal(x.calls.length,0);assert.equal(state.pending.accepted,'prior-work');assert(state.alarm>Date.now());
 let acquired=0,released=0,allowed=true;
 const authority={acquire:async id=>{assert.equal(id,'synthetic-old-object');acquired++;return allowed?'lease':null;},release:async l=>{assert.equal(l,'lease');released++;}};
 x=new Scheduler(ctx,{APP511_LEGACY_DRAIN_AUTHORITY:authority});
 await x.alarm();assert.deepEqual(Array.from(x.calls),['old-alarm']);assert.equal(released,1);
 x.fail=true;await assert.rejects(()=>x.alarm(),/legacy-fail/);assert.equal(released,2);assert(state.alarm>Date.now());
 allowed=false;await x.alarm();assert.equal(x.calls.length,2);assert.equal(released,2);assert.equal(acquired,3);
 assert.throws(()=>prepareLegacyAdapter511(fake.replace('async scheduled(){','async unknown(){')),/UNKNOWN_ENTRY_HANDLER/);
 assert.equal(prepareLegacyAdapter511(fake.replace('class ExploreLikeBatchScheduler103 extends','var ExploreLikeBatchScheduler103 = class extends')).privatizedRpcMethods[0],'runOld');
 console.log('APP511_LEGACY_ADAPTER_NEW_INGRESS_DO_AND_RPC_DENIED=PASS');
 console.log('APP511_LEGACY_ADAPTER_NO_AUTHORITY_PARKS_EXISTING_ALARM=PASS');
 console.log('APP511_LEGACY_ADAPTER_SYNTHETIC_LEASE_RETAINS_OLD_ALARM_AND_RETRY=PASS');
}
async function liveSource(){
 assert(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_REF==='refs/heads/qa/app511-active-worker-bridge-1539'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_RUN_ATTEMPT==='1');
 const token=process.env.CLOUDFLARE_API_TOKEN;assert(token?.length>10);
 async function get(path){const r=await fetch(root+path,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(20000)});assert(r.ok,'MANAGEMENT_GET_'+r.status);const j=await r.json();assert(j.success===true);return j.result;}
 const active=async()=>{const a=(await get('/scripts/'+name+'/deployments?per_page=1')).deployments[0];assert(a.versions.length===1&&a.versions[0].version_id===pin&&Number(a.versions[0].percentage)===100,'LEGACY_PIN_DRIFT');return a.id;};
 const before=await active(),v=await get('/workers/'+name+'/versions/'+pin+'?include=modules');
 assert(v.modules.length===1,'MODULE_COUNT');const m=v.modules[0],p=prepareLegacyAdapter511(Buffer.from(m.content_base64,'base64').toString('utf8'));
 assert.equal(await active(),before,'DEPLOYMENT_DRIFT');
 if(process.argv[2]==='--exact-runtime-readonly'){
  const meta=await get('/scripts/'+name+'/versions/'+pin);assert.equal(meta.id,pin);
  assert.equal(p.originalSha,'897bfd8b7793f34ed74ea16d2249798c6529a48170c4b338f508521f756fd5f3','ORIGINAL_DRIFT');
  delete process.env.CLOUDFLARE_API_TOKEN;
  const {verifyLegacyRuntime511}=await import('./verify-app511-legacy-adapter-workerd.mjs');
  await verifyLegacyRuntime511(p,meta.resources.script_runtime);
 }
 // Never print module bodies or upload them. Reproducible generator only.
 const {candidate,...summary}=p;
 console.log(JSON.stringify({status:'APP511_EXACT_LEGACY_ADAPTER_SOURCE_PREPARED',...summary,moduleName:m.name,version:pin,cloudWrites:0,testRequests:0,liveAuthorityConnected:false,actualDrainVerified:false}));
}
if(process.argv[2]==='--self-test')await verifyAdapterPolicy511();
if(['--live-source-readonly','--exact-runtime-readonly'].includes(process.argv[2]))await liveSource();
