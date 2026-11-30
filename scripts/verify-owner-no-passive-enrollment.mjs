import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {webcrypto} from 'node:crypto';
const load=(path,require,globals={})=>{
 const exports={};
 const compiled=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022
 }}).outputText;
 vm.runInNewContext(compiled,{exports,require,URLSearchParams,TextEncoder,crypto:webcrypto,...globals});
 return exports;
};
const helper=load('src/lib/ownerFollowCanaryTab634.ts');
const core=load('src/services/explorePublicFollowCore668.ts');
let calls=0,subscriptions=[],snapshots=[],writes=0;
const birth='Mon, 01 Jan 2024 00:00:00 GMT';
const principal={uid:'Owner',metadata:{creationTime:birth},epoch:undefined};
const auth={currentUser:principal};
const window={location:{hostname:'soridraw.com',search:''},sessionStorage:{getItem:()=>null}};
const database={ref:(_,path)=>path,onValue:(path,callback)=>{
 subscriptions.push(path);snapshots.push(callback);return ()=>{};
}};
const common=name=>{
 if(name==='firebase/database')return database;
 if(name==='../firebase')return {auth,realtimeDb:{}};
 if(name==='../lib/ownerFollowCanaryTab634')return helper;
 if(name==='./explorePublicFollowCore668')return core;
 if(name==='firebase/auth')return {getIdTokenResult:async()=>({claims:{soridrawFollowEpoch532:principal.epoch}})};
 if(name==='firebase/app')return {getApp:()=>({})};
 if(name==='firebase/functions')return {getFunctions:()=>({}),httpsCallable:()=>{
  calls++;return async()=>{writes++;throw Error('unexpected enrollment')};
 }};
 throw Error('unexpected import '+name);
};
const publicService=load('src/services/explorePublicFollowSync668.ts',common,{window});
const ownerService=load('src/services/exploreOwnerFollowerSync542.ts',name=>
 name==='./explorePublicFollowSync668'?publicService:common(name),{window});
const subscribe=ownerService.subscribeExploreOwnerFollower542;
const received=[],observed=[];
const attach=()=>subscribe('Owner',()=>{},s=>received.push(s),()=>observed.push(true));
for(const host of ['soridraw.com','preview.soridraw.com']){
 window.location.hostname=host;
 await attach();
 assert.equal(subscriptions.at(-1),'publicSync/exploreFollowProfiles667/Owner');
}
assert.equal(calls,0);assert.equal(writes,0);
const callback=snapshots.at(-1);
callback({val:()=>null});assert.equal(observed.length,1);assert.equal(received.length,0);
const digest=await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(
 ['soridraw-public-follow-auth-669','Owner',Date.parse(birth)])));
const generation=Buffer.from(digest).toString('hex').slice(0,32);
const event={profileUid:'Owner',generation,revision:2,followerCount:3,followingCount:4,
 public:true,commitId:'b'.repeat(64),at:Date.now()};
callback({val:()=>({...event,generation:'c'.repeat(32)})});assert.equal(received.length,0);
callback({val:()=>event});assert.equal(received.length,1);
callback({val:()=>event});assert.equal(received.length,1);
auth.currentUser={...principal,uid:'Other'};
callback({val:()=>({...event,revision:3})});assert.equal(received.length,1);
auth.currentUser=principal;
const count=subscriptions.length;
await subscribe('Other',()=>{},()=>{});assert.equal(subscriptions.length,count);
for(const host of ['test.soridraw.com','localhost','evil.soridraw.com']){
 window.location.hostname=host;await attach();assert.equal(subscriptions.length,count);
}
window.location.hostname='soridraw.com';principal.epoch='a'.repeat(32);
await attach();assert.equal(subscriptions.at(-1),'ownerFollowerSync532/Owner');
assert.equal(calls,0);assert.equal(writes,0);
console.log('OWNER_PROFILE_PASSIVE_ENROLLMENT_ZERO_PUBLIC_FALLBACK_EXISTING_PRIVATE_SCOPE=PASS');
console.log('PRIVATE_UNENROLLED_TARGET_DELIVERY=HOLD_NOT_RELEASE_READY');
