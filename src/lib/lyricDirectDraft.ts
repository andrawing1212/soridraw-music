// 직접작사 임시 초안: 계정(uid)별 단일 로컬 슬롯(덮어쓰기).
// 서버 R/W 0, 이력·캐시 누적 없음, 실제 가사/뮤직노트 저장 데이터와 분리.
// App.tsx 의 React 상태(lyricDraft)가 단일 진실이며, 이 모듈은 로컬 슬롯 읽기/쓰기와
// 계정 전환·생성 성공 시 정리 판정만 순수 함수로 제공한다(합성 테스트 가능).

export const LYRIC_DIRECT_DRAFT_STORAGE_BASE = 'soridraw_lyric_direct_draft_v1';

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const defaultStorage = (): DraftStorage | null => {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
};

export const getLyricDirectDraftKey = (uid: string) => `${LYRIC_DIRECT_DRAFT_STORAGE_BASE}_${uid}`;

export function readLyricDirectDraft(uid: string, storage: DraftStorage | null = defaultStorage()): string {
  if (!uid || !storage) return '';
  try {
    return storage.getItem(getLyricDirectDraftKey(uid)) || '';
  } catch {
    return '';
  }
}

export function writeLyricDirectDraft(uid: string, draft: string, storage: DraftStorage | null = defaultStorage()): void {
  if (!uid || !storage) return;
  try {
    const key = getLyricDirectDraftKey(uid);
    if (draft) storage.setItem(key, draft);
    else storage.removeItem(key);
  } catch {
    // 로컬 저장 실패는 조용히 무시한다(메모리 상태는 유지).
  }
}

/**
 * 로그인 계정이 바뀔 때 화면 상태가 가져야 할 값을 결정한다.
 * - 이전에 로그인한 계정이 있었다면(로그아웃/계정 전환): 화면 초안은 항상 비우고 새 계정 슬롯만 읽는다.
 *   직접작사 패널은 접는다(타 계정 초안 노출 차단).
 * - 첫 로그인 판정(이전 계정 없음): 이미 입력 중인 초안이 있으면 덮어쓰지 않는다.
 * 반환값이 null 이면 상태를 바꾸지 않는다.
 */
export function resolveLyricDraftOnAccountChange(params: {
  previousUid: string | null | undefined;
  nextUid: string | null;
  currentDraft: string;
  storage?: DraftStorage | null;
}): { draft: string; collapseDirectMode: boolean } | null {
  const { previousUid, nextUid, currentDraft } = params;
  if (previousUid === nextUid) return null;
  const storage = params.storage === undefined ? defaultStorage() : params.storage;
  if (previousUid) {
    return {
      draft: nextUid ? readLyricDirectDraft(nextUid, storage) : '',
      collapseDirectMode: true,
    };
  }
  if (nextUid && !currentDraft) {
    return { draft: readLyricDirectDraft(nextUid, storage), collapseDirectMode: false };
  }
  return null;
}

/**
 * 직접작사 요청에 실제 사용된 초안을 생성 성공 확정 시에만 정리할지 판정한다.
 * - 사용된 초안이 없거나 계정이 달라졌으면 보존.
 * - 생성 중 새로 편집한 초안(현재 초안 !== 요청에 쓴 초안)은 보존.
 */
export function shouldConsumeUsedLyricDraft(params: {
  usedDraft: string;
  requestUid: string | null | undefined;
  activeUid: string | null | undefined;
  currentDraft: string;
}): boolean {
  const { usedDraft, requestUid, activeUid, currentDraft } = params;
  if (!usedDraft.trim() || !requestUid) return false;
  if (requestUid !== activeUid) return false;
  return currentDraft === usedDraft;
}
