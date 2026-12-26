// #1603 새 답변 표시. 기존 users 문서 리스너가 채우는 프로필 캐시만 구독한다(추가 읽기·리스너 0).
import { useEffect, useState } from 'react';
import { SUPPORT_INQUIRY_ENABLED } from '../../constants/supportInquiry';
import { hasUnreadSupportAnswer, supportAnswerSeenKey } from '../../lib/supportInquiry';
import { USER_PROFILE_CACHE_EVENT, readUserProfileCache } from '../../lib/userProfileCache';

const SEEN_EVENT = 'soridraw:support-answer-seen';

export const readSupportAnswerSignal = (uid: string): number => Number((readUserProfileCache(uid) as { supportAnsweredAt?: number } | null)?.supportAnsweredAt) || 0;

export const readSupportAnswerSeen = (uid: string): number => {
  try {
    return Number(window.localStorage.getItem(supportAnswerSeenKey(uid))) || 0;
  } catch {
    return 0;
  }
};

export function writeSupportAnswerSeen(uid: string, seen: number): void {
  if (seen <= readSupportAnswerSeen(uid)) return;
  try {
    window.localStorage.setItem(supportAnswerSeenKey(uid), String(seen));
  } catch {}
  window.dispatchEvent(new Event(SEEN_EVENT));
}

const readUnread = (uid: string | null): boolean => {
  if (!SUPPORT_INQUIRY_ENABLED || !uid) return false;
  return hasUnreadSupportAnswer(readSupportAnswerSignal(uid), readSupportAnswerSeen(uid));
};

export function useSupportAnswerUnread(uid: string | null): boolean {
  const [unread, setUnread] = useState(() => readUnread(uid));

  useEffect(() => {
    if (!SUPPORT_INQUIRY_ENABLED) return;
    const refresh = () => setUnread(readUnread(uid));
    refresh();
    window.addEventListener(USER_PROFILE_CACHE_EVENT, refresh);
    window.addEventListener(SEEN_EVENT, refresh);
    return () => {
      window.removeEventListener(USER_PROFILE_CACHE_EVENT, refresh);
      window.removeEventListener(SEEN_EVENT, refresh);
    };
  }, [uid]);

  return unread;
}
