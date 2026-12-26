// 기능 공개(Feature Flag) 순수 평가 함수 (#1603). 서버 R/W 0: 저장·구독·DOM·시간 접근 없음.
//
// 최종 허용 = 기존 메뉴 판정(parentAllowed) AND flag 상태 AND (기존 로그인·요금제·서버 게이트: 호출부 책임).
// flag 는 조건을 더하기만 하므로 어떤 값이 와도 기존 판정보다 허용 범위가 넓어지지 않는다.
// 화면 숨김은 보안이 아니다. 관리자 전용 API·쓰기·유료 호출은 서버가 따로 검증해야 한다.
import {
  FEATURE_DEFINITIONS,
  FEATURE_STATES,
  type FeatureDefinition,
  type FeatureState,
} from '../constants/featureRegistry';

export type FeatureFlagSnapshot = Readonly<{
  v: 1;
  rev: number;
  flags: Readonly<Record<string, FeatureState>>;
}>;

export type FeatureUserContext = Readonly<{
  signedIn: boolean;
  /** 인증 확인과 역할 확인(isUserRoleReady)이 모두 끝났을 때만 true. isAuthReady 만 넘기지 않는다. */
  authReady: boolean;
  /** 실시간 역할 확인이 끝난 관리자만 true. 캐시 힌트(isAdminMenuUser 등)를 넘기지 않는다. */
  isAdminVerified: boolean;
  uid: string | null;
}>;

export type FeatureVersionChoice = 'new' | 'legacy';
export type FeatureVersionChoices = Readonly<Record<string, FeatureVersionChoice>>;

export type FeatureAccessReason =
  | 'allowed'
  | 'unknown-key'
  | 'parent-menu'
  | 'flag-off'
  | 'admin-only'
  | 'login-required'
  | 'auth-loading'
  | 'legacy-selected';

export type FeatureAccessResult = Readonly<{
  /**
   * page·feature: 이 영역을 열 수 있는가.
   * version: 화면(기존 또는 신규)을 쓸 수 있는가. 어느 버전인지는 usesNewVersion 이 정한다.
   */
  allowed: boolean;
  /** version: flag 가 신규 버전을 주지 않은 이유도 여기에 담긴다. */
  reason: FeatureAccessReason;
  /** version 종류에서만 true 가 될 수 있다. */
  usesNewVersion: boolean;
  /** 인증 확인 전이라 아직 정할 수 없음. 차단 화면 대신 로딩을 보여준다. */
  loading: boolean;
}>;

export type FeatureAccessInput = Readonly<{
  key: string;
  /** parseFeatureFlagPayload 를 통과한 값. 받은 적이 없으면 null. */
  snapshot: FeatureFlagSnapshot | null;
  user: FeatureUserContext;
  /** 소속 페이지의 기존 메뉴 판정(canAccessNavigationMenu 등). 기존 메뉴 판정이 없는 페이지는 true. */
  parentAllowed: boolean;
  /** 관리자의 기기별 버전 선택. 상태가 admin(선공개 단계)인 확인된 관리자에게만 쓰인다. */
  versionChoices?: FeatureVersionChoices;
  registry?: readonly FeatureDefinition[];
}>;

const hasOwn = (target: object, key: string) => Object.prototype.hasOwnProperty.call(target, key);
const isRecord = (value: unknown): value is Record<string, unknown> => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
);
const isFeatureState = (value: unknown): value is FeatureState => (
  (FEATURE_STATES as readonly unknown[]).includes(value)
);

/**
 * 원격 값(JSON 문자열 또는 객체)을 검증한다. 하나라도 틀리면 null 이며,
 * 호출부는 마지막 정상값(없으면 코드 기본값)을 계속 쓴다. 오타로 닫아둔 기능이 다시 열리지 않게
 * 값 전체를 버린다. 이 빌드가 모르는 키는 형식이 낯설어도 전체를 버리지 않는다.
 */
export function parseFeatureFlagPayload(
  raw: unknown,
  registry: readonly FeatureDefinition[] = FEATURE_DEFINITIONS,
): FeatureFlagSnapshot | null {
  let data = raw;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (!isRecord(data) || data.v !== 1 || !isRecord(data.flags)) return null;
  const { rev, flags } = data;
  if (typeof rev !== 'number' || !Number.isSafeInteger(rev) || rev < 0) return null;

  const registered = new Set(registry.map((definition) => definition.key));
  const entries: [string, FeatureState][] = [];
  for (const [key, state] of Object.entries(flags)) {
    if (isFeatureState(state)) entries.push([key, state]);
    else if (registered.has(key)) return null;
  }
  return { v: 1, rev, flags: Object.fromEntries(entries) };
}

function resolveState(definition: FeatureDefinition, snapshot: FeatureFlagSnapshot | null): FeatureState {
  if (!snapshot || !isRecord(snapshot.flags) || !hasOwn(snapshot.flags, definition.key)) return definition.codeDefault;
  const state: unknown = snapshot.flags[definition.key];
  // 검증을 거치지 않은 값이 들어오면 여는 쪽이 아니라 닫는 쪽으로 처리한다.
  return isFeatureState(state) ? state : 'off';
}

