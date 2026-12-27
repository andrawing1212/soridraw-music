// 관리자 서버 확인 방식 (#1603 PR3). 확인 방식은 이 파일 한 곳에서만 정한다. React·Firebase 의존 없음.
//
// passive (A)       추가 읽기 0. 기존 루트 리스너(users/{uid})가 원래 조건으로 붙을 때만 확인된다
//                   (로그인 직후 캐시 없음·권한 revision 변경·24시간 재확인 등). 새로고침한 관리자는
//                   그 전까지 flag 가 admin 인 화면이 잠긴다.
// on-demand (B, 현재) 캐시상 관리자가 flag 가 admin 인 화면에 있을 때만 users/{uid} 를 서버에서 1회 읽는다.
//                   리스너를 붙이지 않는다. 디렉터 승인 범위(#1603): 추가 읽기 1회, 쓰기 0.
//
// B 의 결과 수명 (메모리에만 둔다)
// - 인증 세션·uid 당 "시도" 1번. 성공·실패·만료 뒤에도 같은 세션에서는 화면을 다시 들어와도 읽지 않고,
//   TTL 도 늘리지 않는다.
// - 새 시도가 되는 것은 둘뿐이다: 새로고침(새 탭 포함, 보관소가 새로 만들어짐)과 새 인증 세션
//   (로그아웃 후 로그인·계정 전환). 같은 uid 의 토큰 갱신은 새 세션이 아니다.
// - page·feature·version 판정은 모두 이 보관소 하나를 쓴다.
// - 로그아웃·uid 변경: 즉시 폐기. 늦게 도착한 응답은 버린다.
// - 읽기 실패(오프라인 포함)·관리자 아님: 닫힘.
// - ADMIN_ROLE_CHECK_TTL_MS 경과: 닫힘(재확인 읽기 없음).
// - 기존 루트 리스너가 붙으면(권한 revision 신호 등) 그 판정만 쓴다. 일회성 결과는 무시한다.
import type { FeatureFlagSnapshot, FeatureUserContext } from './featureAccess';
import type { PageFeatureId } from './pageFeatureAccess';

export type AdminVerificationMode = 'passive' | 'on-demand';
export const ADMIN_VERIFICATION_MODE: AdminVerificationMode = 'on-demand';

/** 권한 철회 신호를 놓쳐도 일회성 관리자 판정이 이 시간을 넘겨 남지 않는다. */
export const ADMIN_ROLE_CHECK_TTL_MS = 60 * 60 * 1000;

const PAGE_PATHS: Readonly<Record<string, PageFeatureId>> = {
  '/': 'home',
  '/explore': 'explore',
  '/studio': 'studio',
  '/history': 'musicNote',
  '/suno-library': 'library',
  '/my-page': 'myPage',
  '/suno-api-settings': 'myPage',
  '/lab': 'lab',
  '/support': 'support',
};

/** 지금 화면에 걸리는 page.* 대상. 분할 작업공간은 /studio 와 해당 메뉴 둘 다다. */
export function getScreenPageIds(pathname: string, workspaceView: string): PageFeatureId[] {
  const id = PAGE_PATHS[pathname];
  if (!id) return [];
  if (id !== 'studio') return [id];
  if (workspaceView === 'music-note') return ['studio', 'musicNote'];
  if (workspaceView === 'library') return ['studio', 'library'];
  return ['studio'];
}

/** 대상 화면과 무관한 조건. 실제 대상이 있는지는 호출부가 따로 확인한다. */
export function canStartAdminRoleCheck({ mode = ADMIN_VERIFICATION_MODE, cachedAdmin, checkStarted }: {
  mode?: AdminVerificationMode;
  cachedAdmin: boolean;
  checkStarted: boolean;
}): boolean {
  return mode === 'on-demand' && cachedAdmin && !checkStarted;
}

