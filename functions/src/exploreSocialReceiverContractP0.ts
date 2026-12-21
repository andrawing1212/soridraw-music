// SERVER P0: post-publication checks for the ORIGINAL 416 window and 667
// follow-pair publishers. No additional writes, endpoint or new authority.
// A successful assertion preserves the native result, not a per-user like ACK.
import {createHash} from 'node:crypto';

type LikeResult416P0 = {
 status:'PUBLISHED'|'DUPLICATE'|'STALE';
 windowId:string;count:number;signalChanged:boolean;
};
type FollowResult667P0 = {
 // APP667 original publisher infers string for both statuses. Accept that
 // native TS shape at the boundary; keep strict runtime allowlist validation.
 commitId:string;actor:string;
 target:string;
 d1Reads:number;rtdbTransactions:number;
};
type FollowClaimP0 = {
 actorUid:string;targetUid:string;cutoverToken:string;operationId:string;
 actor:unknown|null;
};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX=/^[a-f0-9]{64}$/;
const STATES=new Set(['applied','duplicate','stale']);

export function assertExistingLikeWindow416P0(
 signedRaw:string,result:LikeResult416P0,
):LikeResult416P0{
 let claim:{windowId?:unknown;rows?:unknown;manifest416?:{count?:unknown}};
 try{claim=JSON.parse(signedRaw)}catch{throw Error('P0_416_BAD_VERIFIED_CLAIM')}
 const expected=claim?.manifest416?.count??(Array.isArray(claim?.rows)?claim.rows.length:0);
 if(typeof claim?.windowId!=='string'||!UUID.test(claim.windowId)||
    !result||result.windowId!==claim.windowId||
    !['PUBLISHED','DUPLICATE','STALE'].includes(result.status)||
    typeof expected!=='number'||!Number.isSafeInteger(expected)||expected<1||
    result.count!==expected||typeof result.signalChanged!=='boolean'||
    (result.status!=='PUBLISHED'&&result.signalChanged))
   throw Error('P0_416_WINDOW_RESULT_MISMATCH');
 return result;
}

export function assertExistingFollowPair667P0(
 signedClaim:FollowClaimP0,result:FollowResult667P0,
):FollowResult667P0{
 // The original 669 receiver already verifies HMAC, actor Auth generation
 // and the settled R2 pair. This check only correlates its native publisher.
 const expected=createHash('sha256').update(JSON.stringify([
  'follow663',signedClaim.cutoverToken,signedClaim.actorUid,
  signedClaim.targetUid,signedClaim.operationId,
 ])).digest('hex');
 if(!result||!HEX.test(result.commitId)||result.commitId!==expected||
    !(STATES.has(result.actor)||result.actor==='skipped-private')||
    !STATES.has(result.target)||
    result.actor==='skipped-private'&&(signedClaim.actor!==null)||
    signedClaim.actor===null&&result.actor!=='skipped-private'||
    result.d1Reads!==0||
    result.rtdbTransactions!==(signedClaim.actor===null?1:2))
   throw Error('P0_667_PAIR_RESULT_MISMATCH');
 return result;
}
