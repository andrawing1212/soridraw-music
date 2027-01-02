// #1604 격리 검증(demo-* 프로젝트, 합성 데이터만). 운영 Rules 는 읽지 않습니다.
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:<port> node --test test/adminMemberClassification1604.emulator.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { MEMBER_AGENT_REGISTRY_PATH, syncMemberAuthRecord } from '../functions/src/adminMemberRecordSync1604.ts';

const hostPort = String(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.match(hostPort, /^127\.0\.0\.1:\d+$/, 'run only against a loopback demo Firestore emulator');
const [host, port] = hostPort.split(':');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

test('member user-manager can write the member field but cannot reach the classification registry', async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-soridraw-members', firestore: { host, port: Number(port), rules } });
  try {
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await setDoc(doc(db, 'users', 'master'), { staffRole: 'master' });
      await setDoc(doc(db, 'users', 'manager'), { staffRole: 'admin', adminPermissions: { userManagement: true } });
      await setDoc(doc(db, 'users', 'member'), { role: 'free' });
      await setDoc(doc(db, MEMBER_AGENT_REGISTRY_PATH), { accounts: {} });
    });
    const as = uid => env.authenticatedContext(uid).firestore();
    // Reason the classification is not stored on the member document.
    await assertSucceeds(updateDoc(doc(as('manager'), 'users', 'member'), { adminAgentAccount: true }));
    for (const uid of ['master', 'manager', 'member']) {
      await assertFails(getDoc(doc(as(uid), MEMBER_AGENT_REGISTRY_PATH)));
      await assertFails(setDoc(doc(as(uid), MEMBER_AGENT_REGISTRY_PATH), { accounts: { member: {} } }));
    }
  } finally { await env.cleanup(); }
});

test('server transaction: a reset overlapping the Auth read ends unverified', async () => {
  const app = initializeApp({ projectId: 'demo-soridraw-members-server' }, 'members-race');
  try {
    const db = getFirestore(app);
    const ref = db.doc('users/member');
    await ref.set({ providerIds: ['password'], emailVerified: true });
    let auth = true, reset, reads = 0;
    const resetAt = Date.now(); // taken before Auth changes, as adminResetEmailVerification does
    await new Promise(resolve => setTimeout(resolve, 5));
    await syncMemberAuthRecord(db, ref, async () => {
      const seen = auth; reads += 1;
      if (reads === 1) {
        auth = false;
        // Not awaited: with a held document this write finishes only after the sync commits.
        reset = ref.set({ emailVerified: false, emailVerificationResetAtMs: resetAt }, { merge: true });
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      return { exists: true, providerIds: ['password'], emailVerified: seen };
    }, Date.now);
    await reset;
    assert.equal((await ref.get()).data().emailVerified, false);
  } finally { await deleteApp(app); }
});
