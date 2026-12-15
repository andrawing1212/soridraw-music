import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const exact='0aa1931f59e7a7182d2b3ed49f546e00172cdad2c0213361c32b013bd366331f';
const sha=x=>createHash('sha256').update(x).digest('hex');
const need=(ok,code)=>{if(!ok)throw Error(code)};
const once=(s,re,replace,code)=>{
 need([...s.matchAll(new RegExp(re.source,re.flags+'g'))].length===1,code);
 return s.replace(re,replace);
};
export function patchRetryFence448(bytes){
 need(sha(bytes)===exact,'448_RETRY_CORE_HOLD');
 const src=Buffer.from(bytes).toString('utf8'),anchor='async function releaseDueCommonPublicLikeWindow448(';
 need(src.split(anchor).length===2,'448_RETRY_ANCHOR_HOLD');
 const start=src.indexOf(anchor),end=src.indexOf('\n}\n',start)+2;
 need(end>start&&end-start<25000,'448_RETRY_BOUNDARY_HOLD');
 const before=src.slice(start,end);
 let fn=once(before,/schemaVersion:\s*1,\s*kind:\s*CHECKPOINT_KIND_448,/,
   'schemaVersion:1,kind:CHECKPOINT_KIND_448,retryFenceVersion448:1,','448_RETRY_NEW_CHECKPOINT_HOLD');
 fn=once(fn,/const applied\s*=\s*await applyPublicLikeCountPlan448\(/,
   "if(checkpoint.retryFenceVersion448!==1)throw Error('448_CALLBACK_FENCE_LEGACY_WINDOW_HOLD');\n  const applied=await applyPublicLikeCountPlan448(",'448_RETRY_LEGACY_HOLD');
 fn=once(fn,/const rows\s*=\s*Array\.isArray\(projection\?\.releaseRows\)\s*\?\s*projection\.releaseRows\s*:\s*\[\];/,
   "$&\n  await reserveCallbackIdentity448(storage,PUBLIC_LIKE_RELEASE_KEY_416,windowId,Number(state.window.deadlineAtMs),String(state.releaseToken),rows);",'448_RETRY_PROJECTION_HOLD');
 const helper=readFileSync(new URL('./server-448-callback-identity-fence.mjs',import.meta.url),'utf8').replace(/^export /gm,'');
 need(!/^\s*(?:import|export)\s/m.test(helper)&&!src.includes('reserveCallbackIdentity448'),'448_RETRY_HELPER_HOLD');
 const output=src.slice(0,start)+helper+'\n'+fn+src.slice(end);
 return {bytes:Buffer.from(output),fn,hash:sha(output)};
}
