// Isolated, no Firebase/network: execute the actual admin-page parsing/clock
// functions after stripping TS annotations. Node 22.13+ or existing tsx runner.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const page = readFileSync(new URL('../src/pages/AdminUserManagementPage.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const functions = readFileSync(new URL('../functions/src/index.ts', import.meta.url), 'utf8');
const slice = (src, from, to) => {
  const a = src.indexOf(from);
  const b = src.indexOf(to, a + from.length);
  assert.ok(a >= 0 && b > a);
  return src.slice(a, b);
};
const code = [
  slice(page, 'const selectAdminPresenceTargets =', '\nconst PRESENCE_CLOCK_TICK_MS'),
  slice(app, 'export function getTimestampMs(', '\nconst formatGeneratedDateTimeLabel').replace('export function', 'function'),
  slice(page, 'const getRecentActivityAt =', '\nconst formatTimestamp'),
  slice(page, 'const toRecordedCount =', '\nconst StaffBadge ='),
  'globalThis.api = { parseUserDocument, getRecentActivityAt, selectAdminPresenceTargets, replaceQueriedPresence };',
].join('\n');
const context = vm.createContext({ normalizeStaffRole: () => null, normalizeAdminPermissions: () => ({}) });
const javascript = nodeModule.stripTypeScriptTypes
  ? nodeModule.stripTypeScriptTypes(code)
  : (await import('typescript')).default.transpile(code, { target: 7 });
vm.runInContext(javascript, context);
const { parseUserDocument, getRecentActivityAt, selectAdminPresenceTargets, replaceQueriedPresence } = context.api;

test('missing date/disabled/Auth login do not fabricate a value from app login', () => {
  const result = parseUserDocument('synthetic', { lastLoginAt: 1000 }, 2000);
  assert.equal(result.createdAt, 0);
  assert.equal(result.authDisabled, undefined);
  assert.equal(result.authLastSignInAt, undefined);
  assert.equal(result.lastLoginAt, 1000);
  assert.equal(result.adminRecordReadAt, 2000);
});
test('explicit false, zero count and Auth timestamp are preserved', () => {
  const result = parseUserDocument('synthetic', { createdAt: 1000, authDisabled: false, authLastSignInAt: 1200, favoriteCount: 0 }, 2000);
  assert.equal(result.createdAt, 1000);
  assert.equal(result.authDisabled, false);
  assert.equal(result.authLastSignInAt, 1200);
  assert.equal(result.favoriteCount, 0);
});
test('manual correction or forced logout timestamp is not member activity', () => {
  assert.equal(getRecentActivityAt({ lastLoginAt: 1000, lastSeenAt: 1200, adminPresenceStateAt: 2000, forceLogoutAt: 2100 }, { lastActivityAt: 1100, lastSeenAt: 1800 }), 1100);
  assert.equal(getRecentActivityAt({ adminPresenceStateAt: 2000 }), undefined);
});
test('legacy cache does not assert fabricated Auth data or today as join date', () => {
  assert.match(page, /cached\.users\.map\(\(user\) => user\.adminRecordReadAt \? user : \{[\s\S]*?createdAt: 0,[\s\S]*?authDisabled: undefined,[\s\S]*?authLastSignInAt: undefined/);
  assert.equal((page.match(/metadata\.fromCache && !.*?metadata\.hasPendingWrites/g) || []).length, 3);
});
test('presence selection stays bounded, opening a detail prioritizes its UID and separates offline', () => {
  const visible = Array.from({ length: 50 }, (_, i) => 'member' + i);
  const before = selectAdminPresenceTargets(visible).join('|');
  assert.equal(selectAdminPresenceTargets(visible, visible[15]).join('|'), before);
  const selected = selectAdminPresenceTargets(visible, 'another-member');
  assert.equal(selected.length, 50);
  assert.ok(selected.includes('another-member'));
  assert.match(page, /selectAdminPresenceTargets\(/);
  assert.match(page, /presenceFilter === 'offline' && presence === 'offline'/);
  assert.match(page, /presenceFilter === 'unknown' && presence === 'unknown'/);
});
test('no paginated last-admin heuristic; existing master guards remain on client and callable', () => {
  assert.doesNotMatch(page, /const adminCount = usersWithAuth/);
  assert.match(page, /selectedStaffRole === 'master' && \(roleChanged \|\| statusChanged\)/);
  const callable = slice(functions, 'export const masterSetAdminAccess =', '\nexport const');
  assert.match(callable, /requireMasterCaller\(request\)/);
  assert.match(callable, /targetUid === requesterUid/);
  assert.match(callable, /getStaffRole\(targetData\) === "master"/);
});

test('failed/partial presence result clears only the queried stale rows', () => {
  const old = { a: 'active', b: 'active', c: 'away' };
  assert.equal(JSON.stringify(replaceQueriedPresence(old, ['a', 'b'], { a: 'offline' })), JSON.stringify({ c: 'away', a: 'offline' }));
  assert.equal(JSON.stringify(replaceQueriedPresence(old, ['a', 'b'], {})), JSON.stringify({ c: 'away' }));
  assert.match(page, /replaceQueriedPresence\(previous, targetUids, \{\}\)/);
});
