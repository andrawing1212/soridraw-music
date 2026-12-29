// Feature Flag 저장·게시의 순수 규칙 (#1603 PR5). Firebase 를 import 하지 않는다(격리 시험용).
//
// 게시 = 서버가 읽은 현재 값 + 요청에 명시된 변경만, rev + 1, 읽은 ETag 그대로(강제 게시 없음).
// 호출자는 전체 JSON 을 보낼 수 없다: 요청에 없는 키·다른 Remote Config 파라미터는 그대로 둔다.
// 키를 지우는 경로는 없다. 앱은 마지막 정상값을 보관하므로 닫으려면 "off" 를 게시해야 한다.

export type FlagState = "off" | "admin" | "member" | "public";
export type FlagKind = "page" | "feature" | "version";
export type FlagDefinition = Readonly<{
  key: string;
  kind: FlagKind;
  parent: string | null;
  codeDefault: FlagState;
  /** 기존 코드 유지·호환이 확인된 신규 버전에만 true. */
  legacyVerified?: boolean;
}>;

const page = (key: string): FlagDefinition => ({ key, kind: "page", parent: null, codeDefault: "public" });
const feature = (key: string, parent: string): FlagDefinition => ({ key, kind: "feature", parent, codeDefault: "off" });

// 원본: src/constants/featureRegistry.ts + src/lib/featureFlagAdmin.ts(FEATURE_DISPLAY.legacyVerified).
// Functions 빌드는 src/ 를 가져올 수 없어 사본을 둔다. scripts/test-admin-feature-flags.mjs 가 불일치를 잡는다.
export const SERVER_FEATURE_DEFINITIONS: readonly FlagDefinition[] = [
  page("page.home"),
  page("page.studio"),
  page("page.musicNote"),
  page("page.library"),
  page("page.explore"),
  feature("explore.sunoEmbedPlayback", "page.explore"),
  feature("explore.sunoResponsivePlayer", "page.explore"),
  feature("musicNote.sunoEmbedPlayback", "page.musicNote"),
  feature("explore.sunoHiddenPlayback", "explore.sunoResponsivePlayer"),
  page("page.support"),
  page("page.myPage"),
  page("page.lab"),
];

/**
 * "public" 외 상태를 게시할 수 없는 키(#1603). 라이브러리는 서버 생성 차단이 검증되기 전이라 닫으면 안 된다.
 * 이미 저장된 값은 바꾸지 않고 public 복구와 다른 키의 변경은 허용한다. 클라이언트 사본: src/lib/featureFlagAdmin.ts.
 */
export const PUBLIC_ONLY_KEYS: readonly string[] = ["page.library"];

/**
 * 이 상태보다 넓게는 게시할 수 없는 키. 숨김 재생은 일반 공개 결정 전이라 off 와 관리자 테스트(admin)만 허용한다.
 * 부모보다 넓게 열 수 없는 규칙(applyChanges)은 그대로 적용된다. member·public 전환은 별도 승인 뒤에만 연다.
 */
export const MAX_PUBLISH_STATE: Readonly<Record<string, FlagState>> = Object.freeze({
  "explore.sunoHiddenPlayback": "admin",
});

export const FLAG_PARAMS = {
  preview: "soridraw_feature_flags_preview_v1",
  test: "soridraw_feature_flags_test_v1",
  production: "soridraw_feature_flags_production_v1",
} as const;
export type FlagEnvironment = keyof typeof FLAG_PARAMS;

// src/services/featureFlagService.ts 의 환경 판별과 같은 주소.
const ORIGINS: Readonly<Record<string, FlagEnvironment>> = {
  "https://preview.soridraw.com": "preview",
  "https://soridraw-preview.web.app": "preview",
  "https://soridraw-preview.firebaseapp.com": "preview",
  "https://test.soridraw.com": "test",
  "https://soridraw-test.web.app": "test",
  "https://soridraw-test.firebaseapp.com": "test",
  "https://soridraw.com": "production",
  "https://www.soridraw.com": "production",
  "https://soridraw.web.app": "production",
  "https://soridraw.firebaseapp.com": "production",
  "https://soridraw-app-866a5.web.app": "production",
  "https://soridraw-app-866a5.firebaseapp.com": "production",
};

export type FlagErrorCode =
  | "unauthenticated"
  | "permission-denied"
  | "invalid-argument"
  | "failed-precondition"
  | "aborted"
  | "unavailable";

export class FeatureFlagError extends Error {
  constructor(readonly code: FlagErrorCode, message: string) {
    super(message);
  }
}

