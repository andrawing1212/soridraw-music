// Read-only controller port. No provider credentials or live transport.
// A trusted implementation must authenticate both the sealed inventory and
// the owner-journal reads, and continuously exclude all other writers.
// An absent port, incomplete scope or unimplemented settlement is HOLD.
import {createHash} from 'node:crypto';
import {verifyLegacyHandoff511,globalHandoffEvidence511} from './app511-worker-release-controller.mjs';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const hold=(ok,why)=>{if(!ok)throw Error('APP511_EVIDENCE_HOLD_'+why);};
const kinds=['aggregate035-066-069','user075','public-window416-448','track-catalog103','publication103','other-inflight'];
import {projectionScope511,validateAggregateProjection511} from './app511-owned-075-projection.mjs';
import {existingWorkIdentity511,verifyExistingSettlement511} from './app511-existing-settlement-receipt.mjs';
export function createLegacyHandoffReader511({readSealedInventory,assertInventoryHeld,readOwnerJournal,readSettlementReceipt}={}){
 hold([readSealedInventory,assertInventoryHeld,readOwnerJournal].every(f=>typeof f==='function'),'TRUSTED_PORTS_MISSING');
 return async function readLegacyHandoff(context){
  const {attempt,planDigest,fenceId,lease}=context;
  hold(uuid(attempt)&&hex(planDigest)&&hex(fenceId)&&lease,'CONTEXT');
  const inventory=structuredClone(await readSealedInventory(context));
  hold(inventory?.attempt===attempt&&inventory.planDigest===planDigest&&inventory.fenceId===fenceId&&
    inventory.inventoryClosed===true&&inventory.externalWritersFenced===true&&
    Array.isArray(inventory.scopes)&&inventory.scopes.length===kinds.length&&
    Array.isArray(inventory.curatedTickets)&&Array.isArray(inventory.curatedReceipts),'INVENTORY');
  // Authority must verify this exact immutable snapshot, not just the lease.
  const seal=hash(inventory);
  const check=async()=>hold(await assertInventoryHeld({...context,seal})===true,'INVENTORY_OR_FENCE_UNVERIFIED');
  await check();
  const seen=new Set(),scopes=[],receipts=[];
  for(const s of inventory.scopes){
   hold(kinds.includes(s?.kind)&&!seen.has(s.kind)&&hex(s.inventoryDigest)&&Array.isArray(s.work)&&s.work.length<=10000,'SCOPE');
   seen.add(s.kind);
   // Never synthesize a completion for unfinished aggregate/publication/
   // inflight work. Even empty scopes rely on the authenticated sealed list.
   hold(s.kind!=='other-inflight'||s.work.length===0,'UNIMPLEMENTED_'+s.kind);
   const work=[];
   for(const w of s.work){
    const g=w?.grant;
    if(['public-window416-448','track-catalog103','publication103'].includes(s.kind)){
     hold(typeof readSettlementReceipt==='function'&&g?.kind===s.kind&&g.attempt===attempt&&g.planDigest===planDigest&&g.fenceId===fenceId,'SETTLEMENT_PORT');
     const {identity,obligationDigest}=existingWorkIdentity511(g);
     hold(w.identity===identity&&w.obligationDigest===obligationDigest,'EXISTING_IDENTITY');
     await check();
     const snap=await readSettlementReceipt({...context,seal,owner:g.owner,identity});
     hold(snap?.seal===seal&&snap.owner===g.owner&&snap.identity===identity&&verifyExistingSettlement511(g,snap.receipt),'EXISTING_RECEIPT');
     work.push({identity,obligationDigest});receipts.push({identity,obligationDigest,kind:s.kind,phase:'SETTLED_VERIFIED',done:true,effect:snap.receipt.effect});
     continue;
    }
    const aggregate=s.kind==='aggregate035-066-069';
    hold(g?.kind===(aggregate?'global-like-wave-035-066-069':'global-like-user-wave075')&&g.attempt===attempt&&g.planDigest===planDigest&&g.fenceId===fenceId&&hex(g.owner)&&
      Number.isSafeInteger(g.cutoff)&&g.cutoff>0&&(aggregate||Array.isArray(g.from)&&Array.isArray(g.rows)&&g.rows.length>0&&g.rows.length<=32)&&uuid(g.signalWindowId)&&Number.isSafeInteger(g.signalDeadline)&&g.signalDeadline>0,'075_GRANT');
    const scope=await projectionScope511(g,g.owner),identity=scope.identity;
    const keys=[scope.sourceKey,scope.projectionKey,scope.signalKey];
    hold(w.identity===identity&&hex(w.obligationDigest),'075_INVENTORY_IDENTITY');
    await check();
    // One read-only snapshot per owner/wave. The port is required to
    // authenticate provenance and bind the response to this exact seal.
    const snapshot=await readOwnerJournal({...context,seal,owner:g.owner,identity,keys:[...keys]});
    hold(snapshot?.seal===seal&&snapshot.owner===g.owner&&snapshot.identity===identity,'JOURNAL_PROVENANCE');
    const [d1,r2,signal]=keys.map(k=>snapshot.journals?.[k]);
    const projected=aggregate?r2?.projection:d1?.projection;
    hold(d1?.identity===identity&&d1.phase==='D1_SETTLED_PROJECTION_PENDING'&&hex(d1.rowsDigest)&&Array.isArray(projected)&&projected.length<=32&&
      (aggregate? r2?.sourceRowsDigest===d1.rowsDigest&&validateAggregateProjection511(d1,projected):hash(d1.from)===hash(g.from)&&hash(d1.to)===hash(g.rows.at(-1))),'075_D1');
    hold(w.obligationDigest===hash([identity,d1.rowsDigest]),'075_OBLIGATION');
    hold(r2?.identity===identity&&r2.phase==='R2_VERIFIED_SIGNAL_PENDING'&&r2.projectionDigest===hash(projected)&&Array.isArray(r2.effects)&&r2.effects.length<=68&&
      new Set(r2.effects.map(e=>JSON.stringify([e.bucket,e.key]))).size===r2.effects.length&&
      r2.effects.every(e=>['cache','shared'].includes(e.bucket)&&typeof e.key==='string'&&hex(e.digest)),'075_R2');
    hold(projected.every(x=>typeof x.trackId==='string'&&x.trackId&&typeof x.ownerUid==='string'&&x.ownerUid&&Number.isSafeInteger(x.likeCount)&&x.likeCount>=0)&&
      new Set(projected.map(x=>x.trackId)).size===projected.length,'075_ROWS');
    const rows=projected.map(({trackId,ownerUid})=>({trackId,ownerUid})).sort((a,b)=>a.trackId.localeCompare(b.trackId));
    const claim={windowId:g.signalWindowId,releaseToken:'stage416-public-'+g.signalWindowId,deadlineAtMs:g.signalDeadline,rows};
    const claimDigest=hash({...claim,manifest416:null});
    const projectionProof=hash(r2.effects.map(e=>[e.bucket,e.key,e.digest]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
    const effect=hash([identity,projectionProof,claimDigest]);
    hold(signal?.identity===identity&&signal.phase==='SIGNAL_VERIFIED'&&signal.claimDigest===claimDigest&&
      hash(signal.claim)===hash(claim)&&signal.projectionProof===projectionProof&&signal.effect===effect&&
      (rows.length?['PUBLISHED','DUPLICATE'].includes(signal.receiptStatus):signal.receiptStatus==='NO_CHANGE'),'075_SIGNAL');
    work.push({identity,obligationDigest:w.obligationDigest});
    receipts.push({identity,obligationDigest:w.obligationDigest,kind:s.kind,phase:aggregate?'SETTLED_VERIFIED':'SIGNAL_VERIFIED',done:true,effect});
   }
   scopes.push({kind:s.kind,inventoryDigest:s.inventoryDigest,work});
  }
  const proof={attempt,planDigest,fenceId,inventoryClosed:true,externalWritersFenced:true,otherWorkSettled:true,
    curatedTickets:inventory.curatedTickets,receipts:inventory.curatedReceipts,globalWork:{attempt,planDigest,fenceId,scopes,receipts}};
  hold(verifyLegacyHandoff511(proof,attempt,planDigest,fenceId)&&globalHandoffEvidence511(proof,attempt,planDigest,fenceId),'CONTROLLER_PROOF');
  await check();
  return proof;
 };
}
