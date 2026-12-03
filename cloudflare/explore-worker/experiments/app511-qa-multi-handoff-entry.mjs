// APP511 QA-only multi-owner catalog handoff candidate. No deployment or live data.
// Existing namespace/class retained; new fixed synthetic attempt and role IDs.
// Do not replace the physical one-shot entry until the actual imported runtime and
// isolated Worker upgrade/cleanup runner have been verified.
import {DurableObject} from 'cloudflare:workers';
import {createHash,timingSafeEqual} from 'node:crypto';
import {existingPendingDigest511,existingWorkIdentity511,runExistingSettlement511,verifyExistingSettlement511} from '../../../scripts/app511-existing-settlement-receipt.mjs';
import {createLegacyHandoffReader511} from '../../../scripts/app511-handoff-evidence-reader.mjs';
import {globalHandoffEvidence511} from '../../../scripts/app511-worker-release-controller.mjs';
export function createMultiHandoff511({DurableObject,hash,randomUUID,existingPendingDigest511,existingWorkIdentity511,runExistingSettlement511,verifyExistingSettlement511,createLegacyHandoffReader511,globalHandoffEvidence511}){
 const hold=(ok,why)=>{if(!ok)throw Error("APP511_MULTI_HOLD_"+why);};
 const slots=["a","b","c"], kinds=["aggregate035-066-069","user075","public-window416-448","track-catalog103","publication103","other-inflight"];
 const attempt="00000000-0000-4000-8000-000000000512",planDigest=hash("APP511_MULTI_QA_ONLY"),fenceId=hash([attempt,planDigest]),lease={id:hash([fenceId,"nonexpiring"]),epoch:1};
 const name=role=>"app511-qa-multi-v1:"+role;
 const id=(env,role)=>env.APP511_QA_DO.idFromName(name(role)).toString();
 const stub=(env,role)=>env.APP511_QA_DO.get(env.APP511_QA_DO.idFromName(name(role)));
 const equal=(a,b)=>hash(a)===hash(b), pendingKey="track-catalog-mutation-103";
 const fixture=slot=>{hold(slots.includes(slot),"SLOT");const trackId="app511-qa-multi-track-"+slot;return {trackId,before:{trackId,signature:"before-"+slot,public:true,markerKeys:["old-"+slot],likeUpdatedAt:1},after:{trackId,signature:"after-"+slot,public:true,markerKeys:["new-"+slot],likeUpdatedAt:2}};};
 const grantFor=(state,identity)=>{const item=state?.inventory.scopes.find(x=>x.kind==="track-catalog103").work.find(x=>x.identity===identity);hold(item,"IDENTITY");return item.grant;};
 class App511QaHandoff extends DurableObject{
  boot=randomUUID();
  role(role){hold(this.ctx.id.toString()===id(this.env,role),"ROLE");}
  async seedOwner(slot){this.role("owner:"+slot);const f=fixture(slot),s=this.ctx.storage;
   await this.ctx.blockConcurrencyWhile(async()=>{hold((await s.list({limit:1})).size===0&&await s.getAlarm()===null,"OWNER_NOT_EMPTY");await s.put(pendingKey,{trackId:f.trackId,possibleKeys:f.before.markerKeys,possiblyRemoved:[],failures:0});});
   return {slot,owner:this.ctx.id.toString(),pendingDigest:await existingPendingDigest511({kind:"track-catalog103"},s)};
  }
  async seedEffects(slot){this.role("effects:"+slot);const f=fixture(slot),s=this.ctx.storage;await s.transaction(async tx=>{hold((await tx.list({limit:1})).size===0,"EFFECTS_NOT_EMPTY");await tx.put("effect",{meta:f.before,markers:f.before.markerKeys,writes:0});});}
  async seal(infos){this.role("authority");hold(Array.isArray(infos)&&infos.length===slots.length,"INVENTORY_COUNT");
   const work=slots.map(slot=>{const f=fixture(slot),matches=infos.filter(x=>x?.slot===slot);hold(matches.length===1,"SLOT_COUNT");const info=matches[0],owner=id(this.env,"owner:"+slot);hold(info.owner===owner&&/^[a-f0-9]{64}$/.test(info.pendingDigest),"OWNER_SEAL");const grant={kind:"track-catalog103",target:{trackId:f.trackId},owner,attempt,planDigest,fenceId,pendingDigest:info.pendingDigest};return {...existingWorkIdentity511(grant),grant};});
   hold(new Set(work.map(x=>x.identity)).size===slots.length,"DUPLICATE_IDENTITY");
   const inventory={attempt,planDigest,fenceId,inventoryClosed:true,externalWritersFenced:true,curatedTickets:[],curatedReceipts:[],scopes:kinds.map(kind=>{const entries=kind==="track-catalog103"?work:[];return {kind,inventoryDigest:hash([kind,entries]),work:entries};})};
   await this.ctx.storage.transaction(async tx=>{hold((await tx.list({limit:1})).size===0,"ALREADY_SEALED");await tx.put("authority",{inventory,seal:hash(inventory),lease});});
   return {phase:"SEALED",count:work.length,releaseAllowed:false};
  }
  async grant(slot){this.role("authority");const f=fixture(slot),state=await this.ctx.storage.get("authority");hold(state,"UNSEALED");const work=state.inventory.scopes.find(x=>x.kind==="track-catalog103").work;const item=work.find(x=>x.grant.owner===id(this.env,"owner:"+slot)&&x.grant.target.trackId===f.trackId);hold(item,"GRANT");return item.grant;}
  async assertHeld(g){this.role("authority");const state=await this.ctx.storage.get("authority");if(!state||!equal(state.lease,lease)||state.seal!==hash(state.inventory))return false;try{return equal(grantFor(state,existingWorkIdentity511(g).identity),g);}catch{return false;}}
  async ledgerGet(identity){this.role("authority");grantFor(await this.ctx.storage.get("authority"),identity);return (await this.ctx.storage.get("receipt:"+identity))??null;}
  async ledgerCas(identity,old,next){this.role("authority");return this.ctx.storage.transaction(async tx=>{const state=await tx.get("authority"),g=grantFor(state,identity);hold(state.seal===hash(state.inventory)&&equal(state.lease,lease),"FENCE");const key="receipt:"+identity,current=(await tx.get(key))??null;if(!equal(current,old))return false;hold(next?.identity===identity&&next.obligationDigest===existingWorkIdentity511(g).obligationDigest,"LEDGER_SCOPE");if(current===null)hold(next.phase==="INTENT","INTENT");else hold(current.phase==="INTENT"&&verifyExistingSettlement511(g,next),"RECEIPT");await tx.put(key,next);return true;});}
  async effectRead(slot){this.role("effects:"+slot);const s=await this.ctx.storage.get("effect");hold(s,"EFFECT_MISSING");return s;}
  async effectChange(slot,g,operation,key){this.role("effects:"+slot);const f=fixture(slot);hold(g.owner===id(this.env,"owner:"+slot)&&g.target.trackId===f.trackId&&await stub(this.env,"authority").assertHeld(g),"EFFECT_AUTHORITY");
   return this.ctx.storage.transaction(async tx=>{const s=await tx.get("effect");hold(s,"EFFECT_MISSING");if(operation==="add"){hold(key===f.after.markerKeys[0],"ADD_KEY");if(s.markers.includes(key))return true;s.markers.push(key);}else if(operation==="remove"){hold(key===f.before.markerKeys[0],"REMOVE_KEY");if(!s.markers.includes(key))return true;s.markers=s.markers.filter(x=>x!==key);}else if(operation==="commit"){hold(key===f.trackId,"COMMIT_KEY");if(equal(s.meta,f.after))return true;s.meta=f.after;}else hold(false,"OPERATION");s.writes++;await tx.put("effect",s);return true;});
  }
  async verifySettlement(x){this.role("authority");hold(await this.assertHeld(x.grant),"OBSERVE_AUTHORITY");const ids=existingWorkIdentity511(x.grant),slot=slots.find(s=>id(this.env,"owner:"+s)===x.grant.owner);hold(slot&&x.identity===ids.identity&&x.obligationDigest===ids.obligationDigest,"OBSERVE_ID");const f=fixture(slot),s=await stub(this.env,"effects:"+slot).effectRead(slot);hold(equal(s.meta,f.after)&&equal(s.markers,f.after.markerKeys)&&s.writes===3,"OBSERVED_EFFECT");return {...ids,resultDigest:hash(x.result),observationDigest:hash(s)};}
  async ownerBoot(slot){this.role("owner:"+slot);return this.boot;}
  async drain(slot,dropAck=false){this.role("owner:"+slot);const f=fixture(slot);
   const receipt=await this.ctx.blockConcurrencyWhile(async()=>{const a=stub(this.env,"authority"),e=stub(this.env,"effects:"+slot),g=await a.grant(slot);const driver={read:async track=>{hold(track===f.trackId,"TRACK");return {previous:(await e.effectRead(slot)).meta,next:f.after};},keys:(track,keys)=>{hold(track===f.trackId&&keys.every(k=>[...f.before.markerKeys,...f.after.markerKeys].includes(k)),"KEYS");return keys;},add:async(key,next)=>{hold(equal(next,f.after),"ADD_VALUE");await e.effectChange(slot,g,"add",key);},remove:async keys=>{for(const key of keys)await e.effectChange(slot,g,"remove",key);},commit:async value=>{hold(equal(value,f.after),"COMMIT_VALUE");await e.effectChange(slot,g,"commit",f.trackId);}};
    return runExistingSettlement511({grant:g,owner:this.ctx.id.toString(),storage:this.ctx.storage,driver,authority:{assertHeld:g=>a.assertHeld(g),verifySettlement:x=>a.verifySettlement(x)},ledger:{get:i=>a.ledgerGet(i),compareAndSwap:(i,o,n)=>a.ledgerCas(i,o,n)}});
   });
   if(dropAck){hold(receipt?.done===true,"ACK_BOUNDARY");this.ctx.abort("APP511_MULTI_QA intentional lost receipt ACK",{retryAlarm:false});}return receipt;
  }
  async proof(){this.role("authority");const state=await this.ctx.storage.get("authority");hold(state,"UNSEALED");
   const reader=createLegacyHandoffReader511({readSealedInventory:async()=>state.inventory,assertInventoryHeld:async x=>{const current=await this.ctx.storage.get("authority");return Boolean(current&&current.seal===x.seal&&current.seal===hash(current.inventory)&&equal(x.lease,current.lease)&&x.attempt===attempt&&x.planDigest===planDigest&&x.fenceId===fenceId);},readOwnerJournal:async()=>{throw Error("APP511_MULTI_QA_UNSUPPORTED_SCOPE");},readSettlementReceipt:async x=>{const g=grantFor(state,x.identity);hold(x.seal===state.seal&&x.owner===g.owner,"RECEIPT_OWNER");return {seal:x.seal,owner:x.owner,identity:x.identity,receipt:await this.ledgerGet(x.identity)};}});
   const evidence=await reader({attempt,planDigest,fenceId,lease});return {phase:"QA_PROOF_VERIFIED",proofDigest:globalHandoffEvidence511(evidence,attempt,planDigest,fenceId),count:slots.length,releaseAllowed:false};
  }
  async status(){this.role("authority");const state=await this.ctx.storage.get("authority");if(!state)return {phase:"EMPTY",work:[],releaseAllowed:false};const work=[];for(const slot of slots){const g=await this.grant(slot),identity=existingWorkIdentity511(g).identity,r=await this.ledgerGet(identity),effects=await stub(this.env,"effects:"+slot).effectRead(slot);work.push({slot,identity,phase:r?.phase??"SEALED",effectWrites:effects.writes,ownerBoot:await stub(this.env,"owner:"+slot).ownerBoot(slot)});}return {phase:work.every(x=>x.phase==="SETTLED_VERIFIED")?"SETTLED_VERIFIED":"SEALED",work,releaseAllowed:false};}
  async alarm(){/* QA only: never autonomously replay an unresolved intent. */}
 }
 async function dispatch(env,path){const a=stub(env,"authority");if(path==="/status")return a.status();if(path==="/seed"){const infos=[];for(const slot of slots){await stub(env,"effects:"+slot).seedEffects(slot);infos.push(await stub(env,"owner:"+slot).seedOwner(slot));}return a.seal(infos);}if(path==="/proof")return a.proof();const m=/^\/(drain|drain-lost-ack)\/([abc])$/.exec(path);hold(m,"PATH");return stub(env,"owner:"+m[2]).drain(m[2],m[1]==="drain-lost-ack");}
 return {App511QaHandoff,dispatch};
}
export async function verifyMultiHandoffScenario511(call){
 const hold=(ok,why)=>{if(!ok)throw Error("APP511_MULTI_SCENARIO_"+why);};
 const status=async()=>{const r=await call("/status");hold(r.status===200&&r.body.releaseAllowed===false,"STATUS");return r.body;};
 hold((await status()).phase==="EMPTY","EMPTY");let r=await call("/seed");hold(r.status===200&&r.body.phase==="SEALED"&&r.body.count===3,"SEED");
 const initial=await status();hold(initial.work.length===3&&new Set(initial.work.map(x=>x.identity)).size===3&&initial.work.every(x=>x.effectWrites===0&&x.phase==="SEALED"),"INITIAL");
 hold((await call("/proof")).status===409,"EARLY_PROOF");
 r=await call("/drain/b");hold(r.status===200&&r.body.done===true&&r.body.identity===initial.work[1].identity,"B");
 hold((await call("/proof")).status===409,"PARTIAL_B");
 r=await call("/drain-lost-ack/a");hold(r.status===409,"LOST_ACK");
 let s=await status();hold(s.work[0].phase==="SETTLED_VERIFIED"&&s.work[0].ownerBoot!==initial.work[0].ownerBoot&&s.work[0].effectWrites===3&&s.work[1].effectWrites===3&&s.work[2].effectWrites===0,"RESTART");
 hold((await call("/proof")).status===409,"PARTIAL_AB");
 r=await call("/drain/a");hold(r.status===200&&r.body.done===true&&r.body.identity===initial.work[0].identity,"REPLAY_A");
 r=await call("/drain/c");hold(r.status===200&&r.body.done===true&&r.body.identity===initial.work[2].identity,"C");
 const proof=await call("/proof");hold(proof.status===200&&proof.body.phase==="QA_PROOF_VERIFIED"&&proof.body.count===3&&proof.body.releaseAllowed===false&&/^[a-f0-9]{64}$/.test(proof.body.proofDigest),"PROOF");
 for(const slot of ["c","b","a"]){r=await call("/drain/"+slot);hold(r.status===200&&r.body.done===true,"REPLAY_"+slot);}
 s=await status();hold(s.phase==="SETTLED_VERIFIED"&&s.work.every(x=>x.effectWrites===3),"NO_DUPLICATES");
 const again=await call("/proof");hold(again.status===200&&again.body.proofDigest===proof.body.proofDigest,"PROOF_STABLE");
 return {count:3,effectWrites:9,retryEffectWrites:0,partialProofBlocked:3,releaseAllowed:false};
}
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const runtime=createMultiHandoff511({DurableObject,hash,randomUUID:()=>crypto.randomUUID(),existingPendingDigest511,existingWorkIdentity511,runExistingSettlement511,verifyExistingSettlement511,createLegacyHandoffReader511,globalHandoffEvidence511});
export const App511QaHandoff=runtime.App511QaHandoff;
export default {async fetch(req,env){
 const expected=env.APP511_QA_RUN_KEY,supplied=req.headers.get('Authorization')??'';
 if(typeof expected!=='string'||!/^[a-f0-9]{64}$/.test(expected)||!/^Bearer [a-f0-9]{64}$/.test(supplied)||!timingSafeEqual(Buffer.from(supplied.slice(7)),Buffer.from(expected))||req.method!=='POST')return new Response('Not found',{status:404});
 const u=new URL(req.url);
 if(u.search||req.headers.get('content-length')!=='0'&&req.body!==null)return new Response('Not found',{status:404});
 try{return Response.json(await runtime.dispatch(env,u.pathname));}
 catch{return Response.json({status:'APP511_MULTI_QA_HOLD',releaseAllowed:false},{status:409});}
}};
