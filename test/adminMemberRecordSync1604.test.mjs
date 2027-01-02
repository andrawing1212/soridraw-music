import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planMemberAuthSync} from '../functions/src/adminMemberRecordSync1604.ts';
const snap={providerIds:['google.com'],emailVerified:true};
test('only confirmed fields and timestamp are changed, never role or rights',()=>{
 assert.deepEqual(planMemberAuthSync({role:'admin',providerIds:[],emailVerified:false},snap,100),{kind:'update',fields:{providerIds:['google.com'],emailVerified:true,adminAuthRecordedAt:100}});
 assert.deepEqual(planMemberAuthSync({providerIds:['google.com'],emailVerified:true},snap,100),{kind:'unchanged'});
});
test('missing/deleted and more recent reset/record never overwritten',()=>{
 for(const data of [undefined,{authDeleted:true},{authDeletedAtMs:1}])assert.equal(planMemberAuthSync(data,snap,100).kind,'missing');
 for(const data of [{emailVerificationResetAtMs:100},{emailVerificationResetAt:{toMillis:()=>101}},{adminAuthRecordedAt:101}])assert.equal(planMemberAuthSync(data,snap,100).kind,'stale');
});
test('callable checks authorization before single-target read; classification master-only',()=>{
 const src=readFileSync(new URL('../functions/src/index.ts',import.meta.url),'utf8');
 const sync=src.slice(src.indexOf('export const syncAdminMemberAuthRecord'),src.indexOf('export const setAdminMemberAgentClassification'));
 assert.ok(sync.indexOf('requireAdminCaller')<sync.indexOf('readAdminMemberAuthSnapshot'));
 // 읽기·쓰기 순서는 syncMemberAuthRecord 가 transaction 안에서 담당한다(adminMemberSyncRace1604 에서 검증).
 assert.match(sync,/syncMemberAuthRecord\(caller\.db/);assert.doesNotMatch(sync,/listUsers|updateUser\(/);
 const classify=src.slice(src.indexOf('export const setAdminMemberAgentClassification'),src.indexOf('export const getAdminPresence'));
 assert.match(classify,/requireMasterCaller/);assert.match(classify,/getStaffRole\(data\)/);assert.match(classify,/targetUid === caller.requesterUid/);
 assert.doesNotMatch(classify,/listUsers|updateUser\(/);
});
