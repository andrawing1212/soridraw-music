// Physical migration delta only. QA account + existing dedicated DB; no Worker,
// production token, deploy, live table, or user data. All SQL identifiers are
// mapped to this run's owned synthetic names. No automatic retries of writes.
import assert from 'node:assert/strict';
import {writeFileSync,readFileSync,existsSync,unlinkSync} from 'node:fs';
import {migrationBatch,createCounterTable,createCounterIndex,RATE_EXPIRY_SQL} from './lib/auth-counter-layout-migration-20261201.mjs';

const run=process.env.GITHUB_RUN_ID,dir=process.env.RUNNER_TEMP;
assert.ok(dir&&/^\d{8,20}$/.test(run)&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music');
assert.ok(process.env.QA_TOKEN?.length>=20);
const root='https://api.cloudflare.com/client/v4/accounts/b60fcd62c679c64db19f0b0e0c2f3429/d1/database';
const prefix='qa_rate_capacity_'+run;
const names={api_rate_limits_w2_stage_20261201:prefix+'_stage',api_rate_limits_w2_guard_20261201:prefix+'_guard',idx_api_rate_limits_updated_at:prefix+'_idx',api_rate_limits:prefix};
// Separate name: schema guard intentionally rejects SQL containing the counter name.
const sentinel='qa_rate_sentinel_'+run;
const ownedNames=[...Object.values(names),prefix+'_view',sentinel];
const statePath=dir+'/rate-capacity-owned.json';
const map=s=>typeof s==='string'?s.replace(/\b(?:api_rate_limits_w2_stage_20261201|api_rate_limits_w2_guard_20261201|idx_api_rate_limits_updated_at|api_rate_limits)\b/g,k=>names[k]):s;
const unmap=s=>s.replace(new RegExp('\\b(?:'+Object.values(names).sort((a,b)=>b.length-a.length).join('|')+')\\b','g'),k=>Object.keys(names).find(n=>names[n]===k));
async function request(url,body){
 const r=await fetch(url,{method:body?'POST':'GET',redirect:'error',headers:{Authorization:'Bearer '+process.env.QA_TOKEN,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
 const j=await r.json();
 return {ok:r.ok&&j.success===true&&(!Array.isArray(j.result)||j.result.every(x=>x.success!==false)),result:j.result,status:r.status,errors:j.errors||[]};
}
async function owned(){
 const a=await request(root);assert.ok(a.ok,'QA_LIST_FAILED');
 const dbs=Array.isArray(a.result)?a.result:a.result?.databases;
 assert.ok(dbs?.length===1&&dbs[0].name==='soridraw-qa-app768-d1','QA_DB_SCOPE');
 const id=dbs[0].uuid;assert.match(id,/^[a-f0-9-]{36}$/);
 assert.notEqual(id,'217ef5b1-5d80-4f7c-afc7-9e07eb05c06b');assert.notEqual(id,'aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f');
 return id;
}
let id;
function scope(q){
 assert.ok(typeof q.sql==='string'&&(q.sql.includes(prefix)||q.sql.includes(sentinel)),'QA_SQL_SCOPE');
 assert.ok(!/\b(?:api_rate_limits|api_rate_limits_w2_stage_20261201|api_rate_limits_w2_guard_20261201|idx_api_rate_limits_updated_at)\b/.test(q.sql),'UNMAPPED_LIVE_NAME');
 return q;
}
async function query(sql,params=[]){
 const q=scope({sql,params});
 const a=await request(root+'/'+id+'/query',q);
 assert.ok(a.ok&&a.result?.length===1,'QA_QUERY_FAILED_'+a.status+' '+a.errors.map(e=>e.code).join(','));
 return a.result[0];
}
async function objects(){
 return (await query("SELECT name,type,sql FROM sqlite_schema WHERE name GLOB '"+prefix+"*' OR tbl_name GLOB '"+prefix+"*' OR name='"+sentinel+"' OR tbl_name='"+sentinel+"' ORDER BY name")).results;
}
async function cleanup(){
 if(!existsSync(statePath))return;
 const s=JSON.parse(readFileSync(statePath,'utf8'));
 assert.equal(s.run,run);assert.deepEqual(s.ownedNames,ownedNames);assert.equal(s.id,await owned());id=s.id;
 // Only exact fixture objects created by this run; implicit PK indexes follow their tables.
 for(const name of [prefix+'_view'])await query('DROP VIEW IF EXISTS '+name);
 for(const name of [prefix+'_stage',prefix+'_guard',sentinel,prefix])await query('DROP TABLE IF EXISTS '+name);
 assert.deepEqual(await objects(),[],'QA_FIXTURE_NOT_REMOVED');
 unlinkSync(statePath);console.log('QA_MIGRATION_FIXTURE_REMOVED=PASS');
}
if(process.argv[2]==='cleanup'){await cleanup();process.exit(0);}
id=await owned();assert.deepEqual(await objects(),[],'QA_FIXTURE_ALREADY_EXISTS');
writeFileSync(statePath,JSON.stringify({run,id,ownedNames}),{flag:'wx',mode:0o600});

// New scale evidence only. Prior 4-row atomicity/rollback proof is not repeated.
// Proposed forward cap 500 and reverse cap 1000, tested with >1024 UTF-8 key
// bytes per row. No assertion about production temporary peak or future arrival.
const forwardCap=500,reverseCap=1000;
async function metadata(){
 const m=await request(root+'/'+id);
 assert.ok(m.ok);
 const n=Number(m.result?.file_size??m.result?.database_size);
 return Number.isSafeInteger(n)&&n>0?n:null;
}
async function options(from,maxRows){
 const tableSql=(await query("SELECT sql FROM sqlite_schema WHERE name='"+prefix+"'")).results[0].sql;
 const indexSql=(await query("SELECT sql FROM sqlite_schema WHERE name='"+names.idx_api_rate_limits_updated_at+"'")).results[0].sql;
 return {from,maxRows,expectedTableSql:unmap(tableSql),expectedIndexSql:unmap(indexSql)};
}
async function summary(){
 const r=(await query('SELECT COUNT(*) AS n, SUM(count) AS total, MIN(length(CAST(scope AS BLOB))+length(CAST(subject AS BLOB))+length(CAST(action AS BLOB))) AS minKeyBytes FROM '+prefix)).results[0];
 return r;
}
async function seed(lo,hi){
 // Only synthetic data, bounded row count and width, no user identifier.
 const sql='WITH RECURSIVE seq(n) AS (VALUES(?) UNION ALL SELECT n+1 FROM seq WHERE n<?) INSERT INTO '+prefix+' (scope,subject,action,window_start,count,updated_at) SELECT ?, ? || printf("%06d",n), ?, 100+n%3, n%29+1, 100+n FROM seq';
 const res=await query(sql,[lo,hi,'qa_capacity_scope','x'.repeat(1024),'auth-test']);
 assert.equal(res.meta.changes,hi-lo+1);
 return {read:res.meta.rows_read,write:res.meta.rows_written};
}
async function measured(from,cap){
 const batch=migrationBatch(await options(from,cap)).map(q=>scope({sql:map(q.sql),params:q.params.map(map)}));
 const start=performance.now();
 const a=await request(root+'/'+id+'/query',{batch});
 const wallMs=performance.now()-start;
 if(!a.ok) console.log('CAPACITY_BATCH_ERROR',JSON.stringify(a.errors.map(e=>({code:e.code,message:String(e.message||'').slice(0,200)}))));
 assert.ok(a.ok&&a.result?.length===batch.length,'CAPACITY_BATCH_FAILED');
 const read=a.result.reduce((n,x)=>n+Number(x.meta?.rows_read),0),write=a.result.reduce((n,x)=>n+Number(x.meta?.rows_written),0);
 assert.ok(Number.isSafeInteger(read)&&Number.isSafeInteger(write));
 assert.ok(wallMs<=15000,'PROPOSED_15S_LIMIT_EXCEEDED');
 return {cap,wallMs,read,write,sqlMs:a.result.reduce((n,x)=>n+Number(x.meta?.duration||0),0)};
}
try{
 const before=await metadata();
 await query(map(createCounterTable('api_rate_limits',false)));
 await query(map(createCounterIndex));
 const initialSeed=await seed(1,forwardCap);
 const original=await summary();
 assert.equal(original.n,forwardCap);assert.ok(original.minKeyBytes>=1024);
 const beforeForwardBytes=await metadata();
 const forward=await measured('rowid',forwardCap);
 assert.deepEqual(await summary(),original);
 const afterForwardBytes=await metadata();
 const growthSeed=await seed(forwardCap+1,reverseCap);
 const latest=await summary();
 assert.equal(latest.n,reverseCap);assert.ok(latest.minKeyBytes>=1024);
 const beforeReverseBytes=await metadata();
 const reverse=await measured('without-rowid',reverseCap);
 assert.deepEqual(await summary(),latest);
 const afterReverseBytes=await metadata();
 assert.ok(!(await objects()).some(x=>[prefix+'_stage',prefix+'_guard'].includes(x.name)));
 console.log('RATE_CAPACITY_QA',JSON.stringify({forward,reverse,initialSeed,growthSeed,minSyntheticKeyBytes:latest.minKeyBytes,observedDatabaseBytes:{before,beforeForwardBytes,afterForwardBytes,beforeReverseBytes,afterReverseBytes},storagePeakVerified:false,liveAdmissionApproved:false,liveChanges:false,deploy:false}));
 console.log('SCALE_QA_FORWARD_500_REVERSE_1000=PASS; LIVE_ACTIVATION=HOLD');
}finally{await cleanup();}
