// Physical concurrent transition receipt delta only. QA account + existing dedicated DB; no Worker,
// production token, deploy, live table, or user data. All SQL identifiers are
// mapped to this run's owned synthetic names. No automatic retries of writes.
import assert from 'node:assert/strict';
import {writeFileSync,readFileSync,existsSync,unlinkSync} from 'node:fs';
import {createCounterTable,createCounterIndex,RATE_EXPIRY_SQL} from './lib/auth-counter-layout-migration-20261201.mjs';

import {randomUUID} from 'node:crypto';
import {concurrentCounterBatch,settleConcurrentCounterBatch,validateConcurrentReceipt,RECEIPTS} from './lib/auth-counter-concurrent-migration-20261201.mjs';
const run=process.env.GITHUB_RUN_ID,dir=process.env.RUNNER_TEMP;
assert.ok(dir&&/^\d{8,20}$/.test(run)&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music');
assert.ok(process.env.QA_TOKEN?.length>=20);
const root='https://api.cloudflare.com/client/v4/accounts/b60fcd62c679c64db19f0b0e0c2f3429/d1/database';
const prefix='qa_rate_concurrent_'+run;
const receiptName='qa_counter_receipts_'+run;
const names={api_rate_limits_w2_stage_20261201:prefix+'_stage',api_rate_limits_w2_guard_20261201:prefix+'_guard',idx_api_rate_limits_updated_at:prefix+'_idx',api_rate_limits:prefix,[RECEIPTS]:receiptName};
// Separate name: schema guard intentionally rejects SQL containing the counter name.
const sentinel='qa_rate_sentinel_'+run;
const ownedNames=[...Object.values(names),prefix+'_view',sentinel];
const statePath=dir+'/rate-migration-owned.json';
const map=s=>typeof s==='string'?s.replace(/\b(?:api_rate_limits_w2_stage_20261201|api_rate_limits_w2_guard_20261201|idx_api_rate_limits_updated_at|soridraw_counter_transition_20261201|api_rate_limits)\b/g,k=>names[k]):s;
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
 assert.ok(typeof q.sql==='string'&&(q.sql.includes(prefix)||q.sql.includes(sentinel)||q.sql.includes(receiptName)),'QA_SQL_SCOPE');
 assert.ok(!/\b(?:api_rate_limits|api_rate_limits_w2_stage_20261201|api_rate_limits_w2_guard_20261201|idx_api_rate_limits_updated_at|soridraw_counter_transition_20261201)\b/.test(q.sql),'UNMAPPED_LIVE_NAME');
 return q;
}
async function query(sql,params=[]){
 const q=scope({sql,params});
 const a=await request(root+'/'+id+'/query',q);
 assert.ok(a.ok&&a.result?.length===1,'QA_QUERY_FAILED_'+a.status+' '+a.errors.map(e=>e.code).join(','));
 return a.result[0];
}
async function objects(){
 return (await query("SELECT name,type,sql FROM sqlite_schema WHERE name GLOB '"+prefix+"*' OR tbl_name GLOB '"+prefix+"*' OR name='"+sentinel+"' OR tbl_name='"+sentinel+"' OR name='"+receiptName+"' OR tbl_name='"+receiptName+"' ORDER BY name")).results;
}
async function cleanup(){
 if(!existsSync(statePath))return;
 const s=JSON.parse(readFileSync(statePath,'utf8'));
 assert.equal(s.run,run);assert.deepEqual(s.ownedNames,ownedNames);assert.equal(s.id,await owned());id=s.id;
 // Only exact fixture objects created by this run; implicit PK indexes follow their tables.
 for(const name of [prefix+'_view'])await query('DROP VIEW IF EXISTS '+name);
 for(const name of [prefix+'_stage',prefix+'_guard',receiptName,sentinel,prefix])await query('DROP TABLE IF EXISTS '+name);
 assert.deepEqual(await objects(),[],'QA_FIXTURE_NOT_REMOVED');
 unlinkSync(statePath);console.log('QA_MIGRATION_FIXTURE_REMOVED=PASS');
}
if(process.argv[2]==='cleanup'){await cleanup();process.exit(0);}
id=await owned();assert.deepEqual(await objects(),[],'QA_FIXTURE_ALREADY_EXISTS');
writeFileSync(statePath,JSON.stringify({run,id,ownedNames}),{flag:'wx',mode:0o600});

