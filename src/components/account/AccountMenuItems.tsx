import React, { useEffect, useState } from 'react';
import { Compass, FlaskConical, Info, LogOut, Palette, Settings, User, Users } from 'lucide-react';
import { useNavigate } from '../../lib/musicNoteLeaveGuard1603';
import {
  cycleSoridrawDisplayMode,
  getSoridrawDisplayModeLabel,
  isSoridrawPhoneDevice,
  readSoridrawDisplayMode,
  type SoridrawDisplayMode,
} from '../../services/themePreferences';
import {
  ACCOUNT_SUPPORT_ENTRY,
  getAccountMenuEntries,
  readAccountMenuNavAccess,
  type AccountMenuItemId,
} from './accountMenu';
import { auth } from '../../firebase';
import { useSupportAnswerUnread } from '../support/useSupportAnswerUnread';

type ActionItemId = Exclude<AccountMenuItemId, 'design-mode' | 'support'>;

type AccountMenuItemsProps = {
  signedIn: boolean;
  isAdmin: boolean;
  showLab?: boolean;
  /** 이동·로그아웃은 위치마다 정리 작업(동기화, 팝업 닫기)이 달라 호출부가 넘긴다. */
  actions: Partial<Record<ActionItemId, () => void>>;
  /** 디자인 모드가 바뀐 직후. */
  onDisplayModeChange?: (mode: SoridrawDisplayMode) => void;
  /** 고객지원 페이지로 이동할 때 팝업을 닫는다. */
  onSupportNavigate?: () => void;
};

const LINK_ITEMS = {
  admin: { label: '관리자메뉴', Icon: Users },
  'my-page': { label: '마이페이지', Icon: User },
  'my-muse': { label: '마이뮤즈', Icon: Compass },
  settings: { label: '설정', Icon: Settings },
  lab: { label: '실험실', Icon: FlaskConical },
} as const;

/** 팝업 껍데기(위치·애니메이션·헤더)는 호출부가, 항목은 여기서만 그린다. */
export default function AccountMenuItems({
  signedIn,
  isAdmin,
  showLab,
  actions,
  onDisplayModeChange,
  onSupportNavigate,
}: AccountMenuItemsProps) {
  const navigate = useNavigate();
  const [displayMode, setDisplayMode] = useState<SoridrawDisplayMode>(() => readSoridrawDisplayMode());

  // 문의 기능이 꺼져 있으면 항상 false 다.
  const { unread: hasNewSupportAnswer } = useSupportAnswerUnread(signedIn ? auth.currentUser?.uid ?? null : null);

  useEffect(() => {
    const refresh = () => setDisplayMode(readSoridrawDisplayMode());
    window.addEventListener('soridraw-theme-change', refresh);
    return () => window.removeEventListener('soridraw-theme-change', refresh);
  }, []);

  const entries = getAccountMenuEntries({ signedIn, isAdmin, showLab, ...readAccountMenuNavAccess() });

  return (
    <>
      {entries.map((entry, index) => {
        if (entry === 'divider') {
          return (
            <div
              key={`divider-${index}`}
              className="soridraw-studio-profile-menu-divider soridraw-account-menu-divider"
              aria-hidden="true"
            />
          );
        }

        if (entry === 'design-mode') {
          return (
            <React.Fragment key={entry}>
              <p className="soridraw-account-menu-section-label">디자인 모드</p>
              <button
                type="button"
                role="menuitem"
                data-account-menu-item={entry}
                onClick={() => {
                  const next = cycleSoridrawDisplayMode();
                  setDisplayMode(next);
                  onDisplayModeChange?.(next);
                }}
                className="soridraw-theme-cycle-button soridraw-account-menu-mode"
              >
                <Palette aria-hidden="true" />
                <span className="soridraw-account-menu-mode-copy">
                  <strong>모드 변경</strong>
                  <small>{isSoridrawPhoneDevice() ? '다크 · 라이트' : '다크 · 라이트 · 분할'}</small>
                </span>
                <span className="soridraw-theme-current-label">{getSoridrawDisplayModeLabel(displayMode)}</span>
              </button>
            </React.Fragment>
          );
        }

        if (entry === 'support') {
          return (
            <button
              key={entry}
              type="button"
              role="menuitem"
              data-account-menu-item={entry}
              className="soridraw-account-menu-row"
              onClick={() => {
                onSupportNavigate?.();
                if (hasNewSupportAnswer) navigate(`${ACCOUNT_SUPPORT_ENTRY.path}?tab=inquiry`);
                else navigate(ACCOUNT_SUPPORT_ENTRY.path);
              }}
            >
              <Info aria-hidden="true" />
              <span>고객지원</span>
              {hasNewSupportAnswer && <span className="ml-auto rounded-full bg-[#FFB400]/25 px-2 py-0.5 text-[11px] font-black">새 답변</span>}
            </button>
          );
        }

        const isLogout = entry === 'logout';
        const { label, Icon } = isLogout ? { label: '로그아웃', Icon: LogOut } : LINK_ITEMS[entry];
        return (
          <button
            key={entry}
            type="button"
            role="menuitem"
            data-account-menu-item={entry}
            className={`soridraw-account-menu-row${isLogout ? ' soridraw-account-menu-logout' : ''}`}
            onClick={actions[entry]}
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </>
  );
}
