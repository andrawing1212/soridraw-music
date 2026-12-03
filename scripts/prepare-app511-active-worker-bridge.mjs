// Source preparation only: no cloud mutation, no deployment authority.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { posix } from 'node:path';
const SOURCE='0c65c73665c516c7ab548b1634ae10430be2598a';
const PRE='soridraw-explore-preview',PRO='soridraw-explore-api';
const PRE_PIN='f9d0076b-e3b6-4743-b06f-a6ac4aa4f473',PRO_PIN='b19828b2-e6d4-4b70-8b5b-2afe2bccfc32';
const CORE='preview-entry.mjs',MAIN='owner-follow-entry-607.mjs';
const CORE_SHA='1a04794f666e524734f548ec153c062401bfbd4024ff9dbb45fab036b40c41f4';
const sha=x=>createHash('sha256').update(x).digest('hex');
function parse(diff){
 const hunks=[];let h;
 for(const line of diff.split('\n')){
  const m=/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
  if(m){h={line:+m[1],oldN:+(m[2]??1),newN:+(m[4]??1),before:[],after:[]};hunks.push(h);continue;}
  if(!h||line==='')continue;
  assert(/^[ +\-]/.test(line),'UNSUPPORTED_DIFF_LINE');
  if(line[0]!=='+' )h.before.push(line.slice(1));
  if(line[0]!=='-' )h.after.push(line.slice(1));
 }
 assert(hunks.length>0,'EMPTY_DELTA');
 for(const h of hunks)assert(h.oldN===h.before.length&&h.newN===h.after.length&&h.oldN>0&&h.newN>0,'UNSAFE_HUNK');
 return hunks;
}
function transplant(text,hunks){
 assert(text.endsWith('\n'),'SOURCE_NEWLINE_REQUIRED');
 let result='\n'+text;const conflicts=[];
 for(const h of hunks){
  const a='\n'+h.before.join('\n')+'\n',b='\n'+h.after.join('\n')+'\n';
  const at=result.indexOf(a);
  if(at<0||result.indexOf(a,at+1)>=0){conflicts.push({baseLine:h.line,reason:at<0?'MISSING':'AMBIGUOUS'});continue;}
  result=result.slice(0,at)+b+result.slice(at+a.length);
 }
 return {conflicts,source:conflicts.length?null:result.slice(1)};
}
// A second, local-only preparation method for conflicting exact contexts.
// Git's three-way merge keeps disjoint live changes; any overlap stays HOLD.
function threeWay(active,base,next){
 const dir=mkdtempSync(posix.join(tmpdir(),'app511-bridge-'));
 try{
  const paths=['active','base','next'].map(n=>posix.join(dir,n));
  [active,base,next].forEach((v,i)=>writeFileSync(paths[i],v));
  const r=spawnSync('git',['merge-file','--diff3','-p','-L','ACTIVE','-L','BASE','-L','CANDIDATE',...paths],{encoding:'utf8',maxBuffer:32*1024*1024});
  assert(Number.isInteger(r.status)&&r.status>=0&&r.status<=127,'THREE_WAY_TOOL_FAILURE');
  if(r.status===0)return {source:r.stdout,conflicts:[]};
  const conflicts=[];let offset=0;
  for(const m of r.stdout.matchAll(/^<<<<<<< ACTIVE\n[\s\S]*?^\|\|\|\|\|\|\| BASE\n([\s\S]*?)^=======\n[\s\S]*?^>>>>>>> CANDIDATE$/gm)){
   const start=base.indexOf(m[1],offset);
   if(start>=0)offset=start+m[1].length;
   const line=start<0||!m[1]?null:base.slice(0,start).split('\n').length;
   conflicts.push({baseLine:line,baseLines:m[1].split('\n').length-1});
  }
  return {source:null,conflicts,conflictCount:r.status};
 }finally{rmSync(dir,{recursive:true,force:true});}
}
const inverse=hunks=>hunks.slice().reverse().map(h=>({...h,before:h.after,after:h.before}));
function selftest(){
 const d='@@ -2,3 +2,3 @@\n left\n-old\n+new\n right\n';
 const h=parse(d),a='outside\nleft\nold\nright\nend\n',b='outside\nleft\nnew\nright\nend\n';
 assert.equal(transplant(a,h).source,b);assert.equal(transplant(b,inverse(h)).source,a);
 assert.equal(transplant(a.replace('old','different'),h).source,null);
 assert.equal(transplant(a+a,h).conflicts[0].reason,'AMBIGUOUS');
 assert.throws(()=>parse('@@ -1,2 +1,2 @@\n-x\n+y\n'));
 const baseline='a\nb\nc\nd\ne\nf\n',live='A\nb\nc\nd\ne\nf\n',target='a\nb\nc\nd\ne\nF\n';
 const merged=threeWay(live,baseline,target);
 assert.equal(merged.source,'A\nb\nc\nd\ne\nF\n');
 assert.equal(threeWay(merged.source,target,baseline).source,live);
 assert.equal(threeWay(live,baseline,target.replace('a\n','B\n')).source,null);
 console.log('APP511_BRIDGE_EXACT_ANCHOR_AND_REVERSE_SELFTEST=PASS');
 console.log('APP511_BRIDGE_DISJOINT_THREE_WAY_AND_OVERLAP_HOLD_SELFTEST=PASS');
}
async function linked(mods){
 const ctx=vm.createContext({}),map=new Map();
 for(const m of mods){assert(!map.has(m.name));map.set(m.name,new vm.SourceTextModule(m.source,{context:ctx,identifier:m.name}));}
 const cloud=new vm.SyntheticModule(['DurableObject','WorkerEntrypoint','RpcTarget','env','ctx','waitUntil','exports'],function(){},{context:ctx});
 const resolve=(spec,ref)=>{
  if(spec==='cloudflare:workers')return cloud;
  assert(spec.startsWith('./')||spec.startsWith('../'),'UNEXPECTED_MODULE_IMPORT');
  const name=posix.normalize(posix.join(posix.dirname(ref.identifier),spec));
  assert(map.has(name),'MISSING_MODULE_IMPORT');return map.get(name);
 };
 for(const m of map.values())if(m.status==='unlinked')await m.link(resolve);
 return Object.getOwnPropertyNames(map.get(CORE).namespace).sort();
}
async function main(){
 selftest();
 const [beforePath,afterPath]=process.argv.slice(2);
 assert(beforePath&&afterPath,'BUNDLES_REQUIRED');
 const old=readFileSync(beforePath,'utf8'),next=readFileSync(afterPath,'utf8');
 const d=spawnSync('git',['diff','--no-index','--no-color','--no-ext-diff','-U5','--',beforePath,afterPath],{encoding:'utf8',maxBuffer:32*1024*1024});
 assert.equal(d.status,1,'DELTA_REQUIRED');
 const hunks=parse(d.stdout);assert(transplant(old,hunks).source===next,'BASE_DELTA_RECONSTRUCTION');
 assert(transplant(next,inverse(hunks)).source===old,'BASE_DELTA_REVERSE');
 const token=process.env.CLOUDFLARE_API_TOKEN;assert(token&&token.length>10,'TOKEN_REQUIRED');
 const root='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
 const get=async path=>{
  const r=await fetch(root+path,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(30000)});
  assert(r.ok,'CF_GET_HTTP_'+r.status);const j=await r.json();assert(j.success===true&&j.result,'CF_GET_RESPONSE');return j.result;
 };
 const active=async(name,pin)=>{
  const v=(await get('/scripts/'+name+'/deployments?per_page=1')).deployments?.[0]?.versions;
  assert(v?.length===1&&v[0].version_id===pin&&Number(v[0].percentage)===100,'ACTIVE_VERSION_DRIFT');
 };
 const meta=async(name,pin)=>{
  const m=await get('/scripts/'+name+'/versions/'+pin);
  assert(m.id===pin&&Array.isArray(m.resources?.bindings)&&m.resources?.script_runtime,'VERSION_METADATA');
  const bindings=new Map(m.resources.bindings.map(x=>[x.name,x]));assert.equal(bindings.size,m.resources.bindings.length);
  return {bindings,runtime:m.resources.script_runtime};
 };
 await Promise.all([active(PRE,PRE_PIN),active(PRO,PRO_PIN)]);
 const [p,q,bundle,schedule]=await Promise.all([meta(PRE,PRE_PIN),meta(PRO,PRO_PIN),get('/workers/'+PRE+'/versions/'+PRE_PIN+'?include=modules'),get('/scripts/'+PRE+'/schedules')]);
 const mods=bundle.modules?.map(m=>({name:m.name,source:Buffer.from(m.content_base64,'base64').toString('utf8')}));
 assert(mods?.length===15&&new Set(mods.map(m=>m.name)).size===15&&mods.some(m=>m.name===MAIN),'MODULE_INVENTORY');
 const core=mods.find(m=>m.name===CORE);assert(core&&sha(core.source)===CORE_SHA,'ACTIVE_CORE_PIN');
 assert(Array.isArray(schedule.schedules),'SCHEDULE_METADATA');
 const flag=(m,n)=>{const b=m.bindings.get(n);if(!b)return 'ABSENT';if(b.type!=='plain_text')return 'UNKNOWN';const v=b.text??b.value;return v==='1'?'ON':v==='0'?'OFF':'UNKNOWN';};
 const name='EXPLORE_LIKE_BATCH_SCHEDULER';const doId=m=>{const b=m.bindings.get(name);return b?.type==='durable_object_namespace'?(b.namespace_id??b.id??null):null;};
 console.log(JSON.stringify({source:SOURCE,preview:PRE_PIN,production:PRO_PIN,activeCore:CORE_SHA,modules:mods.length,previewBindings:p.bindings.size,productionBindings:q.bindings.size,cronCount:schedule.schedules.length,catalogFlags:[flag(p,'SORIDRAW_CATALOG_ALL_WRITERS_READY_103'),flag(q,'SORIDRAW_CATALOG_ALL_WRITERS_READY_103')],sharedSchedulerIdentity:doId(p)&&doId(q)?doId(p)===doId(q):'UNEXPOSED',deltaHunks:hunks.length,beforeBundle:sha(old),afterBundle:sha(next)}));
 // Distinguish the legacy PROD scheduler from the existing shared adapter.
 const productionBundle=await get('/workers/'+PRO+'/versions/'+PRO_PIN+'?include=modules');
 const adapter=productionBundle.modules?.find(m=>m.name==='release-shared-like-scheduler.mjs');
 const adapterSource=adapter?Buffer.from(adapter.content_base64,'base64').toString('utf8'):'';
 const shared=q.bindings.get('RELEASE_SHARED_LIKE_SCHEDULER');
 const sharedId=shared?.type==='durable_object_namespace'?(shared.namespace_id??shared.id??null):null;
 console.log(JSON.stringify({status:'APP511_SHARED_AUTHORITY_METADATA',productionSharedAliasMatchesPreview:sharedId&&doId(p)?sharedId===doId(p):'UNEXPOSED',catalogWriterBindingPresent:[p.bindings.has('EXPLORE_CATALOG_WRITER_103'),q.bindings.has('EXPLORE_CATALOG_WRITER_103')],productionAdapterPresent:!!adapter,adapterDigest:adapter?sha(adapterSource):null,adapterHasLocalPublicationRoute:adapterSource.includes('/music-note-publication-103/'),adapterProjectsExistingScheduler:adapterSource.includes('composeSharedScheduler')&&adapterSource.includes('RELEASE_SHARED_LIKE_SCHEDULER')}));
 // Reuse #47170548545; run only new production local publication compatibility.
 assert.equal(sha(old),'0fe8627348b4c880d5a966adbccdedc4cb951f16c1fa20b3374a1f757ef16c88','BASE_BUNDLE_DRIFT');
 assert.equal(sha(next),'c6cb8876efb1f9d02e12a1c889185cd3853e17698d31c5834100898634a8e185','CANDIDATE_BUNDLE_DRIFT');
 const {testProductionAdapter103}=await import('./app511-production-publication-bridge.mjs');
 await testProductionAdapter103(adapterSource,readFileSync('cloudflare/explore-worker/runtime/publication-recovery-client-103.mjs','utf8'));
 await Promise.all([active(PRE,PRE_PIN),active(PRO,PRO_PIN)]);
 console.log('APP511_TARGETED_PRODUCTION_BRIDGE=COMPLETE;RELEASE=HOLD;CLOUD_WRITES=0');
 return;
 const result=transplant(core.source,hunks);
 if(result.source!==null){
  assert(transplant(result.source,inverse(hunks)).source===core.source,'LIVE_DELTA_REVERSE');
  const candidate=mods.map(m=>m.name===CORE?{...m,source:result.source}:m);
  const orig=await linked(mods),changed=await linked(candidate);assert.deepEqual(changed,orig,'CORE_EXPORT_DRIFT');
  assert(result.source.includes('/v1/music-note-publication-content')&&result.source.includes('SORIDRAW_CATALOG_ALL_WRITERS_READY_103'),'MISSING_NEW_CONTRACT');
  console.log(JSON.stringify({status:'EXACT_LOCAL_TRANSPLANT_PASS',candidateCore:sha(result.source),unchangedCompanions:14,exportsPreserved:true}));
 }else{
  console.log(JSON.stringify({status:'ACTIVE_SOURCE_TRANSPLANT_HOLD',conflicts:result.conflicts}));
  const merged=threeWay(core.source,old,next);
  if(merged.source!==null){
   const reversed=threeWay(merged.source,next,old);
   assert(reversed.source===core.source,'THREE_WAY_REVERSE_NOT_EXACT');
   const candidate=mods.map(m=>m.name===CORE?{...m,source:merged.source}:m);
   assert.deepEqual(await linked(candidate),await linked(mods),'CORE_EXPORT_DRIFT');
   assert(merged.source.includes('/v1/music-note-publication-content')&&merged.source.includes('SORIDRAW_CATALOG_ALL_WRITERS_READY_103'),'MISSING_NEW_CONTRACT');
   console.log(JSON.stringify({status:'REVERSIBLE_LOCAL_THREE_WAY_PASS',candidateCore:sha(merged.source),unchangedCompanions:14,exportsPreserved:true}));
  }else{
   const lines=old.split('\n');
   const hints=merged.conflicts.map(x=>{
    const recent=x.baseLine?lines.slice(Math.max(0,x.baseLine-150),x.baseLine).reverse():[];
    const symbol=recent.map(l=>/^\s*(?:async\s+)?function\s+([\w$]+)\s*\(/.exec(l)?.[1]).find(Boolean)??null;
    return {...x,nearbyFunction:symbol};
   });
   console.log(JSON.stringify({status:'THREE_WAY_OVERLAP_HOLD',conflictCount:merged.conflictCount,conflicts:hints}));
  }
 }
 await Promise.all([active(PRE,PRE_PIN),active(PRO,PRO_PIN)]);
 console.log('APP511_ACTIVE_SOURCE_PREFLIGHT=COMPLETE;RELEASE=HOLD;CLOUD_WRITES=0');
}
if(process.argv[2]==='--self-test')selftest();else await main().catch(e=>{console.error('APP511_BRIDGE_HOLD: '+(e?.code==='ERR_ASSERTION'?e.message.split('\n')[0]:e?.name||'ERROR'));process.exitCode=1;});
