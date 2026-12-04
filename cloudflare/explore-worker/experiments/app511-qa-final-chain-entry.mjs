// APP511 isolated physical QA: legacy 448 -> D1/R2 -> HTTPS receiver -> RTDB,
// then APP511 exact settlement receipt after a lost callback ACK and DO restart.
import {DurableObject} from 'cloudflare:workers';
import {createHash,timingSafeEqual} from 'node:crypto';
import {releaseDueCommonPublicLikeWindow448} from '../runtime/common-public-like-release-448.mjs';
import {existingPendingDigest511,existingWorkIdentity511,runExistingSettlement511,verifyExistingSettlement511} from '../../../scripts/app511-existing-settlement-receipt.mjs';
import manifest from '../../../.deploy/app511-qa-final-run.json';
const hold=(v,m)=>{if(!v)throw Error('QA511_FINAL_'+m);};
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const rawHash=v=>createHash('sha256').update(v).digest('hex');
const {run,keyDigest,endpoint}=manifest;
hold(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(run)&&/^[a-f0-9]{64}$/.test(keyDigest),'MANIFEST');
const suffix=run.replaceAll('-',''),functionName='app511qa'+suffix.slice(0,20);
hold(endpoint==='https://asia-northeast3-soridraw-app.cloudfunctions.net/'+functionName,'ENDPOINT');
const prefix='app511qaf_'+suffix+'_',track='music_note_qa-app511-'+run+'_track',uid='qa-app511-'+run;
const names=Object.fromEntries(['tracks','track_stats','likes','explore_derived_tracks','idx_explore_rank_popular'].map(k=>[k,prefix+k]));
const tables=['tracks','track_stats','likes','explore_derived_tracks'].map(k=>names[k]);
const rkeys=new Map([
 ['internal/explore/shared-track-card-v115/'+encodeURIComponent(track)+'.json','card.json'],
 ['internal/explore/shared-profile-v113/'+encodeURIComponent(uid)+'.json','profile.json'],
 ['internal/explore/shared-feed-v112/latest-40.json','latest.json'],
 ['internal/explore/shared-feed-v112/popular-40.json','popular.json'],
]);
const key=k=>{hold(rkeys.has(k),'R2_KEY');return 'app511-qa-final/'+run+'/'+rkeys.get(k);};
const errorCode=e=>{
 const msg=String(e?.message??'');
 return /^(?:QA511_[A-Z0-9_]+|(?:416|448)_PUBLIC_[A-Z0-9_]+|APP511_EXISTING_HOLD_[A-Z0-9_]+)$/.test(msg)?msg:'QA511_FINAL_UNCLASSIFIED';
};
const stateKey='qa-final-state',windowKey='stage416/public/current',checkpointKey='stage416/public/release';
const planDigest=hash(['APP511_QA_FINAL',run]),fenceId=hash([run,planDigest]);
const roleId=(env,role)=>env.APP511_QA_DO.idFromName('app511-qa-final:'+run+':'+role);
const stub=(env,role)=>env.APP511_QA_DO.get(roleId(env,role));
// Rewrite only table/index positions and the qualified stats table.
// The popular rank's d.likes is a column, not the likes table.
function rewriteSql511(sql){
 return sql.replace(/\b(FROM|JOIN|INTO|INDEXED BY)\s+(tracks|track_stats|likes|explore_derived_tracks|idx_explore_rank_popular)\b/g,(_,verb,k)=>verb+' '+names[k]).replace(/\btrack_stats(?=\.)/g,names.track_stats);
}
async function io511(label,fn){
 try{return await fn();}
 catch(e){
  const code=errorCode(e);
  if(code!=='QA511_FINAL_UNCLASSIFIED')throw e;
  const msg=String(e?.message??'');
  const category=/no such column/i.test(msg)?'NO_SUCH_COLUMN':/no such table/i.test(msg)?'NO_SUCH_TABLE':/no such index/i.test(msg)?'NO_SUCH_INDEX':/timeout|timed out/i.test(msg)?'TIMEOUT':'IO_ERROR';
  throw Error('QA511_FINAL_'+label+'_'+category,{cause:e});
 }
}
// Keep the existing Worker compatibility date. redirect:"error" is not
// supported without a newer compatibility date/flag. Never follow redirects
// carrying the private invocation credential or HMAC signature.
async function receiverFetch511(url,init){
 const response=await fetch(url,{...init,redirect:'manual',signal:AbortSignal.timeout(20000)});
 if(response.status>=300&&response.status<400)throw Error('QA511_FINAL_RECEIVER_REDIRECT_BLOCKED');
 return response;
}
function ports(env){
 const count={d1Writes:0,r2Puts:0,receiverCalls:0};
 const db={prepare(sql){
  const q=sql.replace(/\s+/g,' ').trim();
  hold(!q.includes(';')&&(/^SELECT t\.id AS track_id,/.test(q)||/^INSERT INTO track_stats\(/.test(q)||/^SELECT t\.id,t\.owner_uid,/.test(q)||/^SELECT d\.id FROM explore_derived_tracks AS d /.test(q)),'SQL_SCOPE');
  const rewritten=rewriteSql511(sql);
  const label=/^SELECT t\.id AS track_id,/.test(q)?'D1_PLAN':/^INSERT INTO/.test(q)?'D1_APPLY':/^SELECT t\.id,t\.owner_uid,/.test(q)?'D1_CANONICAL':'D1_RANK';
  const wrap=stmt=>({all:async()=>{const r=await io511(label,()=>stmt.all());count.d1Writes+=Number(r.meta?.changes||0);return r;}});
  const p=env.APP511_QA_DB.prepare(rewritten);return {...wrap(p),bind(...args){hold(args.length<=4&&args.every(x=>typeof x==='number'||x===track),'SQL_ARGS');return wrap(p.bind(...args));}};
 }};
 const r2={get:k=>io511('R2_GET',()=>env.APP511_QA_R2.get(key(k))),put:async(k,v,o)=>{hold(typeof v==='string'&&v.length<16000&&o?.onlyIf?.etagMatches,'CAS_ONLY');count.r2Puts++;return io511('R2_CAS',()=>env.APP511_QA_R2.put(key(k),v,{...o,storageClass:'Standard'}));}};
 return {db,r2,count};
}
async function seed(env,storage){
 const db=env.APP511_QA_DB,b=env.APP511_QA_R2;
 const present=await db.prepare('SELECT name FROM sqlite_master WHERE type=? AND name IN (?,?,?,?)').bind('table',...tables).all();
 hold(present.results?.length===0,'TABLE_COLLISION');
 for(const k of rkeys.keys())hold(!await b.head(key(k)),'OBJECT_COLLISION');
 await storage.put(stateKey,{phase:'SEEDING'});
 await db.batch([
  db.prepare('CREATE TABLE '+names.tracks+' (id TEXT PRIMARY KEY,owner_uid TEXT NOT NULL,is_public INTEGER NOT NULL,status TEXT NOT NULL)'),
  db.prepare('CREATE TABLE '+names.track_stats+' (track_id TEXT PRIMARY KEY,like_count INTEGER NOT NULL,comment_count INTEGER NOT NULL,play_count INTEGER NOT NULL,updated_at INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE '+names.likes+' (track_id TEXT NOT NULL,user_uid TEXT NOT NULL,PRIMARY KEY(track_id,user_uid))'),
  db.prepare('CREATE TABLE '+names.explore_derived_tracks+' (id TEXT PRIMARY KEY,likes INTEGER NOT NULL,published_at INTEGER NOT NULL)'),
  db.prepare('CREATE INDEX '+names.idx_explore_rank_popular+' ON '+names.explore_derived_tracks+'(likes DESC,published_at DESC,id DESC)'),
  db.prepare('INSERT INTO '+names.tracks+' VALUES (?,?,1,?)').bind(track,uid,'published'),
  db.prepare('INSERT INTO '+names.track_stats+' VALUES (?,0,0,0,1)').bind(track),
  db.prepare('INSERT INTO '+names.likes+' VALUES (?,?)').bind(track,uid),
  db.prepare('INSERT INTO '+names.explore_derived_tracks+' VALUES (?,1,1)').bind(track),
 ]);
 const item={id:track,ownerUid:uid,likeCount:0,publishedAt:1,stats:{likeCount:0}};
 const objects=[{card:item},{revision:1,body:{data:{items:[item],revision:1}}},{payload:{data:{items:[item],nextCursor:null}}},{payload:{data:{items:[item],nextCursor:null}}}];
 let i=0;for(const k of rkeys.keys()){hold(await b.put(key(k),JSON.stringify(objects[i++]),{onlyIf:{etagDoesNotMatch:'*'},storageClass:'Standard'}),'SEED_CAS');}
 const deadlineAtMs=Date.now()-1000;
 await storage.put({[windowKey]:{schemaVersion:1,windowId:run,openedAtMs:deadlineAtMs-60000,deadlineAtMs,publicMinutes:1},['stage416/public/window/'+run+'/track/'+encodeURIComponent(track)]:{schemaVersion:1,trackId:track,eventAtMs:deadlineAtMs-1000}});
 return deadlineAtMs;
}
async function observe(env){
 const row=await env.APP511_QA_DB.prepare('SELECT like_count FROM '+names.track_stats+' WHERE track_id=?').bind(track).first();
 hold(row?.like_count===1,'D1_READBACK');
 let i=0,values=[];
 for(const k of rkeys.keys()){
  const o=await env.APP511_QA_R2.get(key(k));hold(o,'R2_MISSING');const v=await o.json();
  const item=i===0?v.card:i===1?v.body?.data?.items?.[0]:v.payload?.data?.items?.[0];
  hold(item?.id===track&&item.likeCount===1&&item.stats?.likeCount===1,'R2_READBACK');values.push({etag:o.etag,value:v});i++;
 }
 return hash({row,values});
}
async function cleanup(env){
 for(const k of rkeys.keys()){await env.APP511_QA_R2.delete(key(k));hold(!await env.APP511_QA_R2.head(key(k)),'R2_CLEANUP');}
 await env.APP511_QA_DB.batch(tables.map(t=>env.APP511_QA_DB.prepare('DROP TABLE IF EXISTS '+t)));
 const x=await env.APP511_QA_DB.prepare('SELECT name FROM sqlite_master WHERE type=? AND name IN (?,?,?,?)').bind('table',...tables).all();
 hold(x.results?.length===0,'D1_CLEANUP');
}
export class App511QaHandoff extends DurableObject{
 boot=crypto.randomUUID();
 running=false;
 role(r){hold(this.ctx.id.toString()===roleId(this.env,r).toString(),'ROLE');}
 async seal(g){this.role('authority');hold(g.owner===roleId(this.env,'owner').toString()&&g.attempt===run&&g.planDigest===planDigest&&g.fenceId===fenceId,'GRANT_SCOPE');await this.ctx.storage.transaction(async tx=>{const old=await tx.get('grant');hold(!old||hash(old)===hash(g),'GRANT_DRIFT');if(!old)await tx.put('grant',g);});return g;}
 async getGrant(){this.role('authority');return this.ctx.storage.get('grant');}
 async assertHeld(g){this.role('authority');const a=await this.getGrant();return Boolean(a&&hash(a)===hash(g));}
 async ledgerGet(i){this.role('authority');const g=await this.getGrant();hold(g&&existingWorkIdentity511(g).identity===i,'LEDGER_ID');return (await this.ctx.storage.get('receipt'))??null;}
 async ledgerCas(i,old,next){this.role('authority');return this.ctx.storage.transaction(async tx=>{const g=await tx.get('grant'),cur=(await tx.get('receipt'))??null;hold(g&&existingWorkIdentity511(g).identity===i,'LEDGER_SCOPE');if(hash(cur)!==hash(old))return false;hold(cur===null?next.phase==='INTENT'&&next.identity===i:cur.phase==='INTENT'&&verifyExistingSettlement511(g,next),'LEDGER_TRANSITION');await tx.put('receipt',next);return true;});}
 async status(){this.role('owner');const s=await this.ctx.storage.get(stateKey);return {run,phase:s?.phase??'EMPTY',boot:this.boot,finished:s?.phase==='FINISHED',restartProven:s?.phase==='LEGACY_ACK_LOST'&&typeof s.oldBoot==='string'&&s.oldBoot!==this.boot,failure:s?.failure??null,failedAt:s?.failedAt??null};}
 async execute(action,secret,idToken){
  this.role('owner');
  hold(rawHash(secret)===keyDigest,'AUTH');
  const storage=this.ctx.storage,p=ports(this.env),a=stub(this.env,'authority');
  let lose=false,lastAck=null,step='START';
  const http=async(url,init)=>{
   hold(url===endpoint&&init.method==='POST'&&typeof idToken==='string'&&idToken.length<6000,'RECEIVER_SCOPE');
   const claim=JSON.parse(init.body);hold(claim.windowId===run&&claim.rows?.length===1&&claim.rows[0].trackId===track&&claim.rows[0].ownerUid===uid,'CLAIM_SCOPE');
   p.count.receiverCalls++;hold(p.count.receiverCalls===1,'RECEIVER_LIMIT');
   const response=await io511('RECEIVER_FETCH',()=>receiverFetch511(endpoint,{...init,headers:{...init.headers,Authorization:'Bearer '+idToken}}));
   const ack=await response.clone().json().catch(()=>null);
   if(!response.ok){
    const detail=String(ack?.error?.code??'');
    hold(false,'RECEIVER_HTTP_'+response.status+(/^(?:416_[A-Z0-9_]+|QA_RECEIVER_HOLD)$/.test(detail)?'_'+detail:''));
   }
   if(ack?.ok!==true){const code=String(ack?.error?.code??'');hold(false,/^416_[A-Z0-9_]+$/.test(code)?'RECEIVER_'+code:'RECEIVER_BODY');}
   hold(ack.data?.windowId===run&&ack.data.count===1,'RECEIVER_ACK');
   lastAck=ack.data;
   if(lose){hold(lastAck.status==='PUBLISHED'&&lastAck.signalChanged===true,'FIRST_SIGNAL');throw Error('QA511_INTENTIONAL_ACK_LOST');}
   hold(lastAck.status==='DUPLICATE'&&lastAck.signalChanged===false,'DUPLICATE_SIGNAL');return response;
  };
  hold(!this.running,'BUSY');this.running=true;
  let result;
  try{result=await (async()=>{
   let state=await storage.get(stateKey);
   if(action==='legacy'){
    hold(!state,'ALREADY_STARTED');step='SEED';const deadlineAtMs=await seed(this.env,storage);lose=true;step='LEGACY_RELEASE';
    try{await releaseDueCommonPublicLikeWindow448({db:p.db,r2:p.r2,storage,releaseEndpoint:endpoint,releaseSecret:secret,http});throw Error('EXPECTED_ACK_LOSS');}
    catch(e){if(e.message!=='QA511_INTENTIONAL_ACK_LOST')throw e;}
    step='LEGACY_OBSERVATION';
    hold(lastAck?.status==='PUBLISHED'&&p.count.d1Writes===1&&p.count.r2Puts===4&&p.count.receiverCalls===1,'LEGACY_EFFECTS');
    const observation=await observe(this.env);hold((await storage.get(checkpointKey))?.published===false,'CHECKPOINT');
    await storage.put(stateKey,{phase:'LEGACY_ACK_LOST',deadlineAtMs,observation,oldBoot:this.boot});
    await storage.sync();
    return {phase:'LEGACY_ACK_LOST',oldBoot:this.boot,receiverPublished:true,releaseAllowed:false};
   }
   hold(state,'NOT_STARTED');
   if(action==='restart'){
    step='RESTART';
    hold(state.phase==='LEGACY_ACK_LOST'&&state.oldBoot===this.boot,'RESTART_PHASE');
    hold((await storage.get(checkpointKey))?.published===false,'CHECKPOINT');
    await storage.sync();
    return {abort:true};
   }
   if(action==='handoff'||action==='replay'){
    let g;step='GRANT';
    if(action==='handoff'){
     hold(state.phase==='LEGACY_ACK_LOST'&&state.oldBoot!==this.boot,'RESTART_NOT_PROVEN');
     g={kind:'public-window416-448',attempt:run,planDigest,fenceId,owner:this.ctx.id.toString(),target:{mode:'448',windowId:run,deadlineAtMs:state.deadlineAtMs}};
     g.pendingDigest=await existingPendingDigest511(g,storage);await a.seal(g);
    }else {hold(state.phase==='SETTLED','REPLAY_PHASE');g=await a.getGrant();}
    step='SETTLEMENT';const receipt=await runExistingSettlement511({grant:g,owner:this.ctx.id.toString(),storage,db:p.db,r2:p.r2,releaseEndpoint:endpoint,releaseSecret:secret,http,authority:{
     assertHeld:g=>a.assertHeld(g),verifySettlement:async x=>{
      const observation=await observe(this.env);hold(observation===state.observation&&lastAck?.status==='DUPLICATE','EFFECT_DRIFT');
      return {...existingWorkIdentity511(g),resultDigest:hash(x.result),observationDigest:hash({observation,lastAck})};
     }},ledger:{get:i=>a.ledgerGet(i),compareAndSwap:(i,o,n)=>a.ledgerCas(i,o,n)}});
    hold(verifyExistingSettlement511(g,receipt)&&p.count.d1Writes===0&&p.count.r2Puts===0&&p.count.receiverCalls===(action==='handoff'?1:0),'HANDOFF_REPLAY');
    if(action==='handoff')await storage.put(stateKey,{...state,phase:'SETTLED',effect:receipt.effect});
    else hold(state.effect===receipt.effect,'RECEIPT_DRIFT');
    return {phase:'SETTLED',effect:receipt.effect,...p.count,releaseAllowed:false};
   }
   if(action==='finish'){step='CLEANUP';hold(state.phase==='SETTLED','FINISH_PHASE');await cleanup(this.env);await storage.put(stateKey,{...state,phase:'FINISHED'});return {phase:'FINISHED',cleaned:true,releaseAllowed:false};}
   throw Error('QA511_ACTION');
  })();}catch(e){
   const failure=errorCode(e);
   // Only the synthetic run's status record; never replace the legacy
   // checkpoint or settlement receipt. No retry of ambiguous side effects.
   const state=await storage.get(stateKey);
   if(state&&state.phase!=='FINISHED')await storage.put(stateKey,{...state,phase:'FAILED',failure,failedAt:step});
   return {failure,failedAt:step,releaseAllowed:false};
  }finally{this.running=false;}
  if(result.abort)this.ctx.abort('QA511 deliberate receiver ACK loss and restart',{retryAlarm:false});
  return result;
 }
 async alarm(){/* No autonomous QA replay. */}
}
export default {async fetch(req,env){
 const path=new URL(req.url).pathname,base='/app511-final/'+run+'/';
 if(req.method!=='POST'||!path.startsWith(base)||new URL(req.url).search)return new Response('Not found',{status:404});
 const action=path.slice(base.length),owner=stub(env,'owner');
 if(action==='status')return Response.json(await owner.status());
 if(!['legacy','restart','handoff','replay','finish'].includes(action))return new Response('Not found',{status:404});
 try{
  const raw=await req.text();hold(raw.length<8192,'REQUEST_SIZE');
  const body=JSON.parse(raw),secret=body.key,idToken=body.idToken??'';
  if(typeof secret!=='string'||! /^[a-f0-9]{64}$/.test(secret)||!timingSafeEqual(Buffer.from(rawHash(secret)),Buffer.from(keyDigest)))return new Response('Not found',{status:404});
  if(['legacy','handoff'].includes(action))hold(typeof idToken==='string'&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(idToken)&&idToken.length<6000,'TOKEN_FORMAT');
  const result=await owner.execute(action,secret,idToken);
  return Response.json(result,{status:result?.failure?409:200});
 }catch(e){const code=errorCode(e);return Response.json({code,releaseAllowed:false},{status:409});}
}};
