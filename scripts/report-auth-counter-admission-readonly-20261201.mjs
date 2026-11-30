// Read-only delta: aggregate key width and all-account metadata/usage only.
import assert from 'node:assert/strict';
import {assessAdmission,LIMITS} from './lib/auth-counter-rollout-admission-20261201.mjs';
const account='e1a30fc9ef497fda1d34f4ab3dc1da45';
const root='https://api.cloudflare.com/client/v4/accounts/'+account+'/';
const token=process.env.CF_TOKEN;
assert.ok(token&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_RUN_ATTEMPT==='1');
async function call(path,body){
 const url=path==='graphql'?'https://api.cloudflare.com/client/v4/graphql':root+path;
 const r=await fetch(url,{method:body?'POST':'GET',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Cache-Control':'no-cache'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
 const j=await r.json();assert.ok(r.ok&&!j.errors?.length&&(j.success===true||path==='graphql'),'READ_ONLY_HTTP_'+r.status);return j;
}
const ids=[['canonical','217ef5b1-5d80-4f7c-afc7-9e07eb05c06b'],['preview-rate','aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f']];
const now=Date.now();
const dbs=[];
const sql='SELECT COUNT(*) AS n, COALESCE(MAX(length(CAST(scope AS BLOB))+length(CAST(subject AS BLOB))+length(CAST(action AS BLOB))),0) AS keyBytes, COALESCE(SUM(CASE WHEN updated_at < ? THEN 1 ELSE 0 END),0) AS expired FROM (SELECT scope,subject,action,updated_at FROM api_rate_limits LIMIT 1001)';
for(const [role,id] of ids){
 const m=(await call('d1/database/'+id)).result;
 const q=(await call('d1/database/'+id+'/query',{sql,params:[now-48*3600000]})).result;
 assert.ok(q.length===1&&q[0].success&&q[0].meta.rows_written===0&&q[0].results.length===1);
 const x=q[0].results[0];assert.ok([x.n,x.keyBytes,x.expired].every(n=>Number.isSafeInteger(n)&&n>=0)&&x.n<=1001);
 dbs.push({role,rows:x.n,capped:x.n===1001,maxKeyBytes:x.keyBytes,expired:x.expired,fileBytes:Number(m.file_size??m.database_size??NaN),asOf:now,layout:'rowid',read:q[0].meta.rows_read});
}
console.log('READ_ONLY_KEY_WIDTH',JSON.stringify(dbs));
let accountBytes=null,accountUsage=null;
try{
 const list=await call('d1/database?page=1&per_page=50');
 const r=list.result;const info=list.result_info;
 assert.ok(Array.isArray(r)&&r.length>0&&r.length<=50&&info&&Number(info.total_count)===r.length,'ACCOUNT_LIST_INCOMPLETE');
 const all=[];
 for(const x of r){const id=x.uuid;assert.match(id,/^[a-f0-9-]{36}$/);const m=(await call('d1/database/'+id)).result;const b=Number(m.file_size??m.database_size??NaN);assert.ok(Number.isSafeInteger(b)&&b>=0);all.push(b);}
 accountBytes=all.reduce((a,b)=>a+b,0);
 console.log('ACCOUNT_STORAGE_METADATA',JSON.stringify({databases:r.length,bytes:accountBytes,temporaryPeakMeasured:false}));
}catch(e){console.log('ACCOUNT_STORAGE_HOLD',String(e.message).slice(0,180));}
try{
 const today=new Date(now).toISOString().slice(0,10);
 const query='query D1CostReadOnly($accountTag: string!, $start: Date, $end: Date) { viewer { accounts(filter: {accountTag: $accountTag}) { d1AnalyticsAdaptiveGroups(limit: 10000, filter: {date_geq: $start, date_leq: $end}, orderBy: [date_DESC]) { dimensions {date databaseId} sum {rowsRead rowsWritten readQueries writeQueries} } } } }';
 const j=await call('graphql',{query,variables:{accountTag:account,start:today,end:today}});
 const r=j.data?.viewer?.accounts?.[0]?.d1AnalyticsAdaptiveGroups;
 assert.ok(Array.isArray(r)&&r.length>0&&r.length<10000);
 const sum=k=>r.reduce((n,x)=>{const v=x.sum?.[k];assert.ok(Number.isSafeInteger(v)&&v>=0);return n+v;},0);
 accountUsage={date:today,read:sum('rowsRead'),write:sum('rowsWritten'),partialDay:true,providerLagPossible:true};
 console.log('ACCOUNT_USAGE_SNAPSHOT',JSON.stringify(accountUsage));
}catch(e){console.log('ACCOUNT_USAGE_HOLD',String(e.message).slice(0,180));}
// Do not convert read-only observation to a deployment authorization or assert
// future growth/account headroom from delayed analytics.
console.log('ADMISSION_SNAPSHOT',JSON.stringify(assessAdmission({dbs,accountBytes},now)));
console.log('READ_ONLY_DELTA_COMPLETE; LIVE_WRITES=0; DEPLOY=0; ACTIVATION=HOLD');
