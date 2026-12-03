// Direct regression for the new receipt-set continuity guard. No cloud.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fixture} from './verify-app511-isolated-handoff-controller.mjs';
import {createController511} from './app511-worker-release-controller.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const f=fixture(new Map());
const fenceId=sha('durable fence');
const tickets=[{owner:'a'.repeat(64),generation:1},{owner:'b'.repeat(64),generation:2}];
const receipts=tickets.map((t,i)=>({identity:JSON.stringify([f.attempt,f.digest,fenceId,t.owner,t.generation]),effect:sha('effect '+i),done:true}));
const exact={attempt:f.attempt,planDigest:f.digest,fenceId,inventoryClosed:true,externalWritersFenced:true,otherWorkSettled:true,curatedTickets:tickets,receipts};
let proof=structuredClone(exact),reads=0,changeOnRead=false;
f.ports.readLegacyHandoff=async()=>{reads++;return structuredClone(changeOnRead&&reads>1?{...exact,curatedTickets:[],receipts:[]}:proof);};
await f.start();await f.until('OFF_READY');await f.c.openAdmission(f.attempt);
await f.step();assert.equal(f.writes.length,5);
const pinned=(await f.state()).legacyHandoffDigest;assert.match(pinned,/^[a-f0-9]{64}$/);
const restarted=createController511({plan:f.plan,digest:f.digest,ports:f.ports,fixture:true});
const step=()=>restarted.advance(f.attempt,f.mods);
proof={...exact,curatedTickets:[],receipts:[]};await assert.rejects(step,/LEGACY_HANDOFF_DRIFT/);assert.equal(f.writes.length,5);
proof={...exact,receipts:receipts.map((x,i)=>i?x:{...x,effect:sha('changed')})};await assert.rejects(step,/LEGACY_HANDOFF_DRIFT/);assert.equal(f.writes.length,5);
proof={...exact,curatedTickets:[...tickets].reverse(),receipts:[...receipts].reverse()};
await step();assert.equal(f.writes.length,6);assert.equal((await f.state()).legacyHandoffDigest,pinned);
// Drift between the first precondition and the provider mutation must stop
// even after the controller has persisted an activation intent.
reads=0;changeOnRead=true;await assert.rejects(step,/LEGACY_HANDOFF_DRIFT/);
assert.equal(f.writes.length,6);assert.equal((await f.state()).everOnIntent,true);
assert((await f.state()).pending);assert.equal((await f.state()).legacyHandoffDigest,pinned);
await assert.rejects(step,/PENDING_OR_UNKNOWN/);
console.log('APP511_HANDOFF_PROOF_CONTINUITY_REORDER_DRIFT_AND_PRE_MUTATION=PASS');
console.log('LIVE_AUTHORITY=NOT_IMPLEMENTED; RELEASE=HOLD');
