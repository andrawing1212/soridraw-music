// Pure exact-version patch generator. Input/output remain private ephemeral bytes.
import {createHash} from 'node:crypto';
export const ACTIVE_SHA='0aa1931f59e7a7182d2b3ed49f546e00172cdad2c0213361c32b013bd366331f';
export const hash=b=>createHash('sha256').update(b).digest('hex');
const refuse=code=>{throw Error(code)};
const one=(s,re,replace,code)=>{
 const matches=[...s.matchAll(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))];
 if(matches.length!==1)refuse(code);
 return s.replace(re,replace);
};
const section=(s,start,end,code)=>{
 const a=s.indexOf(start),b=s.indexOf(end,a+start.length);
 if(a<0||b<=a||s.indexOf(start,a+1)>=0||b-a>20000)refuse(code);
 return {a,b,body:s.slice(a,b)};
};
export function patchActiveCadence(bytes){
 if(hash(bytes)!==ACTIVE_SHA)refuse('ACTIVE_CORE_HASH_HOLD');
 const original=bytes.toString('utf8');
 if(!Buffer.from(original).equals(bytes))refuse('ENCODING_HOLD');
 if(!/\bCOMMON_PUBLIC_LIKE_WINDOW_ACTIVE_448\s*=\s*true\b/.test(original))refuse('448_OFF_HOLD');
 const inner=section(original,'async function joinPublicLikeChangedTracks416Inner(','\nasync function ','INNER_BOUNDARY_HOLD');
 let body=one(inner.body,/^(async function joinPublicLikeChangedTracks416Inner\(storage,\s*trackIds,\s*eventAtMs\s*=\s*Date\.now\(\),\s*fallbackMinutes\s*=\s*0)\)\s*\{/,
 '$1, canonicalIdleCredit448 = false) {','INNER_SIGNATURE_HOLD');
 body=one(body,/deadlineAtMs\s*:\s*eventAtMs\s*\+\s*Number\(fallbackMinutes\)\s*\*\s*(?:60_?000|6[eE]4)\b/,
 '$& - (canonicalIdleCredit448 === true && Number(fallbackMinutes) === 1 ? 30000 : 0)','DEADLINE_ANCHOR_HOLD');
 if(!/openedAtMs\s*:\s*eventAtMs/.test(body)||!/eventAtMs\s*>=\s*window\.deadlineAtMs/.test(body))refuse('ORIGINAL_CLOCK_GUARD_HOLD');
 let changed=original.slice(0,inner.a)+body+original.slice(inner.b);
 // Bundled wrapper may use an esbuild __name arrow, but must carry the exact four old arguments.
 changed=one(changed,/(\(storage,\s*trackIds,\s*eventAtMs\s*=\s*Date\.now\(\),\s*fallbackMinutes\s*=\s*0)\)(\s*=>\s*atomic416\(storage,\s*\(?(?:tx)\)?\s*=>\s*joinPublicLikeChangedTracks416Inner\(tx,\s*trackIds,\s*eventAtMs,\s*fallbackMinutes)\)/,
 '$1, canonicalIdleCredit448 = false)$2, canonicalIdleCredit448)','WRAPPER_ANCHOR_HOLD');
 changed=one(changed,/(joinPublicLikeChangedTracks416\(\s*this\.ctx\.storage,\s*expectedTrackIds448,\s*now,\s*minutes448)(\s*\))/,
 '$1, true$2','SCHEDULE_ANCHOR_HOLD');
 if(changed===original)refuse('EMPTY_DELTA_HOLD');
 return Buffer.from(changed);
}
