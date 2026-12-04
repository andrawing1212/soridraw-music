import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPhaseRunner511} from './app511-release-execution-ports.mjs';
const {plan,digest}=JSON.parse(readFileSync(new URL('./app511-pinned-release-plan.json',import.meta.url)));
const attempt='12345678-1234-4234-8234-123456789abc',fid='f'.repeat(64);
let s=null,events=[],allowed=true,pre=true,fenced=false,recovery=false,phaseCalls=0;
const journal={readJournal:async()=>structuredClone(s)};
const controls={
 verifyApproval:async x=>allowed?{...x,verified:true,evidenceDigest:'1'.repeat(64),approvalId:(x.phase==='COMPATIBLE_OFF'?'2':x.phase==='ADMISSION_ON'?'3':'4').repeat(64)}:null,
 acquireAuthority:async()=>({id:'fixture'}),assertAuthority:async()=>true,verifyPreconditions:async()=>pre,releaseAuthority:async()=>{},
 readAdmissionFence:async()=>fenced?{verified:true,held:true,attempt,planDigest:digest,id:fid}:null,
 readLegacyHandoff:async()=>({attempt,planDigest:digest,fenceId:fid,inventoryClosed:true,externalWritersFenced:true,otherWorkSettled:true,curatedTickets:[],receipts:[],globalWork:{attempt,planDigest:digest,fenceId:fid,scopes:['aggregate035-066-069','user075','public-window416-448','track-catalog103','publication103','other-inflight'].map(kind=>({kind,inventoryDigest:'a'.repeat(64),work:[]})),receipts:[]}})
};
const controller={
 start:async()=>{events.push('start');return s={attempt,planDigest:digest,revision:0,status:'PENDING_APPROVAL',phase:'OFF',pending:null,recovery:false}},
 openAdmission:async()=>{events.push('open');phaseCalls=0;return s={...s,revision:s.revision+1,status:'PENDING_APPROVAL',phase:'ON'}},
 requestRecovery:async()=>{events.push('recover');return s={...s,recovery:true,revision:s.revision+1,status:'RECOVERY_REQUIRED'}},
 advance:async()=>{events.push('advance');phaseCalls++;return s={...s,revision:s.revision+1,status:recovery?'RECOVERY_REQUIRED':s.recovery?'RECOVERED':phaseCalls<5?'IN_PROGRESS':s.phase==='OFF'?'OFF_READY':'ON_READY_FENCED',recovery:recovery||s.recovery}}
};
const run=createPhaseRunner511({plan,digest,journal,controller,reads:{readSourceHead:async()=>plan.sourceSha},controls});
const off=()=>run({attempt,phase:'COMPATIBLE_OFF',modulesByWorker:{}});
const on=()=>run({attempt,phase:'ADMISSION_ON',modulesByWorker:{}});
allowed=false;await assert.rejects(off,/RUNNER_APPROVAL/);allowed=true;
pre=false;await assert.rejects(off,/RUNNER_PRECONDITIONS/);pre=true;
await assert.rejects(on,/RUNNER_OFF_FIRST/);assert.deepEqual(events,[]);
assert.equal((await off()).status,'OFF_READY');assert.deepEqual(events,['start',...Array(5).fill('advance')]);
await off();assert.equal(events.length,6);
await assert.rejects(on,/RUNNER_FENCE/);assert.equal(events.length,6);
fenced=true;assert.equal((await on()).status,'ON_READY_FENCED');assert.equal(events.length,12);
s={...s,pending:{operationId:'unknown'}};await assert.rejects(on,/RUNNER_PENDING_OR_UNKNOWN/);assert.equal(events.length,12);
s=null;events=[];phaseCalls=0;recovery=true;await assert.rejects(off,/RUNNER_SEPARATE_RECOVERY_APPROVAL/);assert.deepEqual(events,['start','advance']);
console.log('APP511_PHASE_RUNNER_APPROVAL_FENCE_BATCH_AND_UNKNOWN_HOLD=PASS; SYNTHETIC_ONLY; CLOUD_WRITES=0');
