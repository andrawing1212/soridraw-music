// APP738: exact Firebase Hosting version snapshot, no mutable "latest" fallback.
// Strictly restricted to the two existing SORIDRAW Hosting sites.
// The GET-only mode never reads user data or mutates any backend.
import {createHash} from 'node:crypto';
import {stagePreviewVersion} from './app738-preview-bundle.mjs';
import {firstPreviewApproval,PREVIEW_COORDINATION,canonicalPreviewRelease} from './app738-first-preview-approval.mjs';
import {validatedAutoPreviewApproval} from './app738-auto-preview-policy.mjs';
import {productionContext,matchProductionSnapshot,verifyProductionJournal} from './app738-production-policy.mjs';
const BASE='https://firebasehosting.googleapis.com/v1beta1/';
export const SITES=Object.freeze({preview:'soridraw-preview',production:'soridraw'});
const PATTERN=/^sites\/(soridraw-preview|soridraw)\/versions\/[A-Za-z0-9_-]{4,128}$/;
const fail=(why)=>{throw Error('APP738_HOSTING_HOLD_'+why)};
const sha=(text)=>createHash('sha256').update(text).digest('hex');
const stable=(v)=>Array.isArray(v)?v.map(stable):
  v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,stable(x)])):v;
const digest=(value)=>sha(JSON.stringify(stable(value)));
function requireSite(site){
 if(site!==SITES.preview&&site!==SITES.production)fail('FOREIGN_SITE');
 return site;
}
// Real PREVIEW responses established that site and live-channel names can
// denote the same release. Only normalize these exact production aliases.
export function canonicalProductionRelease(name){
 const m=typeof name==='string'&&/^sites\/soridraw\/(?:channels\/live\/)?releases\/([A-Za-z0-9_-]+)$/.exec(name);
 if(!m)fail('PRODUCTION_RELEASE_IDENTITY');
 return 'sites/soridraw/releases/'+m[1];
}
function requireVersion(name,site){
 if(!PATTERN.test(name)||!name.startsWith('sites/'+requireSite(site)+'/versions/'))
   fail('VERSION_SITE_MISMATCH');
 return name;
}
// Firebase Hosting does not document an atomic active-release precondition.
 // No live Hosting mutation until exclusive writer authority is independently
 // proven. No environment value, evidence JSON, token or injected sender
 // can bypass this source-level HOLD.
