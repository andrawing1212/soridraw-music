// One bounded management GET observation; no storage values, object invocation,
// alarm execution, app request, data-plane read, write, or deployment.
import assert from 'node:assert/strict';
const base='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers';
const worker='soridraw-explore-test',version='fc9763d0-017e-4865-a172-ff92881de41e';
const path='/scripts/'+worker;
const source='0c65c73665c516c7ab548b1634ae10430be2598a';
export async function inspect511(get){
 const pin=async()=>{
  const d=(await get(path+'/deployments?per_page=1')).result?.deployments?.[0];
  assert(d&&d.versions.length===1&&d.versions[0].version_id===version&&Number(d.versions[0].percentage)===100,'LEGACY_PIN_DRIFT');
  return d.id;
 };
 const before=await pin();
 const meta=(await get(path+'/versions/'+version)).result;
 assert.equal(meta.id,version);
 const matches=meta.resources.bindings.filter(x=>x.name==='EXPLORE_LIKE_BATCH_SCHEDULER'&&x.type==='durable_object_namespace');
 assert.equal(matches.length,1,'LEGACY_BINDING');
 const ns=matches[0].namespace_id;
 assert(typeof ns==='string'&&/^[a-f0-9]{32}$/.test(ns),'NAMESPACE_ID');
 // Exactly one page, maximum ten records. Never log object IDs.
 const list=await get('/durable_objects/namespaces/'+ns+'/objects?limit=10');
 assert(Array.isArray(list.result)&&list.result.length<=10,'BOUNDED_RESULT');
 const rows=list.result;
 assert(rows.every(x=>typeof x.id==='string'&&typeof x.hasStoredData==='boolean'),'UNKNOWN_OBJECT_METADATA');
 assert.equal(new Set(rows.map(x=>x.id)).size,rows.length,'DUPLICATE_OBJECT');
 const info=list.result_info||{};
 const complete=Number.isSafeInteger(info.total_count)&&info.total_count===rows.length&&(!info.cursor)&&(!info.cursors?.after)&&(!info.total_pages||info.total_pages<=1);
 assert.equal(await pin(),before,'LEGACY_DEPLOYMENT_DRIFT');
 return {version,observedObjects:rows.length,storedDataObjects:rows.filter(x=>x.hasStoredData).length,inventoryComplete:complete,nextPageIndicated:!!(info.cursor||info.cursors?.after||info.total_pages>1),metadataOnly:true,alarmStateKnown:false,acceptedWorkSettled:false,releaseAllowed:false,cloudWrites:0,testRequests:0};
}
if(process.argv[2]==='--self-test'){
 const seen=[];const get=async p=>{
  seen.push(p);
  if(p.endsWith('deployments?per_page=1'))return {result:{deployments:[{id:'deployment',versions:[{version_id:version,percentage:100}]}]}};
  if(p.endsWith('/versions/'+version))return {result:{id:version,resources:{bindings:[{name:'EXPLORE_LIKE_BATCH_SCHEDULER',type:'durable_object_namespace',namespace_id:'a'.repeat(32)}]}}};
  assert.equal(p,'/durable_objects/namespaces/'+ 'a'.repeat(32)+'/objects?limit=10');
  return {result:[{id:'private-object',hasStoredData:true}],result_info:{total_count:1,total_pages:1}};
 };
 const o=await inspect511(get);assert.equal(o.storedDataObjects,1);assert.equal(o.inventoryComplete,true);assert.equal(o.acceptedWorkSettled,false);assert.equal(seen.length,4);assert(!JSON.stringify(o).includes('private-object'));
 console.log('APP511_BOUNDED_OBJECT_INVENTORY_NOT_DRAIN_PROOF=PASS');
}
if(process.argv[2]==='--live-readonly'){
 assert(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_REF==='refs/heads/qa/app511-active-worker-bridge-1539'&&process.env.GITHUB_RUN_ATTEMPT==='1');
 const token=process.env.CLOUDFLARE_API_TOKEN;assert(token?.length>10);
 const head=async()=>{
  const res=await fetch('https://api.github.com/repos/andrawing1212/soridraw-music/git/ref/heads/preview',{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+process.env.GITHUB_TOKEN,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
  assert(res.ok);return (await res.json()).object?.sha;
 };
 assert.equal(await head(),source);
 const get=async p=>{
  assert(p===path+'/deployments?per_page=1'||p===path+'/versions/'+version||/^\/durable_objects\/namespaces\/[a-f0-9]{32}\/objects\?limit=10$/.test(p),'PATH_DENIED');
  const res=await fetch(base+p,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(15000)});
  assert(res.ok,'GET_HTTP_'+res.status);const j=await res.json();assert(j.success===true,'MANAGEMENT_RESPONSE');return j;
 };
 const o=await inspect511(get);assert.equal(await head(),source);
 console.log(JSON.stringify({status:'APP511_LEGACY_OBJECT_METADATA_OBSERVATION',...o}));
}
