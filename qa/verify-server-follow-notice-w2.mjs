import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createFollowNoticeW2,FOLLOW_NOTICE_W2_COMPILED_OPEN} from './server-follow-notice-w2-candidate.mjs';
const db=new DatabaseSync(':memory:');
let failDelete=false;
const storage={sql:{exec(q,...a){
 if(failDelete&&q.startsWith('DELETE FROM notice_w2_pending'))throw Error('injected crash');
 return db.prepare(q).all(...a);
}},transactionSync(f){db.exec('BEGIN');try{const x=f();db.exec('COMMIT');return x}catch(e){db.exec('ROLLBACK');throw e}}};
const ownerUid='owner',ownerEpoch='a'.repeat(32),actorEpoch='b'.repeat(32);
const cutoverAt=1800000000000;
assert.equal(cutoverAt%7200000,0);
let time=cutoverAt+1000,ownerCurrent=true,actorCurrent=true,proof=null;
const opts={storage,ownerUid,ownerEpoch,cutoverAt,now:()=>time,inspectCommit:async()=>proof,
 assertOwnerGeneration:async(u,e)=>ownerCurrent&&u===ownerUid&&e===ownerEpoch,
 assertActorGeneration:async(u,e)=>actorCurrent&&e===actorEpoch};
assert.equal(FOLLOW_NOTICE_W2_COMPILED_OPEN,false);
assert.equal((await createFollowNoticeW2(opts).initialize()).status,'HOLD_NOT_ACTIVE');
assert.equal(db.prepare('SELECT count(*) n FROM sqlite_schema').get().n,0);
let port=createFollowNoticeW2({...opts,enabled:true});
assert.equal((await port.initialize()).status,'READY_LOCAL_SCHEMA');
const ticket=(id,desired,expectedRevision=0,actorUid='actor')=>({ownerUid,authEpoch:ownerEpoch,actorUid,actorEpoch,
 operationId:'operation_'+String(id).padStart(10,'0'),cutoverToken:'test-token',expectedRevision,
 priorR2Revision:1,desired,beforeFollowing:!desired});
const committed=(t,at=time,more={})=>({committed:true,changed:true,...t,operationRevision:at,occurredAt:at,publicAtCommit:true,notificationEnabledAtCommit:true,actorNameAtCommit:'Test artist',...more});
const count=()=>db.prepare('SELECT count(*) n FROM notice_w2_inbox').get().n;
const pend=()=>db.prepare('SELECT count(*) n FROM notice_w2_pending').get().n;
const read=()=>port.readOwn({verifiedUid:ownerUid,verifiedEpoch:ownerEpoch});
const settle=async(t,p)=>{assert.equal((await port.reserve(t)).status,'RESERVED');proof=p;return port.seal(t)};
let a=ticket(1,true),b=ticket(2,false,time);
assert.equal((await port.reserve({...a,authEpoch:'0'.repeat(32)})).status,'HOLD_IDENTITY');
assert.equal((await port.reserve(a)).status,'RESERVED');
assert.equal((await port.reserve(a)).status,'RESERVED_RETRY');
assert.equal((await port.reserve(b)).status,'HOLD_PREDECESSOR');
assert.equal((await port.seal(a)).status,'HOLD_EXACT_COMMIT_PROOF');
proof=committed(a,time,{operationId:b.operationId});
assert.equal((await port.seal(a)).status,'HOLD_EXACT_COMMIT_PROOF');
proof=committed(a);
delete proof.publicAtCommit;
assert.equal((await port.seal(a)).status,'HOLD_EXACT_COMMIT_PROOF');
proof=committed(a);
failDelete=true;
await assert.rejects(port.seal(a),/injected crash/);
assert.equal(count(),0);assert.equal(pend(),1);
failDelete=false;
// Simulated restart with same durable SQLite store.
port=createFollowNoticeW2({...opts,enabled:true});
assert.equal((await port.seal(a)).notice,'recorded');
assert.equal(count(),1);assert.equal(pend(),0);
assert.equal((await port.seal(a)).status,'HOLD_NO_EXACT_RESERVATION');
time+=100;
assert.equal((await settle(b,committed(b))).notice,'none');
let c=ticket(3,true,time);time+=100;
assert.equal((await settle(c,committed(c))).notice,'duplicate');assert.equal(count(),1);
let d=ticket(4,false,time);time+=100;assert.equal((await settle(d,committed(d))).notice,'none');
let e=ticket(5,true,time);time+=7200000;
assert.equal((await settle(e,committed(e))).notice,'recorded');assert.equal(count(),2);
let f=ticket(6,true,0,'private-case');
assert.equal((await settle(f,committed(f,time,{publicAtCommit:false}))).notice,'none');
let g=ticket(7,true,0,'disabled-case');
assert.equal((await settle(g,committed(g,time,{notificationEnabledAtCommit:false}))).notice,'none');
assert.equal(count(),2);
assert.equal((await port.readOwn({verifiedUid:'wrong',verifiedEpoch:ownerEpoch})).status,'HOLD_AUTH');
assert.equal((await port.readOwn({verifiedUid:ownerUid,verifiedEpoch:'c'.repeat(32)})).status,'HOLD_AUTH');
assert.equal((await read()).items.length,2);
actorCurrent=false;assert.equal((await read()).status,'HOLD_ACTOR_GENERATION');actorCurrent=true;
ownerCurrent=false;assert.equal((await read()).status,'HOLD_AUTH');assert.equal((await port.expire()).status,'HOLD_EXPIRY');ownerCurrent=true;
// Expire one old record exactly, not the fresh one. 30d equality remains live.
const firstAt=cutoverAt+1000;time=firstAt+30*86400000;
assert.equal((await port.expire()).removed,0);
time+=1;
assert.equal((await read()).items.length,1);
const expiry=await port.expire({limit:1});
assert.equal(expiry.removed,1);assert.equal(count(),1);assert.ok(expiry.nextDueAt>time);
const plans=db.prepare('EXPLAIN QUERY PLAN SELECT created_at FROM notice_w2_inbox WHERE created_at<? ORDER BY created_at LIMIT ?').all(time,200);
assert.ok(plans.some(x=>x.detail.includes('notice_w2_expiry')&&x.detail.includes('SEARCH')));
console.log('PASS source-only SQLite transaction: disabled/no writes, exact identity/proof, predecessor hold, rollback/restart, 2h dedup, no unfollow/private/disabled notice, recipient/epoch scope, expiry boundary/index');
console.log('D1_COST_NOT_MEASURED: no D1 adapter; real writer fence, commit facts, account erase, old-D1 merge and alarm integration remain HOLD');
