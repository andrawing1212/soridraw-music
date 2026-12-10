// Focused source call-site and native receipt checks. No live Firebase/Worker I/O.
// Run: node --experimental-strip-types scripts/verify-explore-social-callsite-p0.mjs
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {
  assertExistingLikeWindow416P0,
  assertExistingFollowPair667P0,
} from '../functions/src/exploreSocialReceiverContractP0.ts';

let passed=0;
const check=async(name,run)=>{
 await run();console.log(`PASS ${++passed} ${name}`);
};
const rejects=(run,code)=>assert.throws(run,e=>e instanceof Error&&e.message===code);
const uuid='f9d0076b-e3b6-4743-b06f-a6ac4aa4f473';
const claim416=JSON.stringify({windowId:uuid,rows:[{trackId:'t1'},{trackId:'t2'}]});
const receipt416={status:'PUBLISHED',windowId:uuid,count:2,signalChanged:true};
const followClaim={actorUid:'actorA',targetUid:'targetB',
 cutoverToken:'cutover-token',operationId:'operation_123456789',actor:{}};
const followHash=createHash('sha256').update(JSON.stringify([
 'follow663',followClaim.cutoverToken,followClaim.actorUid,
 followClaim.targetUid,followClaim.operationId,
])).digest('hex');
const receipt667={commitId:followHash,actor:'applied',
 target:'duplicate',d1Reads:0,rtdbTransactions:2};

await check('416 published native receipt unchanged',()=>{
 assert.equal(assertExistingLikeWindow416P0(claim416,receipt416),receipt416);
});
await check('416 duplicate and stale remain native results',()=>{
 for(const status of ['DUPLICATE','STALE']){
  const receipt={...receipt416,status,signalChanged:false};
  assert.equal(assertExistingLikeWindow416P0(claim416,receipt),receipt);
 }
});
await check('416 rejects mismatched window',()=>{
 rejects(()=>assertExistingLikeWindow416P0(claim416,
  {...receipt416,windowId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'}),
 'P0_416_WINDOW_RESULT_MISMATCH');
});
await check('416 rejects forged count',()=>{
 rejects(()=>assertExistingLikeWindow416P0(claim416,{...receipt416,count:3}),
 'P0_416_WINDOW_RESULT_MISMATCH');
});
await check('416 rejects false duplicate changed signal',()=>{
 rejects(()=>assertExistingLikeWindow416P0(claim416,
  {...receipt416,status:'DUPLICATE'}),
 'P0_416_WINDOW_RESULT_MISMATCH');
});
await check('416 rejects invalid signed claim',()=>{
 rejects(()=>assertExistingLikeWindow416P0('{',receipt416),
 'P0_416_BAD_VERIFIED_CLAIM');
});
await check('416 manifests preserve totalCount semantics',()=>{
 const manifestClaim=JSON.stringify({windowId:uuid,rows:[{trackId:'t1'}],
  manifest416:{count:257}});
 const receipt={...receipt416,count:257};
 assert.equal(assertExistingLikeWindow416P0(manifestClaim,receipt),receipt);
});
await check('667 settled public actor pair unchanged',()=>{
 assert.equal(assertExistingFollowPair667P0(followClaim,receipt667),receipt667);
});
await check('667 private actor is one RTDB transaction',()=>{
 const receipt={...receipt667,actor:'skipped-private',rtdbTransactions:1};
 assert.equal(assertExistingFollowPair667P0({...followClaim,actor:null},receipt),receipt);
});
await check('667 rejects wrong commitId',()=>{
 rejects(()=>assertExistingFollowPair667P0(followClaim,
  {...receipt667,commitId:'a'.repeat(64)}),'P0_667_PAIR_RESULT_MISMATCH');
});
await check('667 rejects wrong actor/target operation',()=>{
 rejects(()=>assertExistingFollowPair667P0(
  {...followClaim,operationId:'different_operation_12345'},receipt667),
  'P0_667_PAIR_RESULT_MISMATCH');
});
await check('667 rejects private/public mismatch',()=>{
 rejects(()=>assertExistingFollowPair667P0({...followClaim,actor:null},receipt667),
 'P0_667_PAIR_RESULT_MISMATCH');
});
await check('667 rejects partial RTDB pair status',()=>{
 rejects(()=>assertExistingFollowPair667P0(followClaim,{...receipt667,target:'failed'}),
 'P0_667_PAIR_RESULT_MISMATCH');
});
await check('667 rejects widened native actor string outside settled state allowlist',()=>{
 rejects(()=>assertExistingFollowPair667P0(followClaim,{...receipt667,actor:'invalid'}),
 'P0_667_PAIR_RESULT_MISMATCH');
});
await check('667 rejects incorrect RTDB transaction count',()=>{
 rejects(()=>assertExistingFollowPair667P0(followClaim,{...receipt667,rtdbTransactions:3}),
 'P0_667_PAIR_RESULT_MISMATCH');
});
await check('667 rejects extra D1 reads',()=>{
 rejects(()=>assertExistingFollowPair667P0(followClaim,{...receipt667,d1Reads:1}),
 'P0_667_PAIR_RESULT_MISMATCH');
});
await check('416/669 original publisher called once at exact source call-sites',()=>{
 const like=readFileSync('functions/src/exploreLikePublicReleaseEndpoint416.ts','utf8');
 const follow=readFileSync('functions/src/explorePublicFollowEndpoint669.ts','utf8');
 assert.equal((like.match(/await publishPublicLikeRelease416\(/g)||[]).length,1);
 assert.equal((follow.match(/await publishPublicFollowPair667\(/g)||[]).length,1);
 assert.match(like,/assertExistingLikeWindow416P0\(verifiedRaw,data\)/);
 assert.match(follow,/assertExistingFollowPair667P0\(parsed,result\)/);
});
await check('both receivers remain compiled OFF and unexported',()=>{
 const like=readFileSync('functions/src/exploreLikePublicReleaseEndpoint416.ts','utf8');
 const follow=readFileSync('functions/src/explorePublicFollowEndpoint669.ts','utf8');
 const entry=readFileSync('functions/src/index.ts','utf8');
 assert.match(like,/STAGE416_PREVIEW_PUBLIC_RELEASE_ENDPOINT_ACTIVE=false/);
 assert.match(like,/STAGE416_PUBLIC_RELEASE_ENDPOINT_ACTIVE=false/);
 assert.match(follow,/APP669_PUBLIC_FOLLOW_ENDPOINT_COMPILED_OPEN=false/);
 assert.doesNotMatch(entry,/export\s*\{[^}]*publicLikeRelease416(?:Candidate|Production|Test)/);
 assert.doesNotMatch(entry,/export\s*\{[^}]*publishExplorePublicFollow669/);
});
await check('no new D1/RTDB writes in the post-publication validator',()=>{
 const helper=readFileSync('functions/src/exploreSocialReceiverContractP0.ts','utf8');
 assert.doesNotMatch(helper,/\.prepare\(|\.transaction\(|\.ref\(|\.put\(|\.set\(/);
});
console.log(`SOCIAL_RECEIVER_CALLSITE_P0=${passed}/${passed} PASS; SOURCE_ONLY; LIVE_COST_UNPROVEN`);
