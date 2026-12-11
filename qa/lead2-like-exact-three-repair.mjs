// Pure bounded repair plan; no network, credentials, DB or object writes.
// Operational executor must hold the proven settlement boundary and use the
// exact fresh object ETag. No automatic rebase/retry or unconditional PUT.
import assert from 'node:assert/strict';
const idOf=x=>String(x?.id||x?.trackId||'').trim();
const validCount=n=>Number.isSafeInteger(n)&&n>=0;
const norm=s=>String(s??'').normalize('NFC').replace(/\s+/g,'').trim();
const approvedTitles=['지금 너로, 충분해','저 하늘 닿을때까지','창문을 조금 열고(테스트)'].map(norm);
export function planExactThreeProfileRepair({ownerUid,snapshot,etag,targets,nowMs}){
 if(typeof ownerUid!=='string'||!ownerUid||typeof etag!=='string'||!etag||etag==='*'||!Number.isSafeInteger(nowMs)||nowMs<=0)throw Error('REPAIR_INPUT_HOLD');
 const data=snapshot?.body?.data;
 if(data?.profile?.uid!==ownerUid||(snapshot.uid&&snapshot.uid!==ownerUid)||!Array.isArray(data.items)||data.items.length>100)throw Error('REPAIR_PROFILE_HOLD');
 if(!Array.isArray(targets)||targets.length!==3)throw Error('REPAIR_SCOPE_HOLD');
 const ids=new Set(),titles=new Set(),expected=new Map();
 for(const t of targets){
   if(typeof t.trackId!=='string'||!t.trackId||t.trackId.length>512||ids.has(t.trackId)||t.ownerUid!==ownerUid||t.isPublic!==true||t.status!=='published')throw Error('REPAIR_IDENTITY_HOLD');
   const title=norm(t.title);if(!approvedTitles.includes(title)||titles.has(title))throw Error('REPAIR_TITLE_HOLD');
   const matches=data.items.filter(x=>idOf(x)===t.trackId);
   if(matches.length!==1||norm(matches[0].title??matches[0].name)!==title||data.items.filter(x=>norm(x.title??x.name)===title).length!==1)throw Error('REPAIR_TRACK_HOLD');
   const n=t.publishedCount;
   if(!validCount(n)||![t.cardCount,t.latestCount,t.popularCount].every(x=>x===n))throw Error('REPAIR_AUTHORITY_HOLD');
   ids.add(t.trackId);titles.add(title);expected.set(t.trackId,n);
 }
 let changed=0;
 const items=data.items.map(item=>{
   if(!expected.has(idOf(item)))return item;
   const n=expected.get(idOf(item));
   if(item.stats!==undefined&&(!item.stats||typeof item.stats!=='object'||Array.isArray(item.stats)))throw Error('REPAIR_STATS_HOLD');
   if(item.likeCount===n&&(!item.stats||item.stats.likeCount===n))return item;
   changed++;
   return {...item,likeCount:n,...(item.stats?{stats:{...item.stats,likeCount:n}}:{})};
 });
 if(!changed)return {status:'NO_CHANGE',changed:0,etag,write:null};
 const r1=snapshot.revision,r2=data.revision;
 if(!validCount(r1)||!validCount(r2)||Math.max(r1,r2)>=Number.MAX_SAFE_INTEGER)throw Error('REPAIR_REVISION_HOLD');
 const revision=Math.max(r1,r2)+1;
 // Matches active 416 profile writer's revision and top-level timestamp contract.
 const next={...snapshot,revision,updatedAt:nowMs,body:{...snapshot.body,data:{...data,items,revision}}};
 return {status:'PLAN_ONLY',changed,etag,write:next};
}
const row=(id,title,likeCount)=>({id,title,likeCount,stats:{likeCount,playCount:7},extra:'keep'});
function fixture(){
 const items=[row('a','지금 너로, 충분해',1),row('b','저 하늘 닿을때까지',0),row('c','창문을 조금 열고(테스트)',0),row('d','other',9)];
 const ownerUid='fixture-owner',snapshot={uid:ownerUid,revision:7,updatedAt:100,followSync354:{pending:{keep:1}},body:{data:{revision:7,profile:{uid:ownerUid,followerCount:8},items,other:'keep'}}};
 const targets=items.slice(0,3).map((x,i)=>({trackId:x.id,title:x.title,ownerUid,isPublic:true,status:'published',publishedCount:[2,2,1][i],cardCount:[2,2,1][i],latestCount:[2,2,1][i],popularCount:[2,2,1][i]}));
 return {ownerUid,snapshot,etag:'E7',targets,nowMs:200};
}
export function verifyRepairPlan(){
 let n=0;const test=(name,run)=>{run();n++;console.log(name+'=PASS')};
 test('REPAIR_EXACT_THREE_PRESERVE_OTHER_FIELDS',()=>{
   const f=fixture(),before=structuredClone(f.snapshot),p=planExactThreeProfileRepair(f);
   assert.equal(p.changed,3);assert.equal(p.etag,'E7');assert.equal(p.write.revision,8);
   assert.deepEqual(p.write.body.data.items.map(x=>x.likeCount),[2,2,1,9]);
   assert.deepEqual(p.write.body.data.items.map(x=>x.stats.likeCount),[2,2,1,9]);
   assert.deepEqual(p.write.followSync354,before.followSync354);assert.deepEqual(p.write.body.data.profile,before.body.data.profile);
   assert.deepEqual(p.write.body.data.items[3],before.body.data.items[3]);assert.deepEqual(f.snapshot,before);
 });
 test('REPAIR_ALREADY_MATCHED_ZERO_WRITES',()=>{const f=fixture(),p=planExactThreeProfileRepair(f);f.snapshot=p.write;assert.equal(planExactThreeProfileRepair(f).write,null)});
 test('REPAIR_LATEST_COUNT_NOT_HARDCODED',()=>{const f=fixture();Object.assign(f.targets[0],{publishedCount:0,cardCount:0,latestCount:0,popularCount:0});assert.equal(planExactThreeProfileRepair(f).write.body.data.items[0].likeCount,0)});
 test('REPAIR_IN_FLIGHT_OR_DIVERGENT_AUTHORITY_HOLD',()=>{const f=fixture();f.targets[0].cardCount=99;assert.throws(()=>planExactThreeProfileRepair(f),/AUTHORITY_HOLD/)});
 test('REPAIR_WRONG_OWNER_OR_PRIVATE_HOLD',()=>{const f=fixture();f.targets[0].isPublic=false;assert.throws(()=>planExactThreeProfileRepair(f),/IDENTITY_HOLD/);f.targets[0].isPublic=true;f.targets[0].ownerUid='other';assert.throws(()=>planExactThreeProfileRepair(f),/IDENTITY_HOLD/)});
 test('REPAIR_MISSING_DUPLICATE_OR_WRONG_TRACK_HOLD',()=>{const f=fixture();f.snapshot.body.data.items.push({...f.snapshot.body.data.items[0]});assert.throws(()=>planExactThreeProfileRepair(f),/TRACK_HOLD/);f.snapshot.body.data.items.pop();f.targets[0].trackId='d';assert.throws(()=>planExactThreeProfileRepair(f),/TRACK_HOLD/)});
 test('REPAIR_WILDCARD_ETAG_OR_UNAPPROVED_SCOPE_HOLD',()=>{const f=fixture();f.etag='*';assert.throws(()=>planExactThreeProfileRepair(f),/INPUT_HOLD/);f.etag='E7';f.targets.pop();assert.throws(()=>planExactThreeProfileRepair(f),/SCOPE_HOLD/)});
 console.log('REPAIR_PLAN_TESTS='+n+'/7; no operational adapter or cloud writes');
}
