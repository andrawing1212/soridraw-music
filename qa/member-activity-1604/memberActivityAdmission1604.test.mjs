import { test } from 'node:test';
import assert from 'node:assert/strict';
import admission from '../../functions/src/memberActivityAdmission1604.ts';
const { settleCanonicalNoteChange } = admission;
const snapshot = (path,data) => ({exists:data!==null,ref:{path},data:()=>data});
const change = (before,after,path='favorites/note') => ({id:'event',before:snapshot(path,before),after:snapshot(path,after)});
function db() {
  const records = new Map([['member_usage_v2/u',{mode:'fresh',generatedDelta:0,savedDelta:0}]]);
  const ref=path=>({path,collection:name=>({doc:id=>ref(path+'/'+name+'/'+id)})});
  let transactions=0;
  return {records,count:()=>transactions, collection:name=>({doc:id=>ref(name+'/'+id)}),async runTransaction(fn){
    transactions++;
    const pending=[];
    const result=await fn({get:async r=>({exists:records.has(r.path),data:()=>records.get(r.path)}),update:(r,p)=>pending.push([r.path,{...records.get(r.path),...p}]),create:(r,p)=>pending.push([r.path,p])});
    for(const [k,v] of pending)records.set(k,v);return result;
  }};
}
test('canonical saved note admission deduplicates same delivery without persisting creative content',async()=>{
 const d=db(), e=change(null,{uid:'u',saved:true,title:'synthetic private text'});
 assert.equal(await settleCanonicalNoteChange(d,e),'applied');
 assert.equal(await settleCanonicalNoteChange(d,e),'duplicate');
 assert.equal(d.records.get('member_usage_v2/u').savedDelta,1);
 assert.ok(!JSON.stringify([...d.records]).includes('synthetic private text'));
});
test('wrong collection, changed owner, missing owner, mismatched path fail before database reads',async()=>{
 const d=db();
 for(const e of [change(null,{uid:'u'},'users/u'),change({uid:'u'},{uid:'v'}),change(null,{saved:true}),{...change(null,{uid:'u'}),before:snapshot('favorites/other',null)}]) await assert.rejects(settleCanonicalNoteChange(d,e));
 assert.equal(d.count(),0);
});
test('metadata-only edit is zero work, distinct document path does not collide',async()=>{
 const d=db();
 assert.equal(await settleCanonicalNoteChange(d,change({uid:'u',title:'a'},{uid:'u',title:'b'})),'unchanged');
 assert.equal(d.count(),0);
 await settleCanonicalNoteChange(d,change(null,{uid:'u'},'favorites/a'));
 await settleCanonicalNoteChange(d,change(null,{uid:'u'},'favorites/b'));
 assert.equal(d.records.get('member_usage_v2/u').savedDelta,2);
});
