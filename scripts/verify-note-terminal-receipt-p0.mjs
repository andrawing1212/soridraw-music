import assert from 'node:assert/strict';
import {test} from 'node:test';
import {drainPublicationRecovery103,settlePublicationRecoveryClaim103,reservePublicationRecovery103} from '../cloudflare/explore-worker/runtime/publication-projection-recovery-103.mjs';
import {publicationRecoveryEnv103,publicationRecoveryName103} from '../cloudflare/explore-worker/runtime/publication-recovery-client-103.mjs';
const key='music-note-publication-recovery-103';
const ticket={uid:'owner',sourceId:'song',operationId:'op',epoch:3,target:'private'};
const claim={attemptId:'op',ownerUid:'owner',sourceId:'song',trackId:'track',version:8,deadline:100,beforePublic:1,noteFenceTicketP0:ticket};
function fixture(){
  const m=new Map([[key,{claim:structuredClone(claim),scope:'shared',complete:true,localAcknowledged:false,projectedVersion:8,proof:{status:'private'}}]]);
  const calls=[];
  const storage={get:async k=>structuredClone(m.get(k)),put:async(k,v)=>m.set(k,structuredClone(v)),delete:async k=>m.delete(k),deleteAlarm:async()=>{},setAlarm:async()=>{},deleteAll:async()=>m.clear(),transaction:async fn=>fn(storage)};
  const row={id:'track',owner_uid:'owner',source_id:'song',source_type:'music_note',updated_at:8,is_public:0,status:'published'};
  const db={prepare:()=>({bind:()=>({first:async()=>{calls.push('primary');return row}})})};
  const callbacks={readFenceProjectionBundlesP0:async()=>({ownerBundle:{states:{song:{trackId:'track',status:'private',publicationVersion103:8}},publicationProjection103:{generation:'g',revision:4}},profileBundle:{publicationProjection103:{generation:'g',revision:4}}}),deliverFenceReceiptP0:async(t,p)=>{calls.push('deliver');return {...p}},notify:async()=>{calls.push('notify')}};
  const drain=()=>drainPublicationRecovery103(storage,db,callbacks,true,20);
  const ns={idFromName:n=>n,get:id=>({fetch:async(url,opts)=>{
    const {scope,claim:c}=JSON.parse(opts.body);
    assert.equal(id,publicationRecoveryName103(scope,c.trackId));
    calls.push(scope);
    if(scope==='local'){const j=m.get(key);if(j)j.localAcknowledged=true;return Response.json({status:'settled'})}
    return Response.json(await settlePublicationRecoveryClaim103(storage,c,scope,drain));
  }})};
  const service=publicationRecoveryEnv103({SORIDRAW_CATALOG_ALL_WRITERS_READY_103:'1',EXPLORE_CATALOG_WRITER_103:ns,EXPLORE_LIKE_BATCH_SCHEDULER:ns}).__SORIDRAW_PUBLICATION_RECOVERY_103;
  return {m,storage,db,row,callbacks,calls,drain,service};
}
test('local settle then exact shared ACK, response replay without local or new D1 read',async()=>{const f=fixture();const [receipt]=await f.service.settle([claim]);assert.equal(receipt.ack.operationId,'op');assert(!f.m.has(key));assert.deepEqual(f.calls,['shared','local','shared','primary','deliver','notify']);f.calls.length=0;assert.deepEqual(await f.service.settle([claim]),[receipt]);assert.deepEqual(f.calls,['shared']);await assert.rejects(reservePublicationRecovery103(f.storage,claim,'shared',20),/PUBLICATION_ALREADY_SETTLED/)});
test('local success without a shared receipt cannot complete',async()=>{const f=fixture();f.callbacks.deliverFenceReceiptP0=async()=>{throw Error('delayed')};await assert.rejects(f.service.settle([claim]),/delayed/);assert(f.m.has(key));assert(!f.m.has(key+':terminal'))});
test('wrong terminal receipt identity never completes or drains a different attempt',async()=>{const f=fixture();await f.service.settle([claim]);f.calls.length=0;const other={...claim,attemptId:'other',noteFenceTicketP0:{...ticket,operationId:'other'}};await assert.rejects(f.service.settle([other]),/TERMINAL_ACK_PENDING/);assert.deepEqual(f.calls,['shared','local','shared']);assert.equal(f.m.get(key+':terminal').ack.operationId,'op')});
test('notify failure preserves trusted ACK and retry does not re-prove superseded row',async()=>{const f=fixture();f.callbacks.notify=async()=>{throw Error('notify lost')};await assert.rejects(f.service.settle([claim]),/notify lost/);assert(f.m.get(key).terminalReceiptP0);f.row.updated_at=9;f.calls.length=0;f.callbacks.notify=async()=>{f.calls.push('notify')};assert.equal((await f.service.settle([claim]))[0].ack.epoch,3);assert.deepEqual(f.calls,['shared','notify'])});
test('legacy missing journal still settles and legacy client returns undefined',async()=>{const f=fixture();f.m.clear();const legacy={...claim,noteFenceTicketP0:undefined};assert.equal(await f.service.settle([legacy]),undefined);assert.deepEqual(f.calls,['shared','local'])});
test('OFF leaves existing environment unchanged',()=>{const env={SORIDRAW_CATALOG_ALL_WRITERS_READY_103:'0'};assert.equal(publicationRecoveryEnv103(env),env)});
