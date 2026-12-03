// Injected into the pinned legacy scheduler. The authority is a private service
// binding. Its grant must be non-expiring until the controller consumes proof.
export async function runOwnedCurated511(object,invoke) {
 const storage=object.ctx.storage,owner=object.ctx.id.toString();
 const key='app511-owned-curated-handoff',tickets='curated-projection-repair-468';
 const target='internal/explore/shared-curated-v466/soridraw-40.json';
 const likeMarker='active-scheduled-at-194';
 const authority=object.env.APP511_LEGACY_DRAIN_AUTHORITY;
 const hold=reason=>{throw Error('HOLD_511_'+reason);};
 const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
 const park=async()=>{const alarm=await storage.getAlarm();if(alarm==null||alarm<=Date.now())await storage.setAlarm(Date.now()+900000);};
 try {
  const grant=await authority?.acquire(owner);
  if(!grant){await park();return;}
  const mixed=grant.kind==='curated468-mixed194';
  const marker=mixed?grant.parkedLikeMarker:null;
  if(grant.owner!==owner||(!mixed&&grant.kind!=='curated468')||
     (mixed&&(!Number.isSafeInteger(marker)||marker<=0))||
     !Number.isSafeInteger(grant.generation)||grant.generation<1||
     !/^[a-f0-9]{64}$/.test(grant.fenceId)||!/^[a-f0-9]{64}$/.test(grant.planDigest)||
     !/^[a-f0-9-]{36}$/.test(grant.attempt))hold('GRANT');
  const identity=JSON.stringify([grant.attempt,grant.planDigest,grant.fenceId,owner,grant.generation]);
  const assertOwner=async()=>{if(await authority.assertHeld(grant)!==true)hold('OWNERSHIP');};
  await assertOwner();
  let journal=await storage.get(key);
  if(journal && journal.identity!==identity){
   // A new grant alone does not prove delivery of the previous receipt.
   if(!journal.done||grant.generation<=journal.generation||
      (!journal.released&&await authority.hasReceipt(journal.identity,journal.effect?.digest??null)!==true))hold('PRIOR_OWNER');
   journal=null;
  }
  // A separately scoped grant may make curated progress on a mixed owner.
  // It is NOT a grant to drain likes, clear the marker or issue a completion
  // receipt. Pin its exact marker so a later ordinary grant cannot downgrade
  // an incomplete mixed handoff. Reject every unknown storage key.
  if(journal&&(journal.mixedMarker??null)!==marker)hold('GRANT_SCOPE_DRIFT');
  const local=await storage.list({limit:mixed?5:4});
  if([...local.keys()].some(k=>k!==key&&k!==tickets&&k!=='curated-repair-sequence-468'&&!(mixed&&k===likeMarker))){
   await park();return;
  }
  if(mixed&&local.get(likeMarker)!==marker)hold('LIKE_MARKER_DRIFT');
  const pending=local.get(tickets);
  if(mixed&&journal?.curatedDone===true){
   if(pending)hold('REOPENED');
   await park();return;
  }
  if(pending){
   const list=pending.tickets;
   if(!Array.isArray(list)||list.length!==1||list[0].generation!==grant.generation||!(list[0].confirmedAt>0))hold('TICKETS');
   if(journal?.done||journal?.curatedDone)hold('REOPENED');
   if(!journal){journal={identity,generation:grant.generation,done:false,...(mixed?{mixedMarker:marker}: {})};await storage.put(key,journal);}
   // Invoke only this ticket processor. The old general alarm may also
   // dequeue unrelated global likes. No other binding is forwarded.
   const bucket=object.env.PROFILE_MEDIA,db=object.env.DB;
   const safeBucket={
    get:k=>bucket.get(k),
    async put(k,raw,options){
     if(k!==target||typeof raw!=='string'||!options?.onlyIf)hold('R2_SCOPE');
     await assertOwner();
     const next=JSON.parse(raw);delete next.updatedAt;
     const semantic=await hash(JSON.stringify(next));
     const digest=await hash(raw);
     const before=await bucket.get(k);
     if(journal.effect){
      if(journal.effect.semantic!==semantic)hold('EFFECT_DRIFT');
      if(before && await hash(await before.text())===journal.effect.digest)return before;
      if((before?.etag??null)!==journal.effect.before)hold('UNKNOWN_EFFECT');
      // Reuse the original body (including its timestamp) so a delayed
      // conditional PUT and its retry represent exactly the same effect.
      const retry={...JSON.parse(raw),updatedAt:journal.effect.updatedAt};
      raw=JSON.stringify(retry);
      if(await hash(raw)!==journal.effect.digest)hold('PAYLOAD_DRIFT');
     }else{
      const matches=options.onlyIf.etagMatches??options.onlyIf.get?.('If-Match');
      const absent=options.onlyIf.etagDoesNotMatch??options.onlyIf.get?.('If-None-Match');
      if(before ? matches!==before.etag : absent!=='*')return null;
      journal.effect={before:before?.etag??null,digest,semantic,updatedAt:JSON.parse(raw).updatedAt};
      await storage.put(key,journal);
     }
     const expected=journal.effect.before;
     return bucket.put(k,raw,{...options,customMetadata:{...options.customMetadata,updatedAt:String(journal.effect.updatedAt)},onlyIf:expected?{etagMatches:expected}:new Headers({'If-None-Match':'*'})});
    }
   };
   const reader=s=>({bind:(...args)=>reader(s.bind(...args)),first:(...args)=>s.first(...args),all:()=>s.all()});
   const readDB={prepare(sql){if(!/^\s*SELECT\s/i.test(sql)||sql.includes(';'))hold('D1_SCOPE');return reader(db.prepare(sql));}};
   if(object.env.SORIDRAW_CURATED_SHARED_V466!=='1'||object.env.SORIDRAW_CURATED_ALL_WRITERS_READY466!=='1'||
      object.env.SORIDRAW_CURATED_WRITER_SHADOW471==='1'||object.env.SORIDRAW_CURATED_SIGNAL_1526==='1')hold('INCOMPATIBLE_MODE');
   await invoke({DB:readDB,PROFILE_MEDIA:safeBucket,SORIDRAW_CURATED_SHARED_V466:'1',SORIDRAW_CURATED_ALL_WRITERS_READY466:'1'});
   if(await storage.get(tickets)){await park();return;}
  }else if(!journal)hold('NO_ACCEPTED_TICKET');
  await assertOwner();
  if(journal.released)return;
  if(journal.effect){
   const saved=await object.env.PROFILE_MEDIA.get(target);
   if(!saved||await hash(await saved.text())!==journal.effect.digest)hold('R2_READBACK');
  }
  if(mixed){
   // The original curated method is allowed to settle only its own ticket.
   // The global queue and marker must be handed off separately under the
   // continuous global fence. Never tell release() this owner is complete.
   if(await storage.get(likeMarker)!==marker)hold('LIKE_MARKER_DRIFT');
   journal.curatedDone=true;await storage.put(key,journal);
   await park();return;
  }
  if(!journal.done){journal.done=true;await storage.put(key,journal);}
  // A lost ACK resends the same receipt; never invokes the removed ticket.
  if(await authority.release(grant,{identity,effect:journal.effect?.digest??null,done:true})!==true)hold('ACK');
  journal.released=true;await storage.put(key,journal);
 }catch(error){await park();throw error;}
}
