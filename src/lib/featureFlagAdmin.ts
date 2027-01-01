// 관리자 '기능 공개' 화면의 순수 규칙 (#1603 PR4). 서버 R/W 0: 저장·구독·DOM 접근 없음.
// 여기서 만드는 것은 게시 후보 JSON 문자열까지다. 저장·Remote Config 게시 경로는 없다(별도 승인).
import { FEATURE_DEFINITIONS, type FeatureDefinition, type FeatureState } from '../constants/featureRegistry';
import type { NavigationMenuAccessMode } from '../constants/navigationVisibility';
import {
  parseFeatureFlagPayload,
  type FeatureFlagSnapshot,
  type FeatureVersionChoice,
} from './featureAccess';

export const FEATURE_STATE_LABELS: Readonly<Record<FeatureState, string>> = {
  off: '비공개',
  admin: '관리자 전용',
  member: '회원 공개',
  public: '전체 공개',
};

/** version 키의 상태는 "신규 버전을 볼 수 있는 대상"이다. off 는 차단이 아니라 전원 기존 버전. */
export const VERSION_STATE_LABELS: Readonly<Record<FeatureState, string>> = {
  off: '비공개(기존 버전)',
  admin: '관리자 전용',
  member: '회원 공개',
  public: '전체 공개',
};

