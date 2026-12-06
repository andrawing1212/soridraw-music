import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import { Bell } from 'lucide-react';

const NotificationPanel = lazy(() => import('./NotificationPanel'));

export type CreationNotice = {
  uid: string;
  key: string;
  title: string;
  createdAt: number;
  timeLabel: string;
};

type Props = {
  readNotices: () => CreationNotice[];
  onOpenNotice: (notice: CreationNotice) => void;
  onTriggerEnter: (button: HTMLButtonElement) => void;
  onTriggerLeave: () => void;
};

export default function StudioCreationNotifications({
  readNotices,
  onOpenNotice,
  onTriggerEnter,
  onTriggerLeave,
}: Props) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [notices, setNotices] = useState<CreationNotice[] | null>(null);
  const close = useCallback(() => setNotices(null), []);
  const open = notices !== null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="soridraw-studio-rail-item soridraw-studio-rail-bottom-item soridraw-notification-rail-trigger"
        aria-label="알림"
        aria-expanded={open}
        aria-haspopup="dialog"
        onMouseEnter={(event) => onTriggerEnter(event.currentTarget)}
        onMouseLeave={onTriggerLeave}
        onClick={() => {
          onTriggerLeave();
          setNotices(open ? null : readNotices());
        }}
      >
        <Bell className="h-5 w-5" />
        <span>알림</span>
      </button>
      {open && (
        <Suspense fallback={null}>
          <NotificationPanel
            open={open}
            anchorRef={buttonRef}
            onClose={close}
            showCreationSection
            creationNotices={notices}
            onOpenRecentSong={(noticeId) => {
              const notice = notices.find((item) => item.key === noticeId);
              if (!notice) return false;
              onOpenNotice(notice);
              return true;
            }}
          />
        </Suspense>
      )}
    </>
  );
}
