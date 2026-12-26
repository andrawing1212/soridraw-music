// #1603 1:1 문의의 Firestore 접근. 리스너·폴링 없이 화면 진입·버튼 동작에서만 읽고 쓴다.
// 권한과 형식은 firestore.rules 의 support_inquiries 규칙이 최종 판정한다.
import { SUPPORT_INQUIRY_PAGE_SIZE } from '../constants/supportInquiry';
import { auth, db } from '../firebase';
import {
  Bytes,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from '../lib/firestoreMeasured';
import {
  parseSupportInquiry,
  supportInquiryIdCandidates,
  type SupportInquiry,
  type SupportInquiryInput,
} from '../lib/supportInquiry';

const COLLECTION = 'support_inquiries';
const inquiryRef = (id: string) => doc(db, COLLECTION, id);
const attachmentRef = (id: string, slot: number) => doc(db, COLLECTION, id, 'attachments', String(slot));

export type SupportInquiryPage = { items: SupportInquiry[]; next: QueryDocumentSnapshot | null };

const toPage = (docs: QueryDocumentSnapshot[]): SupportInquiryPage => ({
  items: docs.map((snapshot) => parseSupportInquiry(snapshot.id, snapshot.data())),
  next: docs.length === SUPPORT_INQUIRY_PAGE_SIZE ? docs[docs.length - 1] : null,
});

export async function listMyInquiries(uid: string): Promise<SupportInquiry[]> {
  const snapshot = await getDocs(query(
    collection(db, COLLECTION),
    where('ownerUid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(SUPPORT_INQUIRY_PAGE_SIZE),
  ));
  return toPage(snapshot.docs).items;
}

export async function listInquiriesForAdmin(
  status: SupportInquiry['status'] | null,
  after: QueryDocumentSnapshot | null = null,
): Promise<SupportInquiryPage> {
  const snapshot = await getDocs(query(
    collection(db, COLLECTION),
    ...(status ? [where('status', '==', status)] : []),
    orderBy('createdAt', 'desc'),
    ...(after ? [startAfter(after)] : []),
    limit(SUPPORT_INQUIRY_PAGE_SIZE),
  ));
  return toPage(snapshot.docs);
}

/** 이메일 인증 직후에는 토큰의 email_verified 가 옛 값일 수 있어 한 번만 새로 받는다. */
async function ensureVerifiedEmailToken(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('로그인 후 문의할 수 있습니다.');
  if ((await user.getIdTokenResult()).claims.email_verified === true) return;
  await user.reload();
  if (!user.emailVerified) throw new Error('이메일 인증을 마친 계정만 문의할 수 있습니다.');
  await user.getIdToken(true);
}

export const SUPPORT_DAILY_LIMIT_MESSAGE = '문의를 접수하지 못했습니다. 하루 3건까지 보낼 수 있으니, 이미 3건을 보냈다면 내일 다시 시도해 주세요.';

/** 거절된 슬롯이 실은 방금 접수된 내 문의인지(응답 유실·SDK 재시도) 확인한다. 거절됐을 때만 1회 읽는다. */
async function isAlreadySent(id: string, input: SupportInquiryInput): Promise<boolean> {
  try {
    const data = (await getDoc(inquiryRef(id))).data();
    return data?.status === 'waiting' && data.title === input.title && data.body === input.body;
  } catch {
    return false;
  }
}

/**
 * 문의와 첨부를 한 번에 만든다. transaction 은 오프라인에서 대기열에 남지 않고 바로 실패한다.
 * 이미 쓰인 슬롯은 Rules 가 수정으로 보고 거절하므로 다음 후보를 시도한다.
 */
export async function createInquiry(
  uid: string,
  input: SupportInquiryInput,
  images: Blob[],
  usedIds: string[],
): Promise<string> {
  await ensureVerifiedEmailToken();
  const bytes = await Promise.all(images.map(async (image) => Bytes.fromUint8Array(new Uint8Array(await image.arrayBuffer()))));

  for (const id of supportInquiryIdCandidates(uid, Date.now(), usedIds)) {
    try {
      await runTransaction(db, async (transaction) => {
        transaction.set(inquiryRef(id), {
          ownerUid: uid,
          category: input.category,
          title: input.title,
          body: input.body,
          status: 'waiting',
          attachmentCount: bytes.length,
          createdAt: serverTimestamp(),
        });
        bytes.forEach((data, index) => {
          transaction.set(attachmentRef(id, index + 1), { contentType: 'image/webp', data });
        });
      });
      return id;
    } catch (error) {
      if ((error as { code?: string } | null)?.code !== 'permission-denied') throw error;
      if (await isAlreadySent(id, input)) return id;
    }
  }
  throw new Error(SUPPORT_DAILY_LIMIT_MESSAGE);
}

/** 펼쳐서 볼 때만 첨부당 1회 읽는다. 내용과 관계없이 image/webp 로만 다룬다. */
export async function loadInquiryAttachments(id: string, count: number): Promise<Blob[]> {
  const snapshots = await Promise.all(Array.from({ length: count }, (_, index) => getDoc(attachmentRef(id, index + 1))));
  return snapshots.flatMap((snapshot) => {
    const data = snapshot.data()?.data;
    return data instanceof Bytes ? [new Blob([data.toUint8Array()], { type: 'image/webp' })] : [];
  });
}

export class SupportAnswerConflictError extends Error {
  constructor() {
    super('다른 관리자가 먼저 답변했습니다.');
  }
}

/**
 * 답변(또는 답변 수정). 원문·작성자는 건드리지 않는다.
 * 첫 답변의 알림 신호는 따로 쓴다: staff 계정의 users 문서는 master 만 갱신할 수 있어 묶으면 답변까지 실패한다.
 */
export async function answerInquiry(inquiry: SupportInquiry, answer: string): Promise<void> {
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(inquiryRef(inquiry.id));
    if (!snapshot.exists()) throw new Error('삭제된 문의입니다. 목록을 다시 불러와 주세요.');
    const current = parseSupportInquiry(inquiry.id, snapshot.data());
    if (current.answeredAtMs !== inquiry.answeredAtMs) throw new SupportAnswerConflictError();
    transaction.update(inquiryRef(inquiry.id), { status: 'answered', answer, answeredAt: serverTimestamp() });
  });
  if (inquiry.status === 'answered') return;
  try {
    await updateDoc(doc(db, 'users', inquiry.ownerUid), { supportAnsweredAt: Date.now() });
  } catch (error) {
    console.warn('Support answer signal skipped:', error);
  }
}

/** 첨부 하위 문서는 자동 삭제되지 않으므로 함께 지운다. */
export async function deleteInquiry(inquiry: SupportInquiry): Promise<void> {
  const batch = writeBatch(db);
  for (let slot = 1; slot <= inquiry.attachmentCount; slot += 1) batch.delete(attachmentRef(inquiry.id, slot));
  batch.delete(inquiryRef(inquiry.id));
  await batch.commit();
}
