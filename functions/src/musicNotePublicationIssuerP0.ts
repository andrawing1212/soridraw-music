// OFF-only server candidate. Existing gate authority must be provisioned separately.
import type { firestore } from 'firebase-admin';
import { createHmac, timingSafeEqual } from 'node:crypto';
type Row = Record<string, any>;
type Options = { db: firestore.Firestore; secret: string; audience: string; enabled: boolean; admission: (uid:string,sourceId:string)=>Promise<boolean>; verifySettlementProof: (ticket:Row,proof:Row)=>Promise<Row>; now?:()=>number };
const fail=(code:string):never=>{throw Error(code)};
const id=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=180&&!v.includes('/')&&v!=='.'&&v!=='..';
const row=(v:unknown):v is Row=>!!v&&typeof v==='object'&&!Array.isArray(v);
const target=(v:unknown)=>v==='private'||v==='public';
const epoch=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const domain='soridraw-note-song-fence-v1';
export function createMusicNotePublicationIssuerP0(o:Options) {
  return async (authorization:string|undefined, raw:string):Promise<Row>=>{
    if(o.enabled!==true) return fail('FENCE_UNAVAILABLE');
    if(typeof o.secret!=='string'||Buffer.byteLength(o.secret)<32||!/^[a-zA-Z0-9._-]{1,100}$/.test(o.audience))return fail('FENCE_UNAVAILABLE');
    if(typeof raw!=='string'||Buffer.byteLength(raw)>256000)return fail('FENCE_BAD_REQUEST');
    const m=/^FenceV1 (\d{13})\.([0-9a-f]{64})$/.exec(authorization||'');
    if(!m||Math.abs((o.now||Date.now)()-Number(m[1]))>30000)return fail('FENCE_WORKER_AUTH_REQUIRED');
    const expected=createHmac('sha256',o.secret).update(JSON.stringify([domain,o.audience,m[1],raw])).digest();
    if(!timingSafeEqual(expected,Buffer.from(m[2],'hex')))return fail('FENCE_WORKER_AUTH_REQUIRED');
    let b:Row;try{b=JSON.parse(raw)}catch{return fail('FENCE_BAD_REQUEST')}
    if(!row(b)||!['epoch','begin','settle'].includes(b.action))return fail('FENCE_BAD_REQUEST');
    const t=b.action==='settle'?b.ticket:b;
    if(!row(t)||!id(t.uid)||!id(t.sourceId))return fail('FENCE_BAD_REQUEST');
    const {uid,sourceId,operationId,expectedEpoch}=t;
    if(b.action!=='epoch'&&(!id(operationId)||!target(t.target)||!epoch(expectedEpoch)||expectedEpoch>=Number.MAX_SAFE_INTEGER))return fail('FENCE_BAD_REQUEST');
    const p=b.proof;
    if(b.action==='settle'&&(!row(p)||t.epoch!==expectedEpoch+1||p.uid!==uid||p.sourceId!==sourceId||p.operationId!==operationId||p.epoch!==t.epoch||p.target!==t.target||!['committed','definitively-unsent'].includes(p.outcome)))return fail('FENCE_ACK_UNKNOWN');
    if(!await o.admission(uid,sourceId))return fail('FENCE_UNAVAILABLE');
    // The signed Worker request is not itself a durable D1/R2 completion proof.
    // A separate trusted server-side verifier must certify exact primary+projection state.
    // Never accept client/Worker supplied JSON as its own evidence.
    if(b.action==='settle'){
      if(typeof o.verifySettlementProof!=='function')return fail('FENCE_UNAVAILABLE');
      try {
        const verified=await o.verifySettlementProof(t,p);
        if(!row(verified)||verified.uid!==uid||verified.sourceId!==sourceId||
           verified.operationId!==operationId||verified.epoch!==t.epoch||
           verified.target!==t.target||verified.outcome!==p.outcome||
           (p.outcome==='definitively-unsent'&&verified.authoritativeNonMutation!==true))
          return fail('FENCE_ACK_UNKNOWN');
      } catch (verificationError) {
        // A committed ACK may outlive its 103 DO recovery journal. If only the
        // HTTP settle reply was lost, replay the exact durable Firestore ACK.
        // This read-only fallback occurs ONLY when proof verification fails;
        // the normal new-settle path retains a single Firestore transaction.
        const receipt=await o.db.runTransaction(async tx=>{
          const g=(await tx.get(o.db.collection('_musicNoteSongFences').doc(sourceId))).data();
          if(!g||g.uid!==uid||g.sourceId!==sourceId||g.allWritersVerified!==true||
             !epoch(g.epoch)||!target(g.visibility))return null;
          const last=g.lastPublication,ack=last?.ack;
          if(last?.operationId===operationId&&last.target===t.target&&
             last.expectedEpoch===expectedEpoch&&row(ack)&&
             ack.uid===uid&&ack.sourceId===sourceId&&ack.operationId===operationId&&
             ack.epoch===t.epoch&&ack.outcome===p.outcome&&
             ['committed','definitively-unsent'].includes(ack.outcome))
            return ack;
          return null;
        });
        if(receipt)return receipt;
        throw verificationError;
      }
    }
    const ref=o.db.collection('_musicNoteSongFences').doc(sourceId);
    return o.db.runTransaction(async tx=>{
      const g=(await tx.get(ref)).data();
      if(!g||g.uid!==uid||g.sourceId!==sourceId||g.allWritersVerified!==true||!epoch(g.epoch)||!target(g.visibility))return fail('FENCE_UNAVAILABLE');
      if(b.action==='epoch'){if(g.pending)return fail('FENCE_PUBLICATION_PENDING');return {uid,sourceId,epoch:g.epoch};}
      const last=g.lastPublication;
      const exactLast=last?.operationId===operationId&&last.target===t.target&&last.expectedEpoch===expectedEpoch&&last.ack?.uid===uid&&last.ack.sourceId===sourceId&&last.ack.operationId===operationId&&last.ack.epoch===expectedEpoch+1&&['committed','definitively-unsent'].includes(last.ack.outcome);
      if(b.action==='begin'){
        if(g.pending){
          // A committed reservation may lose its HTTP response. Replay only the
          // identical durable ticket without changing its epoch or writing again.
          const pending=g.pending;
          if(pending.operationId===operationId&&pending.target===t.target&&
             pending.expectedEpoch===expectedEpoch&&
             pending.epoch===expectedEpoch+1&&g.epoch===pending.epoch)
            return {uid,sourceId,operationId,target:t.target,epoch:pending.epoch,expectedEpoch};
          return fail('FENCE_PUBLICATION_PENDING');
        }
        if(last?.operationId===operationId){if(!exactLast)return fail('FENCE_REPLAY_MISMATCH');return {replayed:true,ack:last.ack};}
        if(g.epoch!==expectedEpoch)return fail('FENCE_PUBLICATION_STALE');
        const next=expectedEpoch+1;
        tx.set(ref,{...g,epoch:next,pending:{operationId,target:t.target,epoch:next,expectedEpoch}});
        return {uid,sourceId,operationId,target:t.target,epoch:next,expectedEpoch};
      }
      if(exactLast&&last.ack.outcome===p.outcome)return last.ack;
      if(!g.pending||g.epoch!==t.epoch||g.pending.epoch!==t.epoch||g.pending.operationId!==operationId||g.pending.target!==t.target||g.pending.expectedEpoch!==expectedEpoch)return fail('FENCE_STALE_TICKET');
      const ack={uid,sourceId,operationId,epoch:t.epoch,outcome:p.outcome};
      tx.set(ref,{...g,pending:null,visibility:p.outcome==='committed'?t.target:g.visibility,lastPublication:{operationId,target:t.target,expectedEpoch,ack}});
      return ack;
    });
  };
}
