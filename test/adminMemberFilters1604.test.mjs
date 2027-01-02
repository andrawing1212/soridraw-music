import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyMemberFilters, matchesMember, allDates, dateKey, presetRange, sortMembers, billingKey, deviceKeys} from '../src/lib/adminMemberFilters1604.ts';
const row = (props={})=>({uid:'u',role:'free',providerIds:['password'],emailVerified:true,paymentStatus:'none',accountStatus:'active',createdAt:Date.parse('2026-12-31T15:00:00Z'),...props});
const match = (u,f={},term='',range=allDates,state='active',dev=[])=>matchesMember(u,{...emptyMemberFilters(),...f},term,range,state,dev);
test('agent default hidden, explicit selection, ordinary email not hidden, staff protected',()=>{
 const agent=row({adminAgentAccount:true});
 assert.equal(match(agent),false); assert.equal(match(agent,{provider:['agent']}),true);
 assert.equal(match(row(),{provider:['agent']}),false); assert.equal(match(row(),{provider:['agent','email']}),true);
 assert.equal(match(row({adminAgentAccount:true,staffRole:'master',role:'admin'})),true);
});
test('OR within categories and AND between, linked Apple included',()=>{
 const u=row({providerIds:['google.com','apple.com'],role:'pro'});
 assert.equal(match(u,{provider:['email','apple'],role:['basic','pro']}),true);
 assert.equal(match(u,{provider:['apple'],role:['free']}),false);
 assert.equal(match(row({emailVerified:undefined}),{verification:['unverified']}),false);
});
test('date range inclusive on KST day and month clamp',()=>{
 assert.equal(dateKey(Date.parse('2026-12-31T15:00:00Z')),'2027-01-01');
 assert.equal(match(row(),{},'',{preset:'custom',start:'2027-01-01',end:'2027-01-01'}),true);
 assert.equal(match(row(),{},'',{preset:'custom',start:'2026-12-31',end:'2026-12-31'}),false);
 assert.equal(presetRange('month',Date.parse('2027-03-31T00:00:00Z')).start,'2027-02-28');
});
test('device and state only use recorded data; payment not guessed',()=>{
 assert.deepEqual(deviceKeys([{platform:'iOS',deviceType:'tablet'}]),['ios','tablet']);
 assert.equal(match(row(),{device:['mobile']}),false);
 assert.equal(match(row(),{presence:['away']},'',allDates,'background'),true);
 assert.equal(billingKey(row({paymentStatus:'active',planName:'PRO'})),'active');
 assert.equal(billingKey(row({paymentStatus:'active',planName:'1년 구독'})),'yearly');
});
test('search and stable sort',()=>{
 assert.equal(match(row({email:'TEST@example.invalid'}),{},'test'),true);
 assert.deepEqual(sortMembers([row({uid:'b',createdAt:10}),row({uid:'a',createdAt:20})],'joined',()=>0).map(u=>u.uid),['a','b']);
});
