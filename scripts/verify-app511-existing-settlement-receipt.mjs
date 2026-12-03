import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fixture} from './verify-app511-isolated-handoff-controller.mjs';
import {runExistingSettlement511,existingPendingDigest511,existingWorkIdentity511} from './app511-existing-settlement-receipt.mjs';
import {createLegacyHandoffReader511} from './app511-handoff-evidence-reader.mjs';
import {joinPublicLikeChangedTracks416} from '../cloudflare/explore-worker/runtime/public-like-window-416.mjs';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const f=fixture(new Map()),fenceId=hash('durable fence');
// The existing controller fixture uses SHA of the raw string.
const fence=createHash('sha256').update('durable fence').digest('hex');
const now=1700200300000,base=now-300000,owner='d'.repeat(64),localOwner='e'.repeat(64);
function store(seed=[]){const m=new Map(seed);let alarm=null;const s={get:async k=>structuredClone(m.get(k)),put:async(k,v)=>{if(typeof k==='string')m.set(k,structuredClone(v));else for(const [a,b] of Object.entries(k))m.set(a,structuredClone(b));},list:async({prefix='',startAfter='',limit=1000}={})=>new Map([...m].filter(([k])=>k.startsWith(prefix)&&k>startAfter).sort((a,b)=>a[0].localeCompare(b[0])).slice(0,limit)),delete:async k=>{for(const x of Array.isArray(k)?k:[k])m.delete(x);},deleteAll:async()=>{m.clear();alarm=null;},getAlarm:async()=>alarm,setAlarm:async n=>{alarm=n;},transaction:async fn=>fn(s)};return s;}
const journal=new Map();let deny=false,observed=true;
const ledger={get:async k=>structuredClone(journal.get(k)),compareAndSwap:async(k,old,next)=>{if(JSON.stringify(journal.get(k)??null)!==JSON.stringify(old))return false;journal.set(k,structuredClone(next));return true;}};
const authority={assertHeld:async()=>!deny,verifySettlement:async x=>observed?{identity:x.identity,obligationDigest:x.obligationDigest,resultDigest:hash(x.result),observationDigest:hash(['fixture observation',x.result])}:null};
const grant=async(kind,target,storage,localStorage,who=owner)=>{const g={kind,target,owner:who,attempt:f.attempt,planDigest:f.digest,fenceId:fence};g.pendingDigest=await existingPendingDigest511(g,storage,localStorage);return g;};
if(process.argv.includes('--public-changed')){
 // Direct coverage of the additional 416 and changed 448 connections.
 // Original D1/projection/release functions run against synthetic ports.
 for(const mode of ['416','448']){
  const storage=store();await joinPublicLikeChangedTracks416(storage,['song'],base,5);
  const w=await storage.get('stage416/public/current');
  const g=await grant('public-window416-448',{mode,windowId:w.windowId,deadlineAtMs:w.deadlineAtMs},storage);
  let canonical=mode==='416'?3:2,d1Writes=0,r2Writes=0,calls=0;
  const db={prepare(sql){return {all:async()=>{assert.match(sql,/SELECT d\.id FROM explore_derived_tracks/);return {results:[{id:'song'}]};},bind:(...args)=>({all:async()=>{
   if(/SELECT t\.id AS track_id/.test(sql))return {results:[{track_id:'song',published_like_count:canonical,target_like_count:3}]};
   if(/INSERT INTO track_stats/.test(sql)){assert.equal(args[0],'song');assert.equal(args[1],3);canonical=3;d1Writes++;return {results:[{track_id:'song',like_count:3}],meta:{changes:1}};}
   if(/SELECT t\.id,t\.owner_uid/.test(sql))return {results:[{id:'song',owner_uid:'artist',like_count:canonical,like_updated_at:now}]};
   if(/SELECT d\.id FROM explore_derived_tracks/.test(sql))return {results:[{id:'song'}]};
   throw Error('unexpected public SQL');
  }})};}};
  const song={id:'song',ownerUid:'artist',likeCount:2,stats:{likeCount:2},publishedAt:1};
  const feed={payload:{data:{items:[song],nextCursor:null}}};
  const objects=new Map([
   ['internal/explore/shared-track-card-v115/song.json',{card:song}],
   ['internal/explore/shared-profile-v113/artist.json',{revision:1,body:{data:{items:[song],revision:1}}}],
   ['internal/explore/shared-feed-v112/latest-40.json',feed],
   ['internal/explore/shared-feed-v112/popular-40.json',feed],
  ]);
  const r2={get:async key=>{const v=objects.get(key);return v?{etag:hash(v),text:async()=>JSON.stringify(v)}:null;},
   put:async(key,raw,opt)=>{assert.equal(opt.onlyIf.etagMatches,hash(objects.get(key)));objects.set(key,JSON.parse(raw));r2Writes++;return {etag:hash(objects.get(key))};}};
  const args={grant:g,owner,storage,ledger,authority,db,r2,now,releaseEndpoint:'https://fixture.cloudfunctions.net/publicLikeRelease416Candidate',releaseSecret:'synthetic-only-secret-for-public-release',http:async(url,init)=>{
   calls++;const claim=JSON.parse(init.body);assert.equal(claim.windowId,w.windowId);assert.deepEqual(claim.rows,[{trackId:'song',ownerUid:'artist'}]);assert.match(init.headers['X-Soridraw-416-Public-Release-Signature'],/^[a-f0-9]{64}$/);
   return {ok:true,json:async()=>({ok:true,data:{status:'PUBLISHED',windowId:w.windowId,count:1}})};
  }};
  const result=await runExistingSettlement511(args);
  assert.equal(result.result.status,'RELEASED');assert.equal(canonical,3);assert.equal(d1Writes,mode==='448'?1:0);assert.equal(r2Writes,4);assert.equal(calls,1);
  assert.deepEqual(await runExistingSettlement511(args),result);assert.equal(calls,1);assert.equal(r2Writes,4);
  assert.equal(await storage.get('stage416/public/current'),undefined);
 }
 console.log('APP511_EXISTING_416_448_CHANGED_PUBLIC_RECEIPT=PASS; SYNTHETIC_PORTS_ONLY; RELEASE=HOLD');
}else{
const db={prepare(sql){return {bind:()=>({all:async()=>{assert.match(sql,/SELECT t\.id AS track_id/);return {results:[{track_id:'song',published_like_count:2,target_like_count:2}],meta:{changes:0}};}})};}};
const window=store();await joinPublicLikeChangedTracks416(window,['song'],base,5);
const w=await window.get('stage416/public/current');
const wg=await grant('public-window416-448',{mode:'448',windowId:w.windowId,deadlineAtMs:w.deadlineAtMs},window);
const wargs={grant:wg,owner,storage:window,ledger,authority,db,r2:{},http:async()=>{throw Error('no change must not send');},now};
deny=true;await assert.rejects(()=>runExistingSettlement511(wargs),/AUTHORITY/);deny=false;
const wr=await runExistingSettlement511(wargs);assert.equal(wr.result.status,'NO_CHANGE');assert.deepEqual(await runExistingSettlement511(wargs),wr);
const cat=store([['track-catalog-mutation-103',{trackId:'song',possibleKeys:['old'],possiblyRemoved:[],failures:0}]]);await cat.setAlarm(now);
const cg=await grant('track-catalog103',{trackId:'song'},cat);let meta={trackId:'song',signature:'old',public:true,markerKeys:['old'],likeUpdatedAt:1};
const next={trackId:'song',signature:'new',public:true,markerKeys:['new'],likeUpdatedAt:2};let adds=0,removes=0,commits=0;
const driver={read:async()=>({previous:structuredClone(meta),next:structuredClone(next)}),keys:(id,keys)=>keys,add:async()=>{adds++;},remove:async()=>{removes++;},commit:async v=>{commits++;meta=structuredClone(v);}};
const cargs={grant:cg,owner,storage:cat,ledger,authority,driver,now};
const cr=await runExistingSettlement511(cargs);assert.equal(cr.result.status,'settled');assert.deepEqual([adds,removes,commits],[1,1,1]);await runExistingSettlement511(cargs);assert.deepEqual([adds,removes,commits],[1,1,1]);
// Exact shared/local publication pair and original recovery functions.
const claim={attemptId:'00000000-0000-4000-8000-000000000103',trackId:'music_note_artist_song',ownerUid:'artist',sourceId:'song',version:100,deadline:200,beforePublic:0};
const pub=scope=>store([['music-note-publication-recovery-103',{claim,scope,complete:false,localAcknowledged:false}]]);
const sh=pub('shared'),lo=pub('local');
const pg=await grant('publication103',{trackId:claim.trackId,ownerUid:claim.ownerUid,sourceId:claim.sourceId,attemptId:claim.attemptId,version:claim.version,localOwner},sh,lo);
let projections=[],notifications=0;
const pdb={prepare:()=>({bind:()=>({first:async()=>({id:claim.trackId,updated_at:100,publication_fence_closed:1})})})};
const callbacks={project:async scope=>{projections.push(scope);return {trackId:claim.trackId,updatedAt:100};},notify:async()=>{notifications++;return 'PUBLISHED';}};
const pargs={grant:pg,owner,storage:sh,localOwner,localStorage:lo,ledger,authority,db:pdb,callbacks,now};
const pr=await runExistingSettlement511(pargs);assert.equal(pr.result.status,'settled');assert.deepEqual(projections,['shared','local']);assert.equal(notifications,1);
await runExistingSettlement511(pargs);assert.equal(notifications,1);
// If completion proof is lost after cleanup, do not replay the old task.
const lost=store([['track-catalog-mutation-103',{trackId:'lost',possibleKeys:[],possiblyRemoved:[],failures:0}]]);
const lg=await grant('track-catalog103',{trackId:'lost'},lost);
const lm={trackId:'lost',signature:'same',public:false,markerKeys:[],likeUpdatedAt:0};
const largs={grant:lg,owner,storage:lost,ledger,authority,driver:{...driver,read:async()=>({previous:lm,next:lm})},now};
observed=false;await assert.rejects(()=>runExistingSettlement511(largs),/EFFECT_UNVERIFIED/);observed=true;
assert.equal(await lost.get('track-catalog-mutation-103'),undefined);await assert.rejects(()=>runExistingSettlement511(largs),/UNRESOLVED_INTENT/);
const kinds=['aggregate035-066-069','user075','public-window416-448','track-catalog103','publication103','other-inflight'];
const grants=[wg,cg,pg];
const inventory={attempt:f.attempt,planDigest:f.digest,fenceId:fence,inventoryClosed:true,externalWritersFenced:true,curatedTickets:[],curatedReceipts:[],scopes:kinds.map(kind=>({kind,inventoryDigest:hash(kind),work:grants.filter(g=>g.kind===kind).map(g=>({...existingWorkIdentity511(g),grant:g}))}))};
f.ports.readLegacyHandoff=createLegacyHandoffReader511({readSealedInventory:async()=>inventory,assertInventoryHeld:async x=>x.seal===hash(inventory),readOwnerJournal:async()=>{throw Error('unexpected like read');},readSettlementReceipt:async x=>({seal:x.seal,owner:x.owner,identity:x.identity,receipt:await ledger.get(x.identity)})});
await f.start();await f.until('OFF_READY');await f.c.openAdmission(f.attempt);const before=f.writes.length;
journal.set(pr.identity,{...pr,effect:'0'.repeat(64)});await assert.rejects(f.step,/EXISTING_RECEIPT/);assert.equal(f.writes.length,before);
journal.set(pr.identity,pr);await f.step();assert.equal(f.writes.length,before+1);
console.log('APP511_EXISTING_448_103_SETTLEMENT_CONTROLLER=PASS; AUTHORITY_OBSERVATION_SYNTHETIC; LIVE_PORTS=UNCONNECTED; RELEASE=HOLD');
}
