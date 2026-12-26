// 관리자 '기능 공개' 화면의 순수 규칙 (#1603 PR4). 서버 R/W 0: 저장·구독·DOM 접근 없음.
// 여기서 만드는 것은 게시 후보 JSON 문자열까지다. 저장·Remote Config 게시 경로는 없다(별도 승인).
import { FEATURE_DEFINITIONS, type FeatureDefinition, type FeatureState } from '../constants/featureRegistry';
import {
  parseFeatureFlagPayload,
  type FeatureFlagSnapshot,
  type FeatureVersionChoice,
} from './featureAccess';

export const FEATURE_STATE_LABELS: Readonly<Record<FeatureState, string>> = {
  off: 'off · 전원 차단',
  admin: 'admin · 관리자만',
  member: 'member · 로그인 사용자',
  public: 'public · 전체',
};

/** version 키의 상태는 "신규 버전을 볼 수 있는 대상"이다. off 는 차단이 아니라 전원 기존 버전. */
export const VERSION_STATE_LABELS: Readonly<Record<FeatureState, string>> = {
  off: 'off · 전원 기존 버전',
  admin: 'admin · 관리자 선택',
  member: 'member · 로그인 신규',
  public: 'public · 전체 신규',
};

export type FeatureFlagRow = Readonly<{
  definition: FeatureDefinition;
  /** 수신값에 없으면 null. */
  received: FeatureState | null;
  /** 수신값 ?? 코드 기본값. 이 키 자체의 상태이며 부모 차단은 포함하지 않는다. */
  current: FeatureState;
}>;

export const buildFeatureFlagRows = (
  snapshot: FeatureFlagSnapshot | null,
  registry: readonly FeatureDefinition[] = FEATURE_DEFINITIONS,
): FeatureFlagRow[] => registry.map((definition) => {
  const received = snapshot && Object.prototype.hasOwnProperty.call(snapshot.flags, definition.key)
    ? snapshot.flags[definition.key]
    : null;
  return { definition, received, current: received ?? definition.codeDefault };
});

export type FeatureFlagDraft = Readonly<Record<string, FeatureState>>;
export type FeatureFlagChange = Readonly<{ key: string; from: FeatureState; to: FeatureState }>;

/** 등록된 키 중 현재 상태와 다르게 고른 것만. */
export const diffFeatureFlagDraft = (
  snapshot: FeatureFlagSnapshot | null,
  draft: FeatureFlagDraft,
  registry: readonly FeatureDefinition[] = FEATURE_DEFINITIONS,
): FeatureFlagChange[] => buildFeatureFlagRows(snapshot, registry).flatMap(({ definition, current }) => {
  const to = draft[definition.key];
  return to && to !== current ? [{ key: definition.key, from: current, to }] : [];
});

export type FeatureFlagPublishPreview = Readonly<{
  changes: FeatureFlagChange[];
  /** Remote Config 값으로 붙여 넣을 문자열. 변경이 없거나 검증에 실패하면 null. */
  json: string | null;
  error: string | null;
}>;

/**
 * 게시 후보 = 수신값의 flags(이 빌드가 모르는 키 포함) + 변경, rev + 1.
 * 고르지 않은 코드 기본값은 넣지 않는다. 만든 문자열은 수신 쪽과 같은 parseFeatureFlagPayload 로 검증한다.
 */
export function buildFeatureFlagPublishPreview(
  snapshot: FeatureFlagSnapshot | null,
  draft: FeatureFlagDraft,
  registry: readonly FeatureDefinition[] = FEATURE_DEFINITIONS,
): FeatureFlagPublishPreview {
  const changes = diffFeatureFlagDraft(snapshot, draft, registry);
  if (!changes.length) return { changes, json: null, error: null };
  const flags = {
    ...snapshot?.flags,
    ...Object.fromEntries(changes.map(({ key, to }) => [key, to])),
  };
  const json = JSON.stringify({ v: 1, rev: (snapshot?.rev ?? 0) + 1, flags });
  const parsed = parseFeatureFlagPayload(json, registry);
  if (!parsed || changes.some(({ key, to }) => parsed.flags[key] !== to)) {
    return { changes, json: null, error: '만든 값이 형식 검증을 통과하지 못해 복사할 수 없습니다.' };
  }
  return { changes, json, error: null };
}

export type VersionChoiceUi = Readonly<{
  selected: FeatureVersionChoice;
  enabled: boolean;
  note: string;
}>;

/** 관리자 기기별 버전 선택 UI 상태. 판정(evaluateFeatureAccess)과 같은 규칙을 화면에 보여준다. */
export function getVersionChoiceUi({ state, canChoose, choice }: {
  state: FeatureState;
  /** 서버 확인이 끝난 관리자(useFeatureVersionChoice). 캐시 힌트를 넘기지 않는다. */
  canChoose: boolean;
  choice: FeatureVersionChoice | undefined;
}): VersionChoiceUi {
  if (state === 'off') return { selected: 'legacy', enabled: false, note: '전원 기존 버전입니다.' };
  if (state === 'member' || state === 'public') {
    return {
      selected: 'new',
      enabled: false,
      note: state === 'member' ? '공개 이후에는 전원 신규 버전입니다(로그인 사용자 대상).' : '공개 이후에는 전원 신규 버전입니다.',
    };
  }
  if (!canChoose) {
    return { selected: 'legacy', enabled: false, note: '관리자 서버 확인 전에는 기존 버전이며 선택할 수 없습니다.' };
  }
  return {
    selected: choice === 'new' ? 'new' : 'legacy',
    enabled: true,
    note: '이 기기·이 계정에만 적용됩니다. 직접 고르기 전에는 기존 버전입니다.',
  };
}
