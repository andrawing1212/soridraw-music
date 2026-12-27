// 페이지 flag 판정 구독 (#1603 PR3). Remote Config 수신값 보관소와 관리자 일회성 확인 보관소만 구독한다
// (상시 리스너·폴링 추가 0). 문자열 스냅샷이라 재생·곡 전환과 무관하게, 페이지 판정이 실제로 바뀔 때만
// 호출부가 다시 그려진다. 서버 읽기는 on-demand(현재 기본) 관리자 확인의 세션·uid 당 1회뿐이다(대상 화면의 캐시 관리자만).
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { normalizeStaffRole } from '../constants/adminPermissions';
import { db } from '../firebase';
import { adminRoleChecks, applyAdminRoleCheck, needsAdminRoleVerification } from '../lib/adminRoleVerification';
import type { FeatureUserContext } from '../lib/featureAccess';
import { doc, getDocFromServer } from '../lib/firestoreMeasured';
import { decodePageGates, encodePageGates, type PageFeatureId, type PageGates } from '../lib/pageFeatureAccess';
import { readFeatureFlagSnapshot, subscribeFeatureFlags } from '../services/featureFlagService';

/** App 의 isAdminUser 와 같은 기준. 캐시가 아니라 서버 문서만 본다. 읽기는 계측 경유. */
export const readServerIsAdmin = async (uid: string): Promise<boolean> => {
  const data = (await getDocFromServer(doc(db, 'users', uid))).data();
  return Boolean(data) && (normalizeStaffRole(data) !== null || data?.role === 'admin');
};

const subscribe = (onChange: () => void) => {
  const offFlags = subscribeFeatureFlags(onChange);
  const offAdmin = adminRoleChecks.subscribe(onChange);
  return () => { offFlags(); offAdmin(); };
};

export function usePageFeatureGates(user: FeatureUserContext, adminCheckPending: boolean, admin: {
  /** 캐시 프로필 기준 관리자. */
  cachedAdmin: boolean;
  /** 이번 인증 세션에 루트 리스너가 붙었는가. 붙었으면 그 판정만 쓴다. */
  listenerStarted: boolean;
  screen: readonly PageFeatureId[];
}): PageGates {
  const uid = user.uid ?? null;
  const { cachedAdmin, listenerStarted, screen } = admin;
  const read = () => {
    const snapshot = readFeatureFlagSnapshot();
    const merged = applyAdminRoleCheck({
      user, adminCheckPending, cachedAdmin, listenerStarted, screen, snapshot, status: adminRoleChecks.peek(uid),
    });
    return encodePageGates(snapshot, merged.user, merged.adminCheckPending);
  };
  const code = useSyncExternalStore(subscribe, read, read);

  useEffect(() => {
    adminRoleChecks.syncSession(uid);
    if (!uid || !needsAdminRoleVerification({
      cachedAdmin,
      checkStarted: listenerStarted || adminRoleChecks.peek(uid) !== undefined,
      screen,
      snapshot: readFeatureFlagSnapshot(),
    })) return;
    void adminRoleChecks.request(uid, () => readServerIsAdmin(uid));
  }, [uid, cachedAdmin, listenerStarted, screen.join(), code]);

  return useMemo(() => decodePageGates(code), [code]);
}
