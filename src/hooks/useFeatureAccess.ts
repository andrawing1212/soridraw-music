// 기능 공개(Feature Flag) React 훅 (#1603). App 에 직접 의존하지 않는다:
// 사용자 컨텍스트는 <FeatureUserProvider> 또는 옵션 user 로 호출부가 주입한다.
// 화면 숨김은 보안이 아니다. 관리자 전용 API·쓰기·유료 호출은 서버가 따로 검증해야 한다.
import { createContext, createElement, useContext, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { FEATURE_DEFINITIONS, type FeatureDefinition } from '../constants/featureRegistry';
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
const FeatureUserReactContext = createContext<FeatureUserContext>(UNRESOLVED_USER);

/** authReady = 인증 확인 AND 역할 확인(isUserRoleReady). isAdminVerified 에 캐시 힌트를 넘기지 않는다. */
export function FeatureUserProvider({ user, children }: { user: FeatureUserContext; children?: ReactNode }) {
  const { signedIn, authReady, isAdminVerified, uid } = user;
  const value = useMemo(
    () => ({ signedIn, authReady, isAdminVerified, uid }),
    [signedIn, authReady, isAdminVerified, uid],
  );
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
  const contextUser = useContext(FeatureUserReactContext);
  const user = userOverride ?? contextUser;
  const snapshot = useSyncExternalStore(subscribeFeatureFlags, readFeatureFlagSnapshot, readFeatureFlagSnapshot);
  const readChoices = () => readFeatureVersionChoices(user.uid);
  const versionChoices = useSyncExternalStore(subscribeFeatureFlags, readChoices, readChoices);
  const pinRef = useRef<VersionPin>(null);
  const result = evaluateFeatureAccess({ key, snapshot, user, parentAllowed, versionChoices, registry });

  const holds = versionApply === 'next-entry'
    && registry.some((definition) => definition.key === key && definition.kind === 'version');
  if (!holds) {
    pinRef.current = null;
    return result;
  }
  const identity = JSON.stringify([key, entryKey, user.uid, user.signedIn, user.isAdminVerified]);
  const next = applyVersionPin(pinRef.current, identity, result);
  pinRef.current = next.pin;
  return next.result;
}

/** 관리자 기기별 버전 선택. 확인된 관리자가 아니면 읽기·저장 모두 하지 않는다. */
export function useFeatureVersionChoice(key: string, userOverride?: FeatureUserContext): {
  canChoose: boolean;
  choice: FeatureVersionChoice | undefined;
  setChoice: (choice: FeatureVersionChoice) => void;
} {
  const contextUser = useContext(FeatureUserReactContext);
  const user = userOverride ?? contextUser;
  const canChoose = user.authReady && user.signedIn && user.isAdminVerified && Boolean(user.uid);
  const read = () => (canChoose ? readFeatureVersionChoices(user.uid)[key] : undefined);
  const choice = useSyncExternalStore(subscribeFeatureFlags, read, read);
  return {
    canChoose,
    choice,
    setChoice: (next) => { if (canChoose) writeFeatureVersionChoice(user.uid, key, next); },
  };
}
