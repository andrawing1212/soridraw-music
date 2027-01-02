import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isValidMemberAuthTarget, readAdminMemberAuthSnapshot } from '../functions/src/adminMemberAuthSnapshot1604.ts';
const uid = 'synthetic';
const source = readFileSync(new URL('../functions/src/index.ts', import.meta.url), 'utf8');
const user = { uid, emailVerified: true, disabled: false, providerData: [{ providerId: 'password' }, { providerId: 'google.com' }, { providerId: 'password' }], metadata: { creationTime: '2026-01-01T00:00:00Z', lastSignInTime: '2026-02-01T00:00:00Z' }, email: 'not-returned', passwordHash: 'not-returned' };
test('accept only single nonempty bounded exact UID', () => {
  assert.equal(isValidMemberAuthTarget(uid), true);
  for (const invalid of [[], {}, '', ' ', ' a ', 'x'.repeat(129), null, 5]) assert.equal(isValidMemberAuthTarget(invalid), false);
});
test('permission denial stops Auth lookup before any target metadata', async () => {
  let called = 0;
  await assert.rejects(readAdminMemberAuthSnapshot({}, uid, {
    authorize: async () => { throw new Error('denied'); },
    readAuthUser: async () => { called++; return user; },
  }), /denied/);
  assert.equal(called, 0);
});
test('one lookup and minimal Auth metadata; never return secret fields or email', async () => {
  let checks = 0, reads = 0;
  const result = await readAdminMemberAuthSnapshot({}, uid, { authorize: async () => { checks++; }, readAuthUser: async target => { assert.equal(target,uid); reads++; return user; }, now: () => 17 });
  assert.equal(checks, 1); assert.equal(reads, 1);
  assert.deepEqual(result, {targetUid:uid, checkedAt:17, exists:true, providerIds:['password','google.com'],emailVerified:true,disabled:false,createdAt:Date.parse(user.metadata.creationTime),lastSignInAt:Date.parse(user.metadata.lastSignInTime)});
});
test('missing user versus failed lookup and invalid timestamp are distinct', async () => {
  const authorize = async () => {};
  const missing = await readAdminMemberAuthSnapshot({}, uid, {authorize,readAuthUser:async()=>{throw {code:'auth/user-not-found'};},now:()=>17});
  assert.deepEqual(missing,{targetUid:uid,checkedAt:17,exists:false});
  await assert.rejects(readAdminMemberAuthSnapshot({}, uid, {authorize,readAuthUser:async()=>{throw new Error('offline');}}),/offline/);
  const actual = await readAdminMemberAuthSnapshot({}, uid, {authorize,readAuthUser:async()=>({...user,metadata:{creationTime:'bad'}})});
  assert.equal(actual.createdAt,null); assert.equal(actual.lastSignInAt,null);
});
test('export reuses existing scoped admin check and never writes or lists', () => {
  const segment = source.slice(source.indexOf('export const getAdminMemberAuthSnapshot ='),source.indexOf('// #1604: explicit one-target synchronization'));
  assert.match(segment,/requireAdminCaller\(req, "userManagement"\)/);
  assert.match(segment,/status !== "active"/);
  assert.match(segment,/admin\.auth\(\)\.getUser\(uid\)/);
  assert.doesNotMatch(segment,/listUsers|\.set\(|\.update\(|deleteUser|revokeRefreshTokens/);
});

test('one selected-target Auth lookup per detail, strict parser, no polling/persistence', async () => {
  const { parseAdminMemberAuthSnapshot } = await import('../src/lib/adminMemberAuthSnapshot1604.ts');
  assert.deepEqual(parseAdminMemberAuthSnapshot({ targetUid:uid, checkedAt:17, exists:false },uid), {targetUid:uid,checkedAt:17,exists:false});
  assert.equal(parseAdminMemberAuthSnapshot({targetUid:'other',checkedAt:17,exists:false},uid),null);
  assert.equal(parseAdminMemberAuthSnapshot({targetUid:uid,checkedAt:17,exists:true,providerIds:[],emailVerified:'true',disabled:false,createdAt:null,lastSignInAt:null},uid),null);
  const page = readFileSync(new URL('../src/pages/AdminUserManagementPage.tsx', import.meta.url), 'utf8');
  assert.equal((page.match(/httpsCallable\(functions, 'getAdminMemberAuthSnapshot'\)/g) || []).length, 1);
  assert.match(page,/onClick=\{\(\) => void requestActualAuthSnapshot\(\)\}/);
  assert.equal((page.match(/void requestActualAuthSnapshot\(scope\)/g)||[]).length,1);
  assert.match(page,/seq !== authLookupSeq\.current \|\| !valid\(\)/);
  assert.match(page,/authLookup\.snapshot\.targetUid === selectedUser\?\.uid/);
});
