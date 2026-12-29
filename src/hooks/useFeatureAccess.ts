// 기능 공개(Feature Flag) React 훅 (#1603). App 에 직접 의존하지 않는다:
// 사용자 컨텍스트는 <FeatureUserProvider> 또는 옵션 user 로 호출부가 주입한다.
// 화면 숨김은 보안이 아니다. 관리자 전용 API·쓰기·유료 호출은 서버가 따로 검증해야 한다.
import { createContext, createElement, useContext, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { FEATURE_DEFINITIONS, type FeatureDefinition } from '../constants/featureRegistry';
import { adminRoleChecks, applyAdminRoleCheck, canStartAdminRoleCheck } from '../lib/adminRoleVerification';
import {
  evaluateFeatureAccess,
  type FeatureAccessResult,
  type FeatureUserContext,
  type FeatureVersionChoice,
} from '../lib/featureAccess';
import {
  readFeatureFlagSnapshot,
  readFeatureVersionChoices,
  subscribeFeatureFlags,
  writeFeatureVersionChoice,
} from '../services/featureFlagService';

// Provider 가 없으면 "확인 전 비로그인": admin·member 상태는 열리지 않는다.
const UNRESOLVED_USER: FeatureUserContext = Object.freeze({
  signedIn: false, authReady: false, isAdminVerified: false, uid: null,
});
type FeatureUserValue = Readonly<{
  user: FeatureUserContext;
  /** 관리자 서버 확인 대기. 관리자 여부에 따라 달라지는 판정은 로딩으로 둔다. */
  adminCheckPending: boolean;
  /** on-demand 에서 이번 인증 세션의 확인을 아직 시작하지 않은 캐시 관리자에게만 있다. */
  requestAdminCheck: (() => void) | null;
}>;
const FeatureUserReactContext = createContext<FeatureUserValue>({
  user: UNRESOLVED_USER, adminCheckPending: false, requestAdminCheck: null,
});

export const useFeatureIdentity = () => useContext(FeatureUserReactContext).user;

export type FeatureAdminSource = Readonly<{
  /** 캐시 프로필 기준 관리자. */
  cachedAdmin: boolean;
  /** 이번 인증 세션에 루트 리스너가 붙었는가. 붙었으면 그 판정만 쓴다. */
  listenerStarted: boolean;
  adminCheckPending: boolean;
  readIsAdmin: (uid: string) => Promise<boolean>;
}>;

/**
 * authReady = 인증 확인 AND 역할 확인(isUserRoleReady). isAdminVerified 에 캐시 힌트를 넘기지 않는다.
 * admin 을 넘기면 페이지 판정과 같은 일회성 확인 결과를 feature·version 판정에도 적용한다.
 */
export function FeatureUserProvider({ user, admin, children }: {
  user: FeatureUserContext;
  admin?: FeatureAdminSource;
  children?: ReactNode;
}) {
  const uid = user.uid ?? null;
  const read = () => adminRoleChecks.peek(uid);
  const status = useSyncExternalStore(adminRoleChecks.subscribe, read, read);
  const cachedAdmin = admin?.cachedAdmin === true;
  const listenerStarted = admin?.listenerStarted === true;
  const merged = applyAdminRoleCheck({
    user, cachedAdmin, listenerStarted, status,
    adminCheckPending: admin?.adminCheckPending === true,
    screen: [], snapshot: null,
  });
  const { signedIn, authReady, isAdminVerified } = merged.user;
  const { adminCheckPending } = merged;
  const readIsAdmin = admin?.readIsAdmin;
  const canRequest = Boolean(uid) && Boolean(readIsAdmin)
    && canStartAdminRoleCheck({ cachedAdmin, checkStarted: listenerStarted || status !== undefined });
  const value = useMemo<FeatureUserValue>(() => ({
    user: { signedIn, authReady, isAdminVerified, uid },
    adminCheckPending,
    requestAdminCheck: canRequest && uid && readIsAdmin
      ? () => { void adminRoleChecks.request(uid, () => readIsAdmin(uid)); }
      : null,
  }), [signedIn, authReady, isAdminVerified, uid, adminCheckPending, canRequest, readIsAdmin]);
  return createElement(FeatureUserReactContext.Provider, { value }, children);
}

export type VersionPin = Readonly<{ identity: string; result: FeatureAccessResult }> | null;

/**
 * 열려 있는 화면의 버전 고정. 같은 identity(화면 진입·계정·권한)인 동안 처음 확정된 버전 판정을 유지한다.
 * 차단·로딩은 고정하지 않고 즉시 반영하며, 로그아웃·계정 전환·권한 변화는 identity 가 바뀌어 즉시 다시 계산한다.
 */
export function applyVersionPin(pin: VersionPin, identity: string, result: FeatureAccessResult): {
  pin: VersionPin;
  result: FeatureAccessResult;
} {
  if (!result.allowed || result.loading) return { pin: null, result };
  if (pin && pin.identity === identity) return { pin, result: pin.result };
  return { pin: { identity, result }, result };
}

export type UseFeatureAccessOptions = Readonly<{
  /** 소속 페이지의 기존 메뉴 판정(canAccessNavigationMenu 등). 기존 메뉴 판정이 없는 페이지는 true. */
  parentAllowed: boolean;
  /** 생략하면 FeatureUserProvider 값. */
  user?: FeatureUserContext;
  /** version 키 전용. 기본 next-entry = 열린 화면은 그대로, 다음 화면 진입 때 적용(작성 중 입력 보호). */
  versionApply?: 'next-entry' | 'immediate';
  /** 컴포넌트가 유지된 채 "화면 진입"이 다시 일어나는 곳에서 바꿔 넘기면 고정이 풀린다. */
  entryKey?: string;
  registry?: readonly FeatureDefinition[];
}>;

export function useFeatureAccess(key: string, {
  parentAllowed,
  user: userOverride,
  versionApply = 'next-entry',
  entryKey = '',
  registry = FEATURE_DEFINITIONS,
}: UseFeatureAccessOptions): FeatureAccessResult {
  const context = useContext(FeatureUserReactContext);
  const user = userOverride ?? context.user;
  const snapshot = useSyncExternalStore(subscribeFeatureFlags, readFeatureFlagSnapshot, readFeatureFlagSnapshot);
  const readChoices = () => readFeatureVersionChoices(user.uid);
  const versionChoices = useSyncExternalStore(subscribeFeatureFlags, readChoices, readChoices);
  const pinRef = useRef<VersionPin>(null);
  const input = { key, snapshot, user, parentAllowed, versionChoices, registry };
  let result = evaluateFeatureAccess(input);
  const kind = registry.find((definition) => definition.key === key)?.kind;

  // 이 대상의 판정이 "확인된 관리자"인지에 따라 실제로 달라질 때만 대기·확인한다.
  // 페이지 확인 요청은 usePageFeatureGates 가 지금 화면 기준으로만 한다(메뉴 판정으로는 읽지 않는다).
  // feature·version 키는 그 기능을 실제로 그리는 곳에서만 호출해야 한다.
  const requestAdminCheck = kind === 'page' ? null : context.requestAdminCheck;
  let needsRequest = false;
  if (!userOverride && !user.isAdminVerified && (context.adminCheckPending || requestAdminCheck)) {
    const asAdmin = evaluateFeatureAccess({ ...input, user: { ...user, isAdminVerified: true } });
    if (asAdmin.allowed !== result.allowed || asAdmin.usesNewVersion !== result.usesNewVersion) {
      needsRequest = requestAdminCheck !== null;
      result = { ...result, reason: 'auth-loading', loading: true };
    }
  }
  useEffect(() => {
    if (needsRequest) requestAdminCheck?.();
  }, [needsRequest, requestAdminCheck]);

  const holds = versionApply === 'next-entry' && kind === 'version';
  if (!holds) {
    pinRef.current = null;
    return result;
  }
  const identity = JSON.stringify([key, entryKey, user.uid, user.signedIn, user.isAdminVerified]);
  const next = applyVersionPin(pinRef.current, identity, result);
  pinRef.current = next.pin;
  return next.result;
}

/**
 * 관리자 기기별 버전 선택. 확인된 관리자가 아니면 읽기·저장 모두 하지 않는다.
 * verifyAdmin: 선택 전에는 확인 전·후 판정이 같아 useFeatureAccess 가 확인을 요청하지 않는다.
 * 선택 버튼을 실제로 보여주는 관리자 전용 flag 화면만 true 를 넘긴다(세션·uid 당 시도 1회는 보관소가 지킨다).
 */
export function useFeatureVersionChoice(key: string, userOverride?: FeatureUserContext, { verifyAdmin = false }: {
  verifyAdmin?: boolean;
} = {}): {
  canChoose: boolean;
  choice: FeatureVersionChoice | undefined;
  setChoice: (choice: FeatureVersionChoice) => void;
} {
  const context = useContext(FeatureUserReactContext);
  const user = userOverride ?? context.user;
  const canChoose = user.authReady && user.signedIn && user.isAdminVerified && Boolean(user.uid);
  const read = () => (canChoose ? readFeatureVersionChoices(user.uid)[key] : undefined);
  const choice = useSyncExternalStore(subscribeFeatureFlags, read, read);
  const requestAdminCheck = verifyAdmin && !userOverride && !canChoose ? context.requestAdminCheck : null;
  useEffect(() => { requestAdminCheck?.(); }, [requestAdminCheck]);
  return {
    canChoose,
    choice,
    setChoice: (next) => { if (canChoose) writeFeatureVersionChoice(user.uid, key, next); },
  };
}