export function assertApp738ProductionWriteAuthority(){
 fail('PRODUCTION_EXCLUSIVE_WRITER_UNVERIFIED');
}
// PREVIEW only: coordinated operational window, NOT technical exclusivity.
// Owner explicitly confirms external writers paused and accepts the residual
// non-atomic release race. Existing WIF pin and durable journal still apply.
export function assertApp738FirstPreviewWriteAuthority(env=process.env){
 firstPreviewApproval(env);
 return true;
}
// The original API stays fully held. The separate first-PREVIEW adapter
// never grants a production mutation, regardless of the request or token.
export function createApp738HostingApi(token,options={}){
 return createHostingApi(token,{...options,firstPreview:null,production:null});
}
export function createApp738FirstPreviewApi(token,{env=process.env,send=fetch,sleep}={}){
 return createHostingApi(token,{send,sleep,firstPreview:firstPreviewApproval(env)});
}
export function createApp738AutoPreviewApi(token,{env=process.env,event,approved,send=fetch,sleep}={}){
 return createHostingApi(token,{send,sleep,firstPreview:validatedAutoPreviewApproval({env,event,approved})});
}
// Separate scoped adapter. Real authorization additionally requires the
// immutable reusable workflow's exact WIF claim; this is not exclusivity.
export function createApp738CoordinatedProductionApi(token,{env=process.env,event,evidenceRaw,send=fetch,sleep}={}){
 const production=productionContext(env,event,evidenceRaw);
 const phased=!!JSON.parse(evidenceRaw).app737Evidence?.phasedRelease;
 // Real workflow always supplies GITHUB_RUN_ID. Retain untagged legacy
 // synthetic adapter fixtures, never accept an untagged real phased run.
 const run=env.GITHUB_RUN_ID===undefined?null:{id:env.GITHUB_RUN_ID,workflowSha:env.GITHUB_WORKFLOW_SHA,event:env.GITHUB_EVENT_NAME};
 return createHostingApi(token,{send,sleep,production,productionRun:run,phased});
}
export async function assertHostingTransactionAuthority(api,mode){
 if(mode==='production'&&typeof api?.assertCoordinatedProductionAuthority==='function')
  return await api.assertCoordinatedProductionAuthority()===true;
 return typeof api?.assertExclusiveReleaseAuthority==='function'&&await api.assertExclusiveReleaseAuthority()===true;
}
function createHostingApi(token,{send=fetch,sleep=ms=>new Promise(r=>setTimeout(r,ms)),firstPreview=null,production=null,productionRun=null,phased=false}={}){
 if(typeof token!=='string'||!token.trim())fail('FIREBASE_TOKEN_MISSING');
 let stageStarted=false,stagedVersion=null,releaseStarted=false,ownedRelease=null,rollbackStarted=false;
 let prodStageStarted=false,prodStaged=null,prodReleaseStarted=false,prodOwned=null,prodRollbackStarted=false;
 const coordinated=()=>{
  if(firstPreview?.coordination!==PREVIEW_COORDINATION)fail('PREVIEW_COORDINATION_UNVERIFIED');
  return true;
 };
 const guard=path=>{
  if(production&&path.startsWith('sites/soridraw/'))return true;
  if(!firstPreview||!path.startsWith('sites/soridraw-preview/'))assertApp738ProductionWriteAuthority();
  return coordinated();
 };
 const exactLive=async expected=>{
  const current=await live(SITES.preview);
  if(current.version!==expected.version||current.release!==expected.release)fail('PREVIEW_LIVE_DRIFT');
 };
 async function request(method,path,body){
  const releaseRead=method==='GET'&&/^sites\/soridraw\/releases\/[A-Za-z0-9_-]+$/.test(path);
  if(!releaseRead&&!/^(sites\/(soridraw-preview|soridraw)\/(channels\/live|versions\/[A-Za-z0-9_-]{4,128}(?:\/files)?|versions:clone|versions|versions\/[A-Za-z0-9_-]{4,128}:populateFiles|releases)|projects\/soridraw\/operations\/[A-Za-z0-9_-]+)(?:\?.*)?$/.test(path))
    fail('FOREIGN_RESOURCE_OR_OPERATION');
  if(!['GET','POST','PATCH'].includes(method))fail('HTTP_METHOD_FORBIDDEN');
  if(method!=='GET')guard(path);
  if(method==='PATCH'&&(!/^sites\/(soridraw|soridraw-preview)\/versions\/[A-Za-z0-9_-]{4,128}\?updateMask=config,status$/.test(path)||body?.status!=='FINALIZED'||!body.config))
    fail('NONPRODUCTION_OR_UNSCOPED_PATCH_FORBIDDEN');
  if(method==='POST'&&!(/^(sites\/soridraw\/versions:clone|sites\/(soridraw|soridraw-preview)\/releases\?versionName=|sites\/soridraw-preview\/versions(?:$|\/[A-Za-z0-9_-]{4,128}:populateFiles$))/.test(path)))
    fail('NONPRODUCTION_WRITE_FORBIDDEN');
  const result=await send(BASE+path,{
    method,headers:{
      Authorization:'Bearer '+token,
      'Content-Type':'application/json',
      'Cache-Control':'no-store',
    },
    ...(method!=='GET'?{body:JSON.stringify(body||{})}:{}),
    redirect:'error',
  });
  if(!result?.ok)fail('API_'+method+'_HTTP_'+String(result?.status||'UNKNOWN'));
  const data=await result.json();
  if(!data||typeof data!=='object'||data.error)fail('API_RESPONSE_INVALID');
  return data;
 }
 async function live(site){
  requireSite(site);
  const channel='sites/'+site+'/channels/live';
  const data=await request('GET',channel);
  const row=data.release;
  if(data.name!==channel||typeof row?.name!=='string'||
     !new RegExp('^sites/'+site+'/(?:channels/live/)?releases/[A-Za-z0-9_-]+$').test(row.name)||
     !row?.version?.name)fail('LIVE_RELEASE_UNVERIFIED_'+site);
  return {site,release:site===SITES.production?canonicalProductionRelease(row.name):firstPreview&&site===SITES.preview?canonicalPreviewRelease(row.name):row.name,version:requireVersion(row.version.name,site)};
 }
 async function snapshotVersion(name,{includeFileRows=false}={}){
  if(!PATTERN.test(name))fail('FOREIGN_VERSION');
  const site=name.split('/')[1];
  const info=await request('GET',name);
  if(info.name!==name||info.status!=='FINALIZED'||!info.config)
    fail('VERSION_NOT_FINALIZED_OR_CONFIG_UNVERIFIED');
  let rows=[],page='',pages=0;
  do{
    if(++pages>50)fail('FILES_PAGINATION_LIMIT');
    const path=name+'/files?pageSize=1000'+(page?'&pageToken='+encodeURIComponent(page):'');
    const resp=await request('GET',path);
    if(!Array.isArray(resp.files))fail('VERSION_FILES_NOT_LISTED');
    rows.push(...resp.files.map(f=>{
      if(typeof f.path!=='string'||!f.path.startsWith('/')||
         typeof f.hash!=='string'||f.hash.length<32||f.status!=='ACTIVE')
        fail('VERSION_FILE_INVALID_OR_NOT_ACTIVE');
      return [f.path,f.hash];
    }));
    page=String(resp.nextPageToken||'');
  }while(page);
  if(rows.length===0||rows.length>25000||new Set(rows.map(x=>x[0])).size!==rows.length)
    fail('VERSION_FILE_COUNT_OR_DUPLICATE');
  if(info.fileCount!==undefined&&Number(info.fileCount)!==rows.length)
    fail('VERSION_FILECOUNT_METADATA_DRIFT');
  rows.sort(([a],[b])=>a.localeCompare(b));
  return {site,version:name,assetCount:rows.length,filesSha256:digest(rows),
    configSha256:digest(info.config),
    config:info.config,versionBytes:info.versionBytes||null,...(includeFileRows?{fileRows:rows}:{})};
 }
 async function snapshotLive(site,options){
  const release=await live(site);
  const detail=await snapshotVersion(release.version,options);
  if(detail.site!==site)fail('LIVE_VERSION_SITE_MISMATCH');
  const again=await live(site);
  if(again.version!==release.version||again.release!==release.release)
    fail('LIVE_CHANGED_DURING_SNAPSHOT');
  return {...detail,release:release.release};
 }
 async function readProductionReleaseRecord(name){
  const canonical=canonicalProductionRelease(name);
  const row=await request('GET',canonical);
  if(canonicalProductionRelease(row.name)!==canonical)fail('RELEASE_RECORD_IDENTITY');
  return {release:canonical,version:requireVersion(row.version?.name,SITES.production),
   message:row.message,releaseTime:row.releaseTime,releaseUserEmail:row.releaseUser?.email};
 }
 async function clone(sourceVersion,{productionConfig,rollbackVersion}={}){
  requireVersion(sourceVersion,SITES.preview);
  const preserve=productionConfig!==undefined;
  if(production){
   if(prodStageStarted||sourceVersion!==production.preview.version||
      (preserve&&(rollbackVersion!==production.before.version||digest(productionConfig)!==production.before.configSha256))||
      (!preserve&&production.preview.configSha256!==production.before.configSha256))fail('PRODUCTION_CLONE_SCOPE');
   matchProductionSnapshot(await snapshotLive(SITES.preview),production.preview);
   matchProductionSnapshot(await snapshotLive(SITES.production),production.before);
   prodStageStarted=true;
  }
  if(preserve)requireVersion(rollbackVersion,SITES.production);
  const op=await request('POST','sites/soridraw/versions:clone',{
    sourceVersion,finalize:!preserve,
  });
  if(typeof op.name!=='string'||!/^projects\/soridraw\/operations\/[A-Za-z0-9_-]+$/.test(op.name))
    fail('CLONE_OPERATION_IDENTITY');
  let result=op;
  for(let n=0;!result.done&&n<24;n++){
    await sleep(1500);
    result=await request('GET',op.name);
  }
  if(!result.done||result.error)fail('CLONE_OPERATION_NOT_FINALIZED');
  const name=result.response?.name;
  requireVersion(name,SITES.production);
  if(preserve){
    // Only the newly cloned, non-live CREATED version can be finalized.
    if(name===rollbackVersion||(await live(SITES.production)).version!==rollbackVersion)
      fail('CLONE_TARGET_OR_LIVE_VERSION_DRIFT');
    const draft=await request('GET',name);
    if(draft.name!==name||draft.status!=='CREATED')fail('CLONE_NOT_CREATED');
    if(production)matchProductionSnapshot(await snapshotLive(SITES.production),production.before);
    const final=await request('PATCH',name+'?updateMask=config,status',{
      config:productionConfig,status:'FINALIZED',
    });
    if(final.name!==name||final.status!=='FINALIZED'||digest(final.config)!==digest(productionConfig))
      fail('FINALIZED_PRODUCTION_CONFIG_MISMATCH');
  }
  if(production){
   if(name===production.before.version)fail('PRODUCTION_CLONE_BASELINE_COLLISION');
   prodStaged=name;
  }
  return name;
 }
 async function stagePreview(bundle,config){
  guard('sites/soridraw-preview/versions');
  if(stageStarted||bundle.evidenceSha256!==firstPreview.digest)fail('PREVIEW_STAGE_SCOPE');
  const baseline=await snapshotLive(SITES.preview);
  if(baseline.version!==firstPreview.before.version||baseline.release!==firstPreview.before.release||
     baseline.configSha256!==digest(config))fail('PREVIEW_STAGE_BASELINE_DRIFT');
  stageStarted=true;
  stagedVersion=await stagePreviewVersion({bundle,config,request:async(method,path,body)=>{
   const result=await request(method,path,body);
   if(method==='POST'&&path==='sites/soridraw-preview/versions'&&result.name===firstPreview.before.version)
    fail('PREVIEW_STAGE_BASELINE_COLLISION');
   if(method==='POST'&&path.endsWith(':populateFiles')){
    // Google REST omits empty repeated fields. Only accept an omitted
    // upload list if the response carries the exact new-version upload URL.
    // Never normalize null, wrong types, unexpected hashes or foreign URLs.
    const name=path.slice(0,-':populateFiles'.length);
    const expected='https://upload-firebasehosting.googleapis.com/upload/'+name+'/files';
    if(Array.isArray(result))fail('PREVIEW_POPULATE_RESPONSE_SHAPE');
    if(!Object.hasOwn(result,'uploadRequiredHashes')){
     if(result.uploadUrl!==expected)fail('PREVIEW_POPULATE_MISSING_HASHES_UNVERIFIED');
     return {...result,uploadRequiredHashes:[]};
    }
    if(!Array.isArray(result.uploadRequiredHashes))fail('PREVIEW_POPULATE_HASH_LIST_TYPE');
    if(result.uploadRequiredHashes.some(h=>typeof h!=='string'||!Object.values(body.files).includes(h)||!bundle.blobs.has(h)))
     fail('PREVIEW_POPULATE_HASH_OUTSIDE_APPROVED_BATCH');
   }
   return result;
  },upload:async(url,bytes)=>{
   guard('sites/soridraw-preview/versions');
   const res=await send(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream'},body:bytes,redirect:'error'});
   if(!res?.ok)fail('PREVIEW_UPLOAD_HTTP_'+String(res?.status||'UNKNOWN'));
  }});
  return stagedVersion;
 }
 async function releasePreview(version,message){
  requireVersion(version,SITES.preview);
  if(!/^APP738 preview [0-9a-f]{40}$/.test(message)||firstPreview&&(message!=='APP738 preview '+firstPreview.source||version===firstPreview.before.version))fail('RELEASE_MESSAGE_INVALID');
  guard('sites/soridraw-preview/releases');
  if(!stagedVersion||version!==stagedVersion||releaseStarted)fail('PREVIEW_RELEASE_SCOPE');
  await exactLive(firstPreview.before);
  releaseStarted=true;
  const out=await request('POST','sites/soridraw-preview/releases?versionName='+encodeURIComponent(version),{message});
  const releaseName=canonicalPreviewRelease(out.name);
  if(out.version?.name!==version||releaseName===firstPreview.before.release)fail('RELEASE_ACK_UNVERIFIED');
  ownedRelease={version,release:releaseName};
  return {...out,name:releaseName};
 }
 async function rollbackPreview(version){
  requireVersion(version,SITES.preview);
  if(!firstPreview||version!==firstPreview.before.version)fail('PREVIEW_ROLLBACK_BASELINE_MISMATCH');
  guard('sites/soridraw-preview/releases');
  if(!ownedRelease||rollbackStarted)fail('PREVIEW_ROLLBACK_OWNERSHIP_REQUIRED');
  await exactLive(ownedRelease);
  rollbackStarted=true;
  const out=await request('POST','sites/soridraw-preview/releases?versionName='+encodeURIComponent(version),{message:'APP738 first PREVIEW rollback '+firstPreview.source});
  const releaseName=canonicalPreviewRelease(out.name);
  if(out.version?.name!==version||[firstPreview.before.release,ownedRelease.release].includes(releaseName))fail('ROLLBACK_ACK_UNVERIFIED');
  return {...out,name:releaseName};
 }
 async function release(version,message){
  requireVersion(version,SITES.production);
  if(typeof message!=='string'||!/^APP738 direct PREVIEW [0-9a-f]{40} rollback=[A-Za-z0-9_-]{4,128}(?: attempt=[a-f0-9-]{36} request=[a-f0-9]{64} run=[1-9][0-9]{0,15})?$/.test(message)&&
     !/^APP738 rollback to [A-Za-z0-9_-]{4,128}$/.test(message))
    fail('RELEASE_MESSAGE_INVALID');
  let restoring=false;
  if(production){
   if(!prodStaged)fail('PRODUCTION_RELEASE_WITHOUT_CLONE');
   if(version===production.before.version){
    if(!prodOwned||prodRollbackStarted||message!=='APP738 rollback to '+version.split('/').pop())fail('PRODUCTION_ROLLBACK_SCOPE');
    const current=await snapshotLive(SITES.production);
    if(current.version!==prodOwned.version||canonicalProductionRelease(current.release)!==prodOwned.release||
       current.filesSha256!==production.preview.filesSha256||current.configSha256!==production.before.configSha256)fail('PRODUCTION_ROLLBACK_OWNERSHIP');
    const retained=await snapshotVersion(version);
    if(retained.filesSha256!==production.before.filesSha256||retained.configSha256!==production.before.configSha256)fail('PRODUCTION_ROLLBACK_BASELINE_DRIFT');
    const last=await live(SITES.production);
    if(last.version!==prodOwned.version||last.release!==prodOwned.release)fail('PRODUCTION_ROLLBACK_OWNERSHIP');
    prodRollbackStarted=true;restoring=true;
   }else{
    const prefix='APP738 direct PREVIEW '+production.deployed+' rollback='+production.before.version.split('/').pop();
    const tagged=phased&&productionRun;
    const tag=message.slice(prefix.length);
    if(prodReleaseStarted||version!==prodStaged||
       (tagged?(!message.startsWith(prefix+' ')||!/^ attempt=[a-f0-9-]{36} request=[a-f0-9]{64} run=[1-9][0-9]{0,15}$/.test(tag)||!tag.endsWith(' run='+productionRun.id)):message!==prefix))
      fail('PRODUCTION_RELEASE_SCOPE');
    const staged=await snapshotVersion(version);
    if(staged.filesSha256!==production.preview.filesSha256||staged.configSha256!==production.before.configSha256)fail('PRODUCTION_STAGED_CONTENT_DRIFT');
    matchProductionSnapshot(await snapshotLive(SITES.preview),production.preview);
    matchProductionSnapshot(await snapshotLive(SITES.production),production.before);
    prodReleaseStarted=true;
   }
  }
  const path='sites/soridraw/releases?versionName='+encodeURIComponent(version);
  const out=await request('POST',path,{message});
  if(out.version?.name!==version)fail('RELEASE_ACK_UNVERIFIED');
  const name=canonicalProductionRelease(out.name);
  if(production){
   if(name===production.before.release||name===prodOwned?.release)fail('PRODUCTION_ACK_REUSED');
   if(!restoring)prodOwned={version,release:name};
  }
  return {...out,name};
 }
 return {live,snapshotLive,snapshotVersion,readProductionReleaseRecord,clone,release,stagePreview,releasePreview,rollbackPreview,
  assertCoordinatedPreviewAuthority:coordinated,
  assertExclusiveReleaseAuthority:assertApp738ProductionWriteAuthority,
  ...(production?{assertCoordinatedProductionAuthority:()=>true,
   ...(productionRun?{assertPhasedProductionRun:run=>run?.id===productionRun.id&&run?.workflowSha===productionRun.workflowSha&&run?.event===productionRun.event}:{}),
   // Journal reconciliation only. The fresh adapter retains its original
   // clone/release/rollback fences; this does not establish exclusivity or
   // reconstruct its private prodOwned state.
   assertCoordinatedProductionReconciliationAuthority:(req,priorIdle)=>{
    verifyProductionJournal(production,priorIdle);
    return req?.mode==='production'&&req.site===SITES.production&&
    req.sourceSha===production.source&&req.deployedPreviewSha===production.deployed&&
    req.evidenceSha256===production.digest&&req.approval==='DEPLOY_PRODUCTION'&&
    req.filesSha256===production.preview.filesSha256&&
    req.configSha256===production.before.configSha256&&
    req.before?.version===production.before.version&&
    canonicalProductionRelease(req.before?.release)===production.before.release;
   }
  }:{})};
}
export function compareHostingArtifacts(source,candidate){
 if(source?.site!==SITES.preview||candidate?.site!==SITES.production)
   fail('ARTIFACT_SITE_WRONG');
 const assetsMatch=source.assetCount===candidate.assetCount &&
  source.filesSha256===candidate.filesSha256;
 const configMatch=source.configSha256===candidate.configSha256;
 return {assetsMatch,configMatch,
   sourceFiles:source.assetCount,targetFiles:candidate.assetCount,
   sourceConfigSha256:source.configSha256,targetConfigSha256:candidate.configSha256,
   filesSha256:source.filesSha256};
}

// Compare all non-cache rules, including their order. Never ignore redirects,
// rewrites, security headers or other serving config. Only Cache-Control
// entries may differ; production's exact complete config is retained.
export function reviewHostingCacheDifference(source,production){
 const split=config=>{
  if(!config||typeof config!=='object'||Array.isArray(config))return null;
  const {headers,...rest}=config;
  if(headers!==undefined&&!Array.isArray(headers))return null;
  const nonCache=[],cache=[];
  for(const row of headers||[]){
   if(!row||typeof row!=='object'||Array.isArray(row)||typeof row.glob!=='string'||
      !row.headers||typeof row.headers!=='object'||Array.isArray(row.headers)||
      Object.keys(row).some(k=>!['glob','headers'].includes(k)))return null;
   const entries=Object.entries(row.headers);
   if(entries.some(([k,v])=>!k||typeof v!=='string'))return null;
   const cacheEntries=entries.filter(([k])=>k.toLowerCase()==='cache-control');
   if(cacheEntries.length>1)return null;
   if(cacheEntries.length)cache.push({glob:row.glob,value:cacheEntries[0][1]});
   const kept=entries.filter(([k])=>k.toLowerCase()!=='cache-control');
   if(kept.length)nonCache.push({glob:row.glob,headers:Object.fromEntries(kept)});
   else if(!cacheEntries.length)return null;
  }
  return {nonCache:{...rest,headers:nonCache},cache};
 };
 const a=split(source),b=split(production);
 if(!a||!b)return {compatible:false,reason:'UNRECOGNIZED_SERVING_CONFIG'};
 const nonCacheMatch=digest(a.nonCache)===digest(b.nonCache);
 const sameConfig=digest(source)===digest(production);
 // Existing update polling must continue to bypass stale version metadata.
 const versionNoCache=b.cache.some(x=>x.glob==='/app-version.json'&&/\bno-store\b/i.test(x.value));
 const compatible=nonCacheMatch&&(sameConfig||versionNoCache);
 return {compatible,sameConfig,nonCacheMatch,productionVersionNoStore:versionNoCache,
   previewCache:a.cache,productionCache:b.cache,
   reason:compatible?'REVIEWED_CONFIG_SHAPE_ONLY':'NON_CACHE_DRIFT_OR_VERSION_POLICY_UNPROVEN'};
}
