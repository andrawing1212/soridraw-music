// Reuse the exact previously verified Worker plan; bind the newer receiver.
// Preparation only. No provider calls, approval, or activation.
import {createHash} from 'node:crypto';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const APP511_RELEASE_PIN=Object.freeze({
 schema:511,
 workerSource:'0c65c73665c516c7ab548b1634ae10430be2598a',
 workerPlanSha256:'f88fa1d63b4840f0c34b6f64f1c00c3d6f7c673943fd1a5dff29befeaac83d4f',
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
export function assertPinnedPlan511(plan,digest){
 need(plan?.sourceSha===APP511_RELEASE_PIN.releaseSource&&plan.receiverSourceBlob===APP511_RELEASE_PIN.receiverSourceBlob&&hash(plan)===digest,'RELEASE');
 const {receiverSourceBlob,...previous}=plan;
 previous.sourceSha=APP511_RELEASE_PIN.workerSource;
 const expected=rebasePinnedPlan511(previous);
 need(expected.digest===digest,'REBASE');
 return true;
}
