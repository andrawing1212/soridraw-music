// Exercise historical scheduler methods as source, with real patched 416
// storage planner and mock clock/queue/release. No network, cloud or credentials.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]);
const src=readFileSync(resolve(root,'cloudflare/explore-worker/canonical/preview-entry.js'),'utf8');
const m=await import(pathToFileURL(resolve(root,'cloudflare/explore-worker/runtime/public-like-window-416.mjs')));
const between=(a,b)=>{assert.equal(src.split(a).length,2);const t=src.split(a)[1];const end=t.indexOf(b);assert.ok(end>=0);return a+t.slice(0,end)};
const finalize=between('  async finalizeAggregate195() {','\n  async fetch(request)');
const ensure=between('  async ensurePublicAlarm416(earliestAt = 0) {','\n  async alarm()');
const schedule=between("    if (request.method !== 'POST' || url.pathname !== '/schedule') {",'\n  async ensurePublicAlarm416');
const alarm=between('  async alarm() {','\n}\n\n// SORIDRAW_BOUNDED_CANONICAL_PUBLIC_LIKE_CONVERGENCE_191');
assert.match(schedule,/canonicalIdleCredit448:true/);
const make=new Function('ports',`
 const {Date,joinPublicLikeChangedTracks416,PUBLIC_LIKE_WINDOW_KEY_416,readCommonPublicLikeMinutes448,waitExploreLikeDelay194,releaseDueCommonPublicLikeWindow448}=ports;
 const COMMON_PUBLIC_LIKE_WINDOW_ACTIVE_448=true,STAGE416_PUBLIC_FIVE_MINUTE_ACTIVE=false;
 const COMMON_PUBLIC_LIKE_MINUTES_448=new Set([1,3,5,10,20]);
 const EXPLORE_LIKE_ACTIVE_SCHEDULE_KEY_194='active-scheduled-at-194',
  EXPLORE_LIKE_ACTIVE_GRACE_MS_194=20000,EXPLORE_LIKE_EVENT_BATCH_DELAY_MS_105=5000,
  EXPLORE_LIKE_ALARM_FALLBACK_MS_194=15000,CURATED_REPAIR_KEY_468='curated';
 return class {
  constructor(ctx,env){this.ctx=ctx;this.env=env}
  ${finalize}
  ${ensure}
  async schedule(request){const url=new URL(request.url); ${schedule}
  ${alarm}
  async ensurePendingCuratedAlarm470(){}
  async runAggregate194(){return ports.aggregate()}
 };
`);
const T=1800000000000;
function scenario(start=T){
 let now=start,alarmAt=null,pending=false,fail=false,aggregates=0,releases=0;
 const map=new Map(),s={async get(k){return structuredClone(map.get(k))},
 async put(k,v){if(typeof k==='string')map.set(k,structuredClone(v));else for(const [key,value] of Object.entries(k))map.set(key,structuredClone(value))},
 async delete(keys){for(const k of Array.isArray(keys)?keys:[keys])map.delete(k)},
 async list({prefix='',limit=1000,startAfter}={}){return new Map([...map.entries()].filter(([k])=>k.startsWith(prefix)&&(!startAfter||k>startAfter)).sort(([a],[b])=>a.localeCompare(b)).slice(0,limit).map(([k,v])=>[k,structuredClone(v)]))},
 async getAlarm(){return alarmAt},async setAlarm(x){alarmAt=x},async deleteAlarm(){alarmAt=null},async transaction(f){return f(s)}};
 const Scheduler=make({Date:{now:()=>now},joinPublicLikeChangedTracks416:m.joinPublicLikeChangedTracks416,
 PUBLIC_LIKE_WINDOW_KEY_416:m.PUBLIC_LIKE_WINDOW_KEY_416,readCommonPublicLikeMinutes448:async()=>1,
 waitExploreLikeDelay194:async ms=>{now+=Math.max(0,ms)},
 aggregate:async()=>{aggregates++;if(fail)throw Error('injected canonical failure');pending=false;return{}},
 releaseDueCommonPublicLikeWindow448:async({storage,nowMs})=>{
  const state=await m.readPublicLikeReleaseState416(storage,nowMs);
  if(state.exists&&state.due){assert.equal(pending,false,'must settle personal queue before publish');assert.equal(state.blockedUnacked,false);releases++;await m.clearPublicLikeReleaseStorage416(storage,state,nowMs,{alignSuccessorToPriorDeadline:true})}
 }});
 const sched=new Scheduler({storage:s},{DB:{prepare(q){assert.match(q,/SELECT batch_id FROM explore_like_batches_069/);return{first:async()=>pending?{batch_id:'pending'}:null}}}});
 const schedule=async()=>{pending=true;return sched.schedule(new Request('https://internal.invalid/schedule',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedTrackIds448:['track']})}))};
 const fire=async()=>{assert.ok(alarmAt!==null);now=alarmAt;alarmAt=null;await sched.alarm()};
 return {schedule,fire,clock:()=>now,alarm:()=>alarmAt,stats:()=>({aggregates,releases}),fail:x=>fail=x,window:()=>s.get(m.PUBLIC_LIKE_WINDOW_KEY_416)};
}
for(const phase of [0,1,29999,30000,30001,59999]){
 const receipt=T+phase,deadline=Math.max(receipt+30000,T+60000);
 const normal=scenario(receipt);
 assert.equal((await normal.schedule()).ok,true);
 assert.equal(normal.clock(),receipt+5000);assert.equal(normal.alarm(),deadline);
 assert.equal((await normal.window()).deadlineAtMs,deadline);
 assert.deepEqual(normal.stats(),{aggregates:1,releases:0});
 await normal.fire();assert.equal(normal.clock(),deadline);
 assert.deepEqual(normal.stats(),{aggregates:1,releases:1});assert.equal(normal.alarm(),null);
 const retry=scenario(receipt);retry.fail(true);
 await assert.rejects(retry.schedule(),/injected canonical failure/);
 assert.equal(retry.alarm(),receipt+20000);retry.fail(false);
 await retry.fire();assert.equal(retry.clock(),receipt+20000);
 assert.deepEqual(retry.stats(),{aggregates:2,releases:0});assert.equal(retry.alarm(),deadline);
 assert.equal((await retry.window()).deadlineAtMs,deadline);
 await retry.fire();assert.equal(retry.clock(),deadline);
 assert.deepEqual(retry.stats(),{aggregates:2,releases:1});assert.equal(retry.alarm(),null);
}
console.log('PASS guarded historical scheduler normal and retry across six boundary phases; canonical settle before public release; no extra aggregate');
console.log('HOLD: mocked queue, storage, clock and release; actual runtime, projection, physical billing not measured');
