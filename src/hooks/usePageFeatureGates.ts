// 페이지 flag 판정 구독 (#1603 PR3). 기존 Remote Config 수신값 보관소만 구독한다(연결·리스너·서버 호출 추가 0).
// 문자열 스냅샷이라 재생·곡 전환과 무관하게, 페이지 판정이 실제로 바뀔 때만 호출부가 다시 그려진다.
import { useMemo, useSyncExternalStore } from 'react';
import type { FeatureUserContext } from '../lib/featureAccess';
import { decodePageGates, encodePageGates, type PageGates } from '../lib/pageFeatureAccess';
import { readFeatureFlagSnapshot, subscribeFeatureFlags } from '../services/featureFlagService';

export function usePageFeatureGates(user: FeatureUserContext, adminCheckPending: boolean): PageGates {
  const read = () => encodePageGates(readFeatureFlagSnapshot(), user, adminCheckPending);
  const code = useSyncExternalStore(subscribeFeatureFlags, read, read);
  return useMemo(() => decodePageGates(code), [code]);
}