const translate=q=>scope({sql:map(q.sql),params:q.params.map(map)});
async function batch(desc,expectedError=null){
 const a=await request(root+'/'+id+'/query',{batch:desc.map(translate)});
 if(expectedError){
  assert.ok(!a.ok&&a.errors.some(e=>expectedError.test(e.message||'')),'EXPECTED_SQL_FAILURE_NOT_OBSERVED_'+a.status);
  return;
 }
 if(!a.ok)console.log('QA_BATCH_ERROR',JSON.stringify(a.errors.map(e=>({code:e.code,message:String(e.message||'').slice(0,500)}))));
 assert.ok(a.ok&&a.result?.length===desc.length,'QA_BATCH_FAILED_'+a.status);
 const receiptIndex=desc.findIndex(x=>x.sql.startsWith('SELECT step_id,'));
 assert.ok(receiptIndex>=0&&a.result[receiptIndex].results.length===1);
 const row=a.result[receiptIndex].results[0];
 return {row:{...row,tableSql:unmap(row.tableSql),indexSql:unmap(row.indexSql)},read:a.result.reduce((s,x)=>s+x.meta.rows_read,0),write:a.result.reduce((s,x)=>s+x.meta.rows_written,0)};
}
const rowset=async()=> (await query('SELECT scope,subject,action,window_start,count,updated_at FROM '+prefix+' ORDER BY subject')).results;
async function sqlFor(name){
 const r=await query("SELECT sql FROM sqlite_schema WHERE name='"+name+"'");
 assert.equal(r.results.length,1);return unmap(r.results[0].sql);
}
const attemptId='qa-concurrent-'+run;
// Capture immutable source pins at step creation, never from the receipt.
const step=async direction=>Object.freeze({stepId:randomUUID(),attemptId,direction,expectedTableSql:await sqlFor(prefix),expectedIndexSql:await sqlFor(names.idx_api_rate_limits_updated_at)});
async function plan(s){return concurrentCounterBatch(s);}
const bump='INSERT INTO '+prefix+' (scope,subject,action,window_start,count,updated_at) VALUES (?,?,?,?,1,?) ON CONFLICT(scope,subject,action,window_start) DO UPDATE SET count=count+1,updated_at=excluded.updated_at RETURNING count';
const add=(subject,updated)=>query(bump,['user',subject,'auth-test',100,updated]);
const settle=s=>batch(settleConcurrentCounterBatch(s));
const check=(r,s,status)=>assert.equal(validateConcurrentReceipt(r.row,s).status,status);
try{
 await query(map(createCounterTable('api_rate_limits',false)));await query(map(createCounterIndex));
 await query('INSERT INTO '+prefix+' VALUES (?,?,?,?,?,?)',['user','qa_a','auth-test',100,29,101]);
 await add('qa_expired',1);
 const f=await step('forward'),fb=await plan(f);
 // These requests are issued concurrently to the same real isolated D1.
 // Their server order is not presumed. All committed DML must survive.
 const [forward,increment,insert,expiry]=await Promise.all([batch(fb),add('qa_a',102),add('qa_new',102),query(map(RATE_EXPIRY_SQL),[100,5])]);
 check(forward,f,'committed');
 assert.equal(increment.results[0].count,30);assert.equal(insert.results[0].count,1);assert.equal(expiry.meta.changes,1);
 let rows=await rowset();
 assert.deepEqual(rows.map(x=>[x.subject,x.count,x.updated_at]),[['qa_a',30,102],['qa_new',1,102]]);
 // Treat the successful batch response as unavailable to recovery. A later
 // settlement sees the durable committed receipt, not stale aggregate counts.
 check(await settle(f),f,'committed');
 const r=await step('rollback'),rb=await plan(r);
 const [reverse,inc2,new2]=await Promise.all([batch(rb),add('qa_a',103),add('qa_newer',103)]);
 check(reverse,r,'committed');assert.equal(inc2.results[0].count,31);assert.equal(new2.results[0].count,1);
 rows=await rowset();assert.deepEqual(rows.map(x=>[x.subject,x.count,x.updated_at]),[['qa_a',31,103],['qa_new',1,102],['qa_newer',1,103]]);
 // Cancellation wins first: a delayed same-ID migration cannot commit even
 // though source schema is still exactly correct. Subsequent DML survives.
 const c=await step('forward'),cb=await plan(c);
 check(await settle(c),c,'cancelled');
 await batch(cb,/UNIQUE constraint failed/i);
 assert.deepEqual(await rowset(),rows);
 check(await settle(c),c,'cancelled');
 // Inject an SQL failure after DROP; neither receipt nor layout can commit.
 const failure=await step('forward'),bad=await plan(failure);
 const i=bad.findIndex(q=>q.sql==='DROP TABLE api_rate_limits');
 assert.ok(i>0);bad.splice(i+1,0,{sql:'INSERT INTO api_rate_limits_w2_guard_20261201(ok) VALUES(NULL)',params:[]});
 await batch(bad,/NOT NULL constraint failed/i);
 check(await settle(failure),failure,'cancelled');assert.deepEqual(await rowset(),rows);
 // A prior successful step is not reusable after a reverse migration.
 await batch(await plan({...await step('forward'),stepId:f.stepId}),/UNIQUE constraint failed/i);assert.deepEqual(await rowset(),rows);
 // Reconciliation identity collision must fail, with no state mutation.
 await batch(settleConcurrentCounterBatch({...c,attemptId:'wrong-attempt'}),/CHECK constraint failed/i);
 assert.deepEqual(await rowset(),rows);
 console.log('CONCURRENT_DML_FORWARD_ROLLBACK=PASS; DURABLE_COMMIT_RECEIPT=PASS; DELAYED_SAME_STEP_CANCEL_FENCE=PASS; FAILED_BATCH_RECEIPT_ROLLBACK=PASS; STEP_REPLAY_AND_IDENTITY_REJECTED=PASS');
 console.log('QA_COUNTER_RECEIPT_COST',JSON.stringify({forward:{read:forward.read,write:forward.write},reverse:{read:reverse.read,write:reverse.write}}));
 console.log('PHYSICAL_CONCURRENT_D1_DELTA=PASS; LIVE_WRITES=0; DEPLOY=0; LAUNCHER_CONNECTED=0; ACTIVATION=HOLD');
}finally{await cleanup();}
