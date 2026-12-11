import assert from 'node:assert/strict';
import {prepareCuratedLikeCount466 as prepare,applyCuratedLikeCount466 as apply,CURATED_LIKE_KEY466 as KEY} from './server-curated-like-count-466.mjs';
const row=(id,ownerUid='owner',likeCount=0)=>({track:{id,ownerUid,likeCount,stats:{likeCount,playCount:7},title:'title-'+id},curation:{sortOrder:id==='a'?1:2}});
const snapshot=()=>({schemaVersion:466,collection:'soridraw',memberIds:['a','b','private-member'],rowVersions:[['a',1],['b',2],['private-member',3]],payload:{ok:true,data:{collection:'soridraw',items:[row('a'),row('b')]}},updatedAt:1,other:'keep'});
function fixture({data=snapshot(),cold=false,conflict=false,enabled=true}={}){
 let gets=0,puts=0,body;
 const env={SORIDRAW_CURATED_SHARED_V466:enabled?'1':'0',SORIDRAW_CURATED_ALL_WRITERS_READY466:'1',PROFILE_MEDIA:{
  async get(k){assert.equal(k,KEY);gets++;return cold?null:{etag:'old-etag',httpMetadata:{cacheControl:'private'},customMetadata:{other:'keep'},text:async()=>JSON.stringify(data)}},
  async put(k,v,o){assert.equal(k,KEY);puts++;assert.deepEqual(o.onlyIf,{etagMatches:'old-etag'});assert.equal(o.customMetadata.other,'keep');assert.equal(o.httpMetadata.cacheControl,'private');body=JSON.parse(v);return conflict?null:{etag:'next'}}
 }};
 return {env,stats:()=>({gets,puts,body})};
}
const states=new Map([['a',{trackId:'a',ownerUid:'owner',likeCount:2}],['b',{trackId:'b',ownerUid:'owner',likeCount:9}],['private-member',{trackId:'private-member',ownerUid:'owner',likeCount:1}]]);
const f=fixture(),p=await prepare({env:f.env,trackIds:['a','private-member']});
assert.deepEqual(await apply(p,states,10),{status:'PATCHED',reads:1,writes:1,changed:1});
const expected=snapshot();expected.payload.data.items[0].track.likeCount=2;expected.payload.data.items[0].track.stats.likeCount=2;expected.updatedAt=10;
assert.deepEqual(f.stats(),{gets:1,puts:1,body:expected});
const no=fixture();assert.equal((await apply(await prepare({env:no.env,trackIds:['x']}),states)).status,'UNCHANGED');assert.equal(no.stats().puts,0);
const off=fixture({enabled:false});assert.equal((await apply(await prepare({env:off.env,trackIds:['a']}),states)).status,'OFF');assert.equal(off.stats().gets,0);
const cold=fixture({cold:true});assert.equal((await apply(await prepare({env:cold.env,trackIds:['a']}),states)).status,'COLD');assert.equal(cold.stats().puts,0);
const unchanged=fixture({data:expected});assert.equal((await apply(await prepare({env:unchanged.env,trackIds:['a']}),states)).status,'UNCHANGED');assert.equal(unchanged.stats().puts,0);
const lost=fixture();assert.equal((await apply(await prepare({env:lost.env,trackIds:['a']}),new Map())).status,'UNCHANGED');assert.equal(lost.stats().puts,0);
const wrong=fixture();await assert.rejects(apply(await prepare({env:wrong.env,trackIds:['a']}),new Map([['a',{trackId:'a',ownerUid:'other',likeCount:2}]])),/PUBLIC_IDENTITY_HOLD/);assert.equal(wrong.stats().puts,0);
const cas=fixture({conflict:true});await assert.rejects(apply(await prepare({env:cas.env,trackIds:['a']}),states),/CAS_RETRY/);assert.equal(cas.stats().gets,1);assert.equal(cas.stats().puts,1);
const bad=snapshot();bad.payload.data.items.reverse();const corrupt=fixture({data:bad});await assert.rejects(prepare({env:corrupt.env,trackIds:['a']}),/MEMBERSHIP_HOLD/);assert.equal(corrupt.stats().puts,0);
console.log('CURATED_LIKE_COUNT_466_PASS 9 cases: exact count, unrelated, off, cold, unchanged, missing, identity, CAS, membership');
console.log('SOURCE_ONLY: no live import, no live state, no independent verification or physical cost claim');