/**
 * 실제 Remote Config 를 불러도 되는 실행 환경인가. Remote Config 는 에뮬레이터가 없어 로컬 호출도 운영에 닿는다.
 * 배포된 함수(Cloud Run 이 K_SERVICE 를 넣음)만 허용하고, 에뮬레이터·demo 프로젝트·로컬/시험 실행은 거절한다.
 */
export function isLiveRemoteConfigRuntime(env: Readonly<Record<string, string | undefined>>): boolean {
  const project = env.GCLOUD_PROJECT || env.GOOGLE_CLOUD_PROJECT || "";
  return Boolean(env.K_SERVICE) && !project.startsWith("demo-") && !env.NODE_TEST_CONTEXT &&
    !Object.keys(env).some((key) => Boolean(env[key]) && (
      key === "FUNCTIONS_EMULATOR" || key === "FIREBASE_EMULATOR_HUB" || key.endsWith("_EMULATOR_HOST")
    ));
}

/** adminSetFeatureFlags 만 쓰는 실행 서비스 계정 ID. 계정 생성·권한 부여는 별도 승인. */
export const FEATURE_FLAG_SERVICE_ACCOUNT_ID = "soridraw-flags-runtime";

/**
 * 허용되지 않은 실행 환경이거나 실제 실행 계정이 전용 계정이 아니면 클라이언트를 만들지도 않는다(조회·게시 모두 호출 0).
 * 배포 설정에서 계정 지정이 빠지면 플랫폼이 기본 계정으로 실행하므로, 선언만 믿지 않고 실행 중인 계정을 확인한다.
 */
export function guardRemoteConfig(
  env: Readonly<Record<string, string | undefined>>,
  getServiceAccountEmail: () => Promise<string>,
  getClient: () => Pick<FeatureFlagDeps, "getTemplate" | "publishTemplate">,
): Pick<FeatureFlagDeps, "getTemplate" | "publishTemplate"> {
  const client = async () => {
    if (!isLiveRemoteConfigRuntime(env)) {
      throw new FeatureFlagError("failed-precondition", "에뮬레이터·로컬 실행에서는 실제 원격 설정을 사용할 수 없습니다.");
    }
    const project = env.GCLOUD_PROJECT || env.GOOGLE_CLOUD_PROJECT || "";
    const email = await getServiceAccountEmail().catch(() => "");
    if (!project || email.trim() !== `${FEATURE_FLAG_SERVICE_ACCOUNT_ID}@${project}.iam.gserviceaccount.com`) {
      throw new FeatureFlagError("failed-precondition", "기능 공개 전용 실행 계정이 아니어서 요청을 거절했습니다.");
    }
    return getClient();
  };
  return {
    getTemplate: async () => (await client()).getTemplate(),
    publishTemplate: async (template) => (await client()).publishTemplate(template),
  };
}

type ParameterLike = {
  defaultValue?: unknown;
  conditionalValues?: Record<string, unknown>;
  description?: string;
  [field: string]: unknown;
};
export type TemplateLike = {
  readonly etag: string;
  parameters: Record<string, ParameterLike>;
  parameterGroups?: Record<string, { parameters?: Record<string, unknown> }>;
};

export type FeatureFlagDeps = {
  /** 게시가 승인된 환경. 비어 있으면 모두 거절한다. */
  enabledEnvironments: readonly string[];
  getUserData: (uid: string) => Promise<Record<string, unknown> | undefined>;
  getTemplate: () => Promise<TemplateLike>;
  /** 강제 게시 금지: 템플릿의 ETag 가 낡았으면 실패해야 한다. */
  publishTemplate: (template: TemplateLike) => Promise<{ etag: string }>;
  registry?: readonly FlagDefinition[];
};

export type FlagChange = { key: string; from: FlagState; to: FlagState };
export type FeatureFlagResult = {
  ok: true;
  environment: FlagEnvironment;
  rev: number;
  etag: string;
  /** 현재(게시 후) 파라미터 값. 파라미터가 없으면 rev 0 의 빈 값. */
  value: string;
};

