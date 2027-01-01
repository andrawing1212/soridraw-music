import { useEffect, useState } from 'react';
import { auth } from '../firebase';
import { normalizeStaffRole } from '../constants/adminPermissions';
import { USER_PROFILE_CACHE_EVENT, isUserProfileCacheStorageKey, readUserProfileCache } from '../lib/userProfileCache';
import MasterSplitFramePanel from './MasterSplitFramePanel';
import Stage416LikeBatchMasterPanel from './Stage416LikeBatchMasterPanel';

const readIsMaster = () => normalizeStaffRole(readUserProfileCache(auth.currentUser?.uid || '')) === 'master';

// 앱 설정 > 운영·성능 설정의 마스터 전용 그룹(#1604). 두 패널은 mount 되면 서버 설정을 읽는다.
export default function MasterOperationsSettingsGroup() {
  const [isMaster, setIsMaster] = useState(readIsMaster);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const sync = () => setIsMaster(readIsMaster());
    const onProfileChange = (event: Event) => {
      if ((event as CustomEvent<{ uid?: string }>).detail?.uid === uid) sync();
    };
    const onStorageChange = (event: StorageEvent) => {
      if (isUserProfileCacheStorageKey(event.key, uid)) sync();
    };
    sync();
    window.addEventListener(USER_PROFILE_CACHE_EVENT, onProfileChange);
    window.addEventListener('storage', onStorageChange);
    return () => {
      window.removeEventListener(USER_PROFILE_CACHE_EVENT, onProfileChange);
      window.removeEventListener('storage', onStorageChange);
    };
  }, []);

  if (!isMaster) return null;

  return (
    <div data-testid="admin-master-operations" className="space-y-4">
      <h2 className="px-1 text-xs font-black text-[var(--text-secondary)]">마스터 전용</h2>
      <Stage416LikeBatchMasterPanel />
      <MasterSplitFramePanel />
    </div>
  );
}
