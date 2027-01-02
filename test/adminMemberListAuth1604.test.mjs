import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyListAuthRecord, readMissingMemberAuth, selectMissingMemberAuthTargets, toListAuthRecord } from '../src/lib/adminMemberListAuth1604.ts';

const user = { uid: 'u', role: 'free', providerIds: [], emailVerified: undefined, accountStatus: 'active' };
const record = uid => ({ targetUid: uid, exists: true, checkedAt: 100, providerIds: ['google.com'], emailVerified: true, disabled: false, createdAt: 3, lastSignInAt: 4 });

test('actual results update list provider and verification without mutating member data', () => {
  const result = toListAuthRecord(record('u'));
  assert.deepEqual(result, { exists: true, providerIds: ['google.com'], emailVerified: true });
  const shown = applyListAuthRecord(user, result);
  assert.deepEqual(shown.providerIds, ['google.com']);
  assert.equal(shown.emailVerified, true);
  assert.equal(shown.role, user.role);
  assert.deepEqual(user.providerIds, []);
  assert.deepEqual(applyListAuthRecord(shown, { exists: false }).providerIds, []);
});
test('tombstones are preserved', () => {
  const deleted = { ...user, authDeletedAt: 123 };
  assert.equal(applyListAuthRecord(deleted, toListAuthRecord(record('u'))), deleted);
});
test('only distinct unchecked visible targets, hard cap 12', () => {
  const checked = new Map([['a', { exists: false }]]);
  const ids = ['a', 'b', 'b', ...Array.from({ length: 30 }, (_,i) => String(i))];
  const targets = selectMissingMemberAuthTargets(ids, checked);
  assert.equal(targets.length, 12);
  assert.equal(targets[0], 'b');
  assert.equal(targets.includes('a'), false);
  assert.equal(new Set(targets).size, 12);
});
test('one sequential lookup per UID with no retries or extra metadata', async () => {
  const calls = [];
  const status = await readMissingMemberAuth(['a', 'a', 'b'], () => true, async uid => { calls.push(uid); return record(uid); });
  assert.deepEqual(calls, ['a', 'b']);
  assert.equal(status.records.size, 2);
  assert.deepEqual([...status.records].map(([uid, data]) => [uid, Object.keys(data)]), [['a', ['exists','providerIds','emailVerified']], ['b', ['exists','providerIds','emailVerified']]]);
});
test('scope change rejects late response and prevents subsequent requests', async () => {
  let valid = true; const calls = [];
  const status = await readMissingMemberAuth(['a', 'b', 'c'], () => valid, async uid => { calls.push(uid); if (uid === 'b') valid = false; return record(uid); });
  assert.deepEqual(calls, ['a', 'b']);
  assert.equal(status.records.size, 0);
});
test('failure or wrong target stops all remaining reads', async () => {
  for (const lookup of [async () => { throw Error('denied'); }, async () => record('wrong')]) {
    let calls = 0;
    const status = await readMissingMemberAuth(['a','b'], () => true, async () => { calls++; return lookup(); });
    assert.equal(status.failed, true);
    assert.equal(calls, 1); assert.equal(status.records.size, 0);
  }
});
test('UI reuses scoped detail result, does not persist overlay, and manual scan is explicitly triggered', () => {
  const src = readFileSync(new URL('../src/pages/AdminUserManagementPage.tsx', import.meta.url), 'utf8');
  assert.match(src, /setAuthLookup\(\{ callerUid, snapshot \}\);\s+rememberListAuth\(callerUid, epoch, targetUid, toListAuthRecord\(snapshot\)\)/);
  assert.match(src, /const sourceUser = latestUsers.current.find/);
  assert.match(src, /onClick=\{\(\) => void confirmMissingListAuth\(\)\}/);
  assert.match(src, /listAuthScanInFlight.current/);
  assert.match(src, /syncAdminMemberAuthRecord/);
  assert.match(src, /persisted !== true/);
  assert.match(src, /접속 자동 갱신/);
  assert.match(src, /isVerified \? 'text-violet-300' : 'text-violet-400'/);
  assert.match(src, /isEmailVerified \? 'text-violet-300' : 'text-violet-400'/);
  assert.doesNotMatch(src, /persistUserList\(usersWithAuth|localStorage\.setItem\([^\n]*listAuth/i);
});

test('partial result returned as a single map, failure stops further reads', async () => {
  const calls = [];
  const status = await readMissingMemberAuth(['a', 'b', 'c'], () => true, async uid => {
    calls.push(uid);
    if (uid === 'b') throw Error('offline');
    return record(uid);
  });
  assert.deepEqual(calls, ['a', 'b']);
  assert.equal(status.failed, true);
  assert.deepEqual([...status.records.keys()], ['a']);
});
test('manual scan publishes one result map and guards detail reads/mutations', () => {
  const src = readFileSync(new URL('../src/pages/AdminUserManagementPage.tsx', import.meta.url), 'utf8');
  const scan = src.slice(src.indexOf('const confirmMissingListAuth'), src.indexOf('const presenceTargetUids'));
  assert.match(scan, /detailMutationInFlight\.current \|\| isSaving \|\| activeAdminAction \|\| pendingDetailAuth\.current\.size > 0/);
  assert.equal((scan.match(/rememberListAuthRecords\(/g) || []).length, 1);
  assert.match(scan, /if \(valid\(\)\) \{[\s\S]*rememberListAuthRecords\(callerUid, epoch, result.records\)/);
  assert.doesNotMatch(scan, /rememberListAuth\(/);
  assert.match(src, /pendingDetailAuth\.current\.add\(seq\)/);
  assert.match(src, /pendingDetailAuth\.current\.delete\(seq\)/);
  assert.match(src, /previous\.epoch !== mutationEpoch/);
});
