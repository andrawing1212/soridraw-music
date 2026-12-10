// Product-source regression for out-of-order accepted W1 public-like invalidations.
// No real RTDB/Cloudflare/Firestore/D1/R2 IO or timers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const file='src/services/explorePublicLikeSyncService.ts';
const code=readFileSync(file,'utf8');
assert.match(code,/mergeExplorePublicLikeSignal192/);
const compiled=ts.transpileModule(code,{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
}).outputText;
const exports={};
let io=0;
const forbidden=()=>{io++;throw Error('QA192_UNEXPECTED_EXTERNAL_IO');};
const dependencies={
  'firebase/database':{onValue:forbidden,ref:forbidden,runTransaction:forbidden},
  '../config/exploreEnvironment':{EXPLORE_API_BASE:'http://invalid.qa192'},
  '../firebase':{realtimeDb:{}},
  '../lib/cloudflareDiagnostics':{recordCloudflareResponse:forbidden},
};
vm.runInNewContext(compiled,{
  exports,
  require:(name)=>{if(!(name in dependencies))throw Error('QA192_UNKNOWN_IMPORT_'+name);return dependencies[name];},
  Date,Map,Set,Number,String,Boolean,Array,Math,JSON,URLSearchParams,
  fetch:forbidden,console,
},{filename:file});
const merge=exports.mergeExplorePublicLikeSignal192;
assert.equal(typeof merge,'function');
const now=2_000_000;
const kept={trackId:'track-A',ownerUid:'owner-A',at:now-400};
const prev={version:now-200,at:now-200,actorUid:'account-A',rows:[kept]};
const delayed=merge(prev,'account-B',[
  {trackId:'track-A',ownerUid:'owner-A',at:now-900},
],now);
assert.equal(delayed.rows.length,1);
assert.equal(delayed.rows[0].at,kept.at,
  'older retained accepted-at token must never overwrite the newer same-track row');
assert.equal(delayed.version,now,'merge transaction must still advance its bus version');

const newUpdate=merge(delayed,'account-C',[
  {trackId:'track-A',ownerUid:'owner-A',at:now+1},
],now+1);
assert.equal(newUpdate.rows[0].at,now+1,'newer canonical acceptance must still advance');

const batch=merge(prev,'account-D',[
  {trackId:'track-A',ownerUid:'owner-A',at:now-50},
  {trackId:'track-A',ownerUid:'owner-A',at:now-300},
  {trackId:'track-B',ownerUid:'owner-B',at:now-100},
],now);
assert.equal(batch.rows.length,2);
assert.equal(batch.rows.find(x=>x.trackId==='track-A').at,now-50,
  'out-of-order same-batch rows must preserve the freshest acceptance');
assert.equal(batch.rows.find(x=>x.trackId==='track-B').at,now-100);

const sameTimestamp=merge(prev,'account-E',[
  {trackId:'track-A',ownerUid:'owner-A',at:kept.at},
],now);
assert.equal(sameTimestamp.rows[0].at,kept.at,'equal-at retry remains idempotent');

const expired=merge({
  version:now-1,at:now-1,actorUid:'account-A',
  rows:[{trackId:'stale',ownerUid:'old',at:now-180_001}],
},'account-B',[{trackId:'new',ownerUid:'new',at:now-1}],now);
assert.equal(expired.rows.some(x=>x.trackId==='stale'),false,'3-minute retention unchanged');

const bounded=merge(null,'account-A',Array.from({length:60},(_,i)=>({
  trackId:'track-'+i,ownerUid:'owner',at:now-i,
})),now);
assert.equal(bounded.rows.length,50,'50 changed-track cap unchanged');
assert.equal(io,0,'source merge performed no network or data writes');
console.log('QA192_PUBLIC_LIKE_ACCEPTED_AT_MONOTONIC=PASS');
console.log('QA192_RETRY_OUT_OF_ORDER_BATCH_AND_RETENTION=PASS');
console.log('QA192_MAX_TRACKS_50_EXTERNAL_IO_0=PASS');
