// Candidate integration only. Activation requires exact server contract and independent approval.
// Deliberately hard-disabled; no environment toggle or live endpoint is supplied.
import type { MusicNoteFenceAttempt } from '../lib/musicNoteGuardedDraft';
export const MUSIC_NOTE_FENCE_ENABLED: boolean = false;
type UserToken = { uid: string; getIdToken: () => Promise<string> };
type Transport = (user:UserToken, body:Record<string,unknown>) => Promise<any>;
const unavailable:Transport=async()=>{throw Error('music-note-fence-unavailable');};
const transport:Transport=unavailable;
export async function readPrivateMusicNoteFenceEpoch(user:UserToken,sourceId:string):Promise<number>{
  const a=await transport(user,{action:'eligibility',sourceId});
  if(a?.uid!==user.uid||a.sourceId!==sourceId||!Number.isSafeInteger(a.epoch)||a.epoch<0)throw Error('music-note-fence-invalid-ack');
  return a.epoch;
}
export async function savePrivateMusicNoteFence(user:UserToken,sourceId:string,expectedFingerprint:string,patch:Record<string,any>,attempt:MusicNoteFenceAttempt):Promise<Record<string,any>>{
  const a=await transport(user,{action:'save',sourceId,expectedFingerprint,patch,...attempt});
  if(a?.ok!==true||a.uid!==user.uid||a.sourceId!==sourceId||a.operationId!==attempt.operationId||a.epoch!==attempt.expectedEpoch+1||a.outcome!=='committed'||!a.committedUpdates||!Number.isSafeInteger(a.committedUpdates.updatedAtMs)||a.committedUpdates.updatedAtMs<=0)throw Error('music-note-fence-invalid-ack');
  return a.committedUpdates;
}