const RANK: Readonly<Record<FlagState, number>> = { off: 0, admin: 1, member: 2, public: 3 };
const has = (target: object, key: string) => Object.prototype.hasOwnProperty.call(target, key);
const isState = (value: unknown): value is FlagState => typeof value === "string" && has(RANK, value);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const onlyKeys = (value: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(value).every((key) => allowed.includes(key));

const exceedsMaxPublishState = (key: string, next: FlagState): boolean =>
  has(MAX_PUBLISH_STATE, key) && RANK[next] > RANK[MAX_PUBLISH_STATE[key]];

const invalid = (message: string) => new FeatureFlagError("invalid-argument", message);
/** 앱 파서도 안전 정수만 받는다. 이 값에서 더 올리면 게시는 되지만 모든 기기가 새 값을 버린다. */
export const MAX_FLAG_REVISION = Number.MAX_SAFE_INTEGER;
const isRevision = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= MAX_FLAG_REVISION;

const precondition = (message: string) => new FeatureFlagError("failed-precondition", message);
const conflict = () =>
  new FeatureFlagError("aborted", "서버 설정이 그사이 바뀌었습니다. 서버 값을 다시 확인한 뒤 고르세요.");

/** 현재 파라미터. 해석할 수 없으면 덮어쓰지 않고 중단한다. */
function readCurrent(template: TemplateLike, name: string, registry: readonly FlagDefinition[]) {
  if (Object.values(template.parameterGroups ?? {}).some((group) => has(group.parameters ?? {}, name))) {
    throw precondition("설정이 파라미터 그룹 안에 있어 중단했습니다. 콘솔 복구가 필요합니다.");
  }
  const parameter = template.parameters[name];
  if (!parameter) return { rev: 0, flags: {} as Record<string, unknown>, raw: null };
  if (parameter.conditionalValues && Object.keys(parameter.conditionalValues).length > 0) {
    throw precondition("조건별 원격 설정이 있어 중단했습니다. 콘솔 복구가 필요합니다.");
  }
  const defaultValue = parameter.defaultValue;
  const raw = isRecord(defaultValue) && typeof defaultValue.value === "string" ? defaultValue.value : null;
  let data: unknown;
  try {
    data = raw === null ? null : JSON.parse(raw);
  } catch {
    data = null;
  }
  if (raw === null || !isRecord(data) || data.v !== 1 || !isRecord(data.flags) ||
      !isRevision(data.rev)) {
    throw precondition("기존 설정 값의 형식이 올바르지 않아 덮어쓰지 않았습니다. 콘솔 복구가 필요합니다.");
  }
  const flags = data.flags;
  if (registry.some(({ key }) => has(flags, key) && !isState(flags[key]))) {
    throw precondition("기존 설정에 알 수 없는 상태가 있어 덮어쓰지 않았습니다. 콘솔 복구가 필요합니다.");
  }
  return { rev: data.rev, flags, raw };
}

function parseChanges(value: unknown, registry: readonly FlagDefinition[]): FlagChange[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > registry.length) {
    throw invalid("변경 목록이 올바르지 않습니다.");
  }
  const seen = new Set<string>();
  return value.map((item: unknown) => {
    if (!isRecord(item) || !onlyKeys(item, ["key", "from", "to"]) || typeof item.key !== "string" ||
        !isState(item.from) || !isState(item.to)) {
      throw invalid("변경 항목의 형식이 올바르지 않습니다.");
    }
    if (!registry.some((definition) => definition.key === item.key) || seen.has(item.key)) {
      throw invalid("등록되지 않았거나 중복된 항목입니다.");
    }
    if (item.to !== "public" && PUBLIC_ONLY_KEYS.includes(item.key)) {
      throw invalid("라이브러리는 '전체 공개'만 게시할 수 있습니다.");
    }
    if (exceedsMaxPublishState(item.key, item.to)) {
      throw invalid("숨김 재생은 일반 공개 결정 전이라 비공개(off)와 관리자 테스트(admin)만 게시할 수 있습니다.");
    }
    seen.add(item.key);
    return { key: item.key, from: item.from, to: item.to };
  });
}

/** 클라이언트 canSelectState 와 같은 규칙: 호환 미확인 새 버전은 admin 불가, 공개 뒤 대상 축소 불가. */
export function isStateAllowed(definition: FlagDefinition, current: FlagState, next: FlagState): boolean {
  if (has(MAX_PUBLISH_STATE, definition.key)) return !exceedsMaxPublishState(definition.key, next);
  if (next === current || definition.kind !== "version" || definition.legacyVerified === true) return true;
  if (next === "admin") return false;
  const released = current === "member" || current === "public";
  return !released || RANK[next] >= RANK[current];
}

