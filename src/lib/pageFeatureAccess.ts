// 페이지 단위 기능 공개 판정 (#1603 PR3). 순수 함수만 둔다: 서버 R/W 0, 저장·구독·DOM 접근 없음.
// 기존 메뉴 판정(canAccessNavigationMenu 등)은 호출부가 먼저 적용하고, 여기 결과를 AND 한다.
// 원격 값이 없으면 모든 page.* 는 코드 기본값 public = 'open' 이므로 화면 변화가 없다.
import type { NavigationMenuKey, NavigationMenuVisibility } from '../constants/navigationVisibility';
import { evaluateFeatureAccess, type FeatureFlagSnapshot, type FeatureUserContext } from './featureAccess';

export type PageFeatureId = NavigationMenuKey | 'support';

/**
 * open          열 수 있음
 * login         로그인하면 열리는 상태(member)의 비로그인
 * loading       member 상태, 인증·역할 확인 전
 * admin-loading admin 상태, 확인 전(메뉴에는 아직 올리지 않는다)
 * blocked       off, 또는 확인된 관리자가 아닌 admin 상태
 */
export type PageGate = 'open' | 'login' | 'loading' | 'admin-loading' | 'blocked';
export type PageGates = Readonly<Record<PageFeatureId, PageGate>>;

const PAGE_IDS: readonly PageFeatureId[] = ['home', 'explore', 'studio', 'musicNote', 'library', 'lab', 'myPage', 'support'];

/**
 * App 상태로 평가 입력을 만든다. 관리자 서버 확인 대기는 authReady 에 합치지 않는다:
 * authReady 는 member 판정에도 쓰여, 합치면 세션 중간에 리스너가 붙을 때 member 화면이 닫힌다.
 */
export function buildPageFeatureUser({ uid, isAuthReady, isUserRoleReady, isAdminUser, serverRoleCheck }: {
  uid: string | null;
  isAuthReady: boolean;
  isUserRoleReady: boolean;
  isAdminUser: boolean;
  serverRoleCheck: Readonly<{ uid: string; verified: boolean }> | null;
}): { user: FeatureUserContext; adminCheckPending: boolean } {
  const check = uid && serverRoleCheck?.uid === uid ? serverRoleCheck : null;
  return {
    user: {
      signedIn: Boolean(uid),
      uid,
      authReady: isAuthReady && isUserRoleReady,
      isAdminVerified: isAdminUser && check?.verified === true,
    },
    adminCheckPending: isAdminUser && check?.verified === false,
  };
}

/** F2: 분할 작업공간 판정. 기존 메뉴 비공개가 먼저고, 역할 확인 전에는 차단 화면 대신 로딩이다. */
export function resolveWorkspaceGate({ menuAllowed, roleReady, gate }: {
  menuAllowed: boolean;
  /** 인증 확인 AND (비로그인이거나 역할 확인 완료). */
  roleReady: boolean;
  gate: PageGate;
}): PageGate {
  if (menuAllowed) return gate;
  return roleReady ? 'blocked' : 'loading';
}

function resolvePageGate(id: PageFeatureId, snapshot: FeatureFlagSnapshot | null, user: FeatureUserContext, adminCheckPending: boolean): PageGate {
  const key = `page.${id}`;
  const { allowed, reason } = evaluateFeatureAccess({ key, snapshot, user, parentAllowed: true });
  if (allowed) return 'open';
  if (reason === 'login-required') return 'login';
  // 서버 확인 대기 중인 관리자는 admin 상태 화면만 로딩(차단 화면 깜박임 방지).
  if (reason === 'admin-only' && adminCheckPending) return 'admin-loading';
  if (reason !== 'auth-loading') return 'blocked';
  return snapshot?.flags[key] === 'admin' ? 'admin-loading' : 'loading';
}

/** useSyncExternalStore 용 문자열. 판정이 바뀔 때만 구독한 컴포넌트가 다시 그려진다. */
export const encodePageGates = (snapshot: FeatureFlagSnapshot | null, user: FeatureUserContext, adminCheckPending = false): string => (
  PAGE_IDS.map((id) => resolvePageGate(id, snapshot, user, adminCheckPending)).join(',')
);

export const decodePageGates = (code: string): PageGates => {
  const gates = code.split(',') as PageGate[];
  return Object.fromEntries(PAGE_IDS.map((id, index) => [id, gates[index]])) as PageGates;
};

/** 메뉴·바로가기에 올릴 수 있는가. */
export const isPageListed = (gate: PageGate): boolean => gate !== 'blocked' && gate !== 'admin-loading';

/** 기존 메뉴 공개값을 flag 로 좁힌다. 좁힐 것이 없으면 같은 객체를 돌려준다. */
export function narrowMenuVisibility(visibility: NavigationMenuVisibility, gates: PageGates): NavigationMenuVisibility {
  const hidden = PAGE_IDS.filter((id): id is NavigationMenuKey => id !== 'support' && !isPageListed(gates[id]));
  if (!hidden.length) return visibility;
  return { ...visibility, ...Object.fromEntries(hidden.map((id) => [id, false])) };
}
