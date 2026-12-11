// Source-only candidate: generic overlay profile mirrors must not overwrite
// published 448 counts for existing tracks. No runtime upload/deploy path.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const PINS = new Set([
 '1a04794f666e524734f548ec153c062401bfbd4024ff9dbb45fab036b40c41f4',
 '6c67fce027f438d6e9b68a4e4ec22621c5fe19d94e408d6251c106360b7150e0',
]);
export const sha=s=>createHash('sha256').update(s).digest('hex');
const anchor='    const data = { ...current.body.data, ...fields ? {} : incoming.body.data, profile, revision, updatedAt };';
const delta=[
 anchor,
 '    // 448 owns published counts; a generic full profile mirror owns metadata/membership only.',
 '    if (!fields && COMMON_PUBLIC_LIKE_WINDOW_ACTIVE_448 === true && Array.isArray(data.items) && Array.isArray(current.body.data.items)) {',
 '      const trackKey = (item) => String(item?.id || item?.trackId || "").trim();',
 '      const counts = new Map(current.body.data.items.map(item => [trackKey(item), item?.likeCount ?? item?.stats?.likeCount]));',
 '      data.items = data.items.map(item => {',
 '        const id = trackKey(item);',
 '        if (!id || !counts.has(id)) return item;',
 '        const count = counts.get(id);',
 '        if (!Number.isSafeInteger(count) || count < 0) throw Error("448_PROFILE_PUBLISHED_COUNT_INVALID");',
 '        return { ...item, likeCount: count, ...(item?.stats && typeof item.stats === "object" && !Array.isArray(item.stats) ? { stats: { ...item.stats, likeCount: count } } : {}) };',
 '      });',
 '    }'
].join('\n');
function extract(source){
 const l=source.split('\n');
 const i=l.findIndex(x=>x.startsWith('async function mergeSharedProfile355('));
 const e=l.findIndex((x,k)=>k>i&&x==='}');
 assert.ok(i>=0&&e>i&&e-i<200,'exact merge function missing');
 return l.slice(i,e+1).join('\n');
}
export function patchPinnedProfileMerge355(source){
 assert.ok(PINS.has(sha(source)),'immutable source pin mismatch');
 assert.match(source,/\bCOMMON_PUBLIC_LIKE_WINDOW_ACTIVE_448\s*=\s*true\b/);
 const old=extract(source);
 assert.equal(old.split(anchor).length,2,'unique merge anchor');
 assert.equal(source.split(old).length,2,'unique exact merge');
 const next=old.replace(anchor,delta);
 const patched=source.replace(old,next);
 assert.equal(patched.replace(next,old),source,'only exact merge changed');
 return {patched,old,next};
}
const clone=x=>structuredClone(x);
const row=(id,count,extra={})=>({id,likeCount:count,stats:{likeCount:count,playCount:7},...extra});
const bundle=(items,revision=1,nickname='before')=>({uid:'owner',revision,handle:'owner',followSync354:{exact:true,pending:{proof:'preserve'}},body:{data:{revision,items,profile:{uid:'owner',handle:'owner',nickname,followerCount:4,followingCount:5,socialLinks:{site:'old'}}}}});
function fixture(source,{enabled=true,current=bundle([row('a',2),row('b',0)],10),race=null}={}){
 let value=clone(current),etag=1,reads=0,writes=0;
 const env={PROFILE_MEDIA:{put:async(key,raw,opts)=>{
   writes++;
   if(race){value=clone(race);etag++;race=null}
   if(opts.onlyIf.etagMatches!==String(etag))return null;
   value=JSON.parse(raw);etag++;return {etag:String(etag)};
 }}};
 Object.defineProperty(env,'DB',{get(){throw Error('D1_ACCESS_FORBIDDEN')}});
 const deps={readFollowProfile354:async()=>{reads++;return {bundle:clone(value),key:'profile:owner',object:{etag:String(etag),customMetadata:{keep:'yes'}}}},throwApi:()=>{throw Error('CAS_HOLD')},COMMON_PUBLIC_LIKE_WINDOW_ACTIVE_448:enabled};
 const invoke=new Function(...Object.keys(deps),source+'\nreturn mergeSharedProfile355;')(...Object.values(deps));
 return {invoke:(incoming,fields=null)=>invoke(env,incoming,{mode:'overlay348'},fields),get:()=>clone(value),metrics:()=>({reads,writes})};
}
export async function verifyPinnedProfileMerge355(source){
 const {old,next,patched}=patchPinnedProfileMerge355(source);
 let passes=0;
 const run=async(name,fn)=>{await fn();passes++;console.log(name+'=PASS')};
 const stale=bundle([row('a',1),row('b',9)],2,'new');
 const counts=f=>f.get().body.data.items.map(x=>x.likeCount);
 await run('OLD_ACTIVE_REPRODUCES_STALE_OVERWRITE',async()=>{const f=fixture(old);await f.invoke(stale);assert.deepEqual(counts(f),[1,9])});
 await run('STALE_MIRROR_PRESERVES_PUBLISHED_COUNTS_AND_ZERO',async()=>{const f=fixture(next);await f.invoke(stale);assert.deepEqual(counts(f),[2,0]);assert.deepEqual(f.get().body.data.items.map(x=>x.stats.likeCount),[2,0]);assert.equal(f.get().body.data.profile.nickname,'new');assert.deepEqual(f.metrics(),{reads:1,writes:1})});
 await run('UNRELATED_HIGHER_PROFILE_REVISION_NOT_LIKE_AUTHORITY',async()=>{const f=fixture(next);await f.invoke(bundle([row('a',0),row('b',9)],999));assert.deepEqual(counts(f),[2,0]);assert.equal(f.get().revision,1000)});
 await run('TRUE_UNLIKE_ZERO_PRESERVED_AFTER_CANONICAL_PROJECTION',async()=>{const f=fixture(next,{current:bundle([row('a',0)],11)});await f.invoke(bundle([row('a',4)],20));assert.deepEqual(counts(f),[0])});
 await run('MEMBERSHIP_AND_NON_LIKE_METADATA_PRESERVED',async()=>{const f=fixture(next);await f.invoke(bundle([row('a',1,{title:'edited',stats:{likeCount:1,playCount:99}}),row('new',3)],12));assert.deepEqual(f.get().body.data.items.map(x=>x.id),['a','new']);assert.deepEqual(counts(f),[2,3]);assert.equal(f.get().body.data.items[0].title,'edited');assert.equal(f.get().body.data.items[0].stats.playCount,99)});
 await run('FIELDS_ONLY_AND_FOLLOW_RECOVERY_UNCHANGED',async()=>{const f=fixture(next);await f.invoke(stale,{nickname:'edit',followerCount:100,followingCount:100});assert.deepEqual(counts(f),[2,0]);assert.equal(f.get().body.data.profile.followerCount,4);assert.equal(f.get().body.data.profile.followingCount,5);assert.deepEqual(f.get().followSync354,{exact:true,pending:{proof:'preserve'}})});
 await run('CAS_RETRY_USES_NEWEST_COUNT_AND_FOLLOW_STATE',async()=>{const newer=bundle([row('a',3),row('b',0)],11);newer.body.data.profile.followerCount=6;newer.followSync354.pending={newer:'keep'};const f=fixture(next,{race:newer});await f.invoke(stale);assert.deepEqual(counts(f),[3,0]);assert.equal(f.get().body.data.profile.followerCount,6);assert.deepEqual(f.get().followSync354.pending,{newer:'keep'});assert.deepEqual(f.metrics(),{reads:2,writes:2})});
 await run('MALFORMED_EXISTING_COUNT_FAILS_BEFORE_PUT',async()=>{const f=fixture(next,{current:bundle([row('a',-1)],10)});await assert.rejects(f.invoke(stale),/448_PROFILE_PUBLISHED_COUNT_INVALID/);assert.equal(f.metrics().writes,0)});
 await run('448_OFF_COMPATIBILITY',async()=>{const f=fixture(next,{enabled:false});await f.invoke(stale);assert.deepEqual(counts(f),[1,9])});
 console.log('EXACT_MERGE_TESTS='+passes+'/9; candidateSHA256='+sha(patched)+'; source-only, synthetic CAS, D1 access forbidden');
 return {old,next};
}
