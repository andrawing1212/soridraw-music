// Only the changed pin contract; no provider traffic and no old QA rerun.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {APP511_RELEASE_PIN as pin,APP511_RELEASE_PIN_SHA256,rebasePinnedPlan511,assertPinnedPlan511} from './app511-release-pin.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
assert.equal(APP511_RELEASE_PIN_SHA256,hash(pin));
assert.equal(pin.releaseSource,'971b666f078a310b79971da518b18a4fde4d26af');
assert.throws(()=>rebasePinnedPlan511({sourceSha:pin.workerSource}),/PINNED_PLAN_PREVIOUS/);
assert.throws(()=>assertPinnedPlan511({sourceSha:pin.workerSource},'0'.repeat(64)),/PINNED_PLAN_RELEASE/);
// The original full Worker plan is not stored here. Test the inverse-hash
// algorithm on a separately imported synthetic copy, never a live override.
const old={schema:511,sourceSha:pin.workerSource,preview:{admission:'OFF'},production:{admission:'OFF'},approval:null,releaseAllowed:false};
const source=readFileSync(new URL('./app511-release-pin.mjs',import.meta.url),'utf8');
const fixture=await import('data:text/javascript;base64,'+Buffer.from(source.replace(pin.workerPlanSha256,hash(old))).toString('base64'));
const {plan,digest}=fixture.rebasePinnedPlan511(old);
assert.equal(fixture.assertPinnedPlan511(plan,digest),true);
assert.equal(plan.sourceSha,pin.releaseSource);
assert.equal(plan.receiverSourceBlob,pin.receiverSourceBlob);
assert.equal(old.sourceSha,pin.workerSource);
assert.deepEqual(fixture.rebasePinnedPlan511(old),{plan,digest});
for(const changed of [{...plan,receiverSourceBlob:'0'.repeat(40)},{...plan,preview:{admission:'ON'}},{...plan,releaseAllowed:true},{...plan,extra:true}]){
 assert.throws(()=>fixture.assertPinnedPlan511(changed,hash(changed)),/PINNED_PLAN/);
}
assert.throws(()=>fixture.assertPinnedPlan511(plan,'0'.repeat(64)),/PINNED_PLAN_RELEASE/);
assert.throws(()=>assertPinnedPlan511(plan,digest),/PINNED_PLAN_PREVIOUS/);
console.log('APP511_RELEASE_PIN_REBASE_AND_DRIFT_HOLD=PASS; SYNTHETIC_POSITIVE_ONLY; CLOUD_WRITES=0');
console.log('APP511_RELEASE_PIN_SHA256='+APP511_RELEASE_PIN_SHA256);
