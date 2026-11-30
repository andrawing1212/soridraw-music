// Changed behavior only; exact immutable source, real isolated QA D1.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {writeFileSync,readFileSync,existsSync,unlinkSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {removeInlineExpiry} from './lib/patch-auth-counter-cleanup-20261130.mjs';
const dir=process.env.RUNNER_TEMP,run=process.env.GITHUB_RUN_ID;
assert.ok(dir&&/^\d{8,20}$/.test(run)&&process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music');
const file=dir+'/rate-layout-qa-owned.json';
const tables=['qa_rate_layout_'+run];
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
 unlinkSync(file);console.log('RATE_LAYOUT_QA_FIXTURE_REMOVED=PASS');
}
if(process.argv[2]==='cleanup'){await cleanup();process.exit(0);}
const hash=s=>createHash('sha256').update(s).digest('hex');
async function get(url,auth){
 const r=await fetch(url,{method:'GET',redirect:'error',headers:auth?{Authorization:'Bearer '+process.env.CF_TOKEN}:{},signal:AbortSignal.timeout(30000)});
 assert.ok(r.ok,'SOURCE_HTTP_'+r.status);return r;
}
const cf='https://api.cloudflare.com/client/v4/accounts/e1a30fc9ef497fda1d34f4ab3dc1da45/workers/workers/';
// The original composite-key UPSERT and quota are reused unchanged. This is
// a fresh QA-only layout witness, never a migration or a deployable schema patch.
const version='6ef25207-a1ea-482a-81d4-5df620660b28';
const j=await (await get(cf+'soridraw-explore-api/versions/'+version+'?include=modules',true)).json();
const m=j.result?.modules?.find(x=>x.name==='production-main.mjs');
assert.ok(j.success&&m);
const src=Buffer.from(m.content_base64,'base64').toString('utf8');
assert.equal(hash(src),'a1671fa71c1314ff018cb2baa0d6c334b87fdebc0673f69757993f5c57defc7c');
const {next}=removeInlineExpiry(src);
const id=await owned(),t=tables[0],idx='idx_'+t+'_updated_at';
assert.equal((await query(id,t,"SELECT name FROM sqlite_schema WHERE name='"+t+"'")).results.length,0);
writeFileSync(file,JSON.stringify({run,id,tables}),{flag:'wx',mode:0o600});
const w=600000,now=10002*w,old=now-49*3600000;
let clock=now;const metrics=[];
const sqlExpiry='DELETE FROM '+t+' WHERE (scope,subject,action,window_start) IN (SELECT scope,subject,action,window_start FROM '+t+' INDEXED BY '+idx+' WHERE updated_at < ? ORDER BY updated_at ASC LIMIT ?)';
const db={prepare(sql){
 assert.match(sql,/INSERT INTO api_rate_limits/);
 const q=sql.replace(/\bapi_rate_limits\b/g,t);
 return {bind(...p){return {all:async()=>{const x=await query(id,t,q,p);metrics.push({read:x.meta.rows_read,write:x.meta.rows_written,count:x.results?.[0]?.count});return x;}}}};
}};
try{
 await query(id,t,'CREATE TABLE '+t+' (scope TEXT NOT NULL, subject TEXT NOT NULL, action TEXT NOT NULL, window_start INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0), updated_at INTEGER NOT NULL, PRIMARY KEY (scope, subject, action, window_start)) WITHOUT ROWID');
 await query(id,t,'CREATE INDEX '+idx+' ON '+t+' (updated_at)');
 const ctx=vm.createContext({Date:{now:()=>clock},Math,Number,Error,RATE_LIMIT_WINDOW_MS:w,exploreRateDb031:e=>e.RATE_DB||e.DB,throwApi:(code,msg,status,headers)=>{throw Object.assign(Error(code),{status,headers});}});
 const invoke=vm.runInContext(next+'\nenforceUserRateLimit',ctx);
 const env={DB:db};
 await invoke(env,'qa_a','auth-test',30);
 clock++;
 await invoke(env,'qa_a','auth-test',30);
 const counter=metrics.splice(0);
 assert.deepEqual(counter.map(x=>x.count),[1,2]);assert.ok(counter.every(x=>x.write<=2&&x.write>=1));
 await query(id,t,"UPDATE "+t+" SET count=29 WHERE subject='qa_a' AND action='auth-test'");
 const two=await Promise.allSettled([invoke(env,'qa_a','auth-test',30),invoke(env,'qa_a','auth-test',30)]);
 assert.equal(two.filter(x=>x.status==='fulfilled').length,1);
 const rejected=two.find(x=>x.status==='rejected').reason;
 assert.equal(rejected.status,429);assert.equal(rejected.headers['Retry-After'],'600');
 assert.deepEqual(metrics.map(x=>x.count).sort((a,b)=>a-b),[30,31]);assert.ok(metrics.every(x=>x.write<=2));
 const quota=metrics.splice(0);
 await invoke(env,'qa_b','auth-test',30);
 await invoke(env,'qa_a','other-action',30);
 clock=now+w;
 await invoke(env,'qa_a','auth-test',30);
 const isolation=metrics.splice(0);
 assert.deepEqual(isolation.map(x=>x.count),[1,1,1]);assert.ok(isolation.every(x=>x.write<=2));
 // The previous ROWID-only cleanup is incompatible with this new table.
 // Validate the corresponding composite-key, existing expiry-index plan.
 await query(id,t,"WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<5001) INSERT INTO "+t+" SELECT 'user','qa_expired_'||i,'auth-test',"+old+",1,"+old+" FROM n");
 await query(id,t,"INSERT INTO "+t+" VALUES ('user','qa_cutoff','auth-test',"+(now-172800000)+",1,"+(now-172800000)+")");
 const p=await query(id,t,'EXPLAIN QUERY PLAN '+sqlExpiry,[now-172800000,5000]);
 const plan=p.results.map(x=>x.detail);
 assert.ok(plan.some(x=>x.includes('USING COVERING INDEX '+idx)&&x.includes('updated_at<?')));
 assert.ok(!plan.some(x=>/SCAN |USE TEMP B-TREE/i.test(x)));
 const cleanupMetrics=[];
 for(const expected of [5000,1,0]){
  const a=await query(id,t,sqlExpiry,[now-172800000,5000]);
  const meta=a.meta;assert.equal(meta.changes,expected);assert.equal(meta.rows_written,expected);assert.ok(meta.rows_read<=6*expected+20);
  cleanupMetrics.push({read:meta.rows_read,write:meta.rows_written,changes:meta.changes,duration:meta.duration});
 }
 const remain=await query(id,t,'SELECT subject,action,window_start,count FROM '+t+' ORDER BY subject,action,window_start');
 assert.equal(remain.results.length,5);
 assert.ok(remain.results.some(x=>x.subject==='qa_cutoff'));
 assert.ok(remain.results.some(x=>x.subject==='qa_a'&&x.action==='auth-test'&&x.window_start===now&&x.count===31));
 console.log(JSON.stringify({kind:'RATE_COUNTER_WITHOUT_ROWID_QA',counter,quota,isolation,cleanup:cleanupMetrics,plan,quotaAtomic:true,oldRowidCleanupRequiresChange:true,sharedMigrationApproved:false,liveWorkerChanged:false,fullOperationMetered:false},null,2));
 console.log('RATE_COUNTER_LAYOUT_W2=PASS; MIGRATION_AND_ACTIVATION_HOLD; DEPLOY=0');
}finally{await cleanup();}
