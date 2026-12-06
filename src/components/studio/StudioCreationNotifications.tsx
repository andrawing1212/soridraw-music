import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Music2, X } from 'lucide-react';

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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [notices, setNotices] = useState<CreationNotice[]>([]);
  const [open, setOpen] = useState(false);

  const showNotices = () => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    onTriggerLeave();
    setNotices(readNotices());
    dialog.showModal();
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        className="soridraw-studio-rail-item soridraw-studio-rail-bottom-item"
        aria-label="알림"
        aria-expanded={open}
        aria-haspopup="dialog"
        onMouseEnter={(event) => onTriggerEnter(event.currentTarget)}
        onMouseLeave={onTriggerLeave}
        onClick={showNotices}
      >
        <Bell className="h-5 w-5" />
        <span>알림</span>
      </button>
      {typeof document !== 'undefined' && createPortal(
        <dialog
          ref={dialogRef}
          aria-labelledby={titleId}
          className="m-auto max-h-[75dvh] w-[min(24rem,calc(100%-2rem))] overflow-y-auto rounded-2xl bg-[var(--bg-secondary)] text-[var(--text-primary)] shadow-2xl backdrop:bg-black/55"
          onClose={() => {
            setOpen(false);
            setNotices([]);
          }}
        >
          <header className="flex items-center justify-between px-5 pt-4 pb-2">
            <h2 id={titleId} className="text-base font-bold">생성 완료 알림</h2>
            <form method="dialog">
              <button type="submit" aria-label="알림 닫기" className="rounded-full p-2 hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </form>
          </header>
          {notices.length ? (
            <ul className="space-y-1 px-3 pb-4">
              {notices.map((notice) => (
                <li key={notice.key}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 rounded-lg px-2 py-3 text-left hover:bg-white/10"
                    onClick={() => {
                      dialogRef.current?.close();
                      onOpenNotice(notice);
                    }}
                  >
                    <Music2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-sm">{notice.title}</span>
                    <span className="shrink-0 text-xs text-[var(--text-secondary)]">{notice.timeLabel}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="px-5 pb-5 text-sm text-[var(--text-secondary)]">최근 생성 완료 알림이 없습니다.</p>}
        </dialog>,
        document.body,
      )}
    </>
  );
}