export const UPDATE_STATUS_LABELS: Readonly<Record<FeatureState, string>> = {
  off: '보류(비공개)',
  admin: '관리자 테스트',
  member: '회원 공개',
  public: '전체 공개',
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
 * 편집 중에 수신값이 바뀌었을 수 있으므로 지금 수신값 기준으로 canSelectState 를 다시 검사한다.
 */
export function buildFeatureFlagPublishPreview(
  snapshot: FeatureFlagSnapshot | null,
  draft: FeatureFlagDraft,
  registry: readonly FeatureDefinition[] = FEATURE_DEFINITIONS,
  display: FeatureDisplayMap = FEATURE_DISPLAY,
): FeatureFlagPublishPreview {
  const changes = diffFeatureFlagDraft(snapshot, draft, registry);
  if (!changes.length) return { changes, json: null, error: null };
  const blocked = changes.filter(({ key, from, to }) => !canSelectState({
    definition: registry.find((item) => item.key === key)!,
    current: from,
    next: to,
    legacyVerified: display[key]?.legacyVerified === true,
  }));
  if (blocked.length) {
    const names = blocked.map(({ key }) => `'${getFeatureName(key, display)}'`).join(', ');
    return { changes, json: null, error: `${names}: 지금 수신 설정에서는 할 수 없는 변경입니다. 편집 취소 후 다시 고르세요.` };
  }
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
export function getVersionChoiceUi({ state, canChoose, choice, legacyVerified }: {
  state: FeatureState;
  /** 기존 코드 유지·호환이 확인된 항목(FEATURE_DISPLAY). 아니면 선택을 제공하지 않는다. */
  legacyVerified: boolean;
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
  if (!legacyVerified) {
    return {
      selected: choice === 'new' ? 'new' : 'legacy',
      enabled: false,
      note: '기존 버전 유지·호환이 확인되지 않아 선택할 수 없습니다.',
    };
  }
  return {
    selected: choice === 'new' ? 'new' : 'legacy',
    enabled: true,
    note: '이 기기·이 계정에만 적용됩니다. 직접 고르기 전에는 기존 버전입니다.',
  };
}

// ── 관리자 화면 표시 정보 ──
// 등록부(featureRegistry)에 항목을 추가할 때 여기에도 이름을 넣는다(test/featureFlagAdmin 이 누락을 잡는다).
// legacyVerified 는 "기존 코드가 실제로 남아 있고 신·구 데이터 호환을 확인한" 신규 버전에만 true 로 둔다.

/** usageNote: 등록부의 소속(부모) 밖에서도 이 키가 쓰이는 곳이 있을 때 관리자에게 알린다. */
export type FeatureDisplay = Readonly<{ name: string; legacyVerified?: boolean; usageNote?: string }>;
export type FeatureDisplayMap = Readonly<Record<string, FeatureDisplay>>;

export const FEATURE_DISPLAY: FeatureDisplayMap = {
  'page.home': { name: '홈' },
  'page.studio': { name: '스튜디오' },
  'page.musicNote': { name: '뮤직노트' },
  'page.library': { name: '라이브러리' },
  'page.explore': { name: '익스플로어' },
  'explore.sunoEmbedPlayback': {
    name: 'Suno 앱 내 재생',
    usageNote: '뮤직노트 전용 키가 꺼져 있거나 없으면 확인된 관리자의 뮤직노트 재생에도 이 설정을 씁니다. 그때 상위 항목은 익스플로어가 아니라 뮤직노트입니다.',
  },
  'explore.sunoResponsivePlayer': {
    name: 'Suno 반응형 플레이어',
    usageNote: '뮤직노트에서 연 플레이어에도 적용됩니다. 그때 상위 항목은 익스플로어가 아니라 뮤직노트라서, 익스플로어를 닫아도 뮤직노트 쪽은 닫히지 않습니다.',
  },
  'musicNote.sunoEmbedPlayback': { name: '뮤직노트 Suno 앱 내 재생' },
  'explore.sunoHiddenPlayback': {
    name: 'Suno 축소 상태 재생 유지',
    usageNote: '뮤직노트에서 연 플레이어에도 적용됩니다. 그때 상위 항목은 반응형 플레이어와 뮤직노트이며, 익스플로어 설정은 따르지 않습니다.',
  },
  'page.support': { name: '고객지원' },
  'page.myPage': { name: '마이페이지' },
  'page.lab': { name: '실험실' },
};

export const getFeatureName = (key: string, display: FeatureDisplayMap = FEATURE_DISPLAY): string => (
  display[key]?.name ?? `이름 미등록 항목 (${key.split('.').pop()})`
);

/** 자신에서 최상위까지. 등록되지 않은 부모·순환·version 부모면 null(판정 함수도 차단한다). */
const getChain = (definition: FeatureDefinition, registry: readonly FeatureDefinition[]): FeatureDefinition[] | null => {
  const chain = [definition];
  for (let parentKey = definition.parent; parentKey !== null;) {
    const parent = registry.find((item) => item.key === parentKey);
    if (!parent || parent.kind === 'version' || chain.includes(parent)) return null;
    chain.push(parent);
    parentKey = parent.parent;
  }
  return chain;
};

/** 적용 위치: "스튜디오 › 상위 기능". 페이지는 "페이지". */
export const getFeatureLocation = (
  definition: FeatureDefinition,
  registry: readonly FeatureDefinition[] = FEATURE_DEFINITIONS,
  display: FeatureDisplayMap = FEATURE_DISPLAY,
): string => {
  const chain = getChain(definition, registry);
  if (chain && chain.length === 1 && definition.kind === 'page') return '페이지';
  if (!chain || chain.length === 1) return '소속 확인 불가';
  return chain.slice(1).reverse().map((item) => getFeatureName(item.key, display)).join(' › ');
};

export type FeatureTreeNode = Readonly<{ row: FeatureFlagRow; children: FeatureTreeNode[] }>;

/** 페이지 → 개별 기능. 어느 페이지에도 닿지 않는 항목은 빠뜨리지 않고 orphans 로 돌려준다. */
export function buildFeatureTree(rows: readonly FeatureFlagRow[]): { pages: FeatureTreeNode[]; orphans: FeatureFlagRow[] } {
  const placed = new Set<string>();
  const toNode = (row: FeatureFlagRow): FeatureTreeNode => {
    placed.add(row.definition.key);
    return {
      row,
      children: rows
        .filter((child) => child.definition.parent === row.definition.key && !placed.has(child.definition.key))
        .map(toNode),
    };
  };
  const pages = rows.filter((row) => row.definition.kind === 'page' && row.definition.parent === null).map(toNode);
  return { pages, orphans: rows.filter((row) => !placed.has(row.definition.key)) };
}

const AUDIENCE_RANK: Readonly<Record<FeatureState, number>> = { off: 0, admin: 1, member: 2, public: 3 };

/** 상단 메뉴 설정(page.<메뉴 키> → 모드). 관리자는 숨김 화면도 주소로 열 수 있어 둘 다 '관리자 전용'까지다. */
export type FeatureMenuModes = Readonly<Partial<Record<string, NavigationMenuAccessMode>>>;

export type FeatureAudience = Readonly<{
  /** 부모·상단 메뉴까지 AND 한 실제 대상. version 은 "신규 버전" 대상. */
  audience: FeatureState;
  /** 자기 설정보다 좁아진 이유. 없으면 null. */
  blockedBy: string | null;
}>;

export function getFeatureAudience({ definition, states, menuModes = {}, registry = FEATURE_DEFINITIONS, display = FEATURE_DISPLAY }: {
  definition: FeatureDefinition;
  states: Readonly<Record<string, FeatureState>>;
  menuModes?: FeatureMenuModes;
  registry?: readonly FeatureDefinition[];
  display?: FeatureDisplayMap;
}): FeatureAudience {
  if (ADMIN_TEST_ONLY_KEYS.includes(definition.key) && (states[definition.key] ?? definition.codeDefault) !== 'admin') return { audience: 'off', blockedBy: null };
  const chain = getChain(definition, registry);
  if (!chain) return { audience: 'off', blockedBy: '소속 페이지 확인 불가' };
  let audience = states[definition.key] ?? definition.codeDefault;
  let blockedBy: string | null = null;
  const narrow = (limit: FeatureState, reason: string) => {
    if (AUDIENCE_RANK[limit] >= AUDIENCE_RANK[audience]) return;
    audience = limit;
    blockedBy = reason;
  };
  for (const item of chain) {
    const name = getFeatureName(item.key, display);
    if (item !== definition) {
      const state = states[item.key] ?? item.codeDefault;
      narrow(state, `상위 '${name}' ${FEATURE_STATE_LABELS[state]}`);
    }
    const mode = menuModes[item.key];
    if (mode === 'admin' || mode === 'hidden') {
      narrow('admin', `상단 메뉴 '${name}' ${mode === 'admin' ? '관리자만' : '숨김'}`);
    }
  }
  return { audience, blockedBy };
}

/** 업데이트 = 페이지가 아닌 등록 항목(새 기능·새 버전). */
export const isUpdateRow = (row: FeatureFlagRow): boolean => row.definition.kind !== 'page';

export type RestoreUi = Readonly<{ supported: boolean; note: string }>;

/** 기존 버전 복구는 flag 전환일 뿐이며 데이터는 되돌리지 않는다. */
export function getRestoreUi(definition: FeatureDefinition, legacyVerified: boolean): RestoreUi {
  if (definition.kind !== 'version') return { supported: false, note: '새 기능이라 되돌릴 기존 버전이 없습니다. 닫으려면 보류(비공개)를 고르며, 저장된 데이터는 지우거나 되돌리지 않습니다.' };
  if (!legacyVerified) return { supported: false, note: '기존 버전 유지·호환이 확인되지 않아 복구를 사용할 수 없습니다.' };
  return { supported: true, note: '복구는 공개 설정만 바꾸며 데이터는 되돌리지 않습니다.' };
}

/** 호환 미확인 새 버전에서 할 수 없는 일. 해당 없으면 null. */
export const getUnverifiedNote = (definition: FeatureDefinition, legacyVerified: boolean): string | null => (
  definition.kind === 'version' && !legacyVerified
    ? '기존 버전 호환 미확인: 관리자 테스트를 할 수 없고, 회원·전체 공개 후에는 이 화면에서 복구하거나 공개 범위를 좁힐 수 없습니다.'
    : null
);

/**
 * "public" 외 상태를 고르거나 게시할 수 없는 키. 원본 규칙은 서버(functions/src/adminFeatureFlagsCore.ts)이며
 * test/featureFlagLibraryGuard 가 불일치를 잡는다.
 */
export const PUBLIC_ONLY_KEYS: readonly string[] = ['page.library'];

// Candidate contract: deploy only together with the independently approved server guard.
export const CANDIDATE_ONLY_KEYS: readonly string[] = [];
export const ADMIN_TEST_ONLY_KEYS: readonly string[] = [];
const isAdminTestStateAllowed = (key: string, state: FeatureState): boolean =>
  !ADMIN_TEST_ONLY_KEYS.includes(key) || state === 'off' || state === 'admin';
export const isPublishSupported = (key: string): boolean => !CANDIDATE_ONLY_KEYS.includes(key);
export const getPublishAvailabilityNote = (key: string): string | null => !isPublishSupported(key)
  ? '게시 불가 · 서버 계약 등록 전 로컬 검증 전용'
  : ADMIN_TEST_ONLY_KEYS.includes(key)
    ? '비공개·관리자 테스트만 게시할 수 있습니다. 회원·전체 공개는 별도 승인 전 제한됩니다.'
    : null;


export const getPublicOnlyNote = (key: string): string | null => (
  PUBLIC_ONLY_KEYS.includes(key) ? "서버 생성 차단 검증 전이라 '전체 공개'만 게시할 수 있습니다." : null
);

/**
 * 이 상태를 고를 수 있는가. PUBLIC_ONLY_KEYS 는 현재 값을 그대로 두거나 public 만 고를 수 있다. 호환 미확인 새 버전은
 * - admin 을 고를 수 없다(관리자가 신규를 선택할 수 없어 아무도 신규를 보지 못한다).
 * - 공개(member·public)한 뒤에는 대상을 좁힐 수 없다. public → member 도 비로그인이 기존 코드로 돌아간다.
 */
export function canSelectState({ definition, current, next, legacyVerified }: {
  definition: FeatureDefinition;
  current: FeatureState;
  next: FeatureState;
  legacyVerified: boolean;
}): boolean {
  if (!isPublishSupported(definition.key) || !isAdminTestStateAllowed(definition.key, next)) return false;
  if (next !== current && next !== 'public' && PUBLIC_ONLY_KEYS.includes(definition.key)) return false;
  if (next === current || definition.kind !== 'version' || legacyVerified) return true;
  if (next === 'admin') return false;
  const released = current === 'member' || current === 'public';
  return !released || AUDIENCE_RANK[next] >= AUDIENCE_RANK[current];
}

/** 수신값에는 있지만 이 앱 빌드에 코드가 없는 키. 화면 목록에는 올리지 않는다. */
export const getUnknownRemoteKeys = (
  snapshot: FeatureFlagSnapshot | null,
  registry: readonly FeatureDefinition[] = FEATURE_DEFINITIONS,
): string[] => Object.keys(snapshot?.flags ?? {}).filter((key) => !registry.some((item) => item.key === key));

// ── 저장·게시 연결 (#1603 PR5). 여기도 순수 규칙만: 호출은 featureFlagPublishClient 가 한다. ──

/** 운영 의존성(Function 배포·IAM·승인 환경) 확인과 별도 승인 후 켬(#1603). false 면 서버 호출 0. */
export const FEATURE_FLAG_PUBLISH_ENABLED: boolean = true;

/** 서버가 확인해 준 현재 값. 게시는 이 값을 바탕으로만 한다. */
export type FeatureFlagServerState = Readonly<{ snapshot: FeatureFlagSnapshot; etag: string; value: string }>;

export function parseFeatureFlagServerState(data: unknown, environment: string): FeatureFlagServerState | null {
  const result = data as { ok?: unknown; environment?: unknown; etag?: unknown; value?: unknown } | null | undefined;
  if (result?.ok !== true || result.environment !== environment
    || typeof result.etag !== 'string' || typeof result.value !== 'string') return null;
  const snapshot = parseFeatureFlagPayload(result.value);
  return snapshot ? { snapshot, etag: result.etag, value: result.value } : null;
}

/** recoverable = 콘솔 수정 없이 서버 값 확인부터 다시 할 수 있음, console = 콘솔에서 고치기 전에는 확인·게시 모두 불가. */
export type FeatureFlagServerError = Readonly<{ kind: 'recoverable' | 'console'; text: string }>;

export const SERVER_ERROR_TITLES: Readonly<Record<FeatureFlagServerError['kind'], string>> = {
  recoverable: '복구 가능',
  console: '콘솔 복구 필요',
};

/** 서버가 게시 전에 거절한 코드. 그 밖(aborted·internal·시간 초과 등)은 적용 여부를 단정하지 않는다. */
const REJECTED_BEFORE_PUBLISH = ['unauthenticated', 'permission-denied', 'invalid-argument', 'failed-precondition', 'not-found'];

/**
 * 서버 확인·게시 실패 안내. 서버(adminFeatureFlagsCore)는 콘솔에서 고쳐야 하는 설정을
 * failed-precondition + '콘솔 복구' 문구로 알린다(test/featureFlagServerError 가 계약을 확인한다).
 */
export function describeFeatureFlagServerError(error: unknown, action: 'read' | 'publish'): FeatureFlagServerError {
  const { code: rawCode, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  const code = typeof rawCode === 'string' ? rawCode.replace(/^functions\//, '') : '';
  // SDK 가 만든 영문 코드 문구('internal' 등)는 보여주지 않는다.
  const reason = typeof message === 'string' && /[가-힣]/.test(message)
    ? message
    : action === 'read' ? '서버 값을 확인하지 못했습니다.' : '게시 결과를 확인하지 못했습니다.';
  if (code === 'failed-precondition' && reason.includes('콘솔 복구')) {
    return {
      kind: 'console',
      text: `${reason} 아무것도 바뀌지 않았습니다. 이 화면에서는 고칠 수 없고 '새 기능 모두 비공개'도 게시되지 않으니 반복하지 마세요. `
        + '별도 승인 후 콘솔에서 이 환경의 설정만 고치세요. 삭제는 비공개가 아니므로 지우지 말고 새 기능을 "off"로 명시하세요. '
        + "고친 뒤 '서버 값 확인'부터 다시 하세요.",
    };
  }
  const outcome = action === 'read'
    ? ''
    : REJECTED_BEFORE_PUBLISH.includes(code) ? ' 아무것도 바뀌지 않았습니다.' : ' 적용됐는지는 아직 알 수 없습니다.';
  const before = code === 'unauthenticated'
    ? '다시 로그인한 뒤 '
    : code === 'permission-denied'
      ? '마스터 계정과 접속 주소를 확인한 뒤 '
      : code === 'failed-precondition' ? '위 사유를 해결한 뒤 ' : '';
  const after = action === 'read'
    ? '확인되기 전에는 게시할 수 없습니다.'
    : "확인되면 다시 고르거나, 급히 닫으려면 '새 기능 모두 비공개'를 쓰세요.";
  return { kind: 'recoverable', text: `${reason}${outcome} ${before}먼저 '서버 값 확인'을 누르세요. ${after}` };
}

/** 전체 JSON 이 아니라 고른 변경만 보낸다. */
export const buildFeatureFlagPublishRequest = (
  environment: string,
  server: FeatureFlagServerState,
  changes: readonly FeatureFlagChange[],
) => {
  if (changes.some(({ key, to }) => !isPublishSupported(key) || !isAdminTestStateAllowed(key, to))) throw new Error('정책상 게시할 수 없는 기능 또는 공개 범위입니다.');
  return {
    action: 'publish' as const,
    environment,
    expectedRevision: server.snapshot.rev,
    expectedEtag: server.etag,
    changes: changes.map(({ key, from, to }) => ({ key, from, to })),
  };
};

/** 직전 게시 되돌리기 = 앞으로 가는 새 게시. 키를 지우지 않고 이전 상태를 명시해 올린다. */
export const buildRestoreChanges = (changes: readonly FeatureFlagChange[]): FeatureFlagChange[] => (
  changes.filter(({ from, to }) => from !== to).map(({ key, from, to }) => ({ key, from: to, to: from }))
);

/**
 * 서버가 거절할 게시(직전 되돌리기 포함)를 보내기 전에 막고 이유와 다음 행동을 알려준다. 가능하면 null.
 * 닫는 변경은 상위 상태와 무관하게 막지 않는다. 최종 판정은 서버가 한다.
 */
export function getPublishBlockNote(
  snapshot: FeatureFlagSnapshot,
  changes: readonly FeatureFlagChange[],
  registry: readonly FeatureDefinition[] = FEATURE_DEFINITIONS,
  display: FeatureDisplayMap = FEATURE_DISPLAY,
): string | null {
  const states: Record<string, FeatureState> = {
    ...Object.fromEntries(buildFeatureFlagRows(snapshot, registry).map((row) => [row.definition.key, row.current])),
    ...Object.fromEntries(changes.map(({ key, to }) => [key, to])),
  };
  for (const { key, from, to } of changes) {
    const name = getFeatureName(key, display);
    if (!isPublishSupported(key)) return `'${name}': ${getPublishAvailabilityNote(key)}. 아무것도 바뀌지 않았습니다.`;
    if (!isAdminTestStateAllowed(key, to)) return `'${name}': ${getPublishAvailabilityNote(key)} 아무것도 바뀌지 않았습니다.`;
    const definition = registry.find((item) => item.key === key);
    const chain = definition ? getChain(definition, registry) : null;
    if (!definition || !chain) return `'${name}': 소속을 확인할 수 없어 게시하지 않았습니다.`;
    const publicOnly = to === 'public' ? null : getPublicOnlyNote(key);
    if (publicOnly) return `'${name}': ${publicOnly} 아무것도 바뀌지 않았습니다.`;
    if (!canSelectState({ definition, current: from, next: to, legacyVerified: display[key]?.legacyVerified === true })) {
      return `'${name}': 기존 버전 호환이 확인되지 않아 할 수 없는 변경입니다. 아무것도 바뀌지 않았습니다.`;
    }
    if (AUDIENCE_RANK[to] <= AUDIENCE_RANK[from]) continue;
    const parent = chain.slice(1).find((item) => AUDIENCE_RANK[to] > AUDIENCE_RANK[states[item.key]]);
    if (parent) {
      return `'${name}': 상위 '${getFeatureName(parent.key, display)}'이(가) '${FEATURE_STATE_LABELS[states[parent.key]]}'라 `
        + `'${FEATURE_STATE_LABELS[to]}'로 열거나 되돌릴 수 없습니다. 아무것도 바뀌지 않았습니다. `
        + `상위 범위 안에서 다시 고르거나, 급히 닫으려면 '새 기능 모두 비공개'를 쓰세요.`;
    }
  }
  return null;
}

/**
 * 새 기능·새 버전을 모두 "off" 로 명시. 서버 값에 키가 없어도 올린다: 기기는 마지막 정상값을
 * 보관하므로 키 삭제는 OFF 가 되지 않는다. 페이지와 호환 미확인으로 닫을 수 없는 버전은 제외한다.
 */
export const buildExplicitOffChanges = (
  snapshot: FeatureFlagSnapshot,
  registry: readonly FeatureDefinition[] = FEATURE_DEFINITIONS,
  display: FeatureDisplayMap = FEATURE_DISPLAY,
): FeatureFlagChange[] => buildFeatureFlagRows(snapshot, registry).flatMap(({ definition, received, current }) => (
  definition.kind !== 'page' && isPublishSupported(definition.key) && received !== 'off' && canSelectState({
    definition, current, next: 'off', legacyVerified: display[definition.key]?.legacyVerified === true,
  })
    ? [{ key: definition.key, from: current, to: 'off' as const }]
    : []
));
