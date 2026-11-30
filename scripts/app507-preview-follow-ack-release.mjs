// APP507 ACK - restore one PREVIEW Follow response using the existing APP718 release path.
// No user-data writes, D1/R2 migrations, Functions, Rules or other Worker deploys.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {isDeepStrictEqual} from 'node:util';
import {sameStagedWorkerRuntime660} from './lib/owner-follow-general660.mjs';
const ACCOUNT='e1a30fc9ef497fda1d34f4ab3dc1da45';
const PREVIEW='soridraw-explore-preview';
const TEST='soridraw-explore-test',PROD='soridraw-explore-api';
const OWNER='soridraw-owner-follow-preview-candidate';
const ORIGINAL='0c437089-d431-4ab4-b872-27029c906048';
const TEST_ORIGINAL='ddd2255a-75cc-4db9-8905-b47338558cb0';
const PROD_ORIGINAL='6ef25207-a1ea-482a-81d4-5df620660b28';
const OWNER_ORIGINAL='c71d7c12-ace4-4405-ab1a-d8c651c90559';
const TARGET_MODULE='preview-entry.mjs';
const MAIN_MODULE='owner-follow-entry-607.mjs';
const BEFORE='bfc1f195228e8fbcb6ed12270315c06b9d58d61c29e860de3f4c1eadda95316c';
const triggerPath='.deploy/app507-preview-follow-ack.trigger';
const APPROVAL='director_20261201_preview_follow_ack_cost_and_deploy';
const need=(condition,code)=>{if(!condition)throw Error('APP507_ACK_RELEASE_HOLD_'+code)};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
// Restore the existing APP662 ACK contract without a second canonical write
// or repair. The optional actor projection must not turn a committed mutation
// into an HTTP failure. Missing/dirty counts remain explicitly unverified.
const ackBefore=`  if (!result.duplicate) await invalidateFollowProfiles355(request, env, [actor, target]);
  return json({ ok: true, data: { uid: target, ...result,
    followerCount: current.bundle.body.data.profile.followerCount,
    followingCount: current.bundle.body.data.profile.followingCount } }, 200,`;
const ackAfter=`  // APP507: return APP662's exact settled counts for the existing actor RTDB
  // signal. One targeted R2 GET; no additional D1 query, repair, or write.
  let actorFollowing662 = null;
  let canonicalCounts662 = false;
  try {
    const actorProfile662 = await readFollowProfile354(env, actor, cutover);
    const count662 = actorProfile662.bundle?.body?.data?.profile?.followingCount;
    const valid662 = n => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= 1e9;
    canonicalCounts662 = current.sync.exact === true &&
      Object.keys(current.sync.pending).length === 0 &&
      actorProfile662.sync.exact === true &&
      Object.keys(actorProfile662.sync.pending).length === 0 &&
      valid662(count662) &&
      valid662(current.bundle.body.data.profile.followerCount) &&
      valid662(current.bundle.body.data.profile.followingCount);
    if (canonicalCounts662) actorFollowing662 = count662;
  } catch { /* Optional ACK enrichment cannot invalidate the committed result. */ }
  if (!result.duplicate) await invalidateFollowProfiles355(request, env, [actor, target]);
  return json({ ok: true, data: { uid: target, ...result,
    followerCount: current.bundle.body.data.profile.followerCount,
    followingCount: current.bundle.body.data.profile.followingCount,
    followProtocol: 354, canonicalCounts662, actorFollowingCount: actorFollowing662 } }, 200,`;
