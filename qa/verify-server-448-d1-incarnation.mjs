import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {makeIncarnationPlan448,createD1Port448,applyIncarnationPlan448} from './server-448-d1-incarnation-feasibility.mjs';
const prior='a'.repeat(64),inc='b'.repeat(64),next='c'.repeat(64);
function setup(n=81,initial=false){
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_count INTEGER,comment_count INTEGER,play_count INTEGER,updated_at INTEGER,like_version INTEGER,like_plan_id TEXT,like_incarnation TEXT)');
 const rows=Array.from({length:n},(_,i)=>({trackId:'t'+String(i).padStart(3,'0'),incarnation:inc,expectedVersion:initial?null:10,expectedCount:2,expectedPlanId:initial?null:prior,targetCount:3}));
 for(const r of rows)db.prepare('INSERT INTO track_stats VALUES(?,2,7,9,100,?,?,?)').run(r.trackId,r.expectedVersion,r.expectedPlanId,inc);
 let calls=0,failAt=0,lostAt=0,mode='normal',maxBinds=0;
 const binding={prepare(sql){return {bind(...args){maxBinds=Math.max(maxBinds,args.length);assert(args.length<=100);return {sql,args,async all(){const results=db.prepare(sql).all(...args);return {success:true,results,meta:{rows_read:results.length,rows_written:0}};}};}};},async batch(stmts){calls++;if(calls===failAt)throw Error('INJECTED_BEFORE');db.exec('BEGIN');let out;try{out=stmts.map(({sql,args})=>{const result=db.prepare(sql).get(...args);return {success:true,results:result?[result]:[],meta:{rows_read:1,rows_written:result?1:0}};});db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}if(calls===lostAt)throw Error('INJECTED_LOST_ACK');if(mode==='bad-meta')delete out[0].meta.rows_written;if(mode==='wrong-id'&&out[0].results[0])out[0].results[0].track_id='wrong';return out;}};
 const port=createD1Port448(binding);return {db,rows,port,fail:n=>failAt=n,lost:n=>lostAt=n,mode:m=>mode=m,maxBinds:()=>maxBinds};
}
const plan=s=>makeIncarnationPlan448('window',s.rows);
const run=(s,p)=>applyIncarnationPlan448(p,200,s.port);
let s=setup(),p=await plan(s);s.fail(2);await assert.rejects(run(s,p),/INJECTED_BEFORE/);let result=await run(s,p);assert.equal(result.status,'EXACT_PLAN_COMPLETE');assert.equal(result.replayed.length,80);assert.equal(result.applied.length,1);assert.equal(s.port.metrics().rowsWritten,81);assert.equal(s.port.metrics().readCalls,1);assert.equal(s.maxBinds(),80);assert.equal(s.port.metrics().uncertain,true);console.log('D1_SHAPED_80_PLUS_1_RECOVERY_PASS',s.port.metrics());
s=setup(1,true);p=await plan(s);s.db.prepare('UPDATE track_stats SET like_incarnation=?').run(next);result=await run(s,p);assert.equal(result.status,'HOLD');assert.equal(s.port.metrics().rowsWritten,0);assert.equal(s.db.prepare('SELECT like_count FROM track_stats').get().like_count,2);console.log('RECREATED_NULL_PREDECESSOR_OLD_PLAN_HOLD_PASS');
s=setup(1,true);p=await plan(s);result=await run(s,p);assert.equal(result.status,'EXACT_PLAN_COMPLETE');assert.equal(s.port.metrics().readCalls,0);assert.equal(s.db.prepare('SELECT like_version FROM track_stats').get().like_version,1);assert.equal(s.port.metrics().rowsWritten,1);assert.equal((await run(s,p)).replayed.length,1);console.log('KNOWN_INCARNATION_FIRST_REAL_CHANGE_RETRY_PASS');
s=setup(1);s.rows[0].incarnation=null;await assert.rejects(plan(s),/PLAN_ROW_HOLD/);assert.equal(s.port.metrics().batchCalls,0);console.log('UNKNOWN_INCARNATION_NO_IO_HOLD_PASS');
s=setup(1);p=await plan(s);s.lost(1);await assert.rejects(run(s,p),/INJECTED_LOST_ACK/);assert.equal(s.port.metrics().uncertain,true);assert.equal((await run(s,p)).replayed.length,1);assert.equal(s.db.prepare('SELECT like_version FROM track_stats').get().like_version,11);console.log('LOST_ACK_COST_UNKNOWN_EXACT_RETRY_PASS');
s=setup(1);p=await plan(s);s.mode('bad-meta');await assert.rejects(run(s,p),/METADATA_UNKNOWN/);assert.equal(s.port.metrics().uncertain,true);console.log('MISSING_PROVIDER_META_FAIL_CLOSED_PASS');
s=setup(1);p=await plan(s);s.mode('wrong-id');await assert.rejects(run(s,p),/RETURNING_DRIFT/);console.log('WRONG_RETURNING_ID_HOLD_PASS');
s=setup(1);s.rows[0].targetCount=2;p=await plan(s);assert.equal((await run(s,p)).status,'NO_CHANGE');assert.equal(s.port.metrics().batchCalls,0);console.log('TRUSTED_NO_CHANGE_ZERO_IO_PASS');
console.log('Scope: real local SQLite SQL, simulated D1 results and metadata, no actual provider billing or live schema.');
