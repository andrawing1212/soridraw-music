// Isolated integration harness adapted from the existing controller fixture.
// No live transport, credentials, deployment or product data. Mock provider
// state remains in memory; SQLite controller and handoff journals are reopened.
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createController511,makeVersionPayload511,verifyVersion511} from './app511-worker-release-controller.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const N=['soridraw-explore-preview','soridraw-explore-api'],F='SORIDRAW_CATALOG_ALL_WRITERS_READY_103',A='EXPLORE_CATALOG_WRITER_103';
const copy=structuredClone;
export function fixture(journals){
 let serial=100,failSmoke=false,loseAck=false,concurrent=false,mutateReadback=false,allow=true,preconditions=true,authority=true,proof=null,ack=null,source='a'.repeat(40);
 let lock=false,writes=[],versions=new Map(),live=new Map(),fenceHeld=true,fenceId=sha('durable fence'),crashSmoke=false,smokeCalls=0;
 const mods={},runtime={compatibility_date:'2026-08-28',compatibility_flags:['nodejs_compat'],usage_model:'standard'};
 const target=i=>{
  const name=N[i],id=uid(i+1),entry=i?'entry.mjs':'owner-follow-entry-607.mjs';
  const original=[{name:entry,source:'export default {}'},{name:'core.mjs',source:'old'}];
  const next=original.map(x=>x.name==='core.mjs'?{...x,source:'new'}:x).concat([{name:'app511/recovery.mjs',source:'new recovery'}]);
  const hashes=arr=>arr.map(x=>({name:x.name,sha256:sha(x.source)})).sort((a,b)=>a.name.localeCompare(b.name));
  const b=[{name:'DB',type:'d1',id:'shared'},{name:'PROFILE_MEDIA',type:'r2_bucket',bucket_name:'shared'},{name:'SECRET',type:'secret_text'}];
  const schedules=i?[]:['37 * * * *'];
  const snap={version:id,deployment:uid(10+i),bindings:b,runtime,modules:hashes(original),schedules};
  versions.set(name+id,copy(snap));live.set(name,copy(snap));mods[name]=next;
  return {worker:name,entry,core:'core.mjs',activeVersion:id,compatibilityDate:runtime.compatibility_date,compatibilityFlags:runtime.compatibility_flags,
   proposedBindings:[...b.map(x=>({name:x.name,type:'inherit',version_id:id})),{name:A,type:'durable_object_namespace',namespace_id:'same'}],originalModules:hashes(original),candidateModules:hashes(next),schedules,admission:'OFF',rollback:{previousVersion:id,oldVersionAllowedOnlyBeforeAdmissionEverOpened:true,requiresOwnedActiveVersion:true}};
 };
 const plan={schema:511,sourceSha:source,preview:target(0),production:target(1),mode:'PREPARATION_ONLY',releaseAllowed:false,approval:null};
 const digest=sha(JSON.stringify(plan)),attempt=uid(50);
 const ports={
  readJournal:async id=>copy(journals.get(id)??null),
  compareAndSwapJournal:async(id,rev,next)=>{if((journals.get(id)?.revision??null)!==rev)return false;journals.set(id,copy(next));return true;},
  observeLive:async n=>copy(live.get(n)),observeVersion:async(n,id)=>copy(versions.get(n+id)),
  readSourceHead:async()=>source,
  verifyApproval:async x=>allow?{...x,verified:true,evidenceDigest:sha('review '+x.phase),approvalId:sha('approval '+x.phase)}:null,
  verifyPreconditions:async()=>preconditions,
  readAdmissionFence:async x=>({...x,verified:true,held:fenceHeld,id:fenceId}),
  acquireAuthority:async()=>{if(lock||!authority)return null;lock=true;return 'lease';},
  assertAuthority:async()=>lock&&authority,
  releaseAuthority:async()=>{lock=false;},
  stage:async({command:c,payload})=>{
   assert(lock);assert.equal(journals.get(attempt).pending.operationId,c.operationId);
   const base=live.get(c.worker),id=uid(serial++);
   const bindings=payload.bindings.map(x=>x.type==='inherit'?versions.get(c.worker+x.version_id).bindings.find(b=>b.name===x.name):x);
   const snap={version:id,bindings,runtime:copy(base.runtime),schedules:base.schedules,modules:payload.modules.map(x=>({name:x.name,sha256:sha(Buffer.from(x.content_base64,'base64'))}))};
   if(mutateReadback)snap.bindings.push({name:'UNEXPECTED',type:'plain_text',text:'x'});
   versions.set(c.worker+id,copy(snap));writes.push(c);
   ack={kind:c.kind,operationId:c.operationId,worker:c.worker,version:id};
   if(loseAck)throw Error('lost stage response');return copy(ack);
  },
  activate:async({command:c,expectedLive})=>{
   assert(lock);assert.equal(journals.get(attempt).pending.operationId,c.operationId);
   assert.equal(live.get(c.worker).deployment,expectedLive.deployment);
   const snap=copy(versions.get(c.worker+c.version));snap.deployment=uid(serial++);
   live.set(c.worker,snap);writes.push(c);
   ack={kind:c.kind,operationId:c.operationId,worker:c.worker,version:c.version,deployment:snap.deployment};
   if(concurrent)live.get(c.worker).deployment=uid(serial++);
   if(loseAck)throw Error('lost activation response');return copy(ack);
  },
  smoke:async()=>{smokeCalls++;if(crashSmoke)throw Error('smoke interrupted');return !failSmoke;},
  proveOperationAck:async()=>proof?{verified:true,operationId:ack.operationId,ack:copy(ack)}:null,
 };
 const c=createController511({plan,digest,ports,fixture:true});
 const step=()=>c.advance(attempt,mods),start=()=>c.start(attempt),state=()=>ports.readJournal(attempt);
 const until=async status=>{for(let i=0;i<12;i++){if((await state()).status===status)return;await step();}assert.fail('state not reached '+status);};
 return {c,ports,plan,digest,attempt,mods,step,start,state,until,writes,live,versions,smokeCalls:()=>smokeCalls,set:o=>{if('fenceHeld'in o)fenceHeld=o.fenceHeld;if('fenceId'in o)fenceId=o.fenceId;if('crashSmoke'in o)crashSmoke=o.crashSmoke;if('allow'in o)allow=o.allow;if('authority'in o)authority=o.authority;if('preconditions'in o)preconditions=o.preconditions;if('failSmoke'in o)failSmoke=o.failSmoke;if('loseAck'in o)loseAck=o.loseAck;if('concurrent'in o)concurrent=o.concurrent;if('mutateReadback'in o)mutateReadback=o.mutateReadback;if('proof'in o)proof=o.proof;if('source'in o)source=o.source;}};
}

