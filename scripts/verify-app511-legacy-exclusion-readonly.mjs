// One bounded management-only observation. Reuses #47182879133 and
// #47183373045. No TEST invocation, D1 query, DO storage read, R2 object
// access, credential value retrieval, permission change or deployment.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const ROOT='https://api.cloudflare.com/client/v4';
const AC='/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45';
const TEST='soridraw-explore-test';
const PINS={'soridraw-explore-preview':'f9d0076b-e3b6-4743-b06f-a6ac4aa4f473','soridraw-explore-api':'b19828b2-e6d4-4b70-8b5b-2afe2bccfc32',[TEST]:'fc9763d0-017e-4865-a172-ff92881de41e'};
const SOURCE='0c65c73665c516c7ab548b1634ae10430be2598a';
const hash=x=>createHash('sha256').update(x).digest('hex');
const validId=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x);
const pinPaths=Object.keys(PINS).map(n=>AC+'/workers/scripts/'+n+'/deployments?per_page=1');
const exactPaths=new Set([...pinPaths,
 AC+'/workers/scripts/'+TEST+'/subdomain',AC+'/workers/scripts/'+TEST+'/schedules',
 AC+'/workers/domains','/zones?name=soridraw.com',AC+'/queues',
 AC+'/workers/durable_objects/namespaces',AC+'/tokens','/user/tokens',
 AC+'/members']);
