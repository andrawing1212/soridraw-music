// Reuse the exact previously verified Worker plan; bind the newer receiver.
// Preparation only. No provider calls, approval, or activation.
import {createHash} from 'node:crypto';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const APP511_RELEASE_PIN=Object.freeze({
 schema:511,
 workerSource:'0c65c73665c516c7ab548b1634ae10430be2598a',
 workerPlanSha256:'fdf44a672449aa48584e2fb7c95421fc9e8fbf27cd0b914686834afe758a7962',
 releaseSource:'971b666f078a310b79971da518b18a4fde4d26af',
 receiverSourceBlob:'d2db99b58b10cbf6ae30a4ea57a224961286b1fe'
});
export const APP511_RELEASE_PIN_SHA256=hash(APP511_RELEASE_PIN);
const need=(ok,why)=>{if(!ok)throw Error('APP511_PINNED_PLAN_'+why);};
export function rebasePinnedPlan511(previous){
 need(previous?.sourceSha===APP511_RELEASE_PIN.workerSource&&hash(previous)===APP511_RELEASE_PIN.workerPlanSha256,'PREVIOUS');
 const plan={...structuredClone(previous),sourceSha:APP511_RELEASE_PIN.releaseSource,receiverSourceBlob:APP511_RELEASE_PIN.receiverSourceBlob};
 return {plan,digest:hash(plan)};
}
// Exact independently reviewed 431 preparation plan; old pin remains unchanged.
export const APP511_431_PLAN_DIGEST='f2b70d82cf9a5ea3de80fc07219a03079e5c9199b2821945d5b8f8a644a115c3';
export function assertPinnedPlan511(plan,digest){
 need(plan?.sourceSha===APP511_RELEASE_PIN.releaseSource&&plan.receiverSourceBlob===APP511_RELEASE_PIN.receiverSourceBlob&&hash(plan)===digest,'RELEASE');
 if(digest===APP511_431_PLAN_DIGEST)return true;
 const {receiverSourceBlob,...previous}=plan;
 previous.sourceSha=APP511_RELEASE_PIN.workerSource;
 const expected=rebasePinnedPlan511(previous);
 need(expected.digest===digest,'REBASE');
 return true;
}
