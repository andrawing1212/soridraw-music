// #1603 고객지원 FAQ·공지 관리자 저장. 초안은 app_settings/support_draft(관리자만 읽기),
// 게시본은 app_settings/support_public(누구나 읽기). 쓰기는 Rules 의 appSettings 권한이 판정한다.
import { STATIC_SUPPORT_CONTENT } from '../data/supportContent';
import { db } from '../firebase';
import { doc, getDocFromServer, runTransaction } from '../lib/firestoreMeasured';
import {
  SUPPORT_DOC_MAX_BYTES,
  buildSupportDraftDoc,
  buildSupportPublicDoc,
  createSupportDraft,
  findSupportPublishProblems,
  parseSupportDraftDoc,
  supportDocBytes,
  type SupportDraft,
} from '../lib/supportContent';
import { supportContentSource } from './supportContentSource';

const draftRef = () => doc(db, 'app_settings', 'support_draft');
const publicRef = () => doc(db, 'app_settings', 'support_public');

const UNKNOWN_FORMAT = '저장된 초안의 형식을 알 수 없어 덮어쓰지 않았습니다.';

export class SupportRevisionConflictError extends Error {
  constructor() {
    super('다른 곳에서 먼저 저장했습니다. 다시 불러온 뒤 수정해 주세요.');
  }
}

/** 편집 화면에 들어올 때 1회 읽는다. 초안이 없으면 지금 화면의 정적 임시 안내에서 시작한다. */
export async function loadSupportDraft(): Promise<{ revision: number; draft: SupportDraft; isNew: boolean }> {
  const snapshot = await getDocFromServer(draftRef());
  if (!snapshot.exists()) return { revision: 0, draft: createSupportDraft(STATIC_SUPPORT_CONTENT), isNew: true };
  const parsed = parseSupportDraftDoc(snapshot.data());
  if (!parsed) throw new Error(UNKNOWN_FORMAT);
  return { ...parsed, isNew: false };
}

/**
 * 초안 저장(W1) 또는 게시(초안 + 공개 W2). transaction 안에서 revision 을 확인해 다른 저장을 덮어쓰지 않는다.
 * 문서 전체를 교체하므로 이전 필드가 남지 않는다. 새 revision 을 돌려준다.
 */
export async function saveSupportContent(draft: SupportDraft, baseRevision: number, publish: boolean): Promise<number> {
  const revision = baseRevision + 1;
  const draftDoc = buildSupportDraftDoc(draft, revision);
  const publicDoc = publish ? buildSupportPublicDoc(draft, revision) : null;

  if (publish) {
    const problems = findSupportPublishProblems(draft);
    if (problems.length > 0) throw new Error(problems[0]);
  }
  if ([draftDoc, publicDoc].some((value) => value && supportDocBytes(value) > SUPPORT_DOC_MAX_BYTES)) {
    throw new Error('내용이 저장 한도(700KB)를 넘었습니다. 오래된 항목을 줄여 주세요.');
  }

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(draftRef());
    const current = snapshot.exists() ? parseSupportDraftDoc(snapshot.data()) : { revision: 0 };
    if (!current) throw new Error(UNKNOWN_FORMAT);
    if (current.revision !== baseRevision) throw new SupportRevisionConflictError();
    transaction.set(draftRef(), draftDoc);
    if (publicDoc) transaction.set(publicRef(), publicDoc);
  });

  if (publicDoc) supportContentSource.prime(publicDoc);
  return revision;
}
