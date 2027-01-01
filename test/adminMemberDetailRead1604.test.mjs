import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMemberDetailReadSession, replaceSelectedMember, recordedJoinDate } from '../src/lib/adminMemberDetailRead1604.ts';
const page=readFileSync(new URL('../src/pages/AdminUserManagementPage.tsx',import.meta.url),'utf8');
test('one request per selected scope; repeat clicks coalesce and explicit retry permitted',()=>{
 const r=createMemberDetailReadSession(), a=r.open('admin','a'), t=r.begin(a);
 assert.ok(t);assert.equal(r.open('admin','a'),null);assert.equal(r.begin(a),null);
 r.finish(a,t);assert.ok(r.begin(a));
});
test('late result after target switch, close and same-member reopen cannot apply',()=>{
 const r=createMemberDetailReadSession(), a=r.open('admin','a'), ta=r.begin(a);
 const b=r.open('admin','b'), tb=r.begin(b);assert.equal(r.accepts(a,ta),false);
 r.finish(a,ta);assert.equal(r.accepts(b,tb),true);
 r.close(); const newB=r.open('admin','b'), next=r.begin(newB);
 assert.equal(r.accepts(b,tb),false);assert.equal(r.accepts(newB,next),true);
});
test('actor scope changes and stale completion cannot clear next request',()=>{
 const r=createMemberDetailReadSession(), a=r.open('admin-a','x'), ta=r.begin(a);
 const b=r.open('admin-b','x'), tb=r.begin(b);r.finish(a,ta);
 assert.equal(r.matches(a),false);assert.equal(r.accepts(b,tb),true);
});
test('known historical date is preserved, missing and invalid date stay unknown',()=>{
 assert.equal(recordedJoinDate(1234),1234);for(const invalid of [0,undefined,NaN,-1,Infinity])assert.equal(recordedJoinDate(invalid),undefined);
 assert.doesNotMatch(page,/createdAt: 0,/);
 assert.match(page,/recordedJoinDate\(selectedUser.createdAt\)/);
});
test('only targeted row refresh; never insert new row or overwrite different member',()=>{
 const a={uid:'a',count:2},b={uid:'b',count:3},fresh={uid:'a',count:5};
 assert.deepEqual(replaceSelectedMember([a,b],fresh),[fresh,b]);
 assert.deepEqual(replaceSelectedMember([b],fresh),[b]);
});
test('detail reads one forced-server doc, no write, no polling; errors retain prior display and disable actions',()=>{
 const read=page.slice(page.indexOf('const refreshMemberDetail ='),page.indexOf('const executeUpdate ='));
 assert.equal((read.match(/getDocFromServer\(doc\(db, 'users', scope.targetUid\)\)/g)||[]).length,1);
 assert.doesNotMatch(read,/updateDoc|setDoc|getDocs\(|setInterval|onSnapshot/);
 assert.match(read,/snapshot.metadata.fromCache \|\| snapshot.metadata.hasPendingWrites/);
 assert.match(read,/accepts\(scope, ticket\)/);
 assert.match(read,/syncEditForm\(freshUser\)/);
 assert.match(page,/detailRecordStatus !== 'ready'/);
 const open=page.slice(page.indexOf('const openDetail ='),page.indexOf('const syncEditForm ='));
 assert.equal((open.match(/refreshMemberDetail\(scope\)/g)||[]).length,1);
});
