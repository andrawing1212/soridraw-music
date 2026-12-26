// #1603 고객지원 3단계 Rules — Firestore Emulator 격리 검증(demo-* 프로젝트, 합성 데이터만).
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:<port> npx tsx --test test/supportInquiryRules1603.emulator.test.mjs
// 한국어 Windows 는 에뮬레이터 Java 에 -Duser.language=en 이 필요하다. 색인은 에뮬레이터가 검사하지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import {
  Bytes, Timestamp, collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, runTransaction,
  serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { kstDayNumber, supportInquiryId, supportInquiryIdCandidates } from '../src/lib/supportInquiry.ts';

const hostPort = String(process.env.FIRESTORE_EMULATOR_HOST || '');
assert.match(hostPort, /^127\.0\.0\.1:\d+$/, 'run only against a loopback demo Firestore emulator');
const [host, port] = hostPort.split(':');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

const USERS = {
  master: { staffRole: 'master' },
  legacy: { role: 'admin' },
  manager: { staffRole: 'admin', adminPermissions: { userManagement: true } },
  settings: { staffRole: 'admin', adminPermissions: { appSettings: true } },
  member: { role: 'free' },
  other: { role: 'free' },
  unverified: { role: 'free' },
};
const day = () => kstDayNumber(Date.now());

