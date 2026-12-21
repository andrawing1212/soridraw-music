// Changed behavior only; exact immutable source, real isolated QA D1.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {writeFileSync,readFileSync,existsSync,unlinkSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {patchPinnedCore,patchCanonical,maintenanceSource,LEGACY_ROWID_EXPIRY_SQL} from './lib/patch-auth-counter-cleanup-20261130.mjs';
const dir=process.env.RUNNER_TEMP,run=process.env.GITHUB_RUN_ID;
assert.ok(dir&&/^\d{8,20}$/.test(run)&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music');
const file=dir+'/rate-expiry-qa-owned.json';
const tables=['qa_rate_expiry_c_'+run,'qa_rate_expiry_p_'+run];
const root='https://api.cloudflare.com/client/v4/accounts/b60fcd62c679c64db19f0b0e0c2f3429/d1/database';
async function api(url,body){
 assert.ok(url.startsWith(root)&&process.env.QA_TOKEN?.length>=20);
 const r=await fetch(url,{method:body?'POST':'GET',redirect:'error',headers:{Authorization:'Bearer '+process.env.QA_TOKEN,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(18000)});
 const j=await r.json();assert.ok(r.ok&&j.success,'QA_HTTP_'+r.status);return j.result;
}
async function owned(){
 const rows=await api(root);const dbs=Array.isArray(rows)?rows:rows?.databases;
 assert.ok(dbs?.length===1&&dbs[0].name==='soridraw-qa-app768-d1');
 const id=dbs[0].uuid;assert.match(id,/^[a-f0-9-]{36}$/);assert.notEqual(id,'217ef5b1-5d80-4f7c-afc7-9e07eb05c06b');assert.notEqual(id,'aaaa0fd9-1f34-4c97-9a41-11ef75d31f0f');
 return id;
}
async function query(id,table,sql,params=[]){
 assert.ok(tables.includes(table)&&sql.includes(table),'QA_TABLE_ONLY');
 const rows=await api(root+'/'+id+'/query',{sql,params});
 assert.ok(rows?.length===1&&rows[0].success&&Number.isSafeInteger(rows[0].meta?.rows_written)&&Number.isSafeInteger(rows[0].meta?.rows_read));
 return rows[0];
}
async function cleanup(){
 if(!existsSync(file))return;
 const s=JSON.parse(readFileSync(file,'utf8'));
 assert.equal(s.run,run);assert.deepEqual(s.tables,tables);assert.equal(s.id,await owned());
 for(const table of tables){
  await query(s.id,table,'DROP TABLE IF EXISTS '+table);
  assert.equal((await query(s.id,table,"SELECT name FROM sqlite_schema WHERE name='"+table+"'")).results.length,0);
 }
 unlinkSync(file);console.log('RATE_EXPIRY_QA_FIXTURES_REMOVED=PASS');
}
if(process.argv[2]==='cleanup'){await cleanup();process.exit(0);}
const hash=s=>createHash('sha256').update(s).digest('hex');
async function get(url,auth){
 const r=await fetch(url,{method:'GET',redirect:'error',headers:auth?{Authorization:'Bearer '+process.env.CF_TOKEN}:{},signal:AbortSignal.timeout(30000)});
 assert.ok(r.ok,'SOURCE_HTTP_'+r.status);return r;
}
const cf='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers/workers/';
const candidates=[];
for(const [name,version,module,pin] of [
 ['soridraw-explore-preview','0c437089-d431-4ab4-b872-27029c906048','preview-entry.mjs','bfc1f195228e8fbcb6ed12270315c06b9d58d61c29e860de3f4c1eadda95316c'],
 ['soridraw-explore-api','6ef25207-a1ea-482a-81d4-5df620660b28','production-main.mjs','a1671fa71c1314ff018cb2baa0d6c334b87fdebc0673f69757993f5c57defc7c']
]){
 const j=await (await get(cf+name+'/versions/'+version+'?include=modules',true)).json();
 const m=j.result?.modules?.find(x=>x.name===module);assert.ok(j.success&&m);
 const src=Buffer.from(m.content_base64,'base64').toString('utf8');assert.equal(hash(src),pin);
 const x=patchPinnedCore(src,LEGACY_ROWID_EXPIRY_SQL);assert.ok(!x.next.includes('DELETE FROM api_rate_limits'));
 assert.ok(x.source.includes('authTest: 30')&&x.source.includes('RATE_LIMIT_WINDOW_MS = 10 * 60 * 1e3'));
 const path=dir+'/'+module;writeFileSync(path,x.source,{mode:0o600});execFileSync(process.execPath,['--check',path]);unlinkSync(path);
 candidates.push({name,hash:hash(x.source),...x});
}
assert.equal(candidates[0].next,candidates[1].next);
assert.equal(candidates[0].expirySql,candidates[1].expirySql);
const raw='https://raw.githubusercontent.com/andrawing1212/soridraw-music/918c28e54c5afb4d5697d407d6ae7f6b23476cf1/cloudflare/explore-worker/canonical/';
const [base,entry]=await Promise.all(['preview-worker.js','preview-entry.js'].map(async name=>(await get(raw+name,false)).text()));
const canon=patchCanonical(base,entry,LEGACY_ROWID_EXPIRY_SQL);
for(const [name,src] of Object.entries(canon)){
 const p=dir+'/rate-expiry-'+name+'.mjs';writeFileSync(p,src,{mode:0o600});execFileSync(process.execPath,['--check',p]);unlinkSync(p);
}
const {next,expirySql}=candidates[1];
assert.match(expirySql,/rowid IN \(SELECT rowid FROM api_rate_limits INDEXED BY idx_api_rate_limits_updated_at/);
const id=await owned();
for(const t of tables)assert.equal((await query(id,t,"SELECT name FROM sqlite_schema WHERE name='"+t+"'")).results.length,0);
writeFileSync(file,JSON.stringify({run,id,tables}),{flag:'wx',mode:0o600});
const w=600000,now=10002*w,old=now-49*3600000,metrics=[];
function adapter(table,label){
 return {prepare(sql){
  assert.match(sql,/api_rate_limits/);
  const q=sql.replace(/\bapi_rate_limits\b/g,table).replace(/\bidx_api_rate_limits_updated_at\b/g,'idx_'+table+'_updated_at');
  return {bind(...p){
   const execute=async()=>{const x=await query(id,table,q,p);metrics.push({label,op:/DELETE FROM/.test(q)?'expiry':'counter',read:x.meta.rows_read,write:x.meta.rows_written,changes:x.meta.changes,duration:x.meta.duration??null});return x;};
   return {all:execute,run:execute};
  }};
 }};
}
try{
 // Exact two observed live schema objects; unique fixture names only.
 for(const t of tables){
  await query(id,t,'CREATE TABLE '+t+' (scope TEXT NOT NULL, subject TEXT NOT NULL, action TEXT NOT NULL, window_start INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0), updated_at INTEGER NOT NULL, PRIMARY KEY (scope, subject, action, window_start))');
  await query(id,t,'CREATE INDEX idx_'+t+'_updated_at ON '+t+' (updated_at)');
 }
 const a=tables[0],b=tables[1];
 // Real full batch on canonical-shaped fixture; second DB small boundary fixture.
 await query(id,a,"WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<5001) INSERT INTO "+a+" SELECT 'user','qa_old_'||i,'auth-test',"+old+",1,"+old+" FROM n");
 await query(id,a,"WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<1000) INSERT INTO "+a+" SELECT 'user','qa_fresh_'||i,'auth-test',"+now+",1,"+now+" FROM n");
 await query(id,b,"INSERT INTO "+b+" VALUES ('user','qa_old','auth-test',"+old+",1,"+old+"),('user','qa_boundary','auth-test',"+(now-172800000)+",1,"+(now-172800000)+")");
 const db=adapter(a,'canonical'),rate=adapter(b,'preview-rate');
 const env={DB:db,RATE_DB:rate,SORIDRAW_ENVIRONMENT:'preview',SORIDRAW_NOTIFICATION_RETENTION_013:'1',SORIDRAW_NOTIFICATION_SCHEMA_READY_013:'1'};
 const ctx=vm.createContext({Date:{now:()=>now},Math,Number,JSON,console,Error,RATE_LIMIT_WINDOW_MS:w,exploreRateDb031:e=>e.RATE_DB||e.DB,throwApi:(code,msg,status,headers)=>{throw Object.assign(Error(code),{status,headers});}});
 // New evidence only: exact live index adds write cost not in old fixture.
 const invoke=vm.runInContext(next+'\nenforceUserRateLimit',ctx);
 await invoke(env,'qa_indexed_counter','auth-test',30);
 await invoke(env,'qa_indexed_counter','auth-test',30);
 const fullSchemaCounter=metrics.splice(0);
 const plan=await query(id,a,'EXPLAIN QUERY PLAN '+expirySql.replace(/\bapi_rate_limits\b/g,a).replace(/\bidx_api_rate_limits_updated_at\b/g,'idx_'+a+'_updated_at'),[now-172800000,5000]);
 const details=plan.results.map(x=>x.detail);
 assert.ok(details.some(x=>x.includes('USING COVERING INDEX idx_'+a+'_updated_at')&&x.includes('updated_at<?')),'EXPIRY_INDEX_NOT_USED');
 assert.ok(!details.some(x=>/SCAN |USE TEMP B-TREE/i.test(x)),'UNBOUNDED_SCAN');
 const maintain=vm.runInContext(maintenanceSource(expirySql)+'\nrunRateExpiry20261130',ctx);
 const cron={cron:'37 * * * *',scheduledTime:now};
 const result=await maintain(cron,env);
 assert.equal(result[0].rows,5001);assert.equal(result[1].rows,1);
 const measured=metrics.splice(0);
 assert.deepEqual(measured.filter(x=>x.label==='canonical').map(x=>x.changes),[5000,1]);
 assert.ok(measured.every(x=>x.read<=4*x.changes+20),'READ_COST_NOT_BOUNDED_BY_ROWS');
 assert.equal((await query(id,a,'SELECT COUNT(*) AS n FROM '+a)).results[0].n,1000);
 assert.equal((await query(id,b,"SELECT COUNT(*) AS n FROM "+b+" WHERE subject='qa_boundary'")).results[0].n,1);
 await maintain(cron,env);
 assert.ok(metrics.every(x=>x.write===0&&x.read<=20),'EMPTY_MAINTENANCE_SCAN');
 const empty=metrics.splice(0);
 let calls=0;const full={prepare:()=>({bind:(cutoff,limit)=>({run:async()=>{assert.equal(limit,5000);calls++;return {meta:{changes:5000}};}})})};
 const cap=await maintain(cron,{...env,DB:full,RATE_DB:{...full}});
 assert.equal(calls,16);assert.ok(cap.every(x=>x.rows===40000&&x.backlogPossible));
 console.log(JSON.stringify({kind:'RATE_EXPIRY_INDEXED_CAPACITY_DELTA',candidateHashes:candidates.map(({name,hash})=>({name,hash})),plan:details,fullSchemaCounter,measured,empty,capPerDbPerHour:40000,capPerDbPerDay:960000,newCron:false,liveActualArrivalsKnown:false,physicalFullBatch:true,productionActivationApproved:false},null,2));
 console.log('RATE_EXPIRY_INDEXED_DELTA=PASS; FULL_RELEASE_COST_GATE=HOLD; DEPLOY=0');
}finally{await cleanup();}
