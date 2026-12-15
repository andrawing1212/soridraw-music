// Source-only combined candidate. Same-DO serialization is NOT a global
// writer fence. Keep runtime HOLD until publication/curation authority proven.
import {createHash} from 'node:crypto';
import {patchOverflowRetry416} from './server-416-overflow-retry-composition.mjs';
import {patchCuratedActiveCore466,extractCuratedFunction466} from './server-active-curated-count-composition.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const need=(ok,code)=>{if(!ok)throw Error(code)};
const once=(s,re,replacement,code)=>{
 need([...s.matchAll(new RegExp(re.source,'g'))].length===1,code);
 return s.replace(re,replacement);
};
export function patchCombinedPublicLike448(bytes){
 const retry=patchOverflowRetry416(bytes),curated=patchCuratedActiveCore466(bytes);
 need(retry.hash==='15ccd7d43fe744672f4fc1c04567f9f03626a2af2395516c6e8ddacba8582f57','COMBINED_RETRY_PIN_HOLD');
 need(curated.hash==='ab3dcfe6719d5aac1e0bcff33bff716511cf97eb915a3d99ed9f817ff444592b','COMBINED_CURATED_PIN_HOLD');
 const priorProjection=extractCuratedFunction466(bytes.toString('utf8'),'materializePublicLikeProjection416');
 const c=curated.bytes.toString('utf8'),helper='const serverCuratedLike466 = (()=>{';
 need(c.split(helper).length===2,'COMBINED_HELPER_HOLD');
 const from=c.indexOf(helper),to=c.indexOf(curated.projection)+curated.projection.length;
 need(to>from&&to-from<30000,'COMBINED_PROJECTION_SCOPE_HOLD');
 let s=retry.bytes.toString('utf8');
 need(s.split(priorProjection).length===2&&s.split(retry.inner).length===2,'COMBINED_REPLACE_HOLD');
 let inner=once(retry.inner,/async function releaseDueCommonPublicLikeWindowInner448\(\{/,
    'async function releaseDueCommonPublicLikeWindowInner448({curatedEnv466,','COMBINED_SIGNATURE_HOLD');
 inner=once(inner,/await materializePublicLikeProjection416\(\{/,
    'await materializePublicLikeProjection416({curatedEnv466,','COMBINED_PROJECTION_CALL_HOLD');
 s=s.replace(priorProjection,c.slice(from,to)).replace(retry.inner,inner);
 s=once(s,/await releaseDueCommonPublicLikeWindow448\(\{\s*db:\s*this\.env\.DB,/,
    'await releaseDueCommonPublicLikeWindow448({curatedEnv466: this.env, db: this.env.DB,','COMBINED_ALARM_CALL_HOLD');
 return {...retry,bytes:Buffer.from(s),hash:hash(s),inner,projection:curated.projection};
}
