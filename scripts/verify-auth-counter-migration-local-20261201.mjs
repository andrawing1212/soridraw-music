// Offline SQLite only. Does not use credentials, network, D1 or real user data.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {RATE_EXPIRY_SQL,createCounterTable,createCounterIndex,migrationBatch} from './lib/auth-counter-layout-migration-20261201.mjs';
import {patchPinnedCore,patchCanonical,LEGACY_ROWID_EXPIRY_SQL} from './lib/patch-auth-counter-cleanup-20261130.mjs';
const base=`async function enforceUserRateLimit(env){
  const count=await db.prepare("INSERT INTO api_rate_limits VALUES (?) ON CONFLICT(x) DO UPDATE SET count=count+1 RETURNING count");
  if (count > limit) throw Error('quota');
  if (count === 1 && Math.floor(windowStart / windowMs) % 6 === 0) {
    await exploreRateDb031(env).prepare(\`DELETE FROM api_rate_limits WHERE updated_at < ? ORDER BY updated_at ASC LIMIT 8\`).bind(now - 48 * 60 * 60 * 1e3).run();
  }
}`;
const entry='async function scheduled(controller,env){return runNotificationScheduled013({controller,env,compiledOpen:true});}';
const patched=patchPinnedCore(base+'\n'+entry);
const legacy=patchPinnedCore(base+'\n'+entry,LEGACY_ROWID_EXPIRY_SQL);
assert.equal(patched.expirySql,RATE_EXPIRY_SQL);
assert.equal(patched.next,legacy.next);
assert.equal(patched.source.replace(RATE_EXPIRY_SQL,LEGACY_ROWID_EXPIRY_SQL),legacy.source);
assert.ok(patchCanonical(base,entry).entry.includes(RATE_EXPIRY_SQL));
assert.ok(!patched.next.includes('DELETE FROM api_rate_limits'));
const db=new DatabaseSync(':memory:');
const table='api_rate_limits';
const rows=()=>db.prepare(`SELECT * FROM ${table} ORDER BY scope,subject,action,window_start`).all();
const options=(from,maxRows=100)=>({from,maxRows,expectedTableSql:db.prepare("SELECT sql FROM sqlite_schema WHERE name='api_rate_limits'").get().sql,expectedIndexSql:db.prepare("SELECT sql FROM sqlite_schema WHERE name='idx_api_rate_limits_updated_at'").get().sql});
const run=(batch,failAt=-1)=>{db.exec('BEGIN IMMEDIATE');try{for(const [i,x] of batch.entries()){db.prepare(x.sql).run(...x.params);if(i===failAt)throw Error('INJECTED_FAILURE');}db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}};
const mode=()=>db.prepare("SELECT wr FROM pragma_table_list WHERE name='api_rate_limits'").get().wr;
const cleanup=()=>db.prepare(RATE_EXPIRY_SQL).run(100,5).changes;
const assertNoStage=()=>assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name LIKE 'api_rate_limits_w2_%'").get().n,0);
const assertIndex=()=>{const plan=db.prepare('EXPLAIN QUERY PLAN '+RATE_EXPIRY_SQL).all(100,5).map(x=>x.detail);assert.ok(plan.some(x=>/USING (COVERING )?INDEX idx_api_rate_limits_updated_at/.test(x)));assert.ok(!plan.some(x=>/SCAN |USE TEMP B-TREE/.test(x)));};
try{
 db.exec(createCounterTable(table,false));db.exec(createCounterIndex);
 db.exec("CREATE TABLE unrelated_fixture (n INTEGER); INSERT INTO unrelated_fixture VALUES(7)");
 const insert=db.prepare(`INSERT INTO ${table} VALUES (?,?,?,?,?,?)`);
 insert.run('user','a','auth-test',100,29,101);insert.run('user','b','auth-test',100,1,100);insert.run('user','old','auth-test',0,1,99);
 assert.equal(mode(),0);assertIndex();assert.equal(cleanup(),1);assert.equal(rows().length,2);
 const original=rows(),forward=migrationBatch(options('rowid'));
 // A stale schema pin, foreign dependency, row cap and a partial failure are safe.
 assert.throws(()=>migrationBatch({...options('rowid'),expectedTableSql:'CREATE TABLE api_rate_limits (x INT)'}));
 assert.throws(()=>run(migrationBatch(options('rowid',1))));assert.deepEqual(rows(),original);assertNoStage();
 db.exec('CREATE VIEW dependent_fixture AS SELECT count FROM api_rate_limits');assert.throws(()=>run(forward));assert.deepEqual(rows(),original);db.exec('DROP VIEW dependent_fixture');assertNoStage();
 assert.throws(()=>run(forward,6),/INJECTED_FAILURE/);assert.equal(mode(),0);assert.deepEqual(rows(),original);assertNoStage();
 run(forward);assert.equal(mode(),1);assert.deepEqual(rows(),original);assertIndex();assertNoStage();
 // Simulate legitimate post-migration increments; rollback must preserve them.
 const bump=db.prepare(`INSERT INTO ${table} (scope,subject,action,window_start,count,updated_at) VALUES (?,?,?,?,1,?) ON CONFLICT(scope,subject,action,window_start) DO UPDATE SET count=count+1,updated_at=excluded.updated_at RETURNING count`);
 assert.equal(bump.get('user','a','auth-test',100,102).count,30);assert.equal(bump.get('user','a','auth-test',100,103).count,31);
 insert.run('user','new','auth-test',200,1,200);insert.run('user','old2','auth-test',0,1,98);assert.equal(cleanup(),1);
 const latest=rows();const reverse=migrationBatch(options('without-rowid'));
 assert.throws(()=>run(reverse,6),/INJECTED_FAILURE/);assert.equal(mode(),1);assert.deepEqual(rows(),latest);assertNoStage();
 run(reverse);assert.equal(mode(),0);assert.deepEqual(rows(),latest);assertIndex();assertNoStage();
 assert.equal(bump.get('user','a','auth-test',100,104).count,32);
 assert.equal(db.prepare('SELECT n FROM unrelated_fixture').get().n,7);
 assert.throws(()=>insert.run('user','invalid','auth-test',100,-1,100));
 assert.throws(()=>run(forward),/CHECK constraint failed/); // exact source SQL changed by rename; stale pin must block
 console.log('LOCAL_LAYOUT_FORWARD_ROLLBACK_AND_BRIDGE=PASS; PHYSICAL_D1_MIGRATION=UNVERIFIED; DEPLOY=0');
}finally{db.close();}
