import test from 'node:test';
import assert from 'node:assert/strict';
import {createMusicNoteCanonicalEvidenceVerifierP0} from '../functions/src/musicNoteCanonicalEvidenceVerifierP0.ts';
const ticket={uid:'owner',sourceId:'song',operationId:'operation-1',target:'public',epoch:5,expectedEpoch:4};
const proof={uid:ticket.uid,sourceId:ticket.sourceId,operationId:ticket.operationId,epoch:ticket.epoch,target:ticket.target,outcome:'committed'};
const original=()=>({
 journal:{scope:'shared',complete:true,localAcknowledged:true,projectedVersion:101,claim:{
   attemptId:'operation-1',ownerUid:'owner',sourceId:'song',trackId:'track-1',version:101,deadline:131,
   noteFenceTicketP0:ticket}},
 primary:{status:'committed',row:{id:'track-1',owner_uid:'owner',source_id:'song',source_type:'music_note',updated_at:101,is_public:1,status:'published'}},
 owner:{etag:'etag-owner',value:{states:{song:{trackId:'track-1',status:'public',publicationVersion103:101}},publicationProjection103:{generation:'generation_1',revision:7}}},
 profile:{etag:'etag-profile',value:{publicationProjection103:{generation:'generation_1',revision:7}}}
});
function setup(change){const v=original();change?.(v);const calls=[];const readers={
 async readJournal(){calls.push('DO');return v.journal},
 async observePrimary(){calls.push('D1');return v.primary},
 async readOwner(){calls.push('R2-owner');return v.owner},
 async readProfile(){calls.push('R2-profile');return v.profile}};
 return {run:createMusicNoteCanonicalEvidenceVerifierP0({enabled:true,readers}),calls,readers};}
const rejects=async(f,overrides)=>assert.rejects(f.run(overrides?.ticket??ticket,overrides?.proof??proof),/FENCE_ACK_UNKNOWN/);
test('verified exact shared journal + primary D1 + two R2 receipts',async()=>{const x=setup();assert.deepEqual(await x.run(ticket,proof),proof);assert.deepEqual(x.calls,['DO','D1','R2-owner','R2-profile'])});
test('OFF or unbound reader fails before any remote read',async()=>{const x=setup();for(const args of [{enabled:false,readers:x.readers},{enabled:true,readers:{readJournal:x.readers.readJournal}}])await assert.rejects(createMusicNoteCanonicalEvidenceVerifierP0(args)(ticket,proof),/FENCE_UNAVAILABLE/);assert.equal(x.calls.length,0)});
test('sender assertion is not an independent observation',async()=>{const x=setup(v=>{v.primary.status='pending'});await rejects(x);assert.deepEqual(x.calls,['DO','D1'])});
test('private/public and exact operation/epoch must match journal ticket',async()=>{for(const change of [v=>v.journal.claim.noteFenceTicketP0={...ticket,epoch:6},v=>v.journal.claim.attemptId='another',v=>v.journal.claim.ownerUid='other',v=>v.journal.scope='local',v=>v.journal.localAcknowledged=false])await rejects(setup(change))});
test('D1 superseded or foreign owner or status mismatch fails',async()=>{for(const change of [v=>v.primary.row.updated_at=102,v=>v.primary.row.owner_uid='other',v=>v.primary.row.source_type='different',v=>v.primary.status='superseded',v=>v.primary.row.is_public=0])await rejects(setup(change))});
test('R2 object must have actual etag and same version/generation',async()=>{for(const change of [v=>v.owner.etag='',v=>v.profile.etag='',v=>v.owner.value.states.song.publicationVersion103=100,v=>v.profile.value.publicationProjection103.generation='other',v=>v.profile.value.publicationProjection103.revision=6,v=>v.owner.value.states.song.status='private'])await rejects(setup(change))});
test('missing reader throws rather than inferring success',async()=>{const x=setup();x.readers.readProfile=async()=>{throw Error('R2_DOWN')};await assert.rejects(x.run(ticket,proof),/FENCE_ACK_UNKNOWN/)});
test('definitively-unsent is deliberately unsupported without authoritative nonmutation source',async()=>{const x=setup();await rejects(x,{proof:{...proof,outcome:'definitively-unsent'}});assert.equal(x.calls.length,0)});
test('different proof identity, invalid epoch and target never read remote stores',async()=>{for(const x of [setup(),setup(),setup()]){await rejects(x,{proof:{...proof,operationId:'wrong'}});await rejects(x,{ticket:{...ticket,epoch:6}});await rejects(x,{ticket:{...ticket,target:'other'}});assert.equal(x.calls.length,0)}});
test('valid private outcome uses the existing D1 private status and R2 private projection',async()=>{const t={...ticket,target:'private'};const p={...proof,target:'private'};const x=setup(v=>{v.journal.claim.noteFenceTicketP0=t;v.primary.row.is_public=0;v.primary.row.status='unpublished';v.owner.value.states.song.status='private'});assert.deepEqual(await x.run(t,p),p)});
