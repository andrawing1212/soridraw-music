// 관리자 서버 확인 방식 (#1603 PR3). 확인 방식은 이 파일 한 곳에서만 정한다. 순수 함수·상수만 둔다.
//
// passive (A, 현재) 추가 읽기 0. 기존 루트 리스너(users/{uid})가 원래 조건으로 붙을 때만 확인된다
//                   (로그인 직후 캐시 없음·권한 revision 변경·24시간 재확인 등). 새로고침한 관리자는
//                   그 전까지 flag 가 admin 인 화면이 잠긴다.
// on-demand (B)     캐시상 관리자가 flag 가 admin 인 화면에 있을 때만 기존 루트 리스너를 붙인다.
//                   Firestore 읽기가 늘어나므로 디렉터 승인 전에는 바꾸지 않는다.
import type { FeatureFlagSnapshot } from './featureAccess';
import type { PageFeatureId } from './pageFeatureAccess';

export type AdminVerificationMode = 'passive' | 'on-demand';
export const ADMIN_VERIFICATION_MODE: AdminVerificationMode = 'passive';

/** on-demand 에서 App 이 보내고, 인증 effect 가 받아 기존 루트 리스너를 붙인다. */
export const ADMIN_ROLE_VERIFY_EVENT = 'soridraw:admin-role-verify';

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

export function needsAdminRoleVerification({ mode = ADMIN_VERIFICATION_MODE, cachedAdmin, checkStarted, screen, snapshot }: {
  mode?: AdminVerificationMode;
  /** 캐시 프로필 기준 관리자. 일반 사용자는 읽기를 만들지 않는다. */
  cachedAdmin: boolean;
  /** 이번 인증 세션에서 이미 리스너가 붙었는가(확인 중·완료). */
  checkStarted: boolean;
  screen: readonly PageFeatureId[];
  snapshot: FeatureFlagSnapshot | null;
}): boolean {
  if (mode !== 'on-demand' || !cachedAdmin || checkStarted) return false;
  return screen.some((id) => snapshot?.flags[`page.${id}`] === 'admin');
}