function patch(source){
 const begin=source.indexOf('async function handleFollowOverlay354(');
 const end=source.indexOf('\n}',begin)+2;
 need(begin>=0&&end>begin,'ACK_FUNCTION_BOUNDARY');
 const original=source.slice(begin,end);
 need(original.split(ackBefore).length===2&&!original.includes('canonicalCounts662'),'ACK_ANCHOR_DRIFT');
 const changed=original.replace(ackBefore,ackAfter);
 const edited=source.slice(0,begin)+changed+source.slice(end);
 need(edited.replace(changed,original)===source,'OTHER_SOURCE_DRIFT');
 return edited;
}
async function verifyExactAck(source){
 const edited=patch(source);
 const begin=edited.indexOf('async function handleFollowOverlay354(');
 const end=edited.indexOf('\n}',begin)+2;
 const handler=edited.slice(begin,end);
 for(const [mode,desired,verified] of [
  ['clean',true,true],['clean',false,true],['dirty',false,false],
  ['missing',false,false],['bad-count',false,false],['target-dirty',false,false],
 ]){
  let r2=0,d1=0,mutations=0,repairs=0,invalidations=0;
  const state=uid=>{
   r2++;
   if(uid==='actor'&&mode==='missing')throw Error('R2 unavailable');
   const dirty=uid==='actor'&&mode==='dirty';
   const exact=uid!=='target'||mode!=='target-dirty';
   return {sync:{exact,pending:dirty?{pending:true}:{}},
    bundle:{body:{data:{profile:{uid,followerCount:desired?1:0,
     followingCount:uid==='actor'?(mode==='bad-count'?null:desired?3:2):4}}}}};
  };
  const execute=new Function('throwApi','enforceFollowEdgeRateLimit355','orchestrateFollowOverlay354','readFollowProfile354','repairFollowProfile354','invalidateFollowProfiles355','json',
   handler+';return handleFollowOverlay354;')(
    code=>{throw Error(code)},async()=>{},
    async()=>{mutations++;return {following:desired,revision:101,duplicate:false}},
    async(_,uid)=>state(uid),async()=>{repairs++;},
    async()=>{invalidations++;},(data,status)=>({data,status}));
  const env={DB:{prepare:()=>({bind:()=>({first:async()=>{d1++;return {uid:'target'}}})})}};
  const result=await execute({json:async()=>({followOperationId:'synthetic_operation_1234',followExpectedRevision:100})},env,{},'actor','target',desired,{});
  assert.equal(result.status,200);
  assert.equal(result.data.data.following,desired);
  assert.equal(result.data.data.followProtocol,354);
  assert.equal(result.data.data.canonicalCounts662,verified);
  assert.equal(result.data.data.actorFollowingCount,verified?(desired?3:2):null);
  assert.equal(r2,2,'original target read + one actor read');
  assert.equal(d1,desired?1:0,'original public target lookup only');
  assert.equal(mutations,1);assert.equal(repairs,0);assert.equal(invalidations,1);
  console.log('ACK_CASE '+JSON.stringify({mode,desired,verified,r2,d1,mutations,repairs}));
 }
 console.log('ACK_EXACT_ACTIVE_FUNCTION_COST_DELTA_R2_B1_D1_R0_W0_R2_A0=PASS');
 return edited;
}
const token=String(process.env.CLOUDFLARE_API_TOKEN||'');
async function api(method,path,body){
 need(['GET','POST'].includes(method),'METHOD_FORBIDDEN');
 const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/'+path,{
  method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',
   Accept:'application/json'},
  ...(body===undefined?{}:{body:JSON.stringify(body)}),
  signal:AbortSignal.timeout(45000)
 });
 const data=await r.json().catch(()=>null);
 need(r.ok&&data?.success===true,'CF_'+method+'_'+r.status+'_'+String(data?.errors?.[0]?.code||''));
 return data.result;
}
async function deployment(name){
 const record=await api('GET','workers/scripts/'+name+'/deployments?per_page=1');
 const versions=record?.deployments?.[0]?.versions;
 need(Array.isArray(versions)&&versions.length===1&&Number(versions[0].percentage)===100&&
  uuid.test(versions[0].version_id||''),'ACTIVE_SPLIT_'+name);
 return versions[0].version_id;
}
async function exactProtected(){
 const names=[[TEST,TEST_ORIGINAL],[PROD,PROD_ORIGINAL],[OWNER,OWNER_ORIGINAL]];
 for(const [name,id] of names)need(await deployment(name)===id,'PROTECTED_VERSION_DRIFT_'+name);
}
async function snapshot(version){
 const [meta,bundle]=await Promise.all([
  api('GET','workers/scripts/'+PREVIEW+'/versions/'+version),
  api('GET','workers/workers/'+PREVIEW+'/versions/'+version+'?include=modules')
 ]);
 need(meta?.id===version,'VERSION_METADATA');
 const bindings=meta?.resources?.bindings,mods=bundle?.modules;
 need(Array.isArray(bindings)&&bindings.length>=5&&bindings.length<=100&&
  Array.isArray(mods)&&mods.length===15,'MODULE_OR_BINDING_INVENTORY');
 need(new Set(bindings.map(b=>b.name)).size===bindings.length&&
  new Set(mods.map(m=>m.name)).size===mods.length&&
  mods.every(m=>m.content_base64),'INVENTORY_DUPLICATE_OR_MISSING');
 const m=new Map(bindings.map(b=>[b.name,b]));
 need(m.get('SORIDRAW_ENVIRONMENT')?.text==='preview','NOT_PREVIEW_ENV');
 need(m.get('DB')?.type==='d1'&&
  String(m.get('DB')?.id||m.get('DB')?.database_id)==='217ef5b1-5d80-4f7c-afc7-9e07eb05c06b','DB_DRIFT');
 need(m.get('RATE_DB')?.type==='d1'&&
  String(m.get('RATE_DB')?.id||m.get('RATE_DB')?.database_id)==='aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f','RATE_DB_DRIFT');
 need(m.get('PROFILE_MEDIA')?.type==='r2_bucket'&&
  m.get('PROFILE_MEDIA')?.bucket_name==='soridraw-profile-media','R2_SHARED_DRIFT');
 need(m.get('EXPLORE_CACHE')?.type==='r2_bucket'&&
  m.get('EXPLORE_CACHE')?.bucket_name==='soridraw-profile-media-preview','R2_PREVIEW_DRIFT');
 need(!m.has('SORIDRAW_FOLLOW_SERVER_CLICK_713')||
  m.get('SORIDRAW_FOLLOW_SERVER_CLICK_713')?.text==='0','APP713_MUST_REMAIN_OFF');
 need(mods.some(m=>m.name===MAIN_MODULE)&&mods.some(m=>m.name===TARGET_MODULE),
  'MAIN_OR_TARGET_MODULE_MISSING');
 need(/^202[0-9]-\d{2}-\d{2}$/.test(meta?.resources?.script_runtime?.compatibility_date||''),
  'RUNTIME_DATE');
 return {meta,bindings,mods};
}
const bytes=m=>Buffer.from(m.content_base64,'base64');
async function patchedModules(record){
 const target=record.mods.find(m=>m.name===TARGET_MODULE);
 need(hash(bytes(target))===BEFORE,'PINNED_ACTIVE_MODULE_SHA');
 const edited=await verifyExactAck(bytes(target).toString('utf8'));
 console.log('APP507_ACK_PATCHED_MODULE_SHA='+hash(edited));
 const modules=record.mods.map(m=>m.name===TARGET_MODULE?
  {...m,content_base64:Buffer.from(edited).toString('base64')}:m);
 need(modules.filter((m,i)=>hash(bytes(m))!==hash(bytes(record.mods[i]))).length===1,
  'MULTIPLE_MODULES_CHANGED');
 return modules;
}
async function verifyStaged(version,original,modules){
 const staged=await snapshot(version);
 need(sameStagedWorkerRuntime660(
  original.meta.resources.script_runtime,staged.meta.resources.script_runtime),
  'STAGED_RUNTIME_DRIFT');
 const map=new Map(staged.bindings.map(b=>[b.name,b]));
 need(map.size===original.bindings.length,'STAGED_BINDING_COUNT');
 for(const b of original.bindings)
  need(isDeepStrictEqual(map.get(b.name),b),'STAGED_BINDING_DRIFT_'+b.name);
 const files=new Map(staged.mods.map(m=>[m.name,m]));
 need(files.size===modules.length,'STAGED_MODULES');
 for(const mod of modules)
  need(files.has(mod.name)&&hash(bytes(files.get(mod.name)))===hash(bytes(mod)),
   'STAGED_SOURCE_DRIFT_'+mod.name);
}
async function smoke(){
 const url='https://soridraw-explore-preview.andrawing1212.workers.dev/v1/profiles/qa717-no-real-user/follow-state';
 const r=await fetch(url,{method:'GET',headers:{Origin:'https://preview.soridraw.com'},
  signal:AbortSignal.timeout(20000)});
 need(r.status===401||r.status===403,'UNAUTHENTICATED_GET_SMOKE_'+r.status);
 console.log('APP507_ACK_UNAUTHENTICATED_PREVIEW_GET_REJECTED=PASS');
}
function trigger(){
 const rows=readFileSync(triggerPath,'utf8').trim().split(/\r?\n/);
 const expected=['release=app507_preview_follow_ack','approval='+APPROVAL,
  'target_worker='+PREVIEW,'previous_version='+ORIGINAL,
  'source_base=7bef5a920474ec90d2bb1427801b31de0a99a7e1','no_shared_data_rules_test_prod_change=true'];
 need(isDeepStrictEqual(rows,expected),'TRIGGER_CONTENT');
}
async function main(){
 const mode=process.argv[2];
 need(['--live-readonly','--apply-once'].includes(mode),'MODE');
 need(process.env.GITHUB_ACTIONS==='true'&&
  process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&
  process.env.CLOUDFLARE_ACCOUNT_ID===ACCOUNT&&token.length>=24,'RELEASE_SCOPE');
 trigger();
 if(mode==='--apply-once'){
  need(process.env.GITHUB_REF==='refs/heads/preview'&&
   process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_RUN_ATTEMPT==='1','APPLY_SCOPE');
  const previous=execFileSync('git',['rev-parse','HEAD^1'],{encoding:'utf8'}).trim();
  const changed=execFileSync('git',['diff','--name-only','HEAD^1','HEAD'],{encoding:'utf8'}).trim().split('\n').sort();
  need(previous==='7bef5a920474ec90d2bb1427801b31de0a99a7e1'&&isDeepStrictEqual(changed,[".deploy/app507-preview-follow-ack.trigger",".github/workflows/app507-preview-follow-ack-release.yml","scripts/app507-preview-follow-ack-release.mjs"]),'EXACT_MERGE_SCOPE');
 }
 await exactProtected();
 need(await deployment(PREVIEW)===ORIGINAL,'ACTIVE_VERSION_DRIFT');
 const old=await snapshot(ORIGINAL);
 const modules=await patchedModules(old);
 const runtime=old.meta.resources.script_runtime;
 // Check syntax of exactly the new module before any cloud mutation.
 const folder=mkdtempSync(join(tmpdir(),'app507-follow-ack-'));
 try{
  const f=join(folder,'preview-entry.mjs');
  writeFileSync(f,bytes(modules.find(m=>m.name===TARGET_MODULE)));
  execFileSync(process.execPath,['--check',f],{timeout:30000,stdio:'pipe'});
 }finally{rmSync(folder,{recursive:true,force:true})}
 need(await deployment(PREVIEW)===ORIGINAL,'PREFLIGHT_RACE');
 console.log('APP507_ACK_PREVIEW_ACTIVE_SOURCE_AND_ONE_MODULE=PASS');
 console.log('APP507_ACK_PREVIEW_SOURCE='+ORIGINAL);
 console.log('APP507_ACK_PREVIEW_BINDING_AND_RUNTIME_INHERIT=PASS');
 if(mode==='--live-readonly'){
  console.log('APP507_ACK_GET_ONLY_PREFLIGHT_PASS;SHARED_WRITES=0');
  return;
 }
 const payload={main_module:MAIN_MODULE,
  compatibility_date:runtime.compatibility_date,
  compatibility_flags:runtime.compatibility_flags||[],
  annotations:{'workers/tag':'app507-follow-ack-preview-follow-mutation-r2-read',
   'workers/message':'APP507_ACK exact settled Follow ACK restoration'},
  bindings:old.bindings.map(b=>({name:b.name,type:'inherit',version_id:ORIGINAL})),
  modules};
 const created=await api('POST','workers/workers/'+PREVIEW+'/versions?deploy=false',payload);
 const fresh=String(created?.id||'');
 need(uuid.test(fresh),'STAGE_VERSION_ID');
 console.log('APP507_ACK_STAGED_INACTIVE='+fresh);
 await verifyStaged(fresh,old,modules);
 need(await deployment(PREVIEW)===ORIGINAL,'PRE_ACTIVATION_RACE');
 await exactProtected();
 let attempt=false;
 try{
  attempt=true;
  await api('POST','workers/scripts/'+PREVIEW+'/deployments',{
   strategy:'percentage',versions:[{version_id:fresh,percentage:100}],
   annotations:{'workers/message':'APP507_ACK PREVIEW exact settled Follow ACK restoration'}});
  need(await deployment(PREVIEW)===fresh,'ACTIVATION_NOT_EXACT');
  await verifyStaged(fresh,old,modules);
  await exactProtected();
  await smoke();
  need(await deployment(PREVIEW)===fresh,'POSTFLIGHT_RACE');
 }catch(error){
  if(attempt){
   const actual=await deployment(PREVIEW).catch(()=>null);
   if(actual===fresh){
    await api('POST','workers/scripts/'+PREVIEW+'/deployments',{
     strategy:'percentage',versions:[{version_id:ORIGINAL,percentage:100}],
     annotations:{'workers/message':'APP507_ACK PREVIEW rollback failed smoke/postflight'}});
    need(await deployment(PREVIEW)===ORIGINAL,'ROLLBACK_NOT_CONFIRMED');
    console.error('APP507_ACK_AUTO_ROLLBACK=PASS');
   }else if(actual!==ORIGINAL){
    console.error('APP507_ACK_ROLLBACK_HOLD_CONCURRENT_VERSION='+String(actual));
   }
  }
  throw error;
 }
 console.log('APP507_ACK_PREVIEW_ACTIVE_NEW='+fresh);
 console.log('APP507_ACK_PREVIOUS_ROLLBACK='+ORIGINAL);
 console.log('APP507_ACK_TEST_PROD_OWNER_VERSION_UNCHANGED=PASS');
 console.log('APP507_ACK_D1_R2_MIGRATION_BACKFILL_DELETE=0');
 console.log('APP507_ACK_LIVE_AUTHENTICATED_DEVICE_VALIDATION_NOT_PERFORMED');
}
main().catch(e=>{console.error(String(e?.message||e).slice(0,400));process.exitCode=2});
