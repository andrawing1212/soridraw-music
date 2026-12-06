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
const prefix='qa_rate_mig_'+run;
const names={api_rate_limits_w2_stage_20261201:prefix+'_stage',api_rate_limits_w2_guard_20261201:prefix+'_guard',idx_api_rate_limits_updated_at:prefix+'_idx',api_rate_limits:prefix};
// Separate name: schema guard intentionally rejects SQL containing the counter name.
const sentinel='qa_rate_sentinel_'+run;
const ownedNames=[...Object.values(names),prefix+'_view',sentinel];
const statePath=dir+'/rate-migration-owned.json';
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
const rowset=async()=> (await query('SELECT scope,subject,action,window_start,count,updated_at FROM '+prefix+' ORDER BY scope,subject,action,window_start')).results;
const sqlFor=async name=>{const r=await query("SELECT sql FROM sqlite_schema WHERE name='"+name+"'");assert.equal(r.results.length,1);return r.results[0].sql;};
const layout=async()=>/\bWITHOUT ROWID\b/i.test(await sqlFor(prefix));
async function options(from,maxRows=100){
 return {from,maxRows,expectedTableSql:unmap(await sqlFor(prefix)),expectedIndexSql:unmap(await sqlFor(names.idx_api_rate_limits_updated_at))};
}
const translate=q=>scope({sql:map(q.sql),params:q.params.map(map)});
async function batch(desc,expectedError=null){
 const a=await request(root+'/'+id+'/query',{batch:desc.map(translate)});
 if(expectedError){
   assert.ok(!a.ok,'FAILURE_BATCH_ACCEPTED');
   // No transport/authorization failure may count as rollback proof.
   assert.ok(a.errors.some(x=>expectedError.test(x.message||'')),'EXPECTED_SQL_FAILURE_NOT_OBSERVED_'+a.status+' '+a.errors.map(e=>e.code).join(','));
   return;
 }
 if(!a.ok) console.log('D1_QA_BATCH_ERROR',JSON.stringify(a.errors.map(e=>({code:e.code,message:String(e.message||'').slice(0,500)}))));
 assert.ok(a.ok&&a.result?.length===desc.length,'D1_ATOMIC_BATCH_FAILED_'+a.status+' '+a.errors.map(e=>e.code).join(','));
 return a.result.map(x=>({read:x.meta?.rows_read,write:x.meta?.rows_written,ms:x.meta?.duration}));
}
async function unchanged(expected,mode){
 assert.equal(await layout(),mode);assert.deepEqual(await rowset(),expected);
 const a=await objects();assert.ok(!a.some(x=>[prefix+'_stage',prefix+'_guard'].includes(x.name)),'PARTIAL_TRANSACTION');
 assert.equal((await query('SELECT n FROM '+sentinel)).results[0].n,7);
}
const insert='INSERT INTO '+prefix+' (scope,subject,action,window_start,count,updated_at) VALUES (?,?,?,?,?,?)';
const bump='INSERT INTO '+prefix+' (scope,subject,action,window_start,count,updated_at) VALUES (?,?,?,?,1,?) ON CONFLICT(scope,subject,action,window_start) DO UPDATE SET count=count+1,updated_at=excluded.updated_at RETURNING count';
const inject=desc=>{const i=desc.findIndex(x=>x.sql==='DROP TABLE api_rate_limits');assert.ok(i>0);return [...desc.slice(0,i+1),{sql:'INSERT INTO api_rate_limits_w2_guard_20261201(ok) VALUES(NULL)',params:[]},...desc.slice(i+1)];};
try{
 await query(map(createCounterTable('api_rate_limits',false)));
 await query(map(createCounterIndex));
 await query('CREATE TABLE '+sentinel+' (n INTEGER NOT NULL)');
 await query('INSERT INTO '+sentinel+' VALUES(7)');
 for(const [subject,w,c,updated] of [['qa_a',100,29,101],['qa_b',100,1,100],['qa_expired',0,2,99],['qa_cutoff',0,1,100]])await query(insert,['user',subject,'auth-test',w,c,updated]);
 const original=await rowset();const forward=migrationBatch(await options('rowid'));
 await batch(migrationBatch(await options('rowid',1)),/CHECK constraint failed/i);await unchanged(original,false);
 await query('CREATE VIEW '+prefix+'_view AS SELECT count FROM '+prefix);
 await batch(forward,/CHECK constraint failed/i);await unchanged(original,false);
 await query('DROP VIEW '+prefix+'_view');
 // Inject a real failing SQL statement AFTER dropping the original fixture table.
 await batch(inject(forward),new RegExp('NOT NULL constraint failed: '+prefix+'_guard\\.ok','i'));await unchanged(original,false);
 const forwardCost=await batch(forward);await unchanged(original,true);
 const after=await query(bump,['user','qa_a','auth-test',100,102]);assert.equal(after.results[0].count,30);assert.equal(after.meta.rows_written,2);
 const fresh=await query(bump,['user','qa_new','auth-test',200,200]);assert.equal(fresh.results[0].count,1);assert.equal(fresh.meta.rows_written,2);
 const expiry=await query(map(RATE_EXPIRY_SQL),[100,5]);assert.equal(expiry.meta.changes,1);
 const latest=await rowset();assert.ok(latest.some(x=>x.subject==='qa_cutoff'));
 const reverse=migrationBatch(await options('without-rowid'));
 await batch(inject(reverse),new RegExp('NOT NULL constraint failed: '+prefix+'_guard\\.ok','i'));await unchanged(latest,true);
 const rollbackCost=await batch(reverse);await unchanged(latest,false);
 const continued=await query(bump,['user','qa_a','auth-test',100,103]);assert.equal(continued.results[0].count,31);
 console.log(JSON.stringify({forward:forwardCost,rollback:rollbackCost,capGuard:true,dependencyGuard:true,failedForwardAtomic:true,failedRollbackAtomic:true,preservedNewWrites:true,afterMigration:{repeat:after.meta.rows_written,first:fresh.meta.rows_written},expiryPreservedCutoff:true,liveChanges:false,fullRequestCostProven:false,liveCapacityProven:false},null,2));
 console.log('PHYSICAL_QA_MIGRATION_AND_ROLLBACK=PASS; LIVE_ACTIVATION=HOLD; DEPLOY=0');
}finally{await cleanup();}
