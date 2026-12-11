import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const m=await import(pathToFileURL(resolve(process.argv[2],'cloudflare/explore-worker/runtime/public-like-window-416.mjs')));
const t=1800000000000,K=m.PUBLIC_LIKE_WINDOW_KEY_416;
function store(){
 const map=new Map();let alarm=null,writes=0;
 const s={async get(k){return structuredClone(map.get(k))},async put(k,v){writes++;if(typeof k==='string')map.set(k,structuredClone(v));else for(const [key,val] of Object.entries(k))map.set(key,structuredClone(val))},
 async delete(keys){for(const key of Array.isArray(keys)?keys:[keys])map.delete(key)},
 async list({prefix='',limit=1000,startAfter}={}){return new Map([...map.entries()].filter(([k])=>k.startsWith(prefix)&&(!startAfter||k>startAfter)).sort(([a],[b])=>a.localeCompare(b)).slice(0,limit).map(([k,v])=>[k,structuredClone(v)]))},
 async getAlarm(){return alarm},async setAlarm(v){alarm=v},async transaction(f){return f(s)},writes:()=>writes};
 return s;
}
const opt={canonicalIdleCredit448:true};
const join=(s,ids,at,minutes,options)=>m.joinPublicLikeChangedTracks416(s,ids,at,minutes,options);
const s=store(),legacy=store();
assert.equal((await join(s,['a'],t,1,opt)).joined,true);
assert.equal((await join(legacy,['a'],t,1)).joined,true);
const w=await s.get(K);
assert.equal(w.openedAtMs,t);assert.equal(w.deadlineAtMs,t+30000);assert.equal(w.publicMinutes,1);
assert.equal(await s.getAlarm(),t+30000);assert.equal(s.writes(),legacy.writes());
assert.equal((await legacy.get(K)).deadlineAtMs,t+60000);
for(const minutes of [3,5,10,20]){
 const a=store();await join(a,['a'],t,minutes,opt);
 assert.equal((await a.get(K)).deadlineAtMs,t+minutes*60000);
}
await join(s,['b'],t+10000,5,opt);await join(s,['a'],t+20000,1,opt);
assert.deepEqual(await s.get(K),w);
assert.equal((await m.readPublicLikeReleaseState416(s,t+29999)).due,false);
const state=await m.readPublicLikeReleaseState416(s,t+30000);
assert.equal(state.due,true);assert.deepEqual(state.trackIds,['a','b']);
const late=await join(s,['late'],t+31000,1,opt);
assert.equal(late.staged,true);
await m.clearPublicLikeReleaseStorage416(s,state,t+35000,{alignSuccessorToPriorDeadline:true});
const next=await s.get(K);
assert.equal(next.deadlineAtMs,t+90000);assert.equal(next.publicMinutes,1);
assert.deepEqual((await m.readPublicLikeReleaseState416(s,t+90000)).trackIds,['late']);
// No extra credit for ordinary drain fallback, nor for existing 416 registration.
const fallback=store();await join(fallback,['fallback'],t,1);assert.equal((await fallback.get(K)).deadlineAtMs,t+60000);
const registered=store();
const r=await m.registerPublicLikeEventStorage416(registered,{eventId:'11111111-1111-4111-8111-111111111111',windowCandidateId:'22222222-2222-4222-8222-222222222222',eventAtMs:t,publicMinutes:1,trackIds:['x']},t);
assert.equal(r.deadlineAtMs,t+60000);assert.equal((await m.readPublicLikeReleaseState416(registered,t+60000)).blockedUnacked,true);
console.log('PASS fresh 1m /schedule 30s credit, default and 3/5/10/20 unchanged, no additional storage writes, open/retry/config freeze, due/late successor and legacy ACK fence');
console.log('HOLD: historical source only; exact active shared core/entry parity, actual config and alarm/settlement/RTDB timing, physical D1/DO billing not proven; no 60s guarantee under debounce/network/retry');
