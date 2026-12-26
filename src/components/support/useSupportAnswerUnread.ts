// #1603 새 답변 표시. 기존 users 문서 리스너가 채우는 프로필 캐시만 구독한다(추가 읽기·리스너 0).
import { useCallback, useEffect, useState } from 'react';
import { SUPPORT_INQUIRY_ENABLED } from '../../constants/supportInquiry';
import { hasUnreadSupportAnswer, supportAnswerSeenKey } from '../../lib/supportInquiry';
import { USER_PROFILE_CACHE_EVENT, readUserProfileCache } from '../../lib/userProfileCache';

const SEEN_EVENT = 'soridraw:support-answer-seen';

const readSignal = (uid: string): number => Number((readUserProfileCache(uid) as { supportAnsweredAt?: number } | null)?.supportAnsweredAt) || 0;

const readUnread = (uid: string | null): boolean => {
  if (!SUPPORT_INQUIRY_ENABLED || !uid) return false;
  try {
    return hasUnreadSupportAnswer(readSignal(uid), window.localStorage.getItem(supportAnswerSeenKey(uid)));
  } catch {
    return false;
  }
};

export function useSupportAnswerUnread(uid: string | null): { unread: boolean; markSeen: () => void } {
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

  const markSeen = useCallback(() => {
    if (!SUPPORT_INQUIRY_ENABLED || !uid) return;
    const signal = readSignal(uid);
    if (!signal) return;
    try {
      window.localStorage.setItem(supportAnswerSeenKey(uid), String(signal));
    } catch {}
    window.dispatchEvent(new Event(SEEN_EVENT));
  }, [uid]);

  return { unread, markSeen };
}
