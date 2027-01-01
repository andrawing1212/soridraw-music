import assert from 'node:assert/strict';
import test from 'node:test';
import { activityNoteIsActive, deriveTrustedActivity, settleTrustedMemberActivity } from '../../functions/src/memberActivityLedger1604.ts';
import { isMusicNoteItemActive } from '../../src/lib/musicNoteSavedState.ts';
const uid = 'synthetic';
const event = (id, before, after, owner = uid) => ({kind:'note', id, uid:owner, before, after});
const saved = {uid,saved:true};
const pathFor = uid => 'member_usage_v2/' + uid;
function database() {
  const records = new Map();
  let chain = Promise.resolve(), abort = false, reads=0,writes=0;
  const ref = path => ({path,collection: name=>({doc:id=>ref(path+'/'+name+'/'+id)})});
  return {
    records,
    counts:()=>({reads,writes}),
    abortNext:()=>{abort=true;},
    collection:name=>({doc:id=>ref(name+'/'+id)}),
    runTransaction(fn) {
      const job=chain.then(async()=>{
        const pending=[];
        const result=await fn({
          get:async r=>{reads++;return {exists:records.has(r.path),data:()=>records.get(r.path)};},
          update:(r,patch)=>pending.push([r.path,{...records.get(r.path),...patch}]),
          create:(r,value)=>{assert.ok(!records.has(r.path));pending.push([r.path,value]);}
        });
        if(abort){abort=false;throw new Error('aborted');}
        for(const [p,v] of pending){records.set(p,v);writes++;}
        return result;
      });
      chain=job.catch(()=>{});
      return job;
    },
  };
}
const baseline = mode=>({mode,generatedDelta:0,savedDelta:0});
test('same active note classifier across current/legacy flags and shared notes',()=>{
  const cases=[null,saved,{uid},{...saved,sharedReadOnly:true},{...saved,hidden:true},{...saved,favoriteHidden:true},{...saved,trashedAt:10},{...saved,deletedAt:10},{...saved,saved:false},{...saved,favoriteRemoved:true},{uid,unlikedAt:1},{uid,unsavedAt:1},{...saved,favoriteRemovedAt:1}];
  for(const value of cases) assert.equal(activityNoteIsActive(value),isMusicNoteItemActive(value));
});
test('transaction attempts atomic aggregate + receipt, abort/retry and duplicates',async()=>{
  const db=database();db.records.set(pathFor(uid),baseline('fresh'));const e=event('one',null,saved);
  db.abortNext();await assert.rejects(settleTrustedMemberActivity(db,e),/aborted/);
  assert.equal(db.records.size,1);assert.equal(db.records.get(pathFor(uid)).savedDelta,0);
  assert.deepEqual(await Promise.all([settleTrustedMemberActivity(db,e),settleTrustedMemberActivity(db,e)]),['applied','duplicate']);
  assert.equal(db.records.get(pathFor(uid)).savedDelta,1);assert.equal(db.counts().writes,2);
  const receipt=[...db.records.entries()].find(([k])=>k.includes('/receipts/'))[1];
  assert.deepEqual(Object.keys(receipt),['fingerprint']);
});
test('same event identity different payload is a conflict, missing ledger rejects',async()=>{
  const db=database();
  await assert.rejects(settleTrustedMemberActivity(db,event('one',null,saved)),/not initialized/);
  assert.equal(db.records.size,0);
  db.records.set(pathFor(uid),baseline('legacy'));
  await settleTrustedMemberActivity(db,event('one',null,saved));
  await assert.rejects(settleTrustedMemberActivity(db,event('one',saved,null)),/conflict/);
  assert.equal(db.records.get(pathFor(uid)).savedDelta,1);
  assert.equal(db.records.get(pathFor(uid)).mode,'legacy');
});
test('receipt namespace per uid; immutable generation ids normalized; no note contents stored',async()=>{
  const db=database();db.records.set(pathFor(uid),baseline('fresh'));db.records.set(pathFor('other'),baseline('fresh'));
  const a={kind:'generation',uid,id:'batch',confirmedResultIds:['b','a','a']};
  assert.equal(await settleTrustedMemberActivity(db,a),'applied');
  assert.equal(await settleTrustedMemberActivity(db,{...a,confirmedResultIds:['a','b']}),'duplicate');
  await assert.rejects(settleTrustedMemberActivity(db,{...a,confirmedResultIds:['a','c']}),/conflict/);
  assert.equal(await settleTrustedMemberActivity(db,{...a,uid:'other'}),'applied');
  assert.equal(db.records.get(pathFor(uid)).generatedDelta,2);
  assert.equal(db.records.get(pathFor('other')).generatedDelta,2);
  assert.equal(deriveTrustedActivity(event('some/id',null,saved)).receiptId.length,64);
});
test('out-of-order canonical delete/create converges without clamp; edit is zero reads/writes',async()=>{
  const db=database();db.records.set(pathFor(uid),baseline('fresh'));
  await settleTrustedMemberActivity(db,event('delete',saved,null));assert.equal(db.records.get(pathFor(uid)).savedDelta,-1);
  await settleTrustedMemberActivity(db,event('create',null,saved));assert.equal(db.records.get(pathFor(uid)).savedDelta,0);
  const before=db.counts();
  assert.equal(await settleTrustedMemberActivity(db,event('edit',saved,{...saved,title:'changed'})),'unchanged');
  assert.deepEqual(db.counts(),before);
});