function pathAllowed(path){return exactPaths.has(path)||/^\/zones\/[0-9a-f]{32}\/workers\/routes$/.test(path);}
export function makeGet({request,token}){
 return async path=>{
  assert(pathAllowed(path),'UNAPPROVED_PATH');
  try{
   const res=await request(ROOT+path,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(15000)});
   if(!res.ok)return {available:false,status:res.status};
   const json=await res.json();
   return json?.success===true&&json.result!=null?{available:true,result:json.result,info:json.result_info??null}:{available:false,status:'RESPONSE'};
  }catch{return {available:false,status:'UNAVAILABLE'};}
 };
}
const countInfo=x=>({available:x.available,status:x.available?'OK':x.status,count:x.available&&Array.isArray(x.result)?x.result.length:null,pagination:x.info?.total_pages??null});
function items(x){return x.available&&Array.isArray(x.result)?x.result:null;}
function fullList(x){
 const rows=items(x);if(!rows)return false;
 const i=x.info;
 return i&&Number.isSafeInteger(i.total_count)&&i.total_count===rows.length&&(i.total_pages===undefined||i.total_pages===1);
}
function pinMatches(x,pin){const v=x.result?.deployments?.[0]?.versions;return x.available&&Array.isArray(v)&&v.length===1&&v[0].version_id===pin&&Number(v[0].percentage)===100;}
function publicState(x){if(!x.available||typeof x.result?.enabled!=='boolean')return 'UNKNOWN';return x.result.enabled?'ENABLED':'DISABLED';}
function scheduleState(x){return x.available&&Array.isArray(x.result?.schedules)?x.result.schedules.length:null;}
function tokenSummary(x){
 const rows=items(x);if(!rows)return countInfo(x);
 // Never expose token identities, principal identities, resource selectors or
 // policy bodies. Names are used only for coarse, conservative risk counts.
 let writeLike=0,policyUnknown=0,active=0;
 for(const t of rows){
  if(t.status==='active')active++;
  if(!Array.isArray(t.policies)){policyUnknown++;continue;}
  const permissions=t.policies.flatMap(p=>p?.permission_groups||[]);
  if(!permissions.length||permissions.some(g=>typeof g.name!=='string'))policyUnknown++;
  if(permissions.some(g=>/\b(?:write|edit|admin|manage)\b/i.test(g.name||'')&&/\b(?:workers?|d1|r2|storage|account)\b/i.test(g.name||'')))writeLike++;
 }
 return {...countInfo(x),active,writeLike,policyUnknown};
}
export async function observe511(get){
 const first=await Promise.all(pinPaths.map(get));
 assert(first.every((x,i)=>pinMatches(x,Object.values(PINS)[i])),'ACTIVE_PIN_DRIFT');
 const [sub,cron,domains,zones,queues,namespaces,accountTokens,userTokens,members]=await Promise.all([
  get(AC+'/workers/scripts/'+TEST+'/subdomain'),get(AC+'/workers/scripts/'+TEST+'/schedules'),
  get(AC+'/workers/domains'),get('/zones?name=soridraw.com'),get(AC+'/queues'),
  get(AC+'/workers/durable_objects/namespaces'),get(AC+'/tokens'),get('/user/tokens'),get(AC+'/members')]);
 const zone=items(zones)?.find(z=>z.name==='soridraw.com'&&z.status==='active'&&validId(z.id));
 const routes=zone?await get('/zones/'+zone.id+'/workers/routes'):{available:false,status:'ZONE_UNVERIFIED'};
 const domainRows=items(domains),routeRows=items(routes);
 const domainCount=domainRows?domainRows.filter(d=>d.service===TEST||d.script===TEST||d.script_name===TEST).length:null;
 const routeCount=routeRows?routeRows.filter(r=>r.script===TEST||r.script_name===TEST).length:null;
 const qrows=items(queues);
 const queueRefs=qrows?qrows.filter(q=>Array.isArray(q.consumers)&&q.consumers.some(c=>c.script===TEST||c.script_name===TEST||c.name===TEST)).length:null;
 const ns=items(namespaces);
 const legacyNamespaces=ns?ns.filter(n=>n.script===TEST||n.script_name===TEST).length:null;
 const after=await Promise.all(pinPaths.map(get));
 assert(after.every((x,i)=>pinMatches(x,Object.values(PINS)[i])),'ACTIVE_PIN_DRIFT_AFTER');
 const legacy={workersDev:publicState(sub),previewUrls:typeof sub.result?.previews_enabled==='boolean'?sub.result.previews_enabled:null,cronCount:scheduleState(cron),customDomainCount:domainCount,zoneRouteCount:routeCount,queueConsumerReferences:queueRefs,legacyNamespaceCount:legacyNamespaces,
  domainInventoryComplete:fullList(domains),zoneRouteInventoryComplete:fullList(routes),queueInventoryComplete:fullList(queues),
  retainedProductionServiceBinding:true,actualAppRequests:0};
 // A service binding and old code remain. No traffic sample or version age
 // proves exclusion, drained waits, or absence of old durable alarms.
 const blockers=['LEGACY_SHARED_WRITER_NOT_EXCLUDED','EXTERNAL_API_AND_S3_WRITER_EXCLUSION_UNPROVEN','DURABLE_ALARMS_AND_IN_FLIGHT_DRAIN_UNPROVEN','EXCLUSIVE_WRITER_AUTHORITY_UNPROVEN'];
 if(legacy.workersDev==='ENABLED')blockers.push('LEGACY_WORKERS_DEV_ENABLED');
 if(legacy.cronCount>0)blockers.push('LEGACY_CRON_PRESENT');
 if(domainCount>0||routeCount>0)blockers.push('LEGACY_ROUTE_PRESENT');
 if(queueRefs>0)blockers.push('LEGACY_QUEUE_PRESENT');
 return {legacy,metadata:{subdomain:countInfo(sub),schedules:countInfo(cron),domains:countInfo(domains),zone:countInfo(zones),routes:countInfo(routes),queues:countInfo(queues),namespaces:countInfo(namespaces),accountTokens:tokenSummary(accountTokens),userTokens:tokenSummary(userTokens),members:countInfo(members)},blockers,writerClosure:false,externalWritersExcluded:false,drainVerified:false,releaseAllowed:false,cloudWrites:0};
}
if(process.argv[2]==='--self-test'){
 let seen=[];
 const get=makeGet({token:'fake',request:async(url,opts)=>{
  assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');seen.push(url);
  const path=url.slice(ROOT.length);let result;
  if(pinPaths.includes(path)){const pin=Object.values(PINS)[pinPaths.indexOf(path)];result={deployments:[{versions:[{version_id:pin,percentage:100}]}]};}
  else if(path.endsWith('/subdomain'))result={enabled:true,previews_enabled:false};
  else if(path.endsWith('/schedules'))result={schedules:[]};
  else if(path.startsWith('/zones?'))result=[{id:'a'.repeat(32),name:'soridraw.com',status:'active'}];
  else if(path.endsWith('/tokens'))return {ok:false,status:403};
  else result=[];
  return {ok:true,json:async()=>({success:true,result})};
 }});
 await assert.rejects(()=>get(AC+'/d1/database/foo/query'),/UNAPPROVED_PATH/);
 const o=await observe511(get);assert.equal(o.legacy.workersDev,'ENABLED');assert.equal(o.legacy.cronCount,0);
 assert.equal(o.releaseAllowed,false);assert.equal(o.drainVerified,false);assert.equal(o.externalWritersExcluded,false);assert.equal(o.metadata.accountTokens.status,403);
 assert(o.blockers.includes('LEGACY_WORKERS_DEV_ENABLED'));assert(!seen.some(x=>x.includes('workers.dev')));
 console.log('APP511_LEGACY_EXCLUSION_METADATA_ONLY_FAIL_CLOSED=PASS');
}
if(process.argv[2]==='--live-readonly'){
 assert(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_REF==='refs/heads/qa/app511-active-worker-bridge-1539'&&process.env.GITHUB_RUN_ATTEMPT==='1');
 const head=async()=>{
  const res=await fetch('https://api.github.com/repos/andrawing1212/soridraw-music/git/ref/heads/preview',{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+process.env.GITHUB_TOKEN,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
  assert(res.ok);return (await res.json()).object?.sha;
 };
 assert.equal(await head(),SOURCE);
 assert(process.env.CLOUDFLARE_API_TOKEN?.length>10);
 const result=await observe511(makeGet({request:fetch,token:process.env.CLOUDFLARE_API_TOKEN}));
 assert.equal(await head(),SOURCE);
 console.log(JSON.stringify({status:'APP511_LEGACY_EXCLUSION_OBSERVATION',...result}));
 console.log('APP511_TRANSITION=HOLD;TEST_APP_REQUESTS=0;CLOUD_WRITES=0');
}
