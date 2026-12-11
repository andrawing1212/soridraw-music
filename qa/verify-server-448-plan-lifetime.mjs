import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {makePlan448,applyPlan448,UPDATE448,READ448} from './server-448-same-row-identity-feasibility.mjs';
const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE track_stats(track_id TEXT PRIMARY KEY,like_count INTEGER,comment_count INTEGER,play_count INTEGER,updated_at INTEGER,like_version INTEGER,like_plan_id TEXT)');
const prior='a'.repeat(64);
for(const id of ['a','b'])db.prepare('INSERT INTO track_stats VALUES(?,2,7,9,100,10,?)').run(id,prior);
const plan=makePlan448('window-1',['a','b'].map(trackId=>({trackId,expectedVersion:10,expectedCount:2,expectedPlanId:prior,targetCount:3})));
const digest=plan.id;let calls=0,changes=0,reads=0;
const port={async updateBatch(args){calls++;const out=args.map(a=>db.prepare(UPDATE448).get(...a));changes+=out.filter(Boolean).length;if(calls===1){await Promise.resolve();plan.rows[1].targetCount=9;plan.id='b'.repeat(64);plan.rows.push({...plan.rows[1],trackId:'extra'});}return out;},async read(id){reads++;return db.prepare(READ448).get(id)}};
const result=await applyPlan448(plan,200,port,1);
assert.equal(result.status,'EXACT_PLAN_COMPLETE');assert.deepEqual(result.applied,['a','b']);assert.equal(calls,2);assert.equal(changes,2);assert.equal(reads,0);
for(const id of ['a','b']){const row=db.prepare(READ448).get(id);assert.equal(row.like_count,3);assert.equal(row.like_version,11);assert.equal(row.like_plan_id,digest);}
assert.equal(plan.rows[1].targetCount,9);assert.equal(plan.rows.length,3);
console.log('ASYNC_CALLER_PLAN_MUTATION_PRIVATE_SNAPSHOT_PASS',JSON.stringify({calls,changes,reads}));
