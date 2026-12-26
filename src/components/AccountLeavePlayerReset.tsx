// #1603: 로그아웃·계정 전환 때 이전 계정의 재생을 비운다.
// 플레이어 context 는 곡·재생 상태가 바뀔 때마다 갱신되므로, App 이 아니라 이 작은 컴포넌트만 구독한다.
import { useEffect, useRef } from 'react';
import { useGlobalPlayerControls } from '../contexts/GlobalPlayerContext';
import { isLeavingSignedInIdentity } from '../lib/guestAccess';

export default function AccountLeavePlayerReset({ uid }: { uid: string | null }) {
  const { clearPlayer } = useGlobalPlayerControls();
  const uidRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const previousUid = uidRef.current;
    uidRef.current = uid;
    if (isLeavingSignedInIdentity(previousUid, uid)) clearPlayer();
  }, [uid, clearPlayer]);

  return null;
}
