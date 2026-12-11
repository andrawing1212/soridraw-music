// Source-only continuation of exact 448 checkpoint identity fence.
// Within one DO instance, join an in-flight release rather than execute
// a second plan/projection/callback. No durable lock or new alarm.
import {createHash} from 'node:crypto';
import {patchRetryFence448} from './server-448-callback-identity-composition.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
export function patchSerializedRetry448(bytes){
 const previous=patchRetryFence448(bytes);
 if(previous.hash!=='fe41794ca4ea2ae3cdb078a8219a110bd841f47aeaccea86c75e47d043dfd122')
   throw Error('448_SERIAL_PRIOR_HOLD');
 const src=previous.bytes.toString('utf8'), original=bytes.toString('utf8');
 const callsites=[...original.matchAll(/\breleaseDueCommonPublicLikeWindow448\s*\(/g)].length-1;
 if(callsites!==1||!/await releaseDueCommonPublicLikeWindow448\(\{\s*db:\s*this\.env\.DB,/.test(original))
   throw Error('448_SERIAL_CALLSITE_HOLD');
 const apply=/const applied\s*=\s*await applyPublicLikeCountPlan448\(db,planRows,nowMs\);/g;
 if([...previous.fn.matchAll(apply)].length!==1)
   throw Error('448_SERIAL_APPLY_HOLD');
 // Identity is reserved only AFTER canonical apply and projection succeeded.
 // A retry with that durable identity must not overwrite a later count with
 // the historical plan. Still reproject current public rows, verify identity,
 // prepare the exact manifest and await normal PUBLISHED/DUPLICATE.
 const inner=previous.fn.replace(apply,
   "const applied=checkpoint.callbackIdentity448===undefined?await applyPublicLikeCountPlan448(db,planRows,nowMs):{d1Writes:0};"
 ).replace('async function releaseDueCommonPublicLikeWindow448(','async function releaseDueCommonPublicLikeWindowInner448(');
 if(inner===previous.fn||src.includes('releaseDueCommonPublicLikeWindowInner448')||src.includes('inflightPublicRelease448'))
   throw Error('448_SERIAL_NAME_HOLD');
 const wrapper=`const inflightPublicRelease448=new WeakMap();
function releaseDueCommonPublicLikeWindow448(options={}){
 const storage=options.storage;
 if(!storage||typeof storage!=='object')return Promise.reject(Error('448_PUBLIC_RELEASE_INPUT_INVALID'));
 const existing=inflightPublicRelease448.get(storage);
 if(existing)return existing;
 const attempt=Promise.resolve().then(()=>releaseDueCommonPublicLikeWindowInner448(options));
 let shared;
 shared=attempt.finally(()=>{if(inflightPublicRelease448.get(storage)===shared)inflightPublicRelease448.delete(storage)});
 inflightPublicRelease448.set(storage,shared);
 return shared;
}`;
 if(src.split(previous.fn).length!==2)throw Error('448_SERIAL_REPLACE_HOLD');
 const output=src.replace(previous.fn,inner+'\n'+wrapper);
 return {bytes:Buffer.from(output),inner,wrapper,hash:sha(output),callsites};
}