import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openFixture} from './app511-isolated-handoff.mjs';

function integration(dir){
 const file=join(dir,'controller.sqlite'),handoffFile=join(dir,'handoff.sqlite');
 let db,ledger;
 const seed=[{id:'accepted-1',owner:'A',revision:1,delta:2}];
 function open(){
  db=new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS journal (id TEXT PRIMARY KEY, value TEXT NOT NULL)');
  ledger=openFixture(handoffFile,seed);
 }
 open();
 const journal={
  get(id){const row=db.prepare('SELECT value FROM journal WHERE id=?').get(id);return row?JSON.parse(row.value):undefined;},
  set(id,value){db.prepare('INSERT INTO journal VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value').run(id,JSON.stringify(value));}
 };
 const f=fixture(journal),base=f.ports;
 let c,failAfterMark=false,denyProof=false;
 const ready=()=>{const s=ledger.snapshot();return s.closed&&!s.lease&&s.pending.every(p=>p.done&&s.effects.some(e=>e.id===p.id&&e.digest===p.digest));};
 const disagreement=()=>ledger.snapshot().everOn&&journal.get(f.attempt)?.everOnIntent!==true;
 const id=sha(JSON.stringify([f.attempt,f.digest,seed]));
 const ports={...base,
  verifyPreconditions:async x=>{
   if(disagreement())return false;
   if(x.phase==='ADMISSION_ON'||ledger.snapshot().everOn||journal.get(f.attempt)?.fenceId)return ready();
   return true;
  },
  readAdmissionFence:async x=>({...x,id,held:ready(),verified:ready()&&!disagreement()}),
  compareAndSwapJournal:async(id,rev,next)=>{
   db.exec('BEGIN IMMEDIATE');
   try{
    const current=journal.get(id);
    if((current?.revision??null)!==rev){db.exec('ROLLBACK');return false;}
    if(next.everOnIntent&&!current?.everOnIntent){
     // Conservatively persist ON risk BEFORE the controller journal CAS.
     // Crash between databases => HOLD, never assume the old binary is safe.
     assert(ready());ledger.markOnIntent();
     if(failAfterMark)throw Error('fixture crash between durable journals');
    }
    journal.set(id,next);db.exec('COMMIT');return true;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  activate:async args=>{
   const command=args.command;
   assert(!disagreement(),'JOURNAL_DISAGREEMENT');
   if(ledger.snapshot().everOn){
    assert(ready(),'HANDOFF_FENCE_LOST');
    const target=command.worker===f.plan.preview.worker?f.plan.preview:f.plan.production;
    assert.notEqual(command.version,target.activeVersion,'UNSAFE_OLD_ROLLBACK');
   }
   if(command.admission==='ON')assert(ledger.snapshot().everOn&&ready(),'ON_WITHOUT_DRAIN');
   return base.activate(args);
  },
  proveOperationAck:async args=>denyProof?null:base.proveOperationAck(args)
 };
 function newController(){c=createController511({plan:f.plan,digest:f.digest,ports,fixture:true});}
 newController();
 const step=()=>c.advance(f.attempt,f.mods);
 const state=()=>journal.get(f.attempt);
 async function until(status){for(let n=0;n<12;n++){if(state().status===status)return;await step();}assert.fail('state not reached '+status);}
 return {f,state,step,until,get c(){return c;},get ledger(){return ledger;},
  restart(){ledger.close();db.close();open();newController();},
  setCrash(v){failAfterMark=v;},setDenyProof(v){denyProof=v;},
  close(){ledger.close();db.close();}
 };
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
const root=mkdtempSync(join(tmpdir(),'app511-controller-handoff-'));
let x;
try{
 const {mkdirSync}=await import('node:fs');
 const fresh=n=>{const dir=join(root,n);mkdirSync(dir);return integration(dir);};
 x=fresh('on-ack-loss');
 await x.c.start(x.f.attempt);await x.until('OFF_READY');
 x.ledger.fence();const lease=await x.ledger.acquire('A');
 await x.c.openAdmission(x.f.attempt);
 await assert.rejects(x.step,/PRECONDITIONS/);assert.equal(x.f.writes.length,4);
 const receipt=x.ledger.apply(lease,'accepted-1');
 x.restart();assert.equal(x.ledger.recoverCommitted(),true);
 assert.equal(x.ledger.snapshot().total,2);
 assert.equal(x.ledger.snapshot().effects.length,1);
 // Only the new integration boundary is exercised; the controller itself
 // is unchanged. ON staging must not mark old code unsafe yet.
 await x.step();await x.step();assert.equal(x.ledger.snapshot().everOn,false);
 x.f.set({loseAck:true});await assert.rejects(x.step,/lost activation/);
 assert.equal(x.state().everOnIntent,true);assert.equal(x.ledger.snapshot().everOn,true);
 x.restart();const writes=x.f.writes.length;
 await assert.rejects(x.step,/PENDING_OR_UNKNOWN/);
 x.setDenyProof(true);await assert.rejects(()=>x.c.reconcileUnknown(x.f.attempt),/UNKNOWN_ACK_HOLD/);
 assert.equal(x.f.writes.length,writes);
 x.setDenyProof(false);x.f.set({loseAck:false,proof:true});
 await x.c.reconcileUnknown(x.f.attempt);await x.until('RECOVERED_FENCED');
 assert(x.state().targets.every(t=>t.live.version===t.off.version&&t.live.version!==t.baseline.version));
 assert.equal(x.ledger.snapshot().total,2);
 assert.throws(()=>x.ledger.reopenLegacy(),/UNSAFE_REOPEN/);
 x.close();x=null;
 console.log('APP511_HANDOFF_CONTROLLER_PENDING_BLOCK_LOST_ACK_REOPEN_COMPATIBLE_RECOVERY=PASS');

 x=fresh('cross-journal-crash');await x.c.start(x.f.attempt);await x.until('OFF_READY');
 x.ledger.fence();const l=await x.ledger.acquire('A');x.ledger.settle(l,x.ledger.apply(l,'accepted-1'));await x.ledger.release(l);
 await x.c.openAdmission(x.f.attempt);await x.step();await x.step();
 const n=x.f.writes.length;x.setCrash(true);
 await assert.rejects(x.step,/fixture crash between durable journals/);
 assert.equal(x.ledger.snapshot().everOn,true);assert.equal(x.state().everOnIntent,false);
 x.restart();x.setCrash(false);
 await assert.rejects(x.step,/PRECONDITIONS/);
 await x.c.requestRecovery(x.f.attempt);await assert.rejects(x.step,/PRECONDITIONS/);
 assert.equal(x.f.writes.length,n);assert.throws(()=>x.ledger.reopenLegacy(),/UNSAFE_REOPEN/);
 console.log('APP511_HANDOFF_CONTROLLER_CROSS_JOURNAL_CRASH_FAIL_CLOSED=PASS');
 console.log('SYNTHETIC_PROVIDER_ONLY=TRUE; LIVE_AUTHORITY=NOT_IMPLEMENTED; RELEASE=HOLD');
}finally{x?.close();rmSync(root,{recursive:true,force:true});}
}
