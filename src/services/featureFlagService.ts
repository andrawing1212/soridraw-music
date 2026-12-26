// 기능 공개(Feature Flag) 값 보관소 (#1603). Firebase 를 import 하지 않는다: 연결·리스너·폴링·서버 호출 0.
// 원격 값은 versionSignalService 가 이미 쓰는 Remote Config 실시간 연결에서 받아 ingestFeatureFlagValue 로 넘긴다.
// 마지막 정상값만 기기에 보관하며(만료 없음, 환경별), 받은 적이 없으면 null(= 코드 기본값)이다.
import { getSplitFrameEnvironment, type SplitFrameEnvironment } from '../constants/splitFrameGlobal';
import {
  getFeatureVersionStorageKey,
  parseFeatureFlagPayload,
  parseFeatureVersionChoices,
  type FeatureFlagSnapshot,
  type FeatureVersionChoice,
  type FeatureVersionChoices,
} from '../lib/featureAccess';

export const FEATURE_FLAG_REMOTE_PARAMS = {
  preview: 'soridraw_feature_flags_preview_v1',
  test: 'soridraw_feature_flags_test_v1',
  production: 'soridraw_feature_flags_production_v1',
} as const;

// 분할 프레임 판별(커스텀 도메인만)은 바꾸지 않고, 호스팅 기본 도메인만 여기서 더한다.
const HOSTING_DEFAULT_DOMAINS: Readonly<Record<string, SplitFrameEnvironment>> = {
  'soridraw-preview.web.app': 'preview',
  'soridraw-preview.firebaseapp.com': 'preview',
  'soridraw-test.web.app': 'test',
  'soridraw-test.firebaseapp.com': 'test',
  'soridraw.web.app': 'production',
  'soridraw.firebaseapp.com': 'production',
  'soridraw-app-866a5.web.app': 'production',
  'soridraw-app-866a5.firebaseapp.com': 'production',
};

export const getFeatureFlagEnvironment = (): SplitFrameEnvironment | null => {
  if (typeof window === 'undefined') return null;
  return getSplitFrameEnvironment() ?? HOSTING_DEFAULT_DOMAINS[window.location.hostname.toLowerCase()] ?? null;
};

export const getFeatureFlagRemoteParam = (): string | null => {
  const env = getFeatureFlagEnvironment();
  return env ? FEATURE_FLAG_REMOTE_PARAMS[env] : null;
};

export const getFeatureFlagCacheKey = (env: SplitFrameEnvironment) => `soridraw_feature_flags_last_good_v1_${env}`;

const readStorage = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const writeStorage = (key: string, value: string) => {
  try { localStorage.setItem(key, value); } catch { /* 저장 실패 시 이번 세션 메모리 값만 쓴다. */ }
};

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

// 다른 탭이 저장한 값은 브라우저 storage 이벤트로만 알 수 있다(네트워크·Remote Config 리스너 추가 없음).
// 이 탭의 캐시가 이미 새 값을 읽었어도 다른 구독자는 모를 수 있으므로, 검증을 통과한 값이면 항상 알린다.
const onStorage = (event: StorageEvent) => {
  try {
    const env = getFeatureFlagEnvironment();
    if (!env || event.key !== getFeatureFlagCacheKey(env) || !parseFeatureFlagPayload(event.newValue)) return;
    emit();
  } catch (error) {
    console.warn('[Feature Flags] storage sync failed', error);
  }
};
let storageTarget: Window | null = null;

export const subscribeFeatureFlags = (listener: () => void): (() => void) => {
  listeners.add(listener);
  if (!storageTarget && typeof window !== 'undefined') {
    storageTarget = window;
    storageTarget.addEventListener?.('storage', onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    storageTarget?.removeEventListener?.('storage', onStorage);
    storageTarget = null;
  };
};

// storedRaw: 마지막으로 본 저장소 문자열. 다른 탭이 바꾼 경우만 다시 읽고, 저장 실패 시엔 메모리가 이긴다.
type Cached<T> = { storedRaw: string | null; value: T };
const snapshots = new Map<string, Cached<FeatureFlagSnapshot | null>>();

const readCached = (key: string) => {
  const cached = snapshots.get(key) ?? { storedRaw: null, value: null };
  const stored = readStorage(key);
  if (stored !== cached.storedRaw) {
    cached.storedRaw = stored;
    const parsed = parseFeatureFlagPayload(stored);
    if (parsed && JSON.stringify(parsed) !== JSON.stringify(cached.value)) cached.value = parsed;
  }
  snapshots.set(key, cached);
  return cached;
};

/** 내용이 같으면 같은 객체를 돌려준다(useSyncExternalStore 용). */
export const readFeatureFlagSnapshot = (): FeatureFlagSnapshot | null => {
  const env = getFeatureFlagEnvironment();
  return env ? readCached(getFeatureFlagCacheKey(env)).value : null;
};

/** 손상·형식 불일치·빈 값은 버리고 마지막 정상값을 유지한다. 값이 바뀌었을 때만 true. */
export const ingestFeatureFlagValue = (raw: unknown): boolean => {
  const env = getFeatureFlagEnvironment();
  const parsed = env ? parseFeatureFlagPayload(raw) : null;
  if (!env || !parsed) return false;
  const key = getFeatureFlagCacheKey(env);
  const cached = readCached(key);
  const serialized = JSON.stringify(parsed);
  if (serialized === JSON.stringify(cached.value)) return false;
  writeStorage(key, serialized);
  cached.storedRaw = readStorage(key);
  cached.value = parsed;
  emit();
  return true;
};

// ── 관리자 기기별 버전 선택 (soridraw_feature_version_v1_<uid>, 서버 R/W 0) ──

const NO_CHOICES: FeatureVersionChoices = Object.freeze({});
const choiceCache = new Map<string, Cached<FeatureVersionChoices>>();

export const readFeatureVersionChoices = (uid: string | null | undefined): FeatureVersionChoices => {
  const key = getFeatureVersionStorageKey(uid);
  if (!key) return NO_CHOICES;
  const cached = choiceCache.get(key) ?? { storedRaw: null, value: NO_CHOICES };
  const stored = readStorage(key);
  if (stored !== cached.storedRaw) {
    cached.storedRaw = stored;
    cached.value = parseFeatureVersionChoices(stored);
  }
  choiceCache.set(key, cached);
  return cached.value;
};

/** 호출 권한(확인된 관리자) 판단은 호출부(useFeatureVersionChoice) 책임. 평가 함수도 관리자에게만 적용한다. */
export const writeFeatureVersionChoice = (
  uid: string | null | undefined,
  featureKey: string,
  choice: FeatureVersionChoice,
): void => {
  const key = getFeatureVersionStorageKey(uid);
  if (!key) return;
  const next = { ...readFeatureVersionChoices(uid), [featureKey]: choice };
  writeStorage(key, JSON.stringify(next));
  choiceCache.set(key, { storedRaw: readStorage(key), value: next });
  emit();
};
