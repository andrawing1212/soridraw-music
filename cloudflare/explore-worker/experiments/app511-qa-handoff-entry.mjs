// APP511 independent physical QA candidate. One new SQLite DO namespace,
// three fixed synthetic roles. NO production bindings, D1/R2, external HTTP,
// credentials in source, scheduled triggers or real data.
import {DurableObject} from 'cloudflare:workers';
import {createHash,timingSafeEqual} from 'node:crypto';
import {existingPendingDigest511,existingWorkIdentity511,runExistingSettlement511,verifyExistingSettlement511} from '../../../scripts/app511-existing-settlement-receipt.mjs';
import {createLegacyHandoffReader511} from '../../../scripts/app511-handoff-evidence-reader.mjs';
import {globalHandoffEvidence511} from '../../../scripts/app511-worker-release-controller.mjs';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const hold=(ok,why)=>{if(!ok)throw Error('APP511_QA_HOLD_'+why);};
const attempt='00000000-0000-4000-8000-000000000511';
const planDigest=hash('APP511_QA_ONLY_NOT_RELEASE_PLAN');
const fenceId=hash([attempt,planDigest,'fixed synthetic namespace']);
const lease={id:hash([fenceId,'nonexpiring']),epoch:1};
const trackId='app511-qa-synthetic-track';
const pendingKey='track-catalog-mutation-103';
const before={trackId,signature:'qa-before',public:true,markerKeys:['qa-old'],likeUpdatedAt:1};
const after={trackId,signature:'qa-after',public:true,markerKeys:['qa-new'],likeUpdatedAt:2};
const scopes=['aggregate035-066-069','user075','public-window416-448','track-catalog103','publication103','other-inflight'];
const roleId=(env,role)=>env.APP511_QA_DO.idFromName('app511-qa:'+role);
const stub=(env,role)=>env.APP511_QA_DO.get(roleId(env,role));
const equal=(a,b)=>hash(a)===hash(b);
export class App511QaHandoff extends DurableObject{
 boot=crypto.randomUUID();
 async ownerBoot(){this.role('owner');return this.boot;}
 role(role){hold(this.ctx.id.toString()===roleId(this.env,role).toString(),'ROLE');}
 async seedOwner(){
  this.role('owner');
  await this.ctx.blockConcurrencyWhile(async()=>{
   const s=this.ctx.storage;
   hold((await s.list({limit:1})).size===0&&await s.getAlarm()===null,'OWNER_NOT_EMPTY');
   await s.put(pendingKey,{trackId,possibleKeys:['qa-old'],possiblyRemoved:[],failures:0});
  });
  return {owner:this.ctx.id.toString(),pendingDigest:await existingPendingDigest511({kind:'track-catalog103'},this.ctx.storage)};
 }
 async seedEffects(){
  this.role('effects');
  await this.ctx.blockConcurrencyWhile(async()=>{
   const s=this.ctx.storage;hold((await s.list({limit:1})).size===0,'EFFECTS_NOT_EMPTY');
   await s.put('effect',{meta:before,markers:['qa-old'],writes:0});
  });
  return true;
 }
 async sealOwner(info){
  this.role('authority');
  const g={kind:'track-catalog103',target:{trackId},owner:roleId(this.env,'owner').toString(),attempt,planDigest,fenceId,pendingDigest:info.pendingDigest};
  hold(info.owner===g.owner&&/^[a-f0-9]{64}$/.test(g.pendingDigest),'OWNER_SEAL');
  const id=existingWorkIdentity511(g);
  const inventory={attempt,planDigest,fenceId,inventoryClosed:true,externalWritersFenced:true,curatedTickets:[],curatedReceipts:[],scopes:scopes.map(kind=>({kind,inventoryDigest:hash([kind,kind===g.kind?id:[]]),work:kind===g.kind?[{...id,grant:g}]:[]}))};
  await this.ctx.storage.transaction(async tx=>{
   hold(!await tx.get('authority'),'ALREADY_SEALED');
   await tx.put('authority',{g,inventory,seal:hash(inventory),lease});
  });
  return {phase:'SEALED',identity:id.identity};
 }
 async grant(){
  this.role('authority');const state=await this.ctx.storage.get('authority');hold(state,'UNSEALED');return state.g;
 }
 async assertHeld(g){
  this.role('authority');const s=await this.ctx.storage.get('authority');
  return Boolean(s&&equal(s.g,g)&&equal(s.lease,lease));
 }
 async ledgerGet(id){
  this.role('authority');const s=await this.ctx.storage.get('authority');hold(s&&id===existingWorkIdentity511(s.g).identity,'LEDGER_ID');
  return (await this.ctx.storage.get('receipt'))??null;
 }
 async ledgerCas(id,old,next){
  this.role('authority');
  return this.ctx.storage.transaction(async tx=>{
   const s=await tx.get('authority');hold(s&&id===existingWorkIdentity511(s.g).identity,'LEDGER_ID');
   const current=(await tx.get('receipt'))??null;
   if(!equal(current,old))return false;
   hold(next?.identity===id&&next.obligationDigest===existingWorkIdentity511(s.g).obligationDigest,'LEDGER_SCOPE');
   if(current===null)hold(next.phase==='INTENT','INTENT');
   else hold(current.phase==='INTENT'&&verifyExistingSettlement511(s.g,next),'RECEIPT');
   await tx.put('receipt',next);return true;
  });
 }
 async effectRead(){
  this.role('effects');const s=await this.ctx.storage.get('effect');hold(s,'EFFECT_MISSING');return s;
 }
 async effectChange(g,operation,key){
  this.role('effects');
  hold(await stub(this.env,'authority').assertHeld(g),'EFFECT_AUTHORITY');
  return this.ctx.storage.transaction(async tx=>{
   const s=await tx.get('effect');hold(s,'EFFECT_MISSING');
   if(operation==='add'){hold(key==='qa-new','ADD_KEY');if(s.markers.includes(key))return true;s.markers.push(key);}
   else if(operation==='remove'){hold(key==='qa-old','REMOVE_KEY');if(!s.markers.includes(key))return true;s.markers=s.markers.filter(x=>x!==key);}
   else if(operation==='commit'){hold(key===trackId,'COMMIT_KEY');if(equal(s.meta,after))return true;s.meta=after;}
   else hold(false,'OPERATION');
   s.writes++;await tx.put('effect',s);return true;
  });
 }
 async verifySettlement(x){
  this.role('authority');
  hold(await this.assertHeld(x.grant),'OBSERVE_AUTHORITY');
  const ids=existingWorkIdentity511(x.grant);
  hold(x.identity===ids.identity&&x.obligationDigest===ids.obligationDigest,'OBSERVE_ID');
  const s=await stub(this.env,'effects').effectRead();
  // The actual QA effects are persisted in a separate DO. Not R2/D1.
  hold(equal(s.meta,after)&&equal(s.markers,['qa-new'])&&s.writes===3,'OBSERVED_EFFECT');
  return {...ids,resultDigest:hash(x.result),observationDigest:hash(s)};
 }
 async drain(dropAck=false){
  this.role('owner');
  const receipt=await this.ctx.blockConcurrencyWhile(async()=>{
   const a=stub(this.env,'authority'),e=stub(this.env,'effects'),g=await a.grant();
   const storage=this.ctx.storage;
   const driver={
    read:async id=>{hold(id===trackId,'TRACK');return {previous:(await e.effectRead()).meta,next:after};},
    keys:(id,keys)=>{hold(id===trackId&&keys.every(k=>['qa-old','qa-new'].includes(k)),'KEYS');return keys;},
    add:async(key,next)=>{hold(equal(next,after),'ADD_VALUE');await e.effectChange(g,'add',key);},
    remove:async keys=>{for(const key of keys)await e.effectChange(g,'remove',key);},
    commit:async value=>{hold(equal(value,after),'COMMIT_VALUE');await e.effectChange(g,'commit',trackId);}
   };
   return runExistingSettlement511({grant:g,owner:this.ctx.id.toString(),storage,driver,authority:{assertHeld:g=>a.assertHeld(g),verifySettlement:x=>a.verifySettlement(x)},ledger:{get:id=>a.ledgerGet(id),compareAndSwap:(id,old,next)=>a.ledgerCas(id,old,next)}});
  });
  // The exact receipt is durable before the intentional instance reset.
  // No production data, no repeating alarm or automatic replay.
  if(dropAck){hold(receipt?.done===true,'ACK_BOUNDARY');this.ctx.abort('APP511_QA intentional lost receipt ACK',{retryAlarm:false});}
  return receipt;
 }
 async proof(){
  this.role('authority');
  const s=await this.ctx.storage.get('authority');hold(s,'UNSEALED');
  const reader=createLegacyHandoffReader511({
   readSealedInventory:async()=>s.inventory,
   assertInventoryHeld:async x=>{const current=await this.ctx.storage.get('authority');return Boolean(current&&current.seal===x.seal&&equal(x.lease,current.lease)&&x.attempt===attempt&&x.planDigest===planDigest&&x.fenceId===fenceId);},
   readOwnerJournal:async()=>{throw Error('APP511_QA_NO_OTHER_SCOPE');},
   readSettlementReceipt:async x=>{hold(x.seal===s.seal&&x.owner===s.g.owner,'RECEIPT_OWNER');return {seal:x.seal,owner:x.owner,identity:x.identity,receipt:await this.ledgerGet(x.identity)};}
  });
  const evidence=await reader({attempt,planDigest,fenceId,lease});
  return {phase:'QA_PROOF_VERIFIED',proofDigest:globalHandoffEvidence511(evidence,attempt,planDigest,fenceId),releaseAllowed:false};
 }
 async status(){
  this.role('authority');const s=await this.ctx.storage.get('authority');
  const receipt=await this.ctx.storage.get('receipt');
  return {phase:receipt?.phase??(s?'SEALED':'EMPTY'),effectWrites:s?(await stub(this.env,'effects').effectRead()).writes:0,releaseAllowed:false};
 }
 // A retry alarm must never autonomously replay an unresolved intent.
 // No recurring alarm or retry is introduced by this QA harness.
 async alarm(){this.role('owner');}
}
function authorized(req,env){
 const expected=env.APP511_QA_RUN_KEY;
 const supplied=req.headers.get('Authorization')??'';
 if(typeof expected!=='string'||!/^[0-9a-f]{64}$/.test(expected)||!/^Bearer [0-9a-f]{64}$/.test(supplied))return false;
 return timingSafeEqual(Buffer.from(supplied.slice(7)),Buffer.from(expected));
}
export default {async fetch(req,env){
 if(!authorized(req,env)||req.method!=='POST')return new Response('Not found',{status:404});
 const u=new URL(req.url);
 if(u.search||req.headers.get('content-length')!=='0'&&req.body!==null)return new Response('Not found',{status:404});
 try{
  const a=stub(env,'authority'),o=stub(env,'owner'),e=stub(env,'effects');
  if(u.pathname==='/seed'){
   // No reset; a partially initialized attempt is deliberately held.
   await e.seedEffects();return Response.json(await a.sealOwner(await o.seedOwner()));
  }
  if(u.pathname==='/drain')return Response.json(await o.drain());
  if(u.pathname==='/drain-lost-ack')return Response.json(await o.drain(true));
  if(u.pathname==='/proof')return Response.json(await a.proof());
  if(u.pathname==='/status')return Response.json({...await a.status(),ownerBoot:await o.ownerBoot()});
  return new Response('Not found',{status:404});
 }catch{return Response.json({status:'APP511_QA_HOLD',releaseAllowed:false},{status:409});}
}};
