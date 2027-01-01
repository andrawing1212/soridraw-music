import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { auth } from '../firebase';
import { normalizeStaffRole } from '../constants/adminPermissions';
import { USER_PROFILE_CACHE_EVENT, isUserProfileCacheStorageKey, readUserProfileCache } from '../lib/userProfileCache';
import { cn } from '../lib/utils';
import MasterSplitFramePanel from './MasterSplitFramePanel';
import Stage416LikeBatchMasterPanel from './Stage416LikeBatchMasterPanel';

const readIsMaster = () => normalizeStaffRole(readUserProfileCache(auth.currentUser?.uid || '')) === 'master';

// 앱 설정 > 운영·성능 설정(마스터 전용, #1604).
// 두 패널은 mount 되면 서버 설정을 읽으므로, 마스터가 직접 열기 전에는 mount 하지 않는다.
// 한 번 연 뒤에는 접어도 mount 를 유지해 다시 읽지 않고 고르던 값도 남긴다.
export default function MasterOperationsSettingsGroup() {
  const [isMaster, setIsMaster] = useState(readIsMaster);
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);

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
    <div data-testid="admin-master-operations" className="space-y-5">
      <h2 className="px-1 pt-3 text-xs font-black text-[var(--text-secondary)]">운영·성능 설정</h2>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => { setOpen((value) => !value); setOpened(true); }}
        className="flex w-full items-center justify-between gap-4 rounded-3xl bg-[var(--bg-secondary)] px-5 py-4 text-left shadow-sm md:px-6"
      >
        <span className="min-w-0">
          <span className="block text-sm font-black text-[var(--text-primary)]">마스터 전용</span>
          <span className="mt-1 block text-[11px] leading-relaxed text-[var(--text-secondary)] break-keep">
            좋아요 저장·공개 집계 주기, 분할바 프레임. 열 때 저장된 설정을 확인합니다.
          </span>
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform', open && 'rotate-180')} />
      </button>
      {opened && (
        <div hidden={!open} className="space-y-4">
          <Stage416LikeBatchMasterPanel />
          <MasterSplitFramePanel />
        </div>
      )}
    </div>
  );
}