test('고객지원 1:1 문의 권한', async (t) => {
  const env = await initializeTestEnvironment({ projectId: 'demo-soridraw-inquiry', firestore: { host, port: Number(port), rules } });
  const as = (uid) => (uid
    ? env.authenticatedContext(uid, { email_verified: uid !== 'unverified' }).firestore()
    : env.unauthenticatedContext().firestore());
  const ref = (uid, id) => doc(as(uid), 'support_inquiries', id);
  const att = (uid, id, slot) => doc(as(uid), 'support_inquiries', id, 'attachments', String(slot));
  const body = (uid, extra = {}) => ({
    ownerUid: uid, category: '계정', title: '제목', body: '내용', status: 'waiting',
    attachmentCount: 0, createdAt: serverTimestamp(), ...extra,
  });
  const image = (size = 16, extra = {}) => ({ contentType: 'image/webp', data: Bytes.fromUint8Array(new Uint8Array(size).fill(1)), ...extra });
  /** 문의와 첨부를 같은 transaction 으로(앱과 같은 방식). attachments: { slot: 문서 } */
  const create = (uid, id, data, attachments = {}) => {
    const db = as(uid);
    return runTransaction(db, async (transaction) => {
      transaction.set(doc(db, 'support_inquiries', id), data);
      for (const [slot, value] of Object.entries(attachments)) transaction.set(doc(db, 'support_inquiries', id, 'attachments', slot), value);
    });
  };
  const answer = (extra = {}) => ({ status: 'answered', answer: '답변', answeredAt: serverTimestamp(), ...extra });

  const reset = async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      for (const [uid, data] of Object.entries(USERS)) await setDoc(doc(db, 'users', uid), { uid, ...data });
      for (const id of ['support_public', 'support_draft']) await setDoc(doc(db, 'app_settings', id), { schema: 1 });
    });
  };
  const seeded = () => supportInquiryId('member', day(), 1);
  const seed = async () => {
    await reset();
    await assertSucceeds(create('member', seeded(), body('member', { attachmentCount: 2 }), { 1: image(), 2: image() }));
  };

  try {
    await t.test('거절1: 비로그인·일반 회원의 초안 읽기와 공개 문서 쓰기', async () => {
      await reset();
      for (const uid of [null, 'member']) {
        await assertFails(getDoc(doc(as(uid), 'app_settings', 'support_draft')));
        await assertFails(setDoc(doc(as(uid), 'app_settings', 'support_public'), { schema: 1 }));
      }
    });

    await t.test('거절2: 비로그인·미인증 이메일·남의 UID ID·ownerUid 위조 생성', async () => {
      await reset();
      await assertFails(create(null, supportInquiryId('member', day(), 1), body('member')));
      await assertFails(create('unverified', supportInquiryId('unverified', day(), 1), body('unverified')));
      await assertFails(create('member', supportInquiryId('other', day(), 1), body('member')));
      await assertFails(create('member', supportInquiryId('member', day(), 1), body('other')));
      await assertFails(create('member', supportInquiryId('other', day(), 1), body('other')));
    });

    await t.test('거절3: 슬롯 0/4, 어제·내일, 임의 ID, 같은 ID 재전송', async () => {
      await reset();
      for (const id of [
        supportInquiryId('member', day(), 0), supportInquiryId('member', day(), 4),
        supportInquiryId('member', day() - 1, 1), supportInquiryId('member', day() + 1, 1), 'anything',
      ]) await assertFails(create('member', id, body('member')));
      await assertSucceeds(create('member', seeded(), body('member')));
      await assertFails(create('member', seeded(), body('member')));
    });

    await t.test('거절4: 추가·누락 필드, 길이·분류·타입, answered 로 생성, 시각 위조', async () => {
      await reset();
      const missing = body('member');
      delete missing.body;
      for (const data of [
        body('member', { answer: '미리 쓴 답' }), body('member', { extra: 1 }), missing,
        body('member', { title: '' }), body('member', { title: 'a'.repeat(81) }), body('member', { title: 1 }),
        body('member', { body: '' }), body('member', { body: 'a'.repeat(2001) }),
        body('member', { category: '기타' }), body('member', { status: 'answered' }),
        body('member', { attachmentCount: 3 }), body('member', { attachmentCount: -1 }), body('member', { attachmentCount: '0' }),
        body('member', { createdAt: Timestamp.fromMillis(Date.now() - 60_000) }),
      ]) await assertFails(create('member', seeded(), data));
    });

    await t.test('거절5: 첨부 크기·형식·필드·슬롯·개수·부모 없음·접수 후 추가·교체', async () => {
      await reset();
      const one = body('member', { attachmentCount: 1 });
      const two = body('member', { attachmentCount: 2 });
      for (const value of [
        image(409_601), image(0), image(16, { contentType: 'image/svg+xml' }), image(16, { name: 'a.webp' }),
        { contentType: 'image/webp' }, { contentType: 'image/webp', data: 'text' },
      ]) await assertFails(create('member', seeded(), one, { 1: value }));
      await assertFails(create('member', seeded(), two, { 3: image() }));
      await assertFails(create('member', seeded(), one, { 2: image() }));
      await assertFails(create('member', seeded(), body('member'), { 1: image() }));
      await assertFails(setDoc(att('member', seeded(), 1), image()));
      await assertSucceeds(create('member', seeded(), two, { 1: image() }));
      await assertFails(setDoc(att('member', seeded(), 2), image()));
      await assertFails(setDoc(att('member', seeded(), 1), image(32)));
      await assertFails(setDoc(att('other', seeded(), 2), image()));
    });

    await t.test('거절6: 타 UID·비로그인·userManagement 없는 관리자의 읽기, 조건 없는 목록', async () => {
      await seed();
      for (const uid of [null, 'other', 'settings']) {
        await assertFails(getDoc(ref(uid, seeded())));
        await assertFails(getDoc(att(uid, seeded(), 1)));
        const inquiries = collection(as(uid), 'support_inquiries');
        await assertFails(getDocs(inquiries));
        await assertFails(getDocs(query(inquiries, where('ownerUid', '==', 'member'), orderBy('createdAt', 'desc'), limit(20))));
        await assertFails(getDocs(query(inquiries, where('status', '==', 'waiting'), orderBy('createdAt', 'desc'), limit(20))));
      }
      await assertFails(getDocs(collection(as('member'), 'support_inquiries')));
    });

    await t.test('거절7: 권한 없는 답변, 관리자의 원문·작성자 변경', async () => {
      await seed();
      for (const uid of [null, 'member', 'other', 'settings']) await assertFails(updateDoc(ref(uid, seeded()), answer()));
      for (const data of [
        answer({ title: '바꿈' }), answer({ body: '바꿈' }), answer({ ownerUid: 'other' }), answer({ attachmentCount: 0 }),
        answer({ status: 'waiting' }), answer({ answer: '' }), answer({ answer: 'a'.repeat(2001) }),
        answer({ answeredAt: Timestamp.fromMillis(Date.now() - 60_000) }),
      ]) await assertFails(updateDoc(ref('manager', seeded()), data));
      await assertFails(setDoc(att('manager', seeded(), 1), image(32)));
    });

    await t.test('거절8: 작성자의 수정·삭제', async () => {
      await seed();
      await assertFails(updateDoc(ref('member', seeded()), { title: '바꿈' }));
      await assertFails(updateDoc(ref('member', seeded()), { status: 'answered' }));
      await assertFails(deleteDoc(ref('member', seeded())));
      await assertFails(deleteDoc(att('member', seeded(), 1)));
    });

    await t.test('허용: 공개 읽기, 본인 생성·목록·첨부, 하루 3건', async () => {
      await seed();
      await assertSucceeds(getDoc(doc(as(null), 'app_settings', 'support_public')));
      const mine = await assertSucceeds(getDocs(query(
        collection(as('member'), 'support_inquiries'), where('ownerUid', '==', 'member'), orderBy('createdAt', 'desc'), limit(20),
      )));
      assert.equal(mine.size, 1);
      await assertSucceeds(getDoc(ref('member', seeded())));
      for (const slot of [1, 2]) await assertSucceeds(getDoc(att('member', seeded(), slot)));
      // 앱의 후보 순서대로 남은 2건을 보내면 4번째 후보는 없다.
      const used = [seeded()];
      for (let index = 0; index < 2; index += 1) {
        const [id] = supportInquiryIdCandidates('member', Date.now(), used);
        await assertSucceeds(create('member', id, body('member', { title: 'a'.repeat(80), body: '가'.repeat(2000) })));
        used.push(id);
      }
      assert.deepEqual(supportInquiryIdCandidates('member', Date.now(), used).filter((id) => id.startsWith(`member_${day()}_`)), []);
      // 최대 첨부 크기(Rules 상한)
      await assertSucceeds(create('other', supportInquiryId('other', day(), 1), body('other', { attachmentCount: 1 }), { 1: image(409_600) }));
    });

    await t.test('허용: userManagement·master·legacy 관리자의 목록·첨부·답변·수정·삭제', async () => {
      for (const uid of ['manager', 'master', 'legacy']) {
        await seed();
        const inquiries = collection(as(uid), 'support_inquiries');
        await assertSucceeds(getDocs(query(inquiries, where('status', '==', 'waiting'), orderBy('createdAt', 'desc'), limit(20))));
        await assertSucceeds(getDocs(query(inquiries, orderBy('createdAt', 'desc'), limit(20))));
        await assertSucceeds(getDoc(att(uid, seeded(), 1)));
        await assertSucceeds(updateDoc(ref(uid, seeded()), answer()));
        await assertSucceeds(updateDoc(ref(uid, seeded()), answer({ answer: '오타 수정' })));
        await assertSucceeds(updateDoc(doc(as(uid), 'users', 'member'), { supportAnsweredAt: Date.now() }));
        const db = as(uid);
        const batch = writeBatch(db);
        for (const slot of ['1', '2']) batch.delete(doc(db, 'support_inquiries', seeded(), 'attachments', slot));
        batch.delete(doc(db, 'support_inquiries', seeded()));
        await assertSucceeds(batch.commit());
      }
      // staff 계정의 users 문서는 master 만 갱신한다(답변과 신호를 따로 쓰는 이유).
      await assertFails(updateDoc(doc(as('manager'), 'users', 'settings'), { supportAnsweredAt: 1 }));
    });
  } finally {
    await env.cleanup();
  }
});
