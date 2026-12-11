import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {makePlan448,applyPlan448,UPDATE448} from './server-448-same-row-identity-feasibility.mjs';
function setup(n=81){
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_count INTEGER,comment_count INTEGER,play_count INTEGER,updated_at INTEGER,like_version INTEGER,like_plan_id TEXT)');
 const prior='a'.repeat(64);
 const rows=Array.from({length:n},(_,i)=>({trackId:'t'+String(i).padStart(3,'0'),expectedVersion:10,expectedCount:2,expectedPlanId:prior,targetCount:3}));
 for(const r of rows)db.prepare('INSERT INTO track_stats VALUES(?,2,7,9,100,10,?)').run(r.trackId,prior);
 let calls=0,writes=0,queries=0,readRows=0,failAt=0,mode='normal';
 const port={async updateBatch(args){calls++;if(calls===failAt)throw Error('INJECTED');db.exec('BEGIN');try{const out=args.map(a=>db.prepare(UPDATE448).get(...a));db.exec('COMMIT');writes+=out.filter(Boolean).length;return out;}catch(e){db.exec('ROLLBACK');throw e;}},async read(){throw Error('UNEXPECTED_SINGLE_READ')},async readMany(ids){queries++;assert(ids.length<=80);const rows=db.prepare('SELECT track_id,like_count,like_version,like_plan_id FROM track_stats WHERE track_id IN ('+ids.map(()=>'?').join(',')+')').all(...ids);readRows+=rows.length;if(mode==='duplicate')return [rows[0],rows[0]];if(mode==='unexpected')return [{...rows[0],track_id:'wrong'}];return rows;}};
 return {db,port,plan:makePlan448('window',rows),fail:n=>failAt=n,mode:m=>mode=m,metrics:()=>({calls,writes,queries,readRows})};
}
const run=s=>applyPlan448(s.plan,200,s.port);
let s=setup();s.fail(2);await assert.rejects(run(s),/INJECTED/);let r=await run(s);assert.equal(r.status,'EXACT_PLAN_COMPLETE');assert.equal(r.replayed.length,80);assert.equal(r.applied.length,1);assert.deepEqual(s.metrics(),{calls:4,writes:81,queries:1,readRows:80});console.log('PARTIAL_80_PLUS_1_ONE_RETRY_QUERY_PASS',s.metrics());
s=setup(3);await run(s);assert.equal(s.metrics().queries,0);s.db.prepare('UPDATE track_stats SET like_version=12 WHERE track_id=?').run('t000');s.db.prepare('DELETE FROM track_stats WHERE track_id=?').run('t001');r=await run(s);assert.equal(r.status,'HOLD');assert.deepEqual(r.held,['t000','t001']);assert.deepEqual(r.replayed,['t002']);assert.equal(s.metrics().writes,3);console.log('NEWER_AND_MISSING_RECEIPT_HOLD_PASS');
for(const mode of ['duplicate','unexpected']){s=setup(2);await run(s);s.mode(mode);await assert.rejects(run(s),/RECEIPT_BATCH_IDENTITY_HOLD/);assert.equal(s.metrics().writes,2);}
console.log('DUPLICATE_UNREQUESTED_RECEIPT_HOLD_PASS');
