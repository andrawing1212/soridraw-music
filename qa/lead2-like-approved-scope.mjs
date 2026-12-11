// Bounded repair identity gate. Fixed digest from prior matching R2 revision
// #48721407087. Does not authorize execution, access cloud, or serialize D1/R2.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {planExactThreeProfileRepair} from './lead2-like-exact-three-repair.mjs';
const APPROVED_PIN='d803ec8749e5d1a4dd764d4831c79ff9b9c860f4b75f4ff8680e99c13e9a9f1d';
const norm=x=>String(x??'').normalize('NFC').replace(/\s+/g,'').trim();
const TITLES=['지금 너로, 충분해','저 하늘 닿을때까지','창문을 조금 열고(테스트)'].map(norm);
function digest(ownerUid,targets){
 if(typeof ownerUid!=='string'||!ownerUid||!Array.isArray(targets)||targets.length!==3)throw Error('APPROVED_SCOPE_HOLD');
 const selected=TITLES.map(t=>targets.filter(x=>norm(x?.title)===t));
 if(selected.some(x=>x.length!==1))throw Error('APPROVED_SCOPE_HOLD');
 const ids=selected.map(x=>x[0].trackId);
 if(ids.some(x=>typeof x!=='string'||!x||x.length>512||x!==x.trim())||new Set(ids).size!==3)throw Error('APPROVED_SCOPE_HOLD');
 return createHash('sha256').update(JSON.stringify([ownerUid,...ids])).digest('hex');
}
function verifyScope(ownerUid,targets,pin){
 if(digest(ownerUid,targets)!==pin)throw Error('APPROVED_SCOPE_HOLD');
}
export function planApprovedExactThreeRepair(input){
 verifyScope(input?.ownerUid,input?.targets,APPROVED_PIN);
 return planExactThreeProfileRepair(input);
}
export function verifyScopeTests(){
 const owner='synthetic-owner',targets=TITLES.map((title,i)=>({title,trackId:'id-'+i}));
 const pin=digest(owner,targets);
 verifyScope(owner,targets,pin);
 verifyScope(owner,[targets[2],targets[0],targets[1]],pin);
 console.log('FIXED_IDENTITY_ORDER_INDEPENDENT_INPUT=PASS');
 assert.throws(()=>verifyScope('other-owner',targets,pin),/APPROVED_SCOPE_HOLD/);
 assert.throws(()=>verifyScope(owner,[{...targets[0],trackId:'other'},...targets.slice(1)],pin),/APPROVED_SCOPE_HOLD/);
 console.log('SAME_TITLE_WRONG_ID_OR_OWNER=PASS');
 assert.throws(()=>verifyScope(owner,[targets[0],targets[0],targets[2]],pin),/APPROVED_SCOPE_HOLD/);
 assert.throws(()=>verifyScope(owner,[...targets,{title:'other',trackId:'other'}],pin),/APPROVED_SCOPE_HOLD/);
 console.log('DUPLICATE_OR_EXTRA_TARGET=PASS');
 assert.throws(()=>planApprovedExactThreeRepair({ownerUid:owner,targets}),/APPROVED_SCOPE_HOLD/);
 console.log('PRODUCTION_PIN_NOT_CALLER_SUPPLIED=PASS');
 console.log('SCOPE_DELTA_TESTS=4/4; no operational adapter, cloud reads or writes');
}
