import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {makePlan448,applyPlan448,UPDATE448,READ448} from './server-448-same-row-identity-feasibility.mjs';
const baseline='a'.repeat(64),other='b'.repeat(64);
function setup(n=81){
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_count INTEGER,comment_count INTEGER,play_count INTEGER,updated_at INTEGER,like_version INTEGER,like_plan_id TEXT)');
 const ins=db.prepare('INSERT INTO track_stats VALUES (?,2,7,9,100,10,?)');
 const rows=Array.from({length:n},(_,i)=>({trackId:'t'+String(i).padStart(3,'0'),expectedVersion:10,expectedCount:2,expectedPlanId:baseline,targetCount:3}));
 for(const r of rows)ins.run(r.trackId,baseline);
 const plan=makePlan448('window-1',rows);let batches=0,changes=0,reads=0,failAt=0,lostAt=0;
 const port={async updateBatch(args){batches++;if(batches===failAt)throw Error('INJECTED_BEFORE_BATCH');db.exec('BEGIN');let result;try{result=args.map(a=>db.prepare(UPDATE448).get(...a));db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}changes+=result.filter(Boolean).length;if(batches===lostAt)throw Error('INJECTED_AFTER_COMMIT');return result;},async read(id){reads++;return db.prepare(READ448).get(id)}};
 return {db,plan,port,setFail:n=>failAt=n,setLost:n=>lostAt=n,metrics:()=>({batches,changes,reads})};
}
const run=(s,p=s.plan)=>applyPlan448(p,200,s.port);
let s=setup();s.setFail(2);await assert.rejects(run(s),/BEFORE_BATCH/);assert.equal(s.metrics().changes,80);let result=await run(s);assert.equal(result.status,'EXACT_PLAN_COMPLETE');assert.equal(result.replayed.length,80);assert.equal(result.applied.length,1);assert.equal(s.metrics().changes,81);console.log('PARTIAL_80_PLUS_1_EXACT_RECOVERY_PASS',s.metrics());
s=setup(1);s.setLost(1);await assert.rejects(run(s),/AFTER_COMMIT/);result=await run(s);assert.equal(result.replayed.length,1);assert.equal(s.metrics().changes,1);console.log('LOST_ACK_EXACT_RETRY_W0_PASS');
s=setup();s.setFail(2);await assert.rejects(run(s));s.db.prepare('UPDATE track_stats SET like_count=2,like_version=12,like_plan_id=?,comment_count=8 WHERE track_id=?').run(other,'t000');result=await run(s);assert.equal(result.status,'HOLD');assert.deepEqual(result.held,['t000']);assert.equal(s.db.prepare('SELECT like_count FROM track_stats WHERE track_id=?').get('t000').like_count,2);assert.equal(s.metrics().changes,80);console.log('NEWER_VERSION_ABA_AND_PARTIAL_HOLD_PASS');
s=setup(1);await run(s);s.db.prepare('UPDATE track_stats SET like_plan_id=? WHERE track_id=?').run(other,'t000');result=await run(s);assert.equal(result.status,'HOLD');assert.equal(s.metrics().changes,1);console.log('SAME_VERSION_OTHER_IDENTITY_HOLD_PASS');
s=setup(1);s.db.exec('UPDATE track_stats SET comment_count=88,play_count=99,updated_at=500');await run(s);let row=s.db.prepare('SELECT * FROM track_stats').get();assert.equal(row.comment_count,88);assert.equal(row.play_count,99);assert.equal(row.updated_at,501);console.log('OTHER_STATS_PRESERVED_PASS');
s=setup(1);let noop=makePlan448('noop',[{...s.plan.rows[0],targetCount:2}]);result=await run(s,noop);assert.equal(result.status,'NO_CHANGE');assert.equal(s.metrics().changes,0);assert.equal(s.metrics().batches,0);console.log('NO_CHANGE_NO_VERSION_WRITE_PASS');
s=setup(1);s.db.exec('UPDATE track_stats SET like_version=NULL,like_plan_id=NULL');result=await run(s);assert.equal(result.status,'HOLD');s.db.exec('DELETE FROM track_stats');result=await run(s);assert.equal(result.status,'HOLD');assert.equal(s.metrics().changes,0);console.log('UNINITIALIZED_MISSING_ROW_HOLD_PASS');
s=setup(1);await assert.rejects(run(s,{...s.plan,rows:[{...s.plan.rows[0],targetCount:4}]}),/DIGEST_HOLD/);assert.equal(s.metrics().batches,0);console.log('PLAN_MUTATION_HOLD_PASS');
s=setup(1);s.db.exec('UPDATE track_stats SET like_count=5; UPDATE track_stats SET like_count=2');result=await run(s);assert.equal(result.status,'EXACT_PLAN_COMPLETE');console.log('UNCOOPERATIVE_LEGACY_ABA_COUNTEREXAMPLE');
