import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {guardedDeadlineExpression448} from './server-active-public-like-cadence-guarded.mjs';
const root=resolve(process.argv[2]);
const path=resolve(root,'cloudflare/explore-worker/runtime/public-like-window-416.mjs');
const src=readFileSync(path,'utf8');
const re=/deadlineAtMs:eventAtMs\+Number\(fallbackMinutes\)\*60_000-\s*\(canonicalIdleCredit448===true&&Number\(fallbackMinutes\)===1\?30_000:0\)/g;
assert.equal([...src.matchAll(re)].length,1);
writeFileSync(path,src.replace(re,'deadlineAtMs:'+guardedDeadlineExpression448));
const w=await import(pathToFileURL(path));
const m=await import(pathToFileURL(resolve(root,'cloudflare/explore-worker/runtime/public-like-manifest-416.mjs')));
const T=1800000000000;
function store(){
 const map=new Map();let alarm=null,writes=0;
 const s={async get(k){return structuredClone(map.get(k))},async put(k,v){writes++;if(typeof k==='string')map.set(k,structuredClone(v));else for(const [key,val] of Object.entries(k))map.set(key,structuredClone(val))},
 async delete(keys){for(const key of Array.isArray(keys)?keys:[keys])map.delete(key)},
 async list({prefix='',limit=1000,startAfter}={}){return new Map([...map.entries()].filter(([k])=>k.startsWith(prefix)&&(!startAfter||k>startAfter)).sort(([a],[b])=>a.localeCompare(b)).slice(0,limit).map(([k,v])=>[k,structuredClone(v)]))},
 async getAlarm(){return alarm},async setAlarm(v){alarm=v},async transaction(f){return f(s)},writes:()=>writes};
 return s;
}
const K=w.PUBLIC_LIKE_WINDOW_KEY_416,opt={canonicalIdleCredit448:true};
const open=async(t,minutes=1,options=opt)=>{const s=store();await w.joinPublicLikeChangedTracks416(s,['x'],t,minutes,options);return s};
const s=await open(T+6000),old=await open(T+6000,1,{canonicalIdleCredit448:false});
assert.equal((await s.get(K)).deadlineAtMs,T+60000);assert.equal(await s.getAlarm(),T+60000);
assert.equal((await old.get(K)).deadlineAtMs,T+66000);assert.equal(s.writes(),old.writes());
for(const phase of [0,1,29999,30000,30001,59999]){
 const a=await open(T+phase);const window=await a.get(K);
 assert.equal(window.openedAtMs,T+phase);assert.equal(window.deadlineAtMs,Math.max(T+phase+30000,T+60000));
 assert.equal(await a.getAlarm(),window.deadlineAtMs);
}
for(const minutes of [3,5,10,20])assert.equal((await(await open(T+6000,minutes)).get(K)).deadlineAtMs,T+6000+minutes*60000);
await w.joinPublicLikeChangedTracks416(s,['b'],T+20000,5,opt);
assert.equal((await s.get(K)).deadlineAtMs,T+60000);
const state=await w.readPublicLikeReleaseState416(s,T+60000);
assert.equal(state.due,true);assert.deepEqual(state.trackIds,['b','x']);
assert.equal((await w.joinPublicLikeChangedTracks416(s,['late'],T+61000,1,opt)).staged,true);
await w.clearPublicLikeReleaseStorage416(s,state,T+65000,{alignSuccessorToPriorDeadline:true});
assert.equal((await s.get(K)).deadlineAtMs,T+120000);
function r2Mock(){
 const map=new Map();let reads=0,writes=0;
 return {async get(k){reads++;const x=map.get(k);return x&&{etag:x.etag,text:async()=>x.text}},
 async put(k,text,{onlyIf}){const x=map.get(k);if(x?onlyIf.etagMatches!==x.etag:onlyIf.etagDoesNotMatch!=='*')return null;const etag='etag-'+(++writes);map.set(k,{etag,text});return{etag}},
 counts:()=>({reads,writes,keys:map.size})};
}
const rows=(label,n)=>Array.from({length:n},(_,i)=>({trackId:label+i,ownerUid:'owner'}));
const id1='11111111-1111-4111-8111-111111111111',id2='22222222-2222-4222-8222-222222222222';
const collision=r2Mock(),safe=r2Mock(),prior=T+5000;
const a1=await m.preparePublicLikeManifest416(collision,rows('a',257),id1,prior);
const a2=await m.preparePublicLikeManifest416(collision,rows('b',257),id2,T+36000);
assert.equal(a1.manifest416.slot,a2.manifest416.slot);
assert.equal((await m.readPublicLikeManifest416(collision,a1.manifest416)).rows,null);
const b1=await m.preparePublicLikeManifest416(safe,rows('a',257),id1,prior);
const b2=await m.preparePublicLikeManifest416(safe,rows('b',257),id2,T+60000);
assert.notEqual(b1.manifest416.slot,b2.manifest416.slot);
assert.equal((await m.readPublicLikeManifest416(safe,b1.manifest416)).rows.length,257);
assert.equal((await m.readPublicLikeManifest416(safe,b2.manifest416)).rows.length,257);
assert.equal(safe.counts().writes,collision.counts().writes);
const inline=r2Mock();assert.equal((await m.preparePublicLikeManifest416(inline,rows('i',256),id1,T+36000)).manifest416,null);
assert.deepEqual(inline.counts(),{reads:0,writes:0,keys:0});
const deadline=new Function('eventAtMs','fallbackMinutes','canonicalIdleCredit448','return '+guardedDeadlineExpression448);
let worst=0,best=Infinity,total=0,n=0;
for(let phase=0;phase<60000;phase+=100){const t=T+phase,d=deadline(t,1,true);best=Math.min(best,d-t+30000);worst=Math.max(worst,d-t+30000);total+=d-t+30000;n++;
 for(let age=0;age<=180000;age+=1000)assert.notEqual(m.publicLikeManifestSlot416(t-age),m.publicLikeManifestSlot416(d));
}
console.log('PASS guarded first cold deadline and actual historical overflow CAS/read identity, inline 256 zero R2, distinct slots, unchanged write-call count, old window/late successor/other settings');
console.log('TIMING_MODEL',JSON.stringify({phaseSamples:n,nominalMinMs:best,nominalMaxMs:worst,meanMs:total/n,retentionCases:n*181}));
console.log('HOLD latest-manifest-only client cancellation, delayed publication, clock reversal, live timing/cost and server approval; guard is partial improvement, not universal 60s');
