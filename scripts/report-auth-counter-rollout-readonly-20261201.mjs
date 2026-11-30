// PR1508 audit delta: only metadata, aggregate SELECT, GraphQL read-only.
// No live writes, DDL, deployment, secret values, user-level result, or retries.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {patchPinnedCore} from './lib/patch-auth-counter-cleanup-20261130.mjs';

const account='e1a30fc9ef497fda1d34f4ab3dc1da45';
const root='https://api.cloudflare.com/client/v4/accounts/'+account+'/';
const token=process.env.CF_TOKEN;
assert.ok(token&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_RUN_ATTEMPT==='1');
const hash=s=>createHash('sha256').update(s).digest('hex');
const ids=['217ef5b1-5d80-4f7c-afc7-9e07eb05c06b','aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f'];
const pins={
 'soridraw-explore-preview':['0c437089-d431-4ab4-b872-27029c906048','preview-entry.mjs','bfc1f195228e8fbcb6ed12270315c06b9d58d61c29e860de3f4c1eadda95316c'],
 'soridraw-explore-api':['6ef25207-a1ea-482a-81d4-5df620660b28','production-main.mjs','a1671fa71c1314ff018cb2baa0d6c334b87fdebc0673f69757993f5c57defc7c']
};
async function api(path,body){
 const url=path==='graphql'?'https://api.cloudflare.com/client/v4/graphql':root+path;
 const r=await fetch(url,{method:body?'POST':'GET',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Cache-Control':'no-cache'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(25000)});
 const j=await r.json();
 if(!r.ok||j.errors?.length||(!j.success&&path!=='graphql'))throw Error('READ_ONLY_HTTP_'+r.status);
 return path==='graphql'?j.data:j.result;
}
const bindingId=b=>String(b.id||b.database_id||'');
async function active(name){
 const d=await api('workers/scripts/'+name+'/deployments?per_page=1');
 const v=d.deployments?.[0]?.versions;
 assert.ok(Array.isArray(v)&&v.length>0&&v.length<=5,'DEPLOYMENT_UNKNOWN');
 return v.map(x=>({id:x.version_id,percent:Number(x.percentage)}));
}
const refs={};
for(const [name,[id,mod,digest]] of Object.entries(pins)){
 const v=await active(name);assert.deepEqual(v,[{id,percent:100}],'ACTIVE_DRIFT');
 const [m,c,s]=await Promise.all([api('workers/scripts/'+name+'/versions/'+id),api('workers/workers/'+name+'/versions/'+id+'?include=modules'),api('workers/scripts/'+name+'/schedules')]);
 const b=m.resources?.bindings;assert.ok(Array.isArray(b));
 const dbs=b.filter(x=>x.type==='d1').map(x=>({name:x.name,id:bindingId(x)}));
 const main=c.modules?.find(x=>x.name===mod);assert.ok(main?.content_base64);
 const src=Buffer.from(main.content_base64,'base64').toString('utf8');assert.equal(hash(src),digest,'SOURCE_DRIFT');
 const patched=patchPinnedCore(src);
 const other=(c.modules||[]).filter(x=>x.name!==mod).map(x=>({name:x.name,rateReferences:(Buffer.from(x.content_base64||'','base64').toString('utf8').match(/\bapi_rate_limits\b/g)||[]).length}));
 const oldRefs=(src.match(/\bapi_rate_limits\b/g)||[]).length;
 const newRefs=(patched.source.match(/\bapi_rate_limits\b/g)||[]).length;
 // Capture reference counts, never source/secret text. Manual review of each
 // reference (including dynamic SQL and external readers/writers) is still required.
 refs[name]={version:id,dbs,schedules:(Array.isArray(s)?s:s.schedules||[]).map(x=>x.cron),oldRefs,newRefs,other,candidateHash:hash(patched.source)};
}
const pre=refs['soridraw-explore-preview'],prod=refs['soridraw-explore-api'];
assert.equal(pre.dbs.find(x=>x.name==='DB')?.id,ids[0]);
assert.equal(pre.dbs.find(x=>x.name==='RATE_DB')?.id,ids[1]);
assert.equal(prod.dbs.find(x=>x.name==='DB')?.id,ids[0]);
assert.ok(!prod.dbs.some(x=>x.name==='RATE_DB'));
assert.equal(pre.schedules.filter(x=>x==='37 * * * *').length,1);
assert.ok(!prod.schedules.includes('37 * * * *'));
console.log('PINNED_BINDINGS_AND_OWNER',JSON.stringify(refs));
// Account inventory: inspect up to 40 returned workers; no claims on external clients.
try {
 const list=await api('workers/scripts');
 assert.ok(Array.isArray(list)&&list.length>0&&list.length<=40,'WORKER_LIST_SCOPE');
 const inventory=[];
 for(const x of list){
  const name=x.id||x.name;assert.match(name,/^[a-zA-Z0-9_-]+$/);
  if(refs[name]){inventory.push({name,known:true,bindings:refs[name].dbs.filter(x=>ids.includes(x.id))});continue;}
  const settings=await api('workers/scripts/'+name+'/settings');
  assert.ok(Array.isArray(settings.bindings),'SETTINGS_UNKNOWN');
  const bindings=settings.bindings.filter(x=>x.type==='d1').map(x=>({name:x.name,id:bindingId(x)})).filter(x=>ids.includes(x.id));
  if(bindings.length)inventory.push({name,known:false,bindings,active:await active(name)});
 }
 console.log('ACCOUNT_WORKER_BINDING_INVENTORY',JSON.stringify({listed:list.length,inventory,externalClientsVerified:false,completePaginationProven:false}));
} catch(e) {console.log('ACCOUNT_INVENTORY_HOLD',String(e.message).slice(0,180));}
const now=Date.now(),cutoff=now-48*3600000,cap=10001;
const countSql='SELECT COUNT(*) AS n FROM (SELECT 1 FROM api_rate_limits INDEXED BY idx_api_rate_limits_updated_at LIMIT ?)';
const expiredSql='SELECT COUNT(*) AS n FROM (SELECT 1 FROM api_rate_limits INDEXED BY idx_api_rate_limits_updated_at WHERE updated_at < ? LIMIT ?)';
async function count(id,sql,params){
 assert.ok([countSql,expiredSql].includes(sql)&&ids.includes(id));
 const r=await api('d1/database/'+id+'/query',{sql,params});
 assert.ok(r.length===1&&r[0].success&&r[0].meta?.rows_written===0);
 const n=r[0].results?.[0]?.n;assert.ok(Number.isSafeInteger(n)&&n>=0&&n<=cap);
 return {count:n,capped:n===cap,read:r[0].meta.rows_read,write:0};
}
const stats=[];
for(const [i,id] of ids.entries()){
 const meta=await api('d1/database/'+id);
 const total=await count(id,countSql,[cap]);
 const expired=total.capped?await count(id,expiredSql,[cutoff,cap]):await count(id,expiredSql,[cutoff,Math.min(cap,total.count+1)]);
 const bytes=Number(meta.file_size??meta.database_size??NaN);
 stats.push({role:i?'preview-rate':'canonical',id,fileBytes:Number.isSafeInteger(bytes)&&bytes>0?bytes:null,total,expired,asOf:now});
}
console.log('BOUNDED_AGGREGATES',JSON.stringify(stats));
// Reuse established analytics query contract. Daily whole-DB writes are a
// historical conservative envelope, not per-table arrivals or future peak.
try{
 const end=new Date(now);end.setUTCDate(end.getUTCDate()-1);
 const start=new Date(end);start.setUTCDate(start.getUTCDate()-6);
 const date=d=>d.toISOString().slice(0,10);
 const query='query D1CostReadOnly($accountTag: string!, $start: Date, $end: Date) { viewer { accounts(filter: {accountTag: $accountTag}) { d1AnalyticsAdaptiveGroups(limit: 10000, filter: {date_geq: $start, date_leq: $end}, orderBy: [date_DESC]) { dimensions {date databaseId} sum {rowsRead rowsWritten readQueries writeQueries} } } } }';
 const j=await api('graphql',{query,variables:{accountTag:account,start:date(start),end:date(end)}});
 const r=j?.viewer?.accounts?.[0]?.d1AnalyticsAdaptiveGroups;
 assert.ok(Array.isArray(r)&&r.length<10000);
 const daily=ids.map((id,i)=>({role:i?'preview-rate':'canonical',days:r.filter(x=>x.dimensions?.databaseId===id).map(x=>({date:x.dimensions.date,rowsWritten:x.sum.rowsWritten,rowsRead:x.sum.rowsRead})).sort((a,b)=>a.date.localeCompare(b.date))}));
 console.log('DAILY_ALL_DB_WRITES',JSON.stringify({from:date(start),to:date(end),daily,missingDaysAreUnknown:true,historicalNotForecast:true}));
} catch(e){console.log('ANALYTICS_HOLD',String(e.message).slice(0,180));}
for(const [name,[id]] of Object.entries(pins))assert.deepEqual(await active(name),[{id,percent:100}],'ACTIVE_DRIFT_AFTER');
console.log('READ_ONLY_EVIDENCE_COLLECTED; ACTIVATION=HOLD; USER_LEVEL_ROWS_RETURNED=0; LIVE_WRITES=0; DEPLOY=0');
