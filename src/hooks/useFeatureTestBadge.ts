// 실제 적용 중인 신규 기능·버전의 'TEST · NEW' 표시 판정 (#1603). 서버 R/W 0: 읽기·확인 요청을 만들지 않는다.
//
// 사용법(각 기능 담당): 화면을 그릴 때 쓴 판정 결과를 그대로 넘긴다.
//   const access = useFeatureAccess('studio.editor', { parentAllowed });
//   return access.usesNewVersion
//     ? <NewEditor badge={<FeatureTestBadge featureKey="studio.editor" access={access} />} />
//     : <LegacyEditor />;
// 판정을 여기서 다시 하지 않으므로, 화면 고정(next-entry)된 버전과 표시가 어긋나지 않는다.
// 확인된 관리자에게만 보이고, 회원·전체 공개가 수신되면 호출부를 고치지 않아도 사라진다.
import { useSyncExternalStore } from 'react';
import { FEATURE_DEFINITIONS, type FeatureDefinition, type FeatureState } from '../constants/featureRegistry';
import type { FeatureAccessResult } from '../lib/featureAccess';
import { readFeatureFlagSnapshot, subscribeFeatureFlags } from '../services/featureFlagService';
import { useFeatureVersionChoice } from './useFeatureAccess';

export function isFeatureTestRunning({ definition, state, access, isVerifiedAdmin }: {
  definition: FeatureDefinition | undefined;
  /** 이 키의 수신값 ?? 코드 기본값. */
  state: FeatureState | undefined;
  access: FeatureAccessResult;
  isVerifiedAdmin: boolean;
}): boolean {
  if (!isVerifiedAdmin || !definition || definition.kind === 'page') return false;
  if (state === 'member' || state === 'public' || !access.allowed || access.loading) return false;
  return definition.kind === 'version' ? access.usesNewVersion : true;
}

export function useFeatureTestBadge(
  key: string,
  access: FeatureAccessResult,
  registry: readonly FeatureDefinition[] = FEATURE_DEFINITIONS,
): boolean {
  const snapshot = useSyncExternalStore(subscribeFeatureFlags, readFeatureFlagSnapshot, readFeatureFlagSnapshot);
  const { canChoose } = useFeatureVersionChoice(key);
  const definition = registry.find((item) => item.key === key);
  return isFeatureTestRunning({
    definition, state: snapshot?.flags[key] ?? definition?.codeDefault, access, isVerifiedAdmin: canChoose,
  });
}