export function needsAdminRoleVerification({ mode = ADMIN_VERIFICATION_MODE, cachedAdmin, checkStarted, screen, snapshot }: {
  mode?: AdminVerificationMode;
  /** 캐시 프로필 기준 관리자. 일반 사용자는 읽기를 만들지 않는다. */
  cachedAdmin: boolean;
  /** 이번 인증 세션에서 이미 확인이 시작됐는가(루트 리스너 또는 일회성 읽기). */
  checkStarted: boolean;
  screen: readonly PageFeatureId[];
  snapshot: FeatureFlagSnapshot | null;
}): boolean {
  if (!canStartAdminRoleCheck({ mode, cachedAdmin, checkStarted })) return false;
  return screen.some((id) => snapshot?.flags[`page.${id}`] === 'admin');
}

export type AdminRoleCheckStatus = 'pending' | 'admin' | 'denied';

/** 일회성 확인 보관소. 앱은 아래 adminRoleChecks 하나만 쓰고, 테스트는 새로 만든다. */
export function createAdminRoleCheckStore(ttlMs = ADMIN_ROLE_CHECK_TTL_MS) {
  let entry: { uid: string; status: AdminRoleCheckStatus; expiresAt: number; timer?: ReturnType<typeof setTimeout> } | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());

  const peek = (uid: string | null | undefined): AdminRoleCheckStatus | undefined => {
    if (!uid || entry?.uid !== uid) return undefined;
    // 백그라운드 탭에서 타이머가 늦어도 만료를 넘기지 않는다.
    return entry.status === 'admin' && Date.now() >= entry.expiresAt ? 'denied' : entry.status;
  };

  /** 다른 계정·로그아웃이면 결과를 버린다. */
  const syncSession = (uid: string | null) => {
    if (!entry || entry.uid === uid) return;
    clearTimeout(entry.timer);
    entry = null;
    emit();
  };

  const request = async (uid: string, readIsAdmin: () => Promise<boolean>): Promise<void> => {
    syncSession(uid);
    if (entry) return;
    const current: NonNullable<typeof entry> = { uid, status: 'pending', expiresAt: 0 };
    entry = current;
    emit();
    let isAdmin = false;
    try {
      isAdmin = (await readIsAdmin()) === true;
    } catch (error) {
      console.warn('Admin role check failed; admin-only screens stay closed for this session.', error);
    }
    if (entry !== current) return;
    current.status = isAdmin ? 'admin' : 'denied';
    if (isAdmin) {
      current.expiresAt = Date.now() + ttlMs;
      current.timer = setTimeout(() => {
        current.status = 'denied';
        emit();
      }, ttlMs);
    }
    emit();
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };

  return { peek, request, subscribe, syncSession };
}

export const adminRoleChecks = createAdminRoleCheckStore();

/**
 * 일회성 확인 결과를 페이지 판정 입력에 합친다. 캐시 관리자이고 루트 리스너가 없을 때만 적용하므로,
 * 리스너가 강등을 확인한 계정을 일회성 결과가 다시 열 수 없다.
 */
export function applyAdminRoleCheck({ mode = ADMIN_VERIFICATION_MODE, user, adminCheckPending, cachedAdmin, listenerStarted, status, screen, snapshot }: {
  mode?: AdminVerificationMode;
  user: FeatureUserContext;
  adminCheckPending: boolean;
  cachedAdmin: boolean;
  listenerStarted: boolean;
  status: AdminRoleCheckStatus | undefined;
  screen: readonly PageFeatureId[];
  snapshot: FeatureFlagSnapshot | null;
}): { user: FeatureUserContext; adminCheckPending: boolean } {
  if (mode !== 'on-demand' || !user.uid || !cachedAdmin || listenerStarted) return { user, adminCheckPending };
  if (status === 'admin') return { user: { ...user, isAdminVerified: true }, adminCheckPending: false };
  // 요청 직전 렌더도 로딩으로 둔다(차단 화면 깜박임 방지).
  const waiting = status === 'pending'
    || needsAdminRoleVerification({ mode, cachedAdmin, checkStarted: status !== undefined, screen, snapshot });
  return { user, adminCheckPending: waiting };
}
