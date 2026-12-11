import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createExistingSocialReceiverCompatibilityP0} from '../cloudflare/explore-worker/runtime/explore-social-existing-receiver-p0.mjs';

const windowId = 'f9d0076b-e3b6-4743-b06f-a6ac4aa4f473';
const likeRaw = JSON.stringify({windowId,releaseToken:`stage416-public-${windowId}`});
const followClaim = {actorUid:'actorA',targetUid:'targetB',operationId:'confirmedOperation_123456',cutoverToken:'verified-cutover'};
const followRaw = JSON.stringify(followClaim);
const followCommit = createHash('sha256').update(JSON.stringify([
  'follow663',followClaim.cutoverToken,followClaim.actorUid,followClaim.targetUid,followClaim.operationId,
])).digest('hex');
const likeResult = {status:'PUBLISHED',windowId,count:3,signalChanged:true};
const followResult = {commitId:followCommit,actor:'applied',target:'duplicate',d1Reads:0,rtdbTransactions:2};
let tested=0;
const check=async(name,run)=>{await run(); console.log(`PASS ${++tested} ${name}`);};
function setup({enabled=true, like=async()=>likeResult, follow=async()=>followResult}={}){
  const calls={like:0,follow:0};
  const bridge=createExistingSocialReceiverCompatibilityP0({
    enabled,
    invokeVerifiedLike416:async raw=>{calls.like++;return like(raw);},
    invokeVerifiedFollow667:async raw=>{calls.follow++;return follow(raw);},
  });
  return {bridge,calls};
}
const reject=(run,code)=>assert.rejects(run, e=>e.message===`SOCIAL_P0_${code}`);
await check('OFF by default blocks 416/667 without any publisher calls',async()=>{
  const {bridge,calls}=setup({enabled:false});
  await reject(()=>bridge.likeWindow416(likeRaw),'ADMISSION_OFF');
  await reject(()=>bridge.followPair667(followRaw),'ADMISSION_OFF');
  assert.deepEqual(calls,{like:0,follow:0});
});
await check('calls existing 416 publisher once, preserves window status',async()=>{
  const {bridge,calls}=setup();
  assert.deepEqual(await bridge.likeWindow416(likeRaw),{
    kind:'like-window',windowId,status:'PUBLISHED',changedTrackCount:3,signalChanged:true,operationAck:false,
  });
  assert.deepEqual(calls,{like:1,follow:0});
});
await check('416 duplicate is observation not a second publisher write',async()=>{
  const {bridge,calls}=setup({like:async()=>({status:'DUPLICATE',windowId,count:3,signalChanged:false})});
  assert.equal((await bridge.likeWindow416(likeRaw)).operationAck,false);
  assert.equal(calls.like,1);
});
await check('416 stale result cannot refresh a changed-track signal',async()=>{
  const {bridge}=setup({like:async()=>({status:'STALE',windowId,count:3,signalChanged:false})});
  assert.equal((await bridge.likeWindow416(likeRaw)).signalChanged,false);
});
await check('416 rejects stale claim mismatch',async()=>{
  const {bridge}=setup({like:async()=>({...likeResult,windowId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'})});
  await reject(()=>bridge.likeWindow416(likeRaw),'INVALID_416_WINDOW_RESULT');
});
await check('416 refuses a duplicate falsely claiming it changed RTDB',async()=>{
  const {bridge}=setup({like:async()=>({...likeResult,status:'DUPLICATE'})});
  await reject(()=>bridge.likeWindow416(likeRaw),'INVALID_416_WINDOW_RESULT');
});
await check('416 rejects invalid incoming window without publishing',async()=>{
  const {bridge,calls}=setup();
  await reject(()=>bridge.likeWindow416(JSON.stringify({windowId:'bad'})),'INVALID_WINDOW_ID');
  assert.equal(calls.like,0);
});
await check('416 invalid publisher result never becomes ACK',async()=>{
  const {bridge}=setup({like:async()=>({ok:true,operationId:'forged',status:'PUBLISHED'})});
  await reject(()=>bridge.likeWindow416(likeRaw),'INVALID_416_WINDOW_RESULT');
});
await check('existing 667 pair published once with exact native SHA256 commit',async()=>{
  const {bridge,calls}=setup();
  assert.deepEqual(await bridge.followPair667(followRaw),{
    kind:'follow-pair',commitId:followCommit,actor:'applied',target:'duplicate',rtdbTransactions:2,operationAck:false,
  });
  assert.deepEqual(calls,{like:0,follow:1});
});
await check('667 accepts private actor only with one RTDB transaction',async()=>{
  const {bridge}=setup({follow:async()=>({...followResult,actor:'skipped-private',rtdbTransactions:1})});
  assert.equal((await bridge.followPair667(followRaw)).actor,'skipped-private');
});
await check('667 rejects operation/actor mismatch via commit digest',async()=>{
  const {bridge}=setup({follow:async()=>({...followResult,commitId:'b'.repeat(64)})});
  await reject(()=>bridge.followPair667(followRaw),'INVALID_667_PAIR_RESULT');
});
await check('667 rejects falsified writer result extra fields',async()=>{
  const {bridge}=setup({follow:async()=>({...followResult,likes:5})});
  await reject(()=>bridge.followPair667(followRaw),'INVALID_667_PAIR_RESULT');
});
await check('667 rejects private actor with two transactions',async()=>{
  const {bridge}=setup({follow:async()=>({...followResult,actor:'skipped-private'})});
  await reject(()=>bridge.followPair667(followRaw),'INVALID_667_PAIR_RESULT');
});
await check('667 rejects partial pair ACK',async()=>{
  const {bridge}=setup({follow:async()=>({commitId:followCommit,actor:'applied'})});
  await reject(()=>bridge.followPair667(followRaw),'INVALID_667_PAIR_RESULT');
});
await check('667 publisher partial failure propagates, no made-up ACK',async()=>{
  const {bridge,calls}=setup({follow:async()=>{throw Error('RTDB_SECOND_WRITE_FAILED');}});
  await assert.rejects(()=>bridge.followPair667(followRaw),/RTDB_SECOND_WRITE_FAILED/);
  assert.equal(calls.follow,1);
});
await check('667 rejects unverified self-follow identity before producer invocation',async()=>{
  const {bridge,calls}=setup();
  await reject(()=>bridge.followPair667(JSON.stringify({...followClaim,targetUid:followClaim.actorUid})),'INVALID_FOLLOW_IDENTITY');
  assert.equal(calls.follow,0);
});
await check('667 never accepts nonzero claimed D1 work',async()=>{
  const {bridge}=setup({follow:async()=>({...followResult,d1Reads:1})});
  await reject(()=>bridge.followPair667(followRaw),'INVALID_667_PAIR_RESULT');
});
await check('source-only compatibility contains no direct D1/RTDB calls',async()=>{
  const {bridge,calls}=setup();
  await bridge.likeWindow416(likeRaw);await bridge.followPair667(followRaw);
  assert.deepEqual(calls,{like:1,follow:1});
});
console.log(`SOCIAL_EXISTING_RECEIVERS_P0=${tested}/${tested} PASS; LIVE_IO=0; OPERATIONS_ACK=UNPROVEN`);
