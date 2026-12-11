// Bounded alternative, never deployed. Preserve legacy one-object/minute manifest keys.
import {patchActiveCadence,hash} from './server-active-public-like-cadence-patch.mjs';
const FIRST='c11c59f1520fc22a815d2e191483cfcc45166c25f76979dd295c6bae6c62427b';
export const guardedDeadlineExpression448='(canonicalIdleCredit448 === true && Number(fallbackMinutes) === 1 ? Math.max(eventAtMs + 30000, (Math.floor(eventAtMs / 60000) + 1) * 60000) : eventAtMs + Number(fallbackMinutes) * 60000)';
export function patchGuardedActiveCadence(bytes){
 const first=patchActiveCadence(bytes);
 if(hash(first)!==FIRST)throw Error('FIRST_CANDIDATE_HASH_HOLD');
 const s=first.toString('utf8');
 const re=/deadlineAtMs\s*:\s*eventAtMs\s*\+\s*Number\(fallbackMinutes\)\s*\*\s*(?:60_?000|6e4)\s*-\s*\(canonicalIdleCredit448 === true && Number\(fallbackMinutes\) === 1 \? 30000 : 0\)/g;
 if([...s.matchAll(re)].length!==1)throw Error('GUARD_ANCHOR_HOLD');
 return Buffer.from(s.replace(re,'deadlineAtMs: '+guardedDeadlineExpression448));
}
