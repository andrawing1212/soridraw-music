import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { syncMemberAuthRecord, planAgentClassification, agentUidsOf, MAX_MEMBER_AGENT_ACCOUNTS, MEMBER_AGENT_REGISTRY_PATH } from '../functions/src/adminMemberRecordSync1604.ts';
import { parseAgentUids } from '../src/lib/adminMemberFilters1604.ts';

// One document, optimistic transactions: a commit whose read version moved is retried.
function store(initial) {
  let data = { ...initial }, version = 0, writes = 0;
  const write = fields => { data = { ...data, ...fields }; version += 1; writes += 1; };
  return {
    write, get data() { return data; }, get writes() { return writes; },
    async runTransaction(body) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const readVersion = version; let pending;
        const result = await body({ get: async () => { const seen = { ...data }; return { data: () => seen }; }, update: (_ref, fields) => { pending = fields; } });
        if (!pending) return result;
        if (readVersion !== version) continue;
        write(pending); return result;
      }
      throw new Error('contention');
    },
  };
}
const snapshot = emailVerified => ({ exists: true, providerIds: ['password'], emailVerified });
const gate = () => { let open; const wait = new Promise(resolve => { open = resolve; }); return { wait, open }; };

test('reset that started before the sync and stores later cannot be overwritten by an older Auth value', async () => {
  const db = store({ providerIds: ['password'], emailVerified: true });
  let auth = true, clock = 100, reads = 0;
  const resetAt = clock; // the reset takes its time before changing Auth
  clock = 110;
  const result = await syncMemberAuthRecord(db, 'ref', async () => {
    reads += 1;
    const seen = auth;
    if (reads === 1) { auth = false; db.write({ emailVerified: false, emailVerificationResetAtMs: resetAt }); }
    return snapshot(seen);
  }, () => clock++);
  assert.equal(reads, 2);
  assert.equal(db.data.emailVerified, false);
  assert.notEqual(result.kind, 'update');
});

test('an unchanged newer check makes a slower older check read Auth again', async () => {
  const db = store({ providerIds: ['password'], emailVerified: false });
  let auth = true, clock = 100, oldReads = 0;
  const hold = gate(), seenOld = gate();
  const older = syncMemberAuthRecord(db, 'ref', async () => {
    const seen = auth; oldReads += 1;
    if (oldReads === 1) { seenOld.open(); await hold.wait; }
    return snapshot(seen);
  }, () => clock++);
  await seenOld.wait;
  auth = false;
  const newer = await syncMemberAuthRecord(db, 'ref', async () => snapshot(auth), () => clock++);
  assert.equal(newer.kind, 'unchanged');
  assert.equal(typeof db.data.adminAuthRecordedAt, 'number');
  hold.open();
  await older;
  assert.equal(oldReads, 2);
  assert.equal(db.data.emailVerified, false);
});

test('document is read before Auth; absent Auth or member writes nothing', async () => {
  const order = [];
  const db = { runTransaction: body => body({ get: async () => { order.push('doc'); return { data: () => undefined }; }, update: () => order.push('write') }) };
  assert.equal((await syncMemberAuthRecord(db, 'ref', async () => { order.push('auth'); return snapshot(true); }, () => 1)).kind, 'missing');
  assert.equal((await syncMemberAuthRecord(db, 'ref', async () => ({ exists: false }), () => 1)).kind, 'auth-missing');
  assert.deepEqual(order, ['doc', 'auth', 'doc']);
});

test('agent registry: idempotent, bounded, removable', () => {
  assert.deepEqual(planAgentClassification(undefined, 'a', true, 'm', 1), { kind: 'update', accounts: { a: { by: 'm', at: 1 } } });
  const data = { accounts: { a: { by: 'm', at: 1 } } };
  assert.equal(planAgentClassification(data, 'a', true, 'm', 2).kind, 'unchanged');
  assert.equal(planAgentClassification(data, 'b', false, 'm', 2).kind, 'unchanged');
  assert.deepEqual(planAgentClassification(data, 'a', false, 'm', 2), { kind: 'update', accounts: {} });
  assert.deepEqual(agentUidsOf(data), ['a']);
  const full = { accounts: Object.fromEntries(Array.from({ length: MAX_MEMBER_AGENT_ACCOUNTS }, (_, i) => ['u' + i, {}])) };
  assert.equal(planAgentClassification(full, 'x', true, 'm', 3).kind, 'full');
  assert.equal(planAgentClassification(full, 'u1', false, 'm', 3).kind, 'update');
});

test('classification never comes from the member document; list response is validated', () => {
  assert.equal(MEMBER_AGENT_REGISTRY_PATH.startsWith('users/'), false);
  assert.deepEqual(parseAgentUids({ ok: true, agentUids: ['a'] }), ['a']);
  for (const bad of [null, { agentUids: [] }, { ok: true }, { ok: true, agentUids: [1] }]) assert.equal(parseAgentUids(bad), null);
  const page = readFileSync(new URL('../src/pages/AdminUserManagementPage.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /data\.adminAgentAccount/);
  // The list load depends on the administrator only, never on search, filter, date, sort or paging state.
  assert.match(page, /\}, \[isAdmin, auth\.currentUser\?\.uid\]\);\s+useEffect\(\(\) => \{ void loadAgentAccounts\(\); \}, \[loadAgentAccounts\]\);/);
});
