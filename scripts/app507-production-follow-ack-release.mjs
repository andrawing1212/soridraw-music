// APP507 ACK - promote the already verified PREVIEW Follow response only, using the same APP718 release path.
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
const TARGET=PROD;
const OWNER='soridraw-owner-follow-preview-candidate';
const ORIGINAL='6ef25207-a1ea-482a-81d4-5df620660b28';
const PREVIEW_ACTIVE='46ee1e86-19a4-4ddc-966d-1f65704606ea';
const PREVIEW_SHA='9307ff8b67db97d5a515e4dc5634e871ff33632583ae09702d51077508a26bf2';
const TEST_ORIGINAL='ddd2255a-75cc-4db9-8905-b47338558cb0';
const MEDIA_PINS=[['soridraw-media-preview','eca146eb-d50a-44b9-bab3-12fead33fb59'],['soridraw-media','41b74bf4-812b-4088-878d-f1b24a207869']];
const OWNER_ORIGINAL='c71d7c12-ace4-4405-ab1a-d8c651c90559';
const TARGET_MODULE='production-main.mjs';
const MAIN_MODULE='entry.mjs';
const BEFORE='a1671fa71c1314ff018cb2baa0d6c334b87fdebc0673f69757993f5c57defc7c';
const APPROVED_BASE='4eeff9b52bd2a9b78989db721cbbb697d6217b54';
const triggerPath='.deploy/app507-production-follow-ack.trigger';
const APPROVAL='director_20261201_production_follow_ack_only';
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
  assert.equal(result.data.data.revision,101);
  assert.equal(result.data.data.followerCount,desired?1:0);
  assert.equal(result.data.data.followingCount,4);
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
 need(method==='GET'||(method==='POST'&&['workers/workers/'+TARGET+'/versions?deploy=false','workers/scripts/'+TARGET+'/deployments'].includes(path)),'METHOD_FORBIDDEN');
 const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/'+path,{
  method,redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',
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
 const names=[[TEST,TEST_ORIGINAL],[PREVIEW,PREVIEW_ACTIVE],[OWNER,OWNER_ORIGINAL],...MEDIA_PINS];
 for(const [name,id] of names)need(await deployment(name)===id,'PROTECTED_VERSION_DRIFT_'+name);
 const [p,q]=await Promise.all([api('GET','workers/scripts/'+PREVIEW+'/schedules'),api('GET','workers/scripts/'+PROD+'/schedules')]);
 need(isDeepStrictEqual(p.schedules?.map(x=>x.cron),['37 * * * *'])&&q.schedules?.length===0,'SCHEDULE_DRIFT');
}
async function snapshot(version,worker=TARGET){
 const [meta,bundle]=await Promise.all([
  api('GET','workers/scripts/'+worker+'/versions/'+version),
  api('GET','workers/workers/'+worker+'/versions/'+version+'?include=modules')
 ]);
 need(meta?.id===version,'VERSION_METADATA');
 const bindings=meta?.resources?.bindings,mods=bundle?.modules;
 need(Array.isArray(bindings)&&bindings.length>=5&&bindings.length<=100&&
  Array.isArray(mods)&&mods.length>=3&&mods.length<=100,'MODULE_OR_BINDING_INVENTORY');
 need(new Set(bindings.map(b=>b.name)).size===bindings.length&&
  new Set(mods.map(m=>m.name)).size===mods.length&&
  mods.every(m=>m.content_base64),'INVENTORY_DUPLICATE_OR_MISSING');
 const m=new Map(bindings.map(b=>[b.name,b]));
 need(m.get('SORIDRAW_ENVIRONMENT')?.text===(worker===PROD?'production':'preview'),'ENVIRONMENT_DRIFT');
 need(m.get('DB')?.type==='d1'&&String(m.get('DB')?.id||m.get('DB')?.database_id)==='217ef5b1-5d80-4f7c-afc7-9e07eb05c06b','DB_DRIFT');
 need(m.get('PROFILE_MEDIA')?.type==='r2_bucket'&&m.get('PROFILE_MEDIA')?.bucket_name==='soridraw-profile-media','R2_SHARED_DRIFT');
 if(worker===PROD){
  const flags=['SORIDRAW_OWNER_FOLLOW_PRODUCTION_797','SORIDRAW_OWNER_FOLLOW_W2_PUSH_555','SORIDRAW_OWNER_DO_STANDALONE_600','SORIDRAW_OWNER_FOLLOW_BRIDGE_READY_607','SORIDRAW_OWNER_FOLLOW_RECEIVER_VERIFIED_607','SORIDRAW_PUBLIC_FOLLOW_UNENROLLED_680'];
  need(flags.every(k=>m.get(k)?.text==='1'),'PRODUCTION_FLAGS_DRIFT');
  need(m.get('OWNER_FOLLOW_RESERVATION_SERVICE_600')?.service===OWNER&&m.get('SORIDRAW_OWNER_DO_BRIDGE_SECRET_600')?.type==='secret_text','OWNER_BINDINGS_DRIFT');
  need(mods.some(x=>x.name===MAIN_MODULE)&&mods.some(x=>x.name===TARGET_MODULE),'MAIN_OR_TARGET_MODULE_MISSING');
  const wrapper=mods.find(x=>x.name==='production-follow-797.mjs');
  need(wrapper&&hash(Buffer.from(wrapper.content_base64,'base64'))==='8c30881bad3f7cab96eca95a5d907041b5e33df3a3b30e025a762b8a63f9c160','PRODUCTION_WRAPPER_DRIFT');
 }
 need(/^202[0-9]-\d{2}-\d{2}$/.test(meta?.resources?.script_runtime?.compatibility_date||''),'RUNTIME_DATE');
 return {meta,bindings,mods};
}
const bytes=m=>Buffer.from(m.content_base64,'base64');
function productionEquivalent(core){
 const anchor=core.indexOf('SORIDRAW_NOTIFICATION_INBOX_READ_ONLY_019');
 need(anchor>=0&&core.indexOf('SORIDRAW_NOTIFICATION_INBOX_READ_ONLY_019',anchor+1)===-1,'NOTIFICATION_ANCHOR');
 const leading=core.slice(Math.max(0,anchor-1500),anchor);
 const match=[...leading.matchAll(/^([ \t]*)if\s*\(/gm)].at(-1);
 need(match,'NOTIFICATION_IF');
 const at=Math.max(0,anchor-1500)+match.index;
 const closing=new RegExp('^'+match[1]+'\\}(?:\\r?$|\\s*else\\b)','gm');
 closing.lastIndex=anchor;
 const end=closing.exec(core);
 need(end&&end.index-at<8000,'NOTIFICATION_END');
 const fallback=end.index+match[1].length+1;
 const original=core.slice(at,fallback);
 need(original.includes('validateExploreAuth307')&&original.includes('verifyUid')&&original.includes('verifyAdmin')&&original.includes('ORIGIN_FORBIDDEN'),'AUTH_SCOPE');
 let patch=original;
 const once=(from,to)=>{need(patch.split(from).length===2,'HOST_ANCHOR');patch=patch.replace(from,to)};
 const env=[...patch.matchAll(/env\?\.SORIDRAW_ENVIRONMENT\s*===\s*(['"])preview\1/g)];
 need(env.length===1,'NOTIFICATION_ENV');
 once(env[0][0],"env?.SORIDRAW_ENVIRONMENT === 'production'");
 for(const [a,b] of [['https://preview.soridraw.com','https://soridraw.com'],['https://soridraw-preview.web.app','https://soridraw.web.app'],['https://soridraw-preview.firebaseapp.com','https://soridraw.firebaseapp.com']])once(a,b);
 return core.slice(0,at)+patch+core.slice(fallback);
}
async function patchedModules(record){
 const target=record.mods.find(m=>m.name===TARGET_MODULE);
 need(hash(bytes(target))===BEFORE,'PINNED_ACTIVE_MODULE_SHA');
 const edited=await verifyExactAck(bytes(target).toString('utf8'));
 const preview=await snapshot(PREVIEW_ACTIVE,PREVIEW);
 const pre=preview.mods.find(m=>m.name==='preview-entry.mjs');
 need(pre&&hash(bytes(pre))===PREVIEW_SHA,'APPROVED_PREVIEW_CORE_DRIFT');
 need(productionEquivalent(bytes(pre).toString('utf8'))===edited,'EXACT_APPROVED_PREVIEW_PRODUCTION_PARITY');
 console.log('APP507_ACK_EXACT_APPROVED_PREVIEW_PRODUCTION_PARITY=PASS');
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
 const root='https://soridraw-explore-api.andrawing1212.workers.dev';
 const origin='https://soridraw.com';
 const result=[];
 for(const [path,method] of [['/v1/profiles/qa717-no-real-user/follow-state','GET'],['/v1/me/notifications/inbox','GET'],['/v1/profiles/qa717-no-real-user/follow','OPTIONS'],['/v1/me/likes/batch','OPTIONS']]){
  const r=await fetch(root+path,{method,redirect:'error',headers:{Origin:origin,...(method==='OPTIONS'?{'Access-Control-Request-Method':path.endsWith('/follow')?'PUT':'POST','Access-Control-Request-Headers':'authorization,content-type,x-firebase-appcheck'}:{})},signal:AbortSignal.timeout(20000)});
  need(method==='OPTIONS'?[200,204].includes(r.status):[401,403].includes(r.status),'SMOKE_'+method+'_'+r.status);
  result.push({path,method,status:r.status,origin:r.headers.get('access-control-allow-origin'),methods:r.headers.get('access-control-allow-methods'),headers:r.headers.get('access-control-allow-headers')});
  await r.body?.cancel();
 }
 console.log('APP507_ACK_PRODUCTION_AUTH_AND_CORS=PASS');
 return result;
}
function trigger(){
 const rows=readFileSync(triggerPath,'utf8').trim().split(/\r?\n/);
 const expected=['release=app507_production_follow_ack','approval='+APPROVAL,
  'target_worker='+TARGET,'previous_version='+ORIGINAL,
  'source_base='+APPROVED_BASE,'no_shared_data_rules_test_hosting_change=true'];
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
   process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_ACTOR===process.env.GITHUB_REPOSITORY_OWNER,'APPLY_SCOPE');
  const previous=execFileSync('git',['rev-parse','HEAD^1'],{encoding:'utf8'}).trim();
  const changed=execFileSync('git',['diff','--name-only','HEAD^1','HEAD'],{encoding:'utf8'}).trim().split('\n').sort();
  need(previous===APPROVED_BASE&&isDeepStrictEqual(changed,[".deploy/app507-production-follow-ack.trigger",".github/workflows/app507-production-follow-ack-release.yml","scripts/app507-production-follow-ack-release.mjs"]),'EXACT_MERGE_SCOPE');
 }
 await exactProtected();
 need(await deployment(TARGET)===ORIGINAL,'ACTIVE_VERSION_DRIFT');
 const old=await snapshot(ORIGINAL);
 const modules=await patchedModules(old);
 const runtime=old.meta.resources.script_runtime;
 const baselineSmoke=await smoke();
 // Check syntax of exactly the new module before any cloud mutation.
 const folder=mkdtempSync(join(tmpdir(),'app507-follow-ack-'));
 try{
  const f=join(folder,'preview-entry.mjs');
  writeFileSync(f,bytes(modules.find(m=>m.name===TARGET_MODULE)));
  execFileSync(process.execPath,['--check',f],{timeout:30000,stdio:'pipe'});
 }finally{rmSync(folder,{recursive:true,force:true})}
 need(await deployment(TARGET)===ORIGINAL,'PREFLIGHT_RACE');
 console.log('APP507_ACK_PRODUCTION_ACTIVE_SOURCE_AND_ONE_MODULE=PASS');
 console.log('APP507_ACK_PRODUCTION_SOURCE='+ORIGINAL);
 console.log('APP507_ACK_PRODUCTION_BINDING_AND_RUNTIME_INHERIT=PASS');
 if(mode==='--live-readonly'){
  console.log('APP507_ACK_GET_ONLY_PREFLIGHT_PASS;SHARED_WRITES=0');
  return;
 }
 const payload={main_module:MAIN_MODULE,
  compatibility_date:runtime.compatibility_date,
  compatibility_flags:runtime.compatibility_flags||[],
  annotations:{'workers/tag':'app507-follow-ack-production-follow-mutation-r2-read',
   'workers/message':'APP507_ACK exact settled Follow ACK restoration'},
  bindings:old.bindings.map(b=>({name:b.name,type:'inherit',version_id:ORIGINAL})),
  modules};
 const created=await api('POST','workers/workers/'+TARGET+'/versions?deploy=false',payload);
 const fresh=String(created?.id||'');
 need(uuid.test(fresh),'STAGE_VERSION_ID');
 console.log('APP507_ACK_STAGED_INACTIVE='+fresh);
 await verifyStaged(fresh,old,modules);
 need(await deployment(TARGET)===ORIGINAL,'PRE_ACTIVATION_RACE');
 await exactProtected();
 let attempt=false;
 try{
  attempt=true;
  await api('POST','workers/scripts/'+TARGET+'/deployments',{
   strategy:'percentage',versions:[{version_id:fresh,percentage:100}],
   annotations:{'workers/message':'APP507_ACK PRODUCTION exact settled Follow ACK restoration'}});
  need(await deployment(TARGET)===fresh,'ACTIVATION_NOT_EXACT');
  await verifyStaged(fresh,old,modules);
  await exactProtected();
  need(isDeepStrictEqual(await smoke(),baselineSmoke),'AUTH_CORS_POSTFLIGHT_DRIFT');
  need(await deployment(TARGET)===fresh,'POSTFLIGHT_RACE');
 }catch(error){
  if(attempt){
   const actual=await deployment(TARGET).catch(()=>null);
   if(actual===fresh){
    await api('POST','workers/scripts/'+TARGET+'/deployments',{
     strategy:'percentage',versions:[{version_id:ORIGINAL,percentage:100}],
     annotations:{'workers/message':'APP507_ACK PRODUCTION rollback failed smoke/postflight'}});
    need(await deployment(TARGET)===ORIGINAL,'ROLLBACK_NOT_CONFIRMED');
    await exactProtected();
    need(isDeepStrictEqual(await smoke(),baselineSmoke),'ROLLBACK_SMOKE_DRIFT');
    console.error('APP507_ACK_AUTO_ROLLBACK=PASS');
   }else if(actual!==ORIGINAL){
    console.error('APP507_ACK_ROLLBACK_HOLD_CONCURRENT_VERSION='+String(actual));
   }
  }
  throw error;
 }
 console.log('APP507_ACK_PRODUCTION_ACTIVE_NEW='+fresh);
 console.log('APP507_ACK_PREVIOUS_ROLLBACK='+ORIGINAL);
 console.log('APP507_ACK_TEST_PREVIEW_OWNER_MEDIA_VERSION_UNCHANGED=PASS');
 console.log('APP507_ACK_D1_R2_MIGRATION_BACKFILL_DELETE=0');
 console.log('APP507_ACK_LIVE_AUTHENTICATED_DEVICE_VALIDATION_NOT_PERFORMED');
}
main().catch(e=>{console.error(String(e?.message||e).slice(0,400));process.exitCode=2});
