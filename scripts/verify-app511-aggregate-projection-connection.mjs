// Only the new aggregate -> common projection -> signal -> reader path.
// Original legacy projection helper execution and receiver recovery PASS
// are reused; these ports are synthetic, no cloud access.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fixture} from './verify-app511-isolated-handoff-controller.mjs';
import {runOwned075Projection511,projectionScope511} from './app511-owned-075-projection.mjs';
import {runOwned075Signal511} from './app511-owned-075-signal.mjs';
import {createLegacyHandoffReader511} from './app511-handoff-evidence-reader.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex'),hash=v=>sha(JSON.stringify(v));
const f=fixture(new Map()),owner='d'.repeat(64),fenceId=sha('durable fence'),now=1700080500000;
const grant={kind:'global-like-wave-035-066-069',owner,attempt:f.attempt,planDigest:f.digest,fenceId,cutoff:1000,batches:[{kind:'069',id:'l069_0000000000102_a'},{kind:'035',id:'old-a'},{kind:'066',id:'old-b'}],signalWindowId:'00000000-0000-4000-8000-000000000512',signalDeadline:now-1000};
const scope=await projectionScope511(grant,owner),identity=hash([grant.attempt,grant.planDigest,fenceId,owner,grant.cutoff,[...grant.batches].sort((a,b)=>a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id))]);
assert.equal(scope.identity,identity);
const rowsDigest=sha('exact legacy queue'),d1={identity,phase:'D1_SETTLED_PROJECTION_PENDING',rowsDigest,counts:[{track_id:'song',target_count:8}],projectionTracks:['song']};
const store=new Map([[scope.sourceKey,d1],['app511-owned-user-wave075',{sentinel:true}],['app511-owned-075-projection',{sentinel:true}],['app511-owned-075-signal',{sentinel:true}]]);
const storage={get:async k=>structuredClone(store.get(k)),put:async(k,v)=>store.set(k,structuredClone(v))};
let visible=true,canonicalCount=8,authorityHeld=true;
const db={prepare(sql){return {bind(id){assert.equal(id,'song');return {first:async()=>visible?{owner_uid:'artist',like_count:canonicalCount}:null};}};}};
const authority={assertHeld:async g=>authorityHeld&&g.kind===grant.kind};
let writes=0,lose=true,signalCalls=0;
const song={id:'song',likeCount:7,stats:{likeCount:7}},other={id:'other',likeCount:5};
const feed=items=>({payload:{data:{items}}}),profile=items=>({body:{data:{items}}});
const buckets={cache:new Map([['latest',feed([song,other])],['popular',feed([song,other])],['artist',profile([song])]]),shared:new Map([['s-latest',feed([song,other])],['s-popular',feed([{...song,likeCount:8,stats:{likeCount:8}},other])],['card-song',{card:song}]])};
function wrap(map){return {get:async key=>{const v=map.get(key);return v?{etag:hash(v),text:async()=>JSON.stringify(v)}:null;},put:async(key,raw,opt)=>{if(opt.onlyIf.etagMatches!==hash(map.get(key)))return null;map.set(key,JSON.parse(raw));writes++;if(lose){lose=false;throw Error('lost fixture PUT ACK');}return {etag:sha(raw)};}};}
const cache=wrap(buckets.cache),shared=wrap(buckets.shared);
async function patch(bucket,key,select,id,count){
 const obj=await bucket.get(key),v=JSON.parse(await obj.text());
 for(const x of select(v))if(x.id===id){x.likeCount=count;x.stats={...x.stats,likeCount:count};}
 await bucket.put(key,JSON.stringify(v),{onlyIf:{etagMatches:obj.etag}});
}
const legacy={
 exploreFeedR2Key:s=>s,exploreProfileR2Key:u=>u,exploreSharedFeedR2Key059:s=>'s-'+s,exploreSharedTrackCardKey062:t=>'card-'+t,
 patchExploreFeedR2Like044:async(e,id,n)=>{for(const k of ['latest','popular'])await patch(e.EXPLORE_CACHE,k,v=>v.payload.data.items,id,n);},
 patchExploreProfileR2Like044:(e,u,id,n)=>patch(e.EXPLORE_CACHE,u,v=>v.body.data.items,id,n),
 patchSharedFeedLikeCounts065:async(e,rows)=>{for(const x of rows){for(const k of ['s-latest','s-popular'])await patch(e.PROFILE_MEDIA,k,v=>v.payload.data.items,x.trackId,x.likeCount);await patch(e.PROFILE_MEDIA,'card-'+x.trackId,v=>[v.card],x.trackId,x.likeCount);}}
};
const project=()=>runOwned075Projection511({db,storage,owner,grant,authority,legacy,cache,shared});
const receiver={kind:'stage416-public-release',endpoint:'https://fixture.cloudfunctions.net/publicLikeRelease416Candidate',secret:'synthetic-only-secret-for-signed-protocol',http:async(url,init)=>{
 signalCalls++;const body=JSON.parse(init.body);assert.deepEqual(body.rows,[{trackId:'song',ownerUid:'artist'}]);assert.equal(body.windowId,grant.signalWindowId);return {ok:true,json:async()=>({ok:true,data:{status:'PUBLISHED',windowId:body.windowId,count:1}})};
}};
const signal=()=>runOwned075Signal511({storage,owner,grant,authority,cache,shared,receiver,now});
const kinds=['aggregate035-066-069','user075','public-window416-448','track-catalog103','publication103','other-inflight'];
const inventory={attempt:f.attempt,planDigest:f.digest,fenceId,inventoryClosed:true,externalWritersFenced:true,curatedTickets:[],curatedReceipts:[],scopes:kinds.map(kind=>({kind,inventoryDigest:sha(kind),work:kind==='aggregate035-066-069'?[{identity,obligationDigest:hash([identity,rowsDigest]),grant}]:[]}))};
const read=createLegacyHandoffReader511({readSealedInventory:async()=>inventory,assertInventoryHeld:async x=>authorityHeld&&x.seal===hash(inventory),readOwnerJournal:async x=>({seal:x.seal,owner:x.owner,identity:x.identity,journals:Object.fromEntries(x.keys.map(k=>[k,structuredClone(store.get(k))]))})});
f.ports.readLegacyHandoff=read;
await f.start();await f.until('OFF_READY');await f.c.openAdmission(f.attempt);const before=f.writes.length;
visible=false;await assert.rejects(project(),/AGGREGATE_VISIBILITY_UNPROVEN/);visible=true;
canonicalCount=9;await assert.rejects(project(),/CANONICAL_DRIFT/);canonicalCount=8;assert.equal(writes,0);
await assert.rejects(f.step,/075_D1|075_R2/);assert.equal(f.writes.length,before);
await assert.rejects(project(),/lost fixture PUT ACK/);assert.equal(writes,1);
await project();assert.equal(writes,5);assert.equal(store.get(scope.projectionKey).phase,'R2_VERIFIED_SIGNAL_PENDING');
await assert.rejects(f.step,/075_SIGNAL/);assert.equal(f.writes.length,before);
await signal();assert.equal(signalCalls,1);
const completed=store.get(scope.signalKey);
await signal();assert.equal(signalCalls,1);
store.set(scope.signalKey,{...completed,effect:sha('wrong')});
await assert.rejects(f.step,/075_SIGNAL/);assert.equal(f.writes.length,before);
store.set(scope.signalKey,completed);await f.step();assert.equal(f.writes.length,before+1);
for(const k of ['app511-owned-user-wave075','app511-owned-075-projection','app511-owned-075-signal'])assert.deepEqual(store.get(k),{sentinel:true});
assert.deepEqual(buckets.cache.get('latest').payload.data.items[1],other);
console.log('APP511_AGGREGATE_COMMON_PROJECTION_SIGNAL_CONTROLLER=PASS; SYNTHETIC_PORTS_ONLY; LIVE_AUTHORITY=UNVERIFIED; RELEASE=HOLD');
