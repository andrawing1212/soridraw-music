// Source-only candidate. No Worker route, no new DO namespace, no runtime import.
// Intended for existing owner-scoped SQLite DO, after verified generation +
// all-writer settlement fence. Never switch the D1 trigger from this module.
export const FOLLOW_NOTICE_W2_COMPILED_OPEN = false;
const HOUR=3600000, WINDOW=2*HOUR, RETENTION=30*24*HOUR;
const uid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const epoch=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x)&&x!=='0'.repeat(32);
const op=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{16,128}$/.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const status=(s,extra={})=>({status:s,...extra});
const token=x=>typeof x==='string'&&x.length>0&&x.length<=128;
const schema=[
 'CREATE TABLE IF NOT EXISTS notice_w2_scope (id INTEGER PRIMARY KEY CHECK(id=1), owner TEXT NOT NULL, owner_epoch TEXT NOT NULL, cutover_token TEXT NOT NULL, cutover_at INTEGER NOT NULL)' ,
 'CREATE TABLE IF NOT EXISTS notice_w2_pending (actor TEXT PRIMARY KEY, ticket TEXT NOT NULL) WITHOUT ROWID',
 'CREATE TABLE IF NOT EXISTS notice_w2_inbox (owner_epoch TEXT NOT NULL, bucket INTEGER NOT NULL, actor TEXT NOT NULL, actor_epoch TEXT NOT NULL, created_at INTEGER NOT NULL, actor_name TEXT NOT NULL, PRIMARY KEY(owner_epoch,bucket,actor)) WITHOUT ROWID',
 'CREATE INDEX IF NOT EXISTS notice_w2_expiry ON notice_w2_inbox(created_at)',
 'CREATE INDEX IF NOT EXISTS notice_w2_read_order ON notice_w2_inbox(owner_epoch,bucket DESC,created_at DESC,actor DESC)',
 'CREATE TABLE IF NOT EXISTS notice_w2_last_seal (actor TEXT PRIMARY KEY, ticket TEXT NOT NULL, operation_revision INTEGER NOT NULL, notice TEXT NOT NULL) WITHOUT ROWID'
];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function normalize(t,owner,ownerEpoch){
 if(!t||t.ownerUid!==owner||t.authEpoch!==ownerEpoch||!uid(t.actorUid)||t.actorUid===owner||
    !epoch(t.actorEpoch)||!op(t.operationId)||typeof t.cutoverToken!=='string'||!t.cutoverToken||
    t.cutoverToken.length>128||!integer(t.expectedRevision)||!integer(t.priorR2Revision)||
    typeof t.desired!=='boolean'||typeof t.beforeFollowing!=='boolean'||t.desired===t.beforeFollowing)return null;
 return {ownerUid:owner,authEpoch:ownerEpoch,actorUid:t.actorUid,actorEpoch:t.actorEpoch,
   operationId:t.operationId,cutoverToken:t.cutoverToken,expectedRevision:t.expectedRevision,
   priorR2Revision:t.priorR2Revision,desired:t.desired,beforeFollowing:t.beforeFollowing};
}
// tx must be the existing DO's synchronous storage transaction; no async work
// inside the SQL transaction. Test injection alone is NOT activation authority.
// inspectCommit must be server-owned exact R2 settlement evidence plus commit-
// time public/activation/identity facts. Existing 557 alone does not supply all.
export function createFollowNoticeW2({storage,ownerUid,ownerEpoch,inspectCommit,
 assertOwnerGeneration,assertActorGeneration,enabled=FOLLOW_NOTICE_W2_COMPILED_OPEN,
 now=Date.now,cutoverAt,cutoverToken}={}){
 const active=enabled===true&&uid(ownerUid)&&epoch(ownerEpoch)&&integer(cutoverAt)&&cutoverAt%WINDOW===0&&token(cutoverToken)&&
  !!storage?.sql?.exec&&typeof storage.transactionSync==='function'&&
  typeof inspectCommit==='function'&&typeof assertOwnerGeneration==='function'&&typeof assertActorGeneration==='function';
 const hold=()=>status('HOLD_NOT_ACTIVE');
 const sql=(q,...args)=>Array.from(storage.sql.exec(q,...args));
 const tx=f=>storage.transactionSync(f);
 const pending=a=>sql('SELECT ticket FROM notice_w2_pending WHERE actor=?',a)[0];
 const parse=row=>row?JSON.parse(row.ticket):null;
 // One latest exact receipt per actor; no per-operation history. Do not
 // TTL-delete a receipt that might still gate recovery. Actor cardinality,
 // deletion and upstream acknowledged retirement remain integration gates.
 const lastSeal=a=>sql('SELECT ticket,operation_revision,notice FROM notice_w2_last_seal WHERE actor=?',a)[0];
 const replay=(r,t)=>r&&same(parse(r),t)?status('SEALED_REPLAY',{notice:r.notice,operationRevision:r.operation_revision,additionalD1Writes:0}):null;
 const clock=()=>{const n=now();if(!integer(n)||n<cutoverAt)throw Error('CLOCK_OR_CUTOVER_HOLD');return n};
 const ownerOK=async()=>await assertOwnerGeneration(ownerUid,ownerEpoch)===true;
 const scope=()=>sql('SELECT owner,owner_epoch,cutover_token,cutover_at FROM notice_w2_scope WHERE id=1')[0];
 const scopeOK=()=>{try{const r=scope();return r?.owner===ownerUid&&r.owner_epoch===ownerEpoch&&r.cutover_token===cutoverToken&&r.cutover_at===cutoverAt}catch{return false}};
 // Never adopt a previous incarnation's storage or unscoped data. A verified
 // separate account lifecycle operation is required for erasure/rebinding.
 const scopedTicket=t=>t?.cutoverToken===cutoverToken?normalize(t,ownerUid,ownerEpoch):null;
 // No storage writes from construction; initialize ONLY in approved activation.
 const initialize=async()=>{
  if(!active||!await ownerOK())return hold();
  return tx(()=>{
   schema.forEach(q=>sql(q));
   if(scope())return status(scopeOK()?'READY_LOCAL_SCHEMA':'HOLD_DURABLE_SCOPE');
   // No implicit migration of pre-existing rows without generation evidence.
   for(const table of ['notice_w2_pending','notice_w2_inbox','notice_w2_last_seal'])
    if(sql('SELECT 1 FROM '+table+' LIMIT 1').length)return status('HOLD_UNSCOPED_DATA');
   sql('INSERT INTO notice_w2_scope(id,owner,owner_epoch,cutover_token,cutover_at) VALUES(1,?,?,?,?)',ownerUid,ownerEpoch,cutoverToken,cutoverAt);
   return status('READY_LOCAL_SCHEMA');
  });
 };
 // Call for EVERY canonical changed operation in all writers BEFORE a new
 // pair intent can replace the old one. Do not bypass on old client retries.
 // A missing/ambiguous prior commit holds the successor; no timeout eviction.
 const reserve=async ticket=>{
  if(!active)return hold();
  const t=scopedTicket(ticket);
  if(!t||!await ownerOK()||await assertActorGeneration(t.actorUid,t.actorEpoch)!==true)return status('HOLD_IDENTITY');
  clock();
  return tx(()=>{
   if(!scopeOK())return status('HOLD_DURABLE_SCOPE');
   const r=lastSeal(t.actorUid), done=replay(r,t);
   if(done)return done;
   if(r&&(parse(r).authEpoch!==t.authEpoch||parse(r).actorEpoch!==t.actorEpoch))return status('HOLD_RECEIPT_GENERATION');
   if(r&&(parse(r).operationId===t.operationId||t.expectedRevision<r.operation_revision))return status('HOLD_STALE_TICKET');
   const old=parse(pending(t.actorUid));
   if(old)return same(old,t)?status('RESERVED_RETRY'):status('HOLD_PREDECESSOR');
   sql('INSERT INTO notice_w2_pending(actor,ticket) VALUES(?,?)',t.actorUid,JSON.stringify(t));
   return status('RESERVED');
  });
 };
 // Called before releasing successor fence, also on existing recovery alarm.
 // No new public route, no calls to D1, no change to 542/669 acknowledgement.
 // A missing/stale proof is NOT proof of abort; keep the reservation.
 const seal=async ticket=>{
  if(!active)return hold();
  const t=scopedTicket(ticket);
  if(!t||!await ownerOK()||await assertActorGeneration(t.actorUid,t.actorEpoch)!==true)return status('HOLD_IDENTITY');
  if(!scopeOK())return status('HOLD_DURABLE_SCOPE');
  const done=replay(lastSeal(t.actorUid),t);
  if(done)return done;
  if(!same(parse(pending(t.actorUid)),t))return status('HOLD_NO_EXACT_RESERVATION');
  const p=await inspectCommit(t);
  const n=clock();
  if(!p||p.committed!==true||p.changed!==true||p.operationId!==t.operationId||
    p.actorUid!==t.actorUid||p.ownerUid!==ownerUid||p.authEpoch!==ownerEpoch||
    p.actorEpoch!==t.actorEpoch||p.cutoverToken!==t.cutoverToken||p.desired!==t.desired||
    p.expectedRevision!==t.expectedRevision||p.priorR2Revision!==t.priorR2Revision||!integer(p.operationRevision)||p.operationRevision<=t.expectedRevision||
    p.occurredAt!==p.operationRevision||p.occurredAt<cutoverAt||p.occurredAt>n+300000||
    typeof p.publicAtCommit!=='boolean'||typeof p.notificationEnabledAtCommit!=='boolean')
   return status('HOLD_EXACT_COMMIT_PROOF');
  // Recheck identity after async proof; actual integration must additionally
  // serialize owner deletion/recreation and storage lifecycle with this tx.
  if(!await ownerOK()||await assertActorGeneration(t.actorUid,t.actorEpoch)!==true)return status('HOLD_IDENTITY');
  return tx(()=>{
   if(!scopeOK())return status('HOLD_DURABLE_SCOPE');
   const done=replay(lastSeal(t.actorUid),t);
   if(done)return done;
   if(!same(parse(pending(t.actorUid)),t))return status('HOLD_RESERVATION_CHANGED');
   let notice='none';
   if(t.desired&&p.publicAtCommit&&p.notificationEnabledAtCommit&&p.occurredAt>=n-RETENTION){
    const bucket=Math.floor(p.occurredAt/WINDOW)*WINDOW;
    const prior=sql('SELECT actor_epoch FROM notice_w2_inbox WHERE owner_epoch=? AND bucket=? AND actor=?',ownerEpoch,bucket,t.actorUid)[0];
    if(prior&&prior.actor_epoch!==t.actorEpoch)return status('HOLD_ACTOR_GENERATION_CONFLICT');
    if(!prior){
     const name=typeof p.actorNameAtCommit==='string'&&p.actorNameAtCommit.trim()?p.actorNameAtCommit.trim().slice(0,80):'사용자';
     sql('INSERT INTO notice_w2_inbox(owner_epoch,bucket,actor,actor_epoch,created_at,actor_name) VALUES(?,?,?,?,?,?)',ownerEpoch,bucket,t.actorUid,t.actorEpoch,p.occurredAt,name);
     notice='recorded';
    }else notice='duplicate';
   }
   sql('INSERT INTO notice_w2_last_seal(actor,ticket,operation_revision,notice) VALUES(?,?,?,?) ON CONFLICT(actor) DO UPDATE SET ticket=excluded.ticket,operation_revision=excluded.operation_revision,notice=excluded.notice',t.actorUid,JSON.stringify(t),p.operationRevision,notice);
   sql('DELETE FROM notice_w2_pending WHERE actor=?',t.actorUid);
   return status('SEALED',{notice,operationRevision:p.operationRevision,additionalD1Writes:0});
  });
 };
 // No user-selected recipient; caller must authenticate exact UID and epoch
 // before invoking. Filter generation again; fail closed on unavailable proof.
 // Preserve original 30d view and recipient scope. Historical D1 merge is a
 // separate integration gate; do not expose candidate as replacement inbox.
 const readOwn=async({verifiedUid,verifiedEpoch,cutoverToken:requestedToken,limit=30}={})=>{
  if(!active||verifiedUid!==ownerUid||verifiedEpoch!==ownerEpoch||!await ownerOK()||
     !integer(limit)||limit<1||limit>30)return status('HOLD_AUTH');
  if(requestedToken!==cutoverToken||!scopeOK())return status('HOLD_DURABLE_SCOPE');
  const n=clock(),cut=n-RETENTION;
  const rows=sql('SELECT bucket,actor,actor_epoch,created_at,actor_name FROM notice_w2_inbox WHERE owner_epoch=? AND bucket>=? AND created_at>=? AND created_at<=? ORDER BY bucket DESC,created_at DESC,actor DESC LIMIT ?',ownerEpoch,cut-WINDOW,cut,n+300000,limit);
  const items=[];
  for(const row of rows){
   if(await assertActorGeneration(row.actor,row.actor_epoch)!==true)return status('HOLD_ACTOR_GENERATION');
   items.push({category:'follow',actorUid:row.actor,subjectId:ownerUid,actorName:row.actor_name,subjectTitle:'',createdAt:row.created_at});
  }
  if(!await ownerOK())return status('HOLD_AUTH');
  if(!scopeOK())return status('HOLD_DURABLE_SCOPE');
  return status('OK',{items});
 };
 // Only existing owner's alarm may call. No setAlarm/deleteAlarm here: share
 // minimum due time with existing 542/669 retry alarm in the integration.
 const expire=async({limit=200}={})=>{
  if(!active||!await ownerOK()||!integer(limit)||limit<1||limit>200)return status('HOLD_EXPIRY');
  const n=clock();
  return tx(()=>{
   if(!scopeOK())return status('HOLD_DURABLE_SCOPE');
   const rows=sql('DELETE FROM notice_w2_inbox WHERE (owner_epoch,bucket,actor) IN (SELECT owner_epoch,bucket,actor FROM notice_w2_inbox WHERE created_at<? ORDER BY created_at LIMIT ?) RETURNING 1 AS removed',n-RETENTION,limit);
   const next=sql('SELECT created_at FROM notice_w2_inbox ORDER BY created_at LIMIT 1')[0];
   return status('OK',{removed:rows.length,nextDueAt:next?next.created_at+RETENTION+1:null,additionalD1Writes:0});
  });
 };
 return {initialize,reserve,seal,readOwn,expire};
}