function applyChanges(
  flags: Record<string, unknown>,
  changes: readonly FlagChange[],
  registry: readonly FlagDefinition[],
): Record<string, unknown> {
  const find = (key: string) => registry.find((definition) => definition.key === key) as FlagDefinition;
  const stateOf = (source: Record<string, unknown>, key: string): FlagState =>
    has(source, key) ? source[key] as FlagState : find(key).codeDefault;
  const next: Record<string, unknown> = { ...flags };
  for (const { key, from, to } of changes) {
    if (stateOf(flags, key) !== from) throw conflict();
    if (has(flags, key) && flags[key] === to) throw invalid("이미 같은 상태인 항목이 있습니다.");
    if (!isStateAllowed(find(key), from, to)) {
      throw precondition("기존 버전 호환이 확인되지 않아 할 수 없는 변경입니다.");
    }
    next[key] = to;
  }
  // 넓히는 변경만 검사한다. 닫는 변경(off 포함)은 부모 상태와 무관하게 항상 가능해야 한다.
  for (const { key, from, to } of changes) {
    if (RANK[to] <= RANK[from]) continue;
    for (let parent = find(key).parent; parent !== null; parent = find(parent).parent) {
      if (RANK[to] > RANK[stateOf(next, parent)]) {
        throw precondition("상위 항목보다 넓게 공개할 수 없어 아무것도 바꾸지 않았습니다. 비공개(off)는 항상 할 수 있습니다.");
      }
    }
  }
  return next;
}

export async function handleFeatureFlagRequest(
  request: { uid: string | null | undefined; origin: unknown; data: unknown },
  deps: FeatureFlagDeps,
): Promise<FeatureFlagResult> {
  const { uid } = request;
  if (!uid) throw new FeatureFlagError("unauthenticated", "관리자 로그인이 필요합니다.");
  // 설계 D3: Master 만. 요청·토큰의 주장 대신 서버가 읽은 문서로 판정한다.
  if ((await deps.getUserData(uid))?.staffRole !== "master") {
    throw new FeatureFlagError("permission-denied", "마스터 권한이 필요합니다.");
  }

  const origin = String(request.origin ?? "").replace(/\/$/, "");
  const environment = has(ORIGINS, origin) ? ORIGINS[origin] : null;
  const data = request.data;
  if (!isRecord(data) || (data.action !== "read" && data.action !== "publish")) {
    throw invalid("요청한 동작이 올바르지 않습니다.");
  }
  if (!environment || data.environment !== environment) {
    throw new FeatureFlagError("permission-denied", "현재 서비스와 설정 대상이 다릅니다.");
  }
  if (!deps.enabledEnvironments.includes(environment)) {
    throw precondition("이 환경의 설정 게시는 아직 승인되지 않았습니다.");
  }
  const publishing = data.action === "publish";
  if (!onlyKeys(data, publishing
    ? ["action", "environment", "expectedRevision", "expectedEtag", "changes"]
    : ["action", "environment"])) {
    throw invalid("허용되지 않은 요청 항목이 있습니다.");
  }
  const registry = deps.registry ?? SERVER_FEATURE_DEFINITIONS;
  const changes = publishing ? parseChanges(data.changes, registry) : [];
  if (publishing && (!isRevision(data.expectedRevision) || typeof data.expectedEtag !== "string")) {
    throw invalid("확인 번호가 올바르지 않습니다.");
  }

  let template: TemplateLike;
  try {
    template = await deps.getTemplate();
  } catch (error) {
    if (error instanceof FeatureFlagError) throw error;
    throw new FeatureFlagError("unavailable", "서버 설정을 읽지 못했습니다.");
  }
  const name = FLAG_PARAMS[environment];
  const current = readCurrent(template, name, registry);
  if (!publishing) {
    const value = current.raw ?? JSON.stringify({ v: 1, rev: 0, flags: {} });
    return { ok: true, environment, rev: current.rev, etag: template.etag, value };
  }

  // ETag 는 템플릿 전체의 것이라, rev 를 올리지 않은 콘솔 수정도 여기서 걸린다.
  if (current.rev !== data.expectedRevision || template.etag !== data.expectedEtag) throw conflict();
  if (current.rev >= MAX_FLAG_REVISION) {
    throw precondition("설정 번호(rev)가 상한이라 게시하지 않았습니다. 콘솔 복구가 필요합니다.");
  }
  const rev = current.rev + 1;
  const value = JSON.stringify({ v: 1, rev, flags: applyChanges(current.flags, changes, registry) });
  template.parameters[name] = {
    ...template.parameters[name],
    defaultValue: { value },
    description: "SORIDRAW feature flags (#1603); environment-scoped, public values only",
  };
  let published: { etag: string };
  try {
    published = await deps.publishTemplate(template);
  } catch (error) {
    if (error instanceof FeatureFlagError) throw error;
    // 자동 재시도 없음. 전송 뒤 응답만 잃었을 수 있으므로 "적용 안 됨"으로 단정하지 않는다.
    throw new FeatureFlagError("aborted", "게시 결과를 확인하지 못했습니다. 서버 값을 다시 확인하세요.");
  }
  return { ok: true, environment, rev, etag: published.etag, value };
}
