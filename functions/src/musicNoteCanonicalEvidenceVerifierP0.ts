// OFF-only canonical D1/R2 settlement evidence verifier for the existing 103
// publication fence. The readers MUST be private, authenticated server-side
// capabilities; never supply HTTP/Worker request JSON as canonical evidence.
// No production transport, credentials, index export or live activation here.
type Row = Record<string, any>;
type Ticket = {uid:string;sourceId:string;operationId:string;target:'public'|'private';epoch:number;expectedEpoch:number};
type Claim = {attemptId:string;ownerUid:string;sourceId:string;trackId:string;version:number;deadline:number;noteFenceTicketP0:Row};
type Readers = {
  readJournal:(ticket:Ticket)=>Promise<unknown>; // authoritative shared DO journal
  observePrimary:(claim:Claim)=>Promise<unknown>; // indexed canonical D1 read
  readOwner:(uid:string)=>Promise<unknown>; // existing R2 owner object + etag
  readProfile:(uid:string)=>Promise<unknown>; // existing R2 profile object + etag
};
type Options = {enabled:boolean;readers?:Partial<Readers>};
const fail=(code:'FENCE_UNAVAILABLE'|'FENCE_ACK_UNKNOWN'):never=>{throw Error(code)};
const row=(v:unknown):v is Row=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=180&&!v.includes('/')&&v!=='.'&&v!=='..';
const epoch=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const version=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
const sameTicket=(a:Row,b:Ticket)=>a.uid===b.uid&&a.sourceId===b.sourceId&&a.operationId===b.operationId&&
  a.target===b.target&&a.epoch===b.epoch&&a.expectedEpoch===b.expectedEpoch;
const r2=(v:unknown):Row=>{
  if(!row(v)||typeof v.etag!=='string'||!v.etag||!row(v.value))return fail('FENCE_ACK_UNKNOWN');
  return v.value;
};

export function createMusicNoteCanonicalEvidenceVerifierP0(options:Options) {
  // Callable while OFF so that accidental injection fails closed at invocation.
  return async (ticket:Row,proof:Row):Promise<Row>=>{
    const readers=options.readers;
    if(options.enabled!==true||!readers||
       typeof readers.readJournal!=='function'||typeof readers.observePrimary!=='function'||
       typeof readers.readOwner!=='function'||typeof readers.readProfile!=='function')
      return fail('FENCE_UNAVAILABLE');
    if(!row(ticket)||!row(proof)||!id(ticket.uid)||!id(ticket.sourceId)||
       !id(ticket.operationId)||!['public','private'].includes(ticket.target)||
       !epoch(ticket.epoch)||ticket.epoch<1||!epoch(ticket.expectedEpoch)||
       ticket.epoch!==ticket.expectedEpoch+1||
       proof.uid!==ticket.uid||proof.sourceId!==ticket.sourceId||
       proof.operationId!==ticket.operationId||proof.epoch!==ticket.epoch||
       proof.target!==ticket.target||proof.outcome!=='committed')
      return fail('FENCE_ACK_UNKNOWN');
    // No authoritative proof of non-mutation is available in this source.
    // A definitively-unsent result MUST remain blocked, not guessed from D1.
    const t=ticket as Ticket;
    let journal:unknown,observed:unknown,owner:Row,profile:Row;
    try {
      journal=await readers.readJournal(t);
      if(!row(journal)||!row(journal.claim))return fail('FENCE_ACK_UNKNOWN');
      const c=journal.claim;
      if(journal.scope!=='shared'||journal.complete!==true||journal.localAcknowledged!==true||
         !row(c.noteFenceTicketP0)||!sameTicket(c.noteFenceTicketP0,t)||
         c.attemptId!==t.operationId||c.ownerUid!==t.uid||c.sourceId!==t.sourceId||
         !id(c.trackId)||!version(c.version)||!version(c.deadline)||
         journal.projectedVersion!==c.version)return fail('FENCE_ACK_UNKNOWN');
      const claim:Claim={attemptId:c.attemptId,ownerUid:c.ownerUid,sourceId:c.sourceId,
        trackId:c.trackId,version:c.version,deadline:c.deadline,noteFenceTicketP0:c.noteFenceTicketP0};
      observed=await readers.observePrimary(claim);
      // Existing primary observation is an indexed D1 read, not a client assertion.
      if(!row(observed)||observed.status!=='committed'||!row(observed.row))return fail('FENCE_ACK_UNKNOWN');
      const d=observed.row;
      if(d.id!==claim.trackId||d.owner_uid!==t.uid||d.source_id!==t.sourceId||
         d.source_type!=='music_note'||Number(d.updated_at)!==claim.version||
         (t.target==='public'?(Number(d.is_public)!==1||d.status!=='published'):
           Number(d.is_public)!==0))return fail('FENCE_ACK_UNKNOWN');
      const [ownerRaw,profileRaw]=await Promise.all([readers.readOwner(t.uid),readers.readProfile(t.uid)]);
      owner=r2(ownerRaw);profile=r2(profileRaw);
      const state=row(owner.states)?owner.states[t.sourceId]:null;
      const ownerProjection=owner.publicationProjection103,profileProjection=profile.publicationProjection103;
      if(!row(state)||state.trackId!==claim.trackId||state.status!==t.target||
         state.publicationVersion103!==claim.version||!row(ownerProjection)||
         !row(profileProjection)||!id(ownerProjection.generation)||
         profileProjection.generation!==ownerProjection.generation||
         !version(ownerProjection.revision)||!version(profileProjection.revision)||
         profileProjection.revision<ownerProjection.revision)return fail('FENCE_ACK_UNKNOWN');
      return {uid:t.uid,sourceId:t.sourceId,operationId:t.operationId,epoch:t.epoch,
        target:t.target,outcome:'committed'};
    } catch {return fail('FENCE_ACK_UNKNOWN');}
  };
}
