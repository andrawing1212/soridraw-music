// #1603 프로필 펼침 메뉴 공통 정의. 우측 상단(PC·좁은 화면)과 분할모드 좌측 사이드바가 같은 항목·순서·권한을 쓴다.

export type AccountMenuItemId =
  | 'admin'
  | 'my-page'
  | 'my-muse'
  | 'settings'
  | 'lab'
  | 'design-mode'
  | 'support'
  | 'logout';

/**
 * 고객지원 연결 지점(단일). 페이지가 생기면 path 만 채우면 모든 메뉴가 그 화면으로 이동한다.
 * null 인 동안에는 이동하지 않고 메뉴 안에서 안내만 한다(깨진 링크 금지).
 * 비로그인 상태에서도 항목이 남도록 signedIn 조건을 걸지 않는다.
 */
export const ACCOUNT_SUPPORT_ENTRY: { path: string | null; pendingNotice: string } = {
  path: null,
  pendingNotice: '고객지원 페이지는 아직 열리지 않았습니다.',
};

export type AccountMenuAccess = {
  signedIn: boolean;
  isAdmin: boolean;
  canMyPage: boolean;
  canExplore: boolean;
  /** 좌측 레일이 없는 좁은 화면의 우측 메뉴에만 있는 실험실 항목. */
  showLab?: boolean;
};

/** 'divider' 를 포함한 표시 순서. */
export function getAccountMenuEntries({
  signedIn,
  isAdmin,
  canMyPage,
  canExplore,
  showLab = false,
}: AccountMenuAccess): Array<AccountMenuItemId | 'divider'> {
  const account: AccountMenuItemId[] = [];
  if (signedIn) {
    if (isAdmin) account.push('admin');
    if (canMyPage) {
      account.push('my-page');
      // 마이뮤즈는 익스플로어 화면이라 두 접근 권한이 모두 있어야 한다.
      if (canExplore) account.push('my-muse');
      account.push('settings');
    }
    if (showLab) account.push('lab');
  }

  return [
    ...account,
    ...(account.length ? ['divider' as const] : []),
    'design-mode',
    'divider',
    'support',
    ...(signedIn ? ['logout' as const] : []),
  ];
}

/** Navigation 이 <html> 에 게시한 접근 판정(953)을 그대로 읽는다. 별도 권한 계산을 만들지 않는다. */
export function readAccountMenuNavAccess() {
  const root = typeof document === 'undefined' ? null : document.documentElement;
  const allowed = (key: string) => root?.getAttribute(`data-soridraw-nav-${key}`) !== 'hide';
  return { canMyPage: allowed('my-page'), canExplore: allowed('explore') };
}
