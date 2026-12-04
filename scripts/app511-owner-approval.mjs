// Connect the existing APP511 execution runner to an exact, unedited
// repository-owner approval. This port authenticates approval only, never
// writer closure, settlement, independent review, or release readiness.
import {createHash} from 'node:crypto';
import {createApp511Execution} from './app511-release-execution-ports.mjs';
const repo='andrawing1212/soridraw-music',owner=268937716,pr=1538;
const root='https://api.github.com/repos/'+repo;
const SHA=/^[a-f0-9]{40}$/,HEX=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const phases=new Set(['COMPATIBLE_OFF','ADMISSION_ON','RECOVER']);
const hash=value=>createHash('sha256').update(value).digest('hex');
const need=(ok,reason)=>{if(!ok)throw Error('APP511_OWNER_APPROVAL_HOLD_'+reason);};
export function makeOwnerApprovalPort511({sourceSha,planDigest,attempt,approvals,token,request=fetch}={}){
 need(SHA.test(sourceSha||'')&&HEX.test(planDigest||'')&&UUID.test(attempt||''),'PINS');
 need(typeof token==='string'&&token.length>20&&!/\s/.test(token)&&typeof request==='function','READ_AUTH');
 need(Array.isArray(approvals)&&approvals.length>0&&approvals.length<=3,'APPROVAL_SET');
 const pins=new Map(),ids=new Set();
 for(const a of approvals){
  need(phases.has(a?.phase)&&!pins.has(a.phase)&&Number.isSafeInteger(a.commentId)&&a.commentId>0&&!ids.has(a.commentId),'APPROVAL_RECORD');
  need(a.evidenceBytes instanceof Uint8Array&&a.evidenceBytes.byteLength>0&&a.evidenceBytes.byteLength<=1048576,'EVIDENCE_BYTES');
  ids.add(a.commentId);
  const evidenceDigest=hash(a.evidenceBytes);
  pins.set(a.phase,Object.freeze({id:a.commentId,evidenceDigest,
   body:['/app511-worker-transition',a.phase,attempt,sourceSha,planDigest,evidenceDigest].join(' ')}));
 }
 return async function verifyApproval(context){
  if(context?.attempt!==attempt||context.planDigest!==planDigest||context.sourceSha!==sourceSha||!pins.has(context.phase))return null;
  const p=pins.get(context.phase);
  // GET the exact comment on every use; a cached or edited approval is not
  // accepted. Never log the token, raw evidence, or provider response.
  let c;
  try{
   const r=await request(root+'/issues/comments/'+p.id,{method:'GET',redirect:'error',
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
    signal:AbortSignal.timeout(15000)});
   if(!r.ok)return null;
   c=await r.json();
  }catch{return null;}
  if(c?.id!==p.id||c.issue_url!==root+'/issues/'+pr||
   c.user?.id!==owner||c.user?.type!=='User'||c.author_association!=='OWNER'||
   c.performed_via_github_app!==null||typeof c.created_at!=='string'||
   !Number.isFinite(Date.parse(c.created_at))||c.updated_at!==c.created_at||c.body!==p.body)return null;
  return {verified:true,attempt,planDigest,sourceSha,phase:context.phase,evidenceDigest:p.evidenceDigest,
   approvalId:hash(JSON.stringify([owner,pr,p.id,c.created_at,p.body]))};
 };
}
// This is an actual connection to the existing runner, not a new controller.
// The caller must still supply every other trusted live control.
export function createOwnerApprovedApp511Execution({plan,digest,attempt,approvals,githubReadToken,controls,...rest}={}){
 need(controls&&typeof controls==='object'&&controls.verifyApproval===undefined,'NO_APPROVAL_OVERRIDE');
 const verifyApproval=makeOwnerApprovalPort511({sourceSha:plan?.sourceSha,planDigest:digest,attempt,approvals,token:githubReadToken});
 const bound={verifyApproval};
 for(const k of ['verifyPreconditions','readAdmissionFence','acquireAuthority','assertAuthority','releaseAuthority','smoke','proveOperationAck','readLegacyHandoff']){
  need(typeof controls[k]==='function','MISSING_'+k);bound[k]=controls[k].bind(controls);
 }
 return createApp511Execution({...rest,plan,digest,githubReadToken,controls:bound});
}