const isLiveAdmin = (user: FeatureUserContext) => (
  user.authReady === true && user.signedIn === true && user.isAdminVerified === true && Boolean(user.uid)
);

/** 상태가 이 사용자를 허용하는가. */
function judgeState(state: FeatureState, user: FeatureUserContext): FeatureAccessReason {
  if (state === 'public') return 'allowed';
  if (state === 'off') return 'flag-off';
  if (user.authReady !== true) return 'auth-loading';
  if (state === 'member') return user.signedIn === true ? 'allowed' : 'login-required';
  return isLiveAdmin(user) ? 'allowed' : 'admin-only';
}

const denied = (reason: FeatureAccessReason): FeatureAccessResult => (
  { allowed: false, reason, usesNewVersion: false, loading: reason === 'auth-loading' }
);

export function evaluateFeatureAccess({
  key,
  snapshot,
  user,
  parentAllowed,
  versionChoices,
  registry = FEATURE_DEFINITIONS,
}: FeatureAccessInput): FeatureAccessResult {
  const find = (target: string) => registry.find((definition) => definition.key === target);
  const definition = find(key);
  if (!definition) return denied('unknown-key');

  // 조상 사슬. 등록되지 않은 부모·순환·version 부모는 등록 오류이므로 차단한다.
  const ancestors: FeatureDefinition[] = [];
  const seen = new Set([definition.key]);
  for (let parentKey = definition.parent; parentKey !== null;) {
    const parent = find(parentKey);
    if (!parent || parent.kind === 'version' || seen.has(parent.key)) return denied('unknown-key');
    seen.add(parent.key);
    ancestors.push(parent);
    parentKey = parent.parent;
  }

  if (parentAllowed !== true) return denied('parent-menu');

  // 조상 중 확정 차단이 있으면 로딩보다 차단이 우선한다.
  const ancestorReasons = ancestors.map((parent) => judgeState(resolveState(parent, snapshot), user));
  const blocked = ancestorReasons.find((reason) => reason !== 'allowed' && reason !== 'auth-loading');
  if (blocked) return denied(blocked);
  const ancestorLoading = ancestorReasons.includes('auth-loading');

  const state = resolveState(definition, snapshot);

  if (definition.kind !== 'version') {
    const own = judgeState(state, user);
    if (own !== 'allowed') return denied(own);
    if (ancestorLoading) return denied('auth-loading');
    return { allowed: true, reason: 'allowed', usesNewVersion: false, loading: false };
  }

  if (ancestorLoading) return denied('auth-loading');
  const legacy = (reason: FeatureAccessReason): FeatureAccessResult => (
    { allowed: true, reason, usesNewVersion: false, loading: reason === 'auth-loading' }
  );
  if (state === 'off') return legacy('flag-off');
  // member·public 으로 공개한 뒤에는 대상 전원(관리자 포함)이 신규 버전이다. 기존 버전 복귀는 off.
  const own = judgeState(state, user);
  if (own !== 'allowed') return legacy(own);
  const choice = versionChoices && hasOwn(versionChoices, key) ? versionChoices[key] : undefined;
  if (isLiveAdmin(user) && !resolveAdminUsesNewVersion({ state, isAdmin: true, choice })) return legacy('legacy-selected');
  return { allowed: true, reason: 'allowed', usesNewVersion: true, loading: false };
}

// ── 관리자 기기별 버전 선택 (서버 R/W 0, 실제 저장은 호출부) ──

/** uid 가 없으면 저장하지 않는다. */
export function getFeatureVersionStorageKey(uid: string | null | undefined): string | null {
  return uid ? `soridraw_feature_version_v1_${uid}` : null;
}

/** 저장 문자열을 읽는다. 손상된 값·모르는 선택은 버린다(= 기존 버전). */
export function parseFeatureVersionChoices(raw: string | null | undefined): FeatureVersionChoices {
  if (!raw) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data)) return {};
    return Object.fromEntries(
      Object.entries(data).filter(([, choice]) => choice === 'new' || choice === 'legacy'),
    ) as FeatureVersionChoices;
  } catch {
    return {};
  }
}

/**
 * 설계 3-2·D4 의 "선택 전 기본은 기존 버전"은 admin(관리자 선공개) 단계에 한정한다.
 * admin: 관리자 본인이 신규를 고른 경우만 신규(선택 전 기존). member·public: 항상 신규. off: 항상 기존.
 */
export function resolveAdminUsesNewVersion({ state, isAdmin, choice }: {
  state: FeatureState;
  isAdmin: boolean;
  choice: FeatureVersionChoice | undefined;
}): boolean {
  if (isAdmin !== true) return false;
  if (state === 'admin') return choice === 'new';
  return state === 'member' || state === 'public';
}
