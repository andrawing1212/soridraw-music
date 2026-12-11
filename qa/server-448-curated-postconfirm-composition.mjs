// Source-only bounded changed-ID confirmation and existing checkpoint apply receipt.
// No new D1 writes, storage keys or normal page requests. Not a global writer fence.
import {createHash} from 'node:crypto';
import {patchCombinedPublicLike448} from './server-448-combined-curated-retry-composition.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const need=(v,c)=>{if(!v)throw Error(c)};
const once=(s,re,v,c)=>{need([...s.matchAll(new RegExp(re.source,'g'))].length===1,c);return s.replace(re,v)};
export async function appliedPlanDigest448(checkpoint){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(checkpoint?.claim?.rows)));
 return [...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
export async function hasCanonicalApplied448(checkpoint,windowId){
 const receipt=checkpoint.canonicalApplied448;
 if(receipt===undefined)return false;
 if(receipt?.schemaVersion!==1||receipt.windowId!==windowId||receipt.digest!==await appliedPlanDigest448(checkpoint))
   throw Error('448_APPLIED_RECEIPT_HOLD');
 return true;
}
export async function rememberCanonicalApplied448(storage,key,checkpoint,windowId,readCheckpoint){
 const digest=await appliedPlanDigest448(checkpoint);
 return storage.transaction(async tx=>{
   const meta=await tx.get(key);
   const stored=await readCheckpoint(tx);
   if(meta?.windowId!==windowId||stored?.windowId!==windowId||
      meta.retryFenceVersion448!==1||meta.published===true||
      !Array.isArray(stored?.claim?.rows)||!stored.claim.rows.length||
      JSON.stringify(stored.claim.rows)!==JSON.stringify(checkpoint?.claim?.rows))
     throw Error('448_APPLIED_CHECKPOINT_HOLD');
   if(await hasCanonicalApplied448(stored,windowId))return stored;
   const canonicalApplied448={schemaVersion:1,windowId,digest};
   // Persist receipt on raw metadata only: preserve existing chunk layout.
   await tx.put(key,{...meta,canonicalApplied448});
   return {...stored,canonicalApplied448};
 });
}
export async function confirmChangedCurated466(db,prepared,canonical,readCanonical){
 if(prepared?.status!=='READY')return 0;
 const ids=[...prepared.matched].filter(id=>canonical.states.has(id));
 if(!ids.length)return 0;
 if(ids.length>40)throw Error('466_CONFIRM_SCOPE_HOLD');
 const fresh=await readCanonical(db,ids);
 if(!(fresh.states instanceof Map)||fresh.states.size!==ids.length||
    !Number.isSafeInteger(fresh.readQueries)||fresh.readQueries<1)
   throw Error('466_CONFIRM_MISSING_HOLD');
 for(const id of ids){
   const before=canonical.states.get(id),after=fresh.states.get(id);
   if(after?.trackId!==id||after.ownerUid!==before.ownerUid||after.likeCount!==before.likeCount)
     throw Error('466_CONFIRM_DRIFT_HOLD');
 }
 return fresh.readQueries;
}
export function patchCuratedPostconfirm448(bytes){
 const prior=patchCombinedPublicLike448(bytes);
 need(prior.hash==='8888035f64f00cf9e2f27d8732c4a179c08fd6b1752a153f12610ab3bc686ce3','POSTCONFIRM_BASE_HOLD');
 let projection=once(prior.projection,/const releaseRows = /,
  'const curatedConfirmReads466=await confirmChangedCurated466(db,curatedPrepared466,canonical,readCanonicalPublicLikeStates416);\n  const releaseRows = ','POSTCONFIRM_RELEASE_ORDER_HOLD');
 projection=once(projection,/d1ReadQueries:\s*canonical\.readQueries\s*\+\s*popular\.rankReadQueries/,
  '$& + curatedConfirmReads466','POSTCONFIRM_ACCOUNT_HOLD');
 let inner=once(prior.inner,/const applied\s*=\s*checkpoint\.callbackIdentity448===undefined\?\((await applyPublicLikeCountPlan448\([^;]*?\))\):\{d1Writes:0\};/,
  "const priorApplied448=await hasCanonicalApplied448(checkpoint,windowId);\n  const mustApply448=!priorApplied448&&checkpoint.callbackIdentity448===undefined;\n  const applied=mustApply448?($1):{d1Writes:0};\n  if(mustApply448)checkpoint=await rememberCanonicalApplied448(storage,PUBLIC_LIKE_RELEASE_KEY_416,checkpoint,windowId,readPublicLikeCheckpoint416);",'POSTCONFIRM_APPLY_HOLD');
 const helpers=[appliedPlanDigest448,hasCanonicalApplied448,rememberCanonicalApplied448,confirmChangedCurated466].map(f=>f.toString()).join('\n');
 let src=prior.bytes.toString('utf8');
 need(src.split('async function readPublicLikeCheckpoint416(').length===2,'POSTCONFIRM_CHECKPOINT_READER_HOLD');
 need(src.split(prior.projection).length===2&&src.split(prior.inner).length===2,'POSTCONFIRM_REPLACE_HOLD');
 src=src.replace(prior.projection,helpers+'\n'+projection).replace(prior.inner,inner);
 return {...prior,bytes:Buffer.from(src),hash:sha(src),inner,projection};
}
