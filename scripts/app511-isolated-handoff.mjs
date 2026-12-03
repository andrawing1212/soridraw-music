// QA-only reference for the APP511 legacy drain authority port.
// Synthetic records only; no Cloudflare clients, secrets or deployment paths.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const hold=(ok,reason)=>{if(!ok)throw Error('HOLD_'+reason);};
// No expiry-based takeover. Every synthetic effect checks the current
// fencing epoch INSIDE the same SQLite transaction as its receipt.
export function openFixture(file,seed){
 const db=new DatabaseSync(file);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS fixture (id INTEGER PRIMARY KEY CHECK(id=1), state TEXT NOT NULL)');
 const read=()=>JSON.parse(db.prepare('SELECT state FROM fixture WHERE id=1').get().state);
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const s=read(),r=fn(s);db.prepare('UPDATE fixture SET state=? WHERE id=1').run(JSON.stringify(s));db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 if(!db.prepare('SELECT 1 FROM fixture WHERE id=1').get()){
  hold(seed&&Array.isArray(seed)&&seed.length>0,'SEED');
  hold(seed.every(x=>typeof x.id==='string'&&typeof x.owner==='string'&&Number.isSafeInteger(x.revision)&&x.revision>=0&&typeof x.delta==='number'&&Number.isSafeInteger(x.delta)),'RECORD');
  hold(new Set(seed.map(x=>x.id)).size===seed.length,'DUPLICATE');
  db.prepare('INSERT INTO fixture VALUES(1,?)').run(JSON.stringify({closed:false,everOn:false,epoch:0,lease:null,pending:seed.map(x=>({id:x.id,owner:x.owner,revision:x.revision,delta:x.delta,digest:hash([x.id,x.owner,x.revision,x.delta]),done:false})),effects:[],total:0}));
 }
 const matching=(s,l)=>l&&s.lease&&l.id===s.lease.id&&l.epoch===s.lease.epoch&&l.owner===s.lease.owner;
 const verify=(s,l)=>{hold(s.closed&&!s.everOn&&matching(s,l),'STALE_LEASE');};
 return {
  snapshot:read,close:()=>db.close(),
  // Closure in this fixture represents only its own synthetic admission gate.
  fence:()=>tx(s=>{hold(!s.everOn,'ON');s.closed=true;}),
  admit:()=>{hold(!read().closed,'INGRESS_CLOSED');},
  acquire:async owner=>tx(s=>{if(!s.closed||s.everOn||s.lease||!s.pending.some(p=>p.owner===owner&&!p.done))return null;const l={epoch:++s.epoch,owner,id:hash([s.epoch,owner])};s.lease=l;return l;}),
  // An exact synthetic effect and receipt are atomic in this fixture database.
  // Real D1/R2/DO cross-store ownership is NOT established by this transaction.
  apply:(l,id)=>tx(s=>{verify(s,l);const p=s.pending.find(x=>x.id===id);hold(p&&p.owner===l.owner,'OWNER');const old=s.effects.find(x=>x.id===id);if(old){hold(old.digest===p.digest,'RECEIPT');return old;}hold(!p.done,'MISSING_EFFECT');const receipt={id,digest:p.digest};s.total+=p.delta;s.effects.push(receipt);return receipt;}),
  settle:(l,receipt)=>tx(s=>{verify(s,l);const p=s.pending.find(x=>x.id===receipt?.id);hold(p&&p.owner===l.owner&&p.digest===receipt.digest&&s.effects.some(x=>x.id===p.id&&x.digest===p.digest),'UNPROVEN_EFFECT');p.done=true;}),
  // An old alarm's return alone does not prove settlement. Keep unknown lease.
  release:async l=>tx(s=>{verify(s,l);if(s.pending.some(p=>p.owner===l.owner&&!p.done))return false;s.lease=null;return true;}),
  // Fixture-only resume: the old lease is fenced atomically against every
  // synthetic effect. Never use this as proof for external D1/R2 side effects.
  resumeFixtureLease:()=>tx(s=>{const old=s.lease;hold(old&&s.closed&&!s.everOn,'NO_RECOVERY');const l={epoch:++s.epoch,owner:old.owner,id:hash([s.epoch,old.owner])};s.lease=l;return l;}),
  // Recovery may settle only already committed exact effects. No guessing,
  // replaying unknown operations or releasing authority on a clock timeout.
  recoverCommitted:()=>tx(s=>{const l=s.lease;hold(l&&s.closed&&!s.everOn,'NO_RECOVERY');const remaining=s.pending.filter(p=>p.owner===l.owner&&!p.done);if(!remaining.every(p=>s.effects.some(x=>x.id===p.id&&x.digest===p.digest)))return false;for(const p of remaining)p.done=true;s.lease=null;return true;}),
  markOnIntent:()=>tx(s=>{hold(s.closed&&!s.lease&&s.pending.every(p=>p.done&&s.effects.some(x=>x.id===p.id&&x.digest===p.digest)),'DRAIN_INCOMPLETE');s.everOn=true;}),
  rollbackTarget:()=>read().everOn?'COMPATIBLE_OFF_FENCED':'OLD_VERSION_ONLY_WITH_EXTERNAL_APPROVAL',
  reopenLegacy:()=>tx(s=>{hold(!s.everOn&&!s.lease,'UNSAFE_REOPEN');s.closed=false;})
 };
}
export async function verifyIsolatedHandoff(){
 const dir=mkdtempSync(join(tmpdir(),'app511-handoff-'));const file=join(dir,'fixture.sqlite');let a,b;
 try{
  a=openFixture(file,[{id:'accepted-1',owner:'A',revision:1,delta:2},{id:'accepted-2',owner:'B',revision:2,delta:-1},{id:'accepted-3',owner:'B',revision:3,delta:4}]);
  assert.equal(await a.acquire('A'),null);a.fence();assert.throws(()=>a.admit(),/INGRESS_CLOSED/);
  const l=await a.acquire('A');b=openFixture(file);assert.equal(await b.acquire('B'),null);
  assert.throws(()=>a.apply(l,'accepted-2'),/OWNER/);assert.throws(()=>a.settle(l,{id:'accepted-1',digest:'wrong'}),/UNPROVEN_EFFECT/);
  assert.equal(await a.release(l),false);assert.equal(a.recoverCommitted(),false);assert.throws(()=>a.markOnIntent(),/DRAIN_INCOMPLETE/);assert.throws(()=>a.reopenLegacy(),/UNSAFE_REOPEN/);
  const receipt=a.apply(l,'accepted-1');assert.deepEqual(a.apply(l,'accepted-1'),receipt);assert.equal(a.snapshot().total,2);
  // Simulate lost ACK and restart after the effect committed but before settle.
  a.close();b.close();b=null;a=openFixture(file);assert.equal(await a.acquire('B'),null);assert.equal(a.recoverCommitted(),true);assert.equal(a.snapshot().total,2);assert.throws(()=>a.apply(l,'accepted-1'),/STALE_LEASE/);
  assert.throws(()=>a.markOnIntent(),/DRAIN_INCOMPLETE/);assert.equal(a.rollbackTarget(),'OLD_VERSION_ONLY_WITH_EXTERNAL_APPROVAL');
  const l2=await a.acquire('B');a.apply(l2,'accepted-2');a.close();a=openFixture(file);assert.equal(a.recoverCommitted(),false);const l3=a.resumeFixtureLease();assert.throws(()=>a.apply(l2,'accepted-3'),/STALE_LEASE/);a.settle(l3,a.apply(l3,'accepted-2'));a.settle(l3,a.apply(l3,'accepted-3'));assert.equal(await a.release(l3),true);assert.equal(a.snapshot().total,5);assert.equal(a.snapshot().effects.length,3);
  a.reopenLegacy();a.admit();a.fence();
  a.markOnIntent();a.close();a=openFixture(file);assert.equal(a.rollbackTarget(),'COMPATIBLE_OFF_FENCED');assert.throws(()=>a.reopenLegacy(),/UNSAFE_REOPEN/);assert.equal(await a.acquire('B'),null);
  console.log('APP511_ISOLATED_HANDOFF_SQLITE_RESTART_LOST_ACK_FENCE_ROLLBACK=PASS; LIVE_AUTHORITY=NOT_IMPLEMENTED; RELEASE=HOLD');
 }finally{a?.close();b?.close();rmSync(dir,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await verifyIsolatedHandoff();
