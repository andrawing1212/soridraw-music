import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fixture} from './verify-app511-isolated-handoff-controller.mjs';
import {createLegacyHandoffReader511} from './app511-handoff-evidence-reader.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex'),hash=v=>sha(JSON.stringify(v));
const f=fixture(new Map()),fenceId=sha('durable fence'),owner='d'.repeat(64);
const {attempt,digest:planDigest}=f;
const grant={kind:'global-like-user-wave075',owner,attempt,planDigest,fenceId,cutoff:1000,from:[0,''],rows:[[101,'C']],signalWindowId:'00000000-0000-4000-8000-000000000512',signalDeadline:1700080499000};
const identity=hash([attempt,planDigest,fenceId,owner,grant.cutoff,grant.from,grant.rows]),rowsDigest=sha('exact input queue');
const projection=[{trackId:'song',ownerUid:'owner',likeCount:2}];
const effects=[{bucket:'shared',key:'fixture-card',digest:sha('exact object')}];
const projectionProof=hash(effects.map(e=>[e.bucket,e.key,e.digest]));
const claim={windowId:grant.signalWindowId,releaseToken:'stage416-public-'+grant.signalWindowId,deadlineAtMs:grant.signalDeadline,rows:[{trackId:'song',ownerUid:'owner'}]};
const claimDigest=hash({...claim,manifest416:null}),effect=hash([identity,projectionProof,claimDigest]);
const journals={
 'app511-owned-user-wave075':{identity,phase:'D1_SETTLED_PROJECTION_PENDING',from:grant.from,to:grant.rows.at(-1),rowsDigest,projection},
 'app511-owned-075-projection':{identity,phase:'R2_VERIFIED_SIGNAL_PENDING',projectionDigest:hash(projection),effects},
 'app511-owned-075-signal':{identity,phase:'SIGNAL_VERIFIED',claim,claimDigest,projectionProof,effect,receiptStatus:'DUPLICATE'},
};
const kinds=['aggregate035-066-069','user075','public-window416-448','track-catalog103','publication103','other-inflight'];
const inventory={attempt,planDigest,fenceId,inventoryClosed:true,externalWritersFenced:true,curatedTickets:[],curatedReceipts:[],scopes:kinds.map(kind=>({kind,inventoryDigest:sha('fixture seal '+kind),work:kind==='user075'?[{identity,obligationDigest:hash([identity,rowsDigest]),grant}]:[]}))};
let allowed=false,inv=structuredClone(inventory),js=structuredClone(journals),reads=0,wrongOwner=false;
const reader=createLegacyHandoffReader511({readSealedInventory:async()=>inv,assertInventoryHeld:async x=>allowed&&x.seal===hash(inv),readOwnerJournal:async x=>{reads++;return {seal:x.seal,owner:wrongOwner?'e'.repeat(64):x.owner,identity:x.identity,journals:structuredClone(js)};}});
assert.throws(()=>createLegacyHandoffReader511({}),/TRUSTED_PORTS_MISSING/);
f.ports.readLegacyHandoff=reader;
await f.start();await f.until('OFF_READY');await f.c.openAdmission(attempt);
const before=f.writes.length;
await assert.rejects(f.step,/INVENTORY_OR_FENCE_UNVERIFIED/);assert.equal(reads,0);
allowed=true;inv.scopes[0].work=[{identity:sha('pending aggregate')}];
// Aggregate is now supported, but an inventory item without its exact grant is not.
await assert.rejects(f.step,/075_GRANT/);assert.equal(reads,0);
inv=structuredClone(inventory);wrongOwner=true;
await assert.rejects(f.step,/JOURNAL_PROVENANCE/);wrongOwner=false;
js['app511-owned-075-signal'].phase='SIGNAL_INTENT';
await assert.rejects(f.step,/075_SIGNAL/);assert.equal(f.writes.length,before);
js=structuredClone(journals);js['app511-owned-075-signal'].effect=sha('forged');
await assert.rejects(f.step,/075_SIGNAL/);assert.equal(f.writes.length,before);
js=structuredClone(journals);await f.step();assert.equal(f.writes.length,before+1);
inv.scopes.find(s=>s.kind==='other-inflight').inventoryDigest=sha('changed inventory');
await assert.rejects(f.step,/LEGACY_HANDOFF_DRIFT/);assert.equal(f.writes.length,before+1);
console.log('APP511_JOURNAL_TO_CONTROLLER_EVIDENCE_READER=PASS; LIVE_INVENTORY_PORT=NOT_CONNECTED; RELEASE=HOLD');
