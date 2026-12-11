// Source-only follow-up to independent integration review #7610544628.
import assert from 'node:assert/strict';
import {patchPinnedProfileMerge355,sha} from './lead2-profile-like-merge-guard.mjs';
function extract(s,name){
 const l=s.split('\n'),i=l.findIndex(x=>x.startsWith('async function '+name+'(')),e=l.findIndex((x,k)=>k>i&&x==='}');
 assert.ok(i>=0&&e>i&&e-i<200);return l.slice(i,e+1).join('\n');
}
const anchor='      items.push(nextItem);';
const addition=[
 '      // Existing shared items carry the last published 448 count; a publication snapshot may predate a newer settlement.',
 '      if (COMMON_PUBLIC_LIKE_WINDOW_ACTIVE_448 === true && getProfileTrackId019(previous) === trackId) {',
 '        const count448 = previous.likeCount ?? previous.stats?.likeCount;',
 '        if (!Number.isSafeInteger(count448) || count448 < 0) throw Error("448_PROFILE_PUBLISHED_COUNT_INVALID");',
 '        nextItem.likeCount = count448;',
 '        if (nextItem.stats && typeof nextItem.stats === "object" && !Array.isArray(nextItem.stats)) nextItem.stats = { ...nextItem.stats, likeCount: count448 };',
 '      }',
 anchor
].join('\n');
export function patchPinnedPublication091(source){
 const base=patchPinnedProfileMerge355(source);
 const old=extract(source,'patchExploreSharedProfilePublication091');
 assert.equal(old.split(anchor).length,2);
 const next=old.replace(anchor,addition);
 assert.equal(base.patched.split(old).length,2);
 const patched=base.patched.replace(old,next);
 assert.equal(patched.replace(next,old),base.patched);
 return {old,next,patched};
}
const row=(id,count,title='old')=>({id,title,likeCount:count,stats:{likeCount:count,playCount:7}});
const bundle=(items=[row('song',2)])=>({uid:'owner',revision:10,followSync354:{exact:true,pending:{keep:'yes'}},body:{data:{profile:{uid:'owner',trackCount:items.length,followerCount:8,followingCount:9},items,revision:10}}});
function fixture(s,{current=bundle(),race=null,enabled=true}={}){
 let value=structuredClone(current),etag=1,reads=0,writes=0;
 const env={PROFILE_MEDIA:{get:async()=>{reads++;return {etag:String(etag),text:async()=>JSON.stringify(value)}},put:async(k,raw,o)=>{writes++;if(race){value=structuredClone(race);race=null;etag++}if(o.onlyIf.etagMatches!==String(etag))return null;value=JSON.parse(raw);etag++;return {etag:String(etag)}}}};
 Object.defineProperty(env,'DB',{get(){throw Error('D1_ACCESS_FORBIDDEN')}});
 const deps={exploreSharedProfileR2Key060:u=>'profile:'+u,validExploreProfileR2Bundle020:v=>Array.isArray(v?.body?.data?.items),getProfileTrackId019:x=>String(x?.id||x?.trackId||'').trim(),sortProfileTracks019:xs=>xs,PUBLIC_PROFILE_FIRST_VIEW_LIMIT:50,COMMON_PUBLIC_LIKE_WINDOW_ACTIVE_448:enabled};
 const invoke=new Function(...Object.keys(deps),s+'\nreturn patchExploreSharedProfilePublication091;')(...Object.values(deps));
 return {invoke:c=>invoke(env,'owner',c),get:()=>structuredClone(value),metrics:()=>({reads,writes})};
}
export async function verifyPublication091(source){
 const {old,next,patched}=patchPinnedPublication091(source);let n=0;
 const run=async(name,fn)=>{await fn();n++;console.log(name+'=PASS')};
 const stale={trackId:'song',item:row('song',1,'edited'),trackCountDelta:0};
 const item=f=>f.get().body.data.items[0];
 await run('091_OLD_ACTIVE_STALE_SNAPSHOT_OVERWRITES',async()=>{const f=fixture(old);await f.invoke(stale);assert.equal(item(f).likeCount,1)});
 await run('091_EXISTING_COUNT_METADATA_AND_FOLLOW_PRESERVED',async()=>{const f=fixture(next);await f.invoke(stale);assert.equal(item(f).likeCount,2);assert.equal(item(f).stats.likeCount,2);assert.equal(item(f).title,'edited');assert.equal(f.get().body.data.profile.followerCount,8);assert.deepEqual(f.get().followSync354,{exact:true,pending:{keep:'yes'}});assert.deepEqual(f.metrics(),{reads:1,writes:1})});
 await run('091_ZERO_PRESERVED',async()=>{const f=fixture(next,{current:bundle([row('song',0)])});await f.invoke(stale);assert.equal(item(f).likeCount,0);assert.equal(item(f).stats.likeCount,0)});
 await run('091_CONCURRENT_416_UPDATE_PRESERVED',async()=>{const f=fixture(next,{race:bundle([row('song',3)])});await f.invoke(stale);assert.equal(item(f).likeCount,3);assert.deepEqual(f.metrics(),{reads:2,writes:2})});
 await run('091_NEW_OR_REPUBLISHED_ITEM_USES_CANONICAL_INPUT',async()=>{const f=fixture(next,{current:bundle([])});await f.invoke({...stale,trackCountDelta:1});assert.equal(item(f).likeCount,1);assert.equal(f.get().body.data.profile.trackCount,1)});
 await run('091_REMOVAL_AND_METADATA_ONLY_PRESERVED',async()=>{const f=fixture(next);await f.invoke({trackId:'song',patch:{profilePinned:true},trackCountDelta:0});assert.equal(item(f).likeCount,2);assert.equal(item(f).profilePinned,true);await f.invoke({trackId:'song',remove:true,trackCountDelta:-1});assert.equal(f.get().body.data.items.length,0);assert.equal(f.get().body.data.profile.trackCount,0)});
 await run('091_INVALID_EXISTING_COUNT_FAIL_CLOSED',async()=>{const f=fixture(next,{current:bundle([row('song',-1)])});await assert.rejects(f.invoke(stale),/448_PROFILE_PUBLISHED_COUNT_INVALID/);assert.equal(f.metrics().writes,0)});
 await run('091_OFF_COMPATIBILITY',async()=>{const f=fixture(next,{enabled:false});await f.invoke(stale);assert.equal(item(f).likeCount,1)});
 console.log('091_DELTA_TESTS='+n+'/8; combinedCandidateSHA256='+sha(patched)+'; synthetic CAS only; D1 access forbidden');
 return {old,next};
}
