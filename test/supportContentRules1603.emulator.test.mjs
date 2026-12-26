// #1603 고객지원 2단계 Rules — Firestore Emulator 격리 검증(demo-* 프로젝트, 합성 데이터만).
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:<port> node --test test/supportContentRules1603.emulator.test.mjs
// 한국어 Windows 는 에뮬레이터 Java 에 -Duser.language=en 이 필요하다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, writeBatch } from 'firebase/firestore';

const hostPort = String(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.match(hostPort, /^127\.0\.0\.1:\d+$/, 'run only against a loopback demo Firestore emulator');
const [host, port] = hostPort.split(':');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

const PUBLIC_IDS = ['navigation_visibility', 'lyric_cliche_guard', 'section_tags_bundle'];
const content = { schema: 1, revision: 1, isProvisional: true, faqs: [], notices: [] };
const USERS = {
  master: { staffRole: 'master' },
  legacy: { role: 'admin' },
  settings: { staffRole: 'admin', adminPermissions: { appSettings: true } },
  staff: { staffRole: 'admin', adminPermissions: { userManagement: true } },
  member: { role: 'free' },
};

test('고객지원 app_settings 권한', async (t) => {
  const env = await initializeTestEnvironment({ projectId: 'demo-soridraw-support', firestore: { host, port: Number(port), rules } });
  const as = (uid) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore());
  const at = (uid, id) => doc(as(uid), 'app_settings', id);
  try {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      for (const [uid, data] of Object.entries(USERS)) await setDoc(doc(db, 'users', uid), { uid, ...data });
      for (const id of [...PUBLIC_IDS, 'support_public', 'support_draft', 'other_private']) await setDoc(doc(db, 'app_settings', id), content);
    });

    await t.test('비로그인·일반 회원: support_public 읽기 허용', async () => {
      for (const uid of [null, 'member']) await assertSucceeds(getDoc(at(uid, 'support_public')));
    });

    await t.test('비로그인·일반 회원: 초안 읽기·목록 거절', async () => {
      for (const uid of [null, 'member']) {
        await assertFails(getDoc(at(uid, 'support_draft')));
        await assertFails(getDocs(collection(as(uid), 'app_settings')));
      }
    });

    await t.test('비로그인·일반 회원·appSettings 없는 관리자: 공개·초안 쓰기 거절', async () => {
      for (const uid of [null, 'member', 'staff']) {
        for (const id of ['support_public', 'support_draft']) {
          await assertFails(setDoc(at(uid, id), content));
          await assertFails(deleteDoc(at(uid, id)));
        }
      }
    });

    await t.test('appSettings 관리자·master·legacy: 읽기와 2문서 쓰기 허용', async () => {
      for (const uid of ['settings', 'master', 'legacy']) {
        await assertSucceeds(getDoc(at(uid, 'support_draft')));
        await assertSucceeds(getDoc(at(uid, 'support_public')));
        const db = as(uid);
        const batch = writeBatch(db);
        batch.set(doc(db, 'app_settings', 'support_draft'), content);
        batch.set(doc(db, 'app_settings', 'support_public'), content);
        await assertSucceeds(batch.commit());
      }
    });

    await t.test('기존 app_settings 동작 불변: 공개 3개는 누구나 읽기, 그 밖은 관리자만', async () => {
      for (const id of PUBLIC_IDS) {
        await assertSucceeds(getDoc(at(null, id)));
        await assertFails(setDoc(at(null, id), content));
        await assertFails(setDoc(at('member', id), content));
        await assertSucceeds(setDoc(at('settings', id), content));
      }
      await assertFails(getDoc(at(null, 'other_private')));
      await assertFails(getDoc(at('member', 'other_private')));
      await assertSucceeds(getDoc(at('staff', 'other_private')));
    });
  } finally {
    await env.cleanup();
  }
});
