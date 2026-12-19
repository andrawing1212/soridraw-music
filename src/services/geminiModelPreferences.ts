import { auth, db } from "../firebase";
import { doc, updateDoc } from "../lib/firestoreMeasured";
import { filterGeminiGeneralModels } from "./geminiModelAvailability";
import { resolveGeminiModelOrder, toggleGeminiModelActive } from "./geminiModelOrder";

const GEMINI_AUTO_MODEL_FALLBACK_STORAGE_BASE = "soridraw.geminiAutoModelFallback.v1";
const GEMINI_FIXED_MODEL_STORAGE_BASE = "soridraw.geminiFixedModel.v1";
export const GEMINI_FIXED_MODEL_IDS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-4-hydrogen',
] as const;
export type GeminiFixedModel = typeof GEMINI_FIXED_MODEL_IDS[number];
export const DEFAULT_GEMINI_FIXED_MODEL: GeminiFixedModel = GEMINI_FIXED_MODEL_IDS[0];
export function isGeminiFixedModel(value: unknown): value is GeminiFixedModel {
  return typeof value === 'string' && GEMINI_FIXED_MODEL_IDS.some((model) => model === value);
}

const GEMINI_MODEL_COOLDOWN_STORAGE_BASE = "soridraw.geminiModelCooldown.v1";
const GEMINI_MODEL_COOLDOWN_GUEST_SCOPE = "guest";

const getStorageKey = (uid?: string | null) =>
  `${GEMINI_AUTO_MODEL_FALLBACK_STORAGE_BASE}.${String(uid || "guest")}`;

const getCooldownStorageKey = (uid?: string | null) =>
  `${GEMINI_MODEL_COOLDOWN_STORAGE_BASE}.${String(uid || GEMINI_MODEL_COOLDOWN_GUEST_SCOPE)}`;

export const DEFAULT_GEMINI_AUTO_MODEL_FALLBACK = true;

type GeminiModelCooldownEntry = {
  until: number;
  reason: string;
};

type GeminiModelCooldownMap = Record<string, GeminiModelCooldownEntry>;

// Session memory is the zero-latency source of truth for the current tab. The
// persisted copy only exists so a refresh does not immediately hit a model that
// just returned quota/high-demand. This also protects every generation path
// (initial song, repair, correction, language-mix retry) even when Firebase Auth
// has not finished exposing currentUser yet.
let sessionCooldowns: GeminiModelCooldownMap = {};

function resolveGeminiPreferenceUid(uid?: string | null): string | null {
  return uid || auth.currentUser?.uid || null;
}

function sanitizeCooldownMap(value: unknown): GeminiModelCooldownMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const now = Date.now();
  const next: GeminiModelCooldownMap = {};
  for (const [model, entry] of Object.entries(value as Record<string, any>)) {
    const until = Number(entry?.until || 0);
    if (!Number.isFinite(until) || until <= now) continue;
    const reason = String(entry?.reason || "temporary_model_cooldown").trim() || "temporary_model_cooldown";
    // 853 migration: old 847-852 quota cooldowns could persist for 5-10 minutes.
    // New quota policy is Retry-After based and capped at 60s, so clamp only
    // legacy quota entries. Other timeout/overload cooldowns are preserved.
    const isLegacy37BusyCooldown = model === "gemini-3.7-flash"
      && ["model_response_timeout", "model_unavailable_or_overloaded", "temporary_model_cooldown"].includes(reason);
    const safeUntil = reason === "daily_quota_exhausted"
      ? Math.min(until, now + 26 * 60 * 60_000)
      : reason === "quota_or_rate_limit"
        ? Math.min(until, now + 60_000)
        : isLegacy37BusyCooldown
          ? Math.min(until, now + 45_000)
          : until;
    next[model] = {
      until: safeUntil,
      reason,
    };
  }
  return next;
}

function mergeCooldownMaps(...maps: GeminiModelCooldownMap[]): GeminiModelCooldownMap {
  const merged: GeminiModelCooldownMap = {};
  maps.forEach((map) => {
    Object.entries(map || {}).forEach(([model, entry]) => {
      const previous = merged[model];
      if (!previous || entry.until > previous.until) merged[model] = entry;
    });
  });
  return merged;
}

function readStoredCooldownMap(scope: string): GeminiModelCooldownMap {
  if (typeof window === "undefined") return {};
  try {
    const key = getCooldownStorageKey(scope);
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const sanitized = sanitizeCooldownMap(JSON.parse(raw));
    if (Object.keys(sanitized).length) {
      window.localStorage.setItem(key, JSON.stringify(sanitized));
    } else {
      window.localStorage.removeItem(key);
    }
    return sanitized;
  } catch {
    return {};
  }
}

function writeStoredCooldownMap(scope: string, map: GeminiModelCooldownMap): void {
  if (typeof window === "undefined") return;
  try {
    const key = getCooldownStorageKey(scope);
    const sanitized = sanitizeCooldownMap(map);
    if (Object.keys(sanitized).length) {
      window.localStorage.setItem(key, JSON.stringify(sanitized));
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // localStorage is a persistence bonus only; session memory still protects latency.
  }
}

function readGeminiModelCooldownMap(uid?: string | null): GeminiModelCooldownMap {
  sessionCooldowns = sanitizeCooldownMap(sessionCooldowns);
  if (typeof window === "undefined") return sessionCooldowns;

  const resolvedUid = resolveGeminiPreferenceUid(uid);
  const primaryScope = resolvedUid || GEMINI_MODEL_COOLDOWN_GUEST_SCOPE;
  const primary = readStoredCooldownMap(primaryScope);

  // A generation can begin while Firebase Auth is still hydrating and then enter
  // a repair pass after currentUser becomes available. Migrate the short-lived
  // guest cooldown into the authenticated scope so the second pass never retries
  // a model that already failed earlier in the same song.
  let guest: GeminiModelCooldownMap = {};
  if (resolvedUid) {
    guest = readStoredCooldownMap(GEMINI_MODEL_COOLDOWN_GUEST_SCOPE);
  }

  const merged = mergeCooldownMaps(sessionCooldowns, primary, guest);
  sessionCooldowns = merged;

  if (resolvedUid && Object.keys(guest).length) {
    writeStoredCooldownMap(resolvedUid, merged);
    writeStoredCooldownMap(GEMINI_MODEL_COOLDOWN_GUEST_SCOPE, {});
  }

  return merged;
}

// Ordered preference authority. Clicks stay local; only lifecycle boundaries
// flush one final dirty snapshot. The existing profile listener is the readback.
export type GeminiSelection = {auto: boolean; models: GeminiFixedModel[]};
type Pending = {token: string; base: GeminiSelection; target: GeminiSelection; prior?: GeminiSelection};
type SelectionState = {confirmed: GeminiSelection; verified: boolean; pending: Pending | null;
  flight: Pending | null; acknowledged: boolean; flushRequested: boolean; durable: boolean; error: string | null};
const CONFIRMED_KEY = 'soridraw.geminiSelection.v2.';
const PENDING_KEY = 'soridraw.geminiSelectionPending.v2.';
export const GEMINI_SELECTION_EVENT = 'soridraw:gemini-selection';
export const GEMINI_SELECTION_VERIFY_EVENT = 'soridraw:gemini-selection-verify';
const verificationRequests = new Set<string>();
export function requestGeminiSelectionVerification(uid: string): void {
  if (!uid || auth.currentUser?.uid !== uid || typeof window === 'undefined') return;
  verificationRequests.add(uid);
  window.dispatchEvent(new CustomEvent(GEMINI_SELECTION_VERIFY_EVENT, {detail:{uid}}));
}
export function needsGeminiSelectionVerification(uid: string): boolean {
  return verificationRequests.has(uid) || Boolean(stateFor(uid).pending);
}
export function resetGeminiSelectionVerification(uid: string): void {
  const state = states.get(uid);
  if (state) state.verified = false;
}
const states = new Map<string, SelectionState>();
const defaults = (): GeminiSelection => ({auto: true, models: [DEFAULT_GEMINI_FIXED_MODEL]});
const same = (a: GeminiSelection, b: GeminiSelection) =>
  a.auto === b.auto && a.models.length === b.models.length && a.models.every((m,i) => m === b.models[i]);
const valid = (v: any): v is GeminiSelection => !!v && typeof v.auto === 'boolean'
  && Array.isArray(v.models) && v.models.length >= 1 && v.models.length <= 4
  && v.models.every(isGeminiFixedModel) && new Set(v.models).size === v.models.length;
export function normalizeGeminiSelection(v: any): GeminiSelection {
  const first = isGeminiFixedModel(v?.fixedModel) ? v.fixedModel : DEFAULT_GEMINI_FIXED_MODEL;
  const models = v?.fixedModels;
  // Older clients only change fixedModel; a mismatched mirror wins over stale list.
  const ordered = Array.isArray(models) && models.length >= 1 && models.length <= 4
    && models.every(isGeminiFixedModel) && new Set(models).size === models.length && models[0] === first;
  return {auto: v?.autoModelFallback !== false, models: ordered ? [...models] : [first]};
}
function readPending(uid: string): Pending | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(PENDING_KEY + uid) || 'null');
    return v && typeof v.token === 'string' && v.token.length > 0 && valid(v.base)
      && valid(v.target) && (!v.prior || valid(v.prior)) ? v : null;
  } catch { return null; }
}
function stateFor(uid: string): SelectionState {
  let state = states.get(uid);
  if (!state) {
    let confirmed = defaults();
    try {
      const v = JSON.parse(window.localStorage.getItem(CONFIRMED_KEY + uid) || 'null');
      if (valid(v)) confirmed = v;
      else confirmed = normalizeGeminiSelection({
        autoModelFallback: window.localStorage.getItem(getStorageKey(uid)) !== 'false',
        fixedModel: window.localStorage.getItem(GEMINI_FIXED_MODEL_STORAGE_BASE + '.' + uid),
      });
    } catch {}
    const pending = readPending(uid);
    state = {confirmed, verified: false, pending, flight: null, acknowledged: false,
      flushRequested: Boolean(pending), durable: Boolean(pending), error: null};
    states.set(uid, state);
  }
  return state;
}
function cacheConfirmed(uid: string, value: GeminiSelection): void {
  try {
    window.localStorage.setItem(CONFIRMED_KEY + uid, JSON.stringify(value));
    window.localStorage.setItem(getStorageKey(uid), value.auto ? 'true' : 'false');
    window.localStorage.setItem(GEMINI_FIXED_MODEL_STORAGE_BASE + '.' + uid, value.models[0]);
  } catch {}
}
// Full storage must not silently drop the user's model choice. Free only clean
// Explore feed/search snapshots (server-rebuildable on next view). Outboxes,
// display locks, like/follow/publication intents and Music Note data are never
// touched. Kept local to avoid a new module dependency.
const RECLAIMABLE_CACHE_PREFIX = 'soridraw_cache_envelope_v1:';
const RECLAIMABLE_SOURCE_TYPES = new Set(['explore_feed', 'explore_search']);
function reclaimDisposableCacheSpace(): number {
  let removed = 0;
  try {
    const storage = window.localStorage;
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key?.startsWith(RECLAIMABLE_CACHE_PREFIX)) keys.push(key);
    }
    for (const key of keys) {
      try {
        const v = JSON.parse(storage.getItem(key) || 'null');
        if (!v || !RECLAIMABLE_SOURCE_TYPES.has(v.sourceType) || v.dirty || v.pendingMutationId) continue;
        storage.removeItem(key);
        removed += 1;
      } catch {}
    }
  } catch {}
  return removed;
}
function persist(uid: string, pending: Pending): boolean {
  const write = () => window.localStorage.setItem(PENDING_KEY + uid, JSON.stringify(pending));
  try {
    write();
    return true;
  } catch {
    if (reclaimDisposableCacheSpace() === 0) return false;
    try { write(); return true; } catch { return false; }
  }
}
function clear(uid: string, state: SelectionState, token: string): void {
  if (state.pending?.token !== token) return;
  try { if (readPending(uid)?.token === token) window.localStorage.removeItem(PENDING_KEY + uid); } catch {}
  state.pending = null;
}
function emit(uid: string): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(GEMINI_SELECTION_EVENT, {detail:{uid}}));
}
export function readGeminiSelection(uid?: string | null): GeminiSelection {
  const key = resolveGeminiPreferenceUid(uid);
  if (!key || typeof window === 'undefined') return defaults();
  const state = stateFor(key);
  const value = state.pending?.target || state.confirmed;
  // 정지된 모델은 표시·전송 모두에서 제외한다(저장값은 읽기만으로 바꾸지 않는다). 모두 제외되면 기본 모델.
  const models = filterGeminiGeneralModels(value.models);
  return {auto: value.auto, models: models.length ? models : [DEFAULT_GEMINI_FIXED_MODEL]};
}
// 관리자 시험·진단 전용: 정지 모델 필터를 거치지 않은 저장 선택. 일반 경로에서 호출 금지
// (geminiProxyClient가 geminiAdminTrial.resolveAdminTrialModels 조건을 통과한 경우에만 사용).
export function readGeminiRawFixedModels(uid?: string | null): GeminiFixedModel[] {
  const key = resolveGeminiPreferenceUid(uid);
  if (!key || typeof window === 'undefined') return [DEFAULT_GEMINI_FIXED_MODEL];
  const state = stateFor(key);
  return [...(state.pending?.target || state.confirmed).models];
}
export function readGeminiAutoModelFallback(uid?: string | null): boolean {
  return readGeminiSelection(uid).auto;
}
export function readGeminiFixedModels(uid?: string | null): GeminiFixedModel[] {
  return readGeminiSelection(uid).models;
}
export function readGeminiFixedModel(uid?: string | null): GeminiFixedModel {
  return readGeminiFixedModels(uid)[0];
}
export function readGeminiSelectionError(uid: string): string | null { return stateFor(uid).error; }
export function toggleGeminiSelectionModel(value: GeminiSelection, model: unknown, order?: readonly GeminiFixedModel[]): GeminiSelection {
  if (!isGeminiFixedModel(model)) return value;
  return toggleGeminiModelActive(value, order || resolveGeminiModelOrder(value), model, DEFAULT_GEMINI_FIXED_MODEL);
}
// 비활성 모델 배치는 기기 로컬 힌트로만 보관한다(서버 스키마 불변). 활성 우선순위는 GeminiSelection.models가 권위.
const MODEL_LAYOUT_KEY = 'soridraw.geminiModelLayout.v1.';
export function readGeminiModelLayout(uid?: string | null): string[] | null {
  const key = resolveGeminiPreferenceUid(uid);
  if (!key || typeof window === 'undefined') return null;
  try {
    const v = JSON.parse(window.localStorage.getItem(MODEL_LAYOUT_KEY + key) || 'null');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : null;
  } catch { return null; }
}
export function writeGeminiModelLayout(uid: string, order: readonly string[]): void {
  try { window.localStorage.setItem(MODEL_LAYOUT_KEY + uid, JSON.stringify(order)); } catch {}
}
export function stageGeminiSelection(uid: string, value: GeminiSelection): void {
  if (auth.currentUser?.uid !== uid || !valid(value)) return;
  const s = stateFor(uid);
  if (same(s.pending?.target || s.confirmed, value)) return;
  s.error = null;
  s.flushRequested = false;
  if (!s.flight && same(s.confirmed,value)) {
    if (s.pending) clear(uid,s,s.pending.token);
  } else {
    const entry: Pending = {
      token: globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
      base: s.confirmed, target: {auto:value.auto, models:[...value.models]},
      ...(s.flight ? {prior:s.flight.target} : {}),
    };
    s.pending = entry;
    s.durable = persist(uid,entry);
    if (!s.durable) s.error = '이 기기에 미저장 설정을 보존할 수 없습니다. 페이지 이동 전에 연결 상태를 확인해 주세요.';
  }
  emit(uid);
}
export function hydrateGeminiSelection(uid: string, value: unknown, authoritative: boolean): void {
  if (auth.currentUser?.uid !== uid) return;
  const s = stateFor(uid);
  const incoming = normalizeGeminiSelection(value);
  if (!authoritative) {
    if (!s.verified && !s.pending) {
      s.confirmed = incoming;
      cacheConfirmed(uid,incoming);
      emit(uid);
    }
    return;
  }
  s.verified = true;
  verificationRequests.delete(uid);
  const pending = s.pending;
  if (pending) {
    if (same(incoming,pending.target)) {
      clear(uid,s,pending.token);
      s.error = null;
    } else if (pending.prior && same(incoming,pending.prior)) {
      const next = {...pending, base:incoming, prior:undefined};
      s.pending = next;
      s.durable = persist(uid,next);
    } else if (!same(incoming,pending.base)) {
      // Do not replay an old offline intent over another device's changed state.
      clear(uid,s,pending.token);
      s.error = '다른 기기에서 Gemini 설정이 변경되었습니다. 다시 선택해 주세요.';
      s.flushRequested = false;
    }
  }
  s.confirmed = incoming;
  cacheConfirmed(uid,incoming);
  if (s.flight && s.acknowledged && (same(incoming,s.flight.target) || !same(incoming,s.flight.base))) {
    s.flight = null; s.acknowledged = false;
  }
  emit(uid);
  if (s.flushRequested && s.pending && !s.flight) void flushGeminiSelection(uid);
}
export async function flushGeminiSelection(uid: string): Promise<void> {
  if (auth.currentUser?.uid !== uid) return;
  const s = stateFor(uid);
  if (!s.pending) return;
  s.flushRequested = true;
  if (!s.verified) { requestGeminiSelectionVerification(uid); return; }
  if (s.flight) return;
  const entry = s.pending;
  const durable = readPending(uid);
  if ((s.durable && durable?.token !== entry.token) || (durable && durable.token !== entry.token)) {
    clear(uid,s,entry.token);
    s.error = '다른 탭에서 Gemini 설정이 변경되었습니다.';
    s.flushRequested = false; emit(uid); return;
  }
  if (same(entry.target,s.confirmed)) {
    clear(uid,s,entry.token); s.flushRequested = false; emit(uid); return;
  }
  s.flight = entry; s.acknowledged = false; s.flushRequested = false;
  try {
    await updateDoc(doc(db,'users',uid), {
      'generationPreferences.autoModelFallback': entry.target.auto,
      'generationPreferences.fixedModel': entry.target.models[0],
      'generationPreferences.fixedModels': entry.target.models,
      updatedAt: Date.now(),
    });
    s.acknowledged = true;
    if (same(s.confirmed,entry.target) || !same(s.confirmed,entry.base)) {
      s.flight = null; s.acknowledged = false;
    }
  } catch (error) {
    s.flight = null; s.acknowledged = false; s.flushRequested = false;
    s.error = 'Gemini 설정을 저장하지 못했습니다. 다시 시도해 주세요.';
    console.error('Gemini preference save failed:',error);
  }
  emit(uid);
  if (s.flushRequested && s.pending && !s.flight && !s.error) void flushGeminiSelection(uid);
}

export function getGeminiModelCooldown(
  model: string,
  uid?: string | null,
): { remainingMs: number; reason: string } | null {
  const normalizedModel = String(model || "").trim();
  if (!normalizedModel) return null;
  const entry = readGeminiModelCooldownMap(uid)[normalizedModel];
  if (!entry) return null;
  const remainingMs = Math.max(0, entry.until - Date.now());
  return remainingMs > 0 ? { remainingMs, reason: entry.reason } : null;
}

export function setGeminiModelCooldown(
  model: string,
  durationMs: number,
  reason: string,
  uid?: string | null,
): void {
  const normalizedModel = String(model || "").trim();
  if (!normalizedModel) return;
  const normalizedReason = String(reason || "temporary_model_cooldown").trim() || "temporary_model_cooldown";
  const maxRequestedDurationMs = normalizedReason === "daily_quota_exhausted"
    ? 26 * 60 * 60_000
    : 30 * 60_000;
  const requestedDurationMs = Math.max(1_000, Math.min(maxRequestedDurationMs, Math.round(Number(durationMs) || 0)));
  // 853 safety net: the Function now returns Retry-After based quota cooldowns.
  // Never let an older/fallback client path inflate quota_or_rate_limit back into
  // the legacy multi-minute lock; provider-guided cooldowns are capped at 60s.
  const is37BusyCooldown = normalizedModel === "gemini-3.7-flash"
    && ["model_response_timeout", "model_unavailable_or_overloaded", "temporary_model_cooldown"].includes(normalizedReason);
  const safeDurationMs = normalizedReason === "daily_quota_exhausted"
    ? requestedDurationMs
    : normalizedReason === "quota_or_rate_limit"
      ? Math.min(60_000, requestedDurationMs)
      : is37BusyCooldown
        ? Math.min(45_000, requestedDurationMs)
        : requestedDurationMs;
  const nextUntil = Date.now() + safeDurationMs;
  const existing = readGeminiModelCooldownMap(uid)[normalizedModel];
  const nextEntry: GeminiModelCooldownEntry = {
    until: Math.max(Number(existing?.until || 0), nextUntil),
    reason: normalizedReason || existing?.reason || "temporary_model_cooldown",
  };

  // Always update memory first so a correction launched milliseconds later sees
  // the cooldown without another storage/Auth dependency.
  sessionCooldowns = {
    ...sanitizeCooldownMap(sessionCooldowns),
    [normalizedModel]: nextEntry,
  };

  if (typeof window === "undefined") return;
  const resolvedUid = resolveGeminiPreferenceUid(uid);
  const scope = resolvedUid || GEMINI_MODEL_COOLDOWN_GUEST_SCOPE;
  const stored = readStoredCooldownMap(scope);
  writeStoredCooldownMap(scope, {
    ...stored,
    [normalizedModel]: nextEntry,
  });
}

export function clearGeminiModelCooldown(model: string, uid?: string | null): void {
  const normalizedModel = String(model || "").trim();
  if (!normalizedModel) return;

  if (sessionCooldowns[normalizedModel]) {
    const next = { ...sessionCooldowns };
    delete next[normalizedModel];
    sessionCooldowns = sanitizeCooldownMap(next);
  }

  if (typeof window === "undefined") return;
  const resolvedUid = resolveGeminiPreferenceUid(uid);
  const scopes = Array.from(new Set([
    resolvedUid || GEMINI_MODEL_COOLDOWN_GUEST_SCOPE,
    GEMINI_MODEL_COOLDOWN_GUEST_SCOPE,
  ]));
  scopes.forEach((scope) => {
    const current = readStoredCooldownMap(scope);
    if (!current[normalizedModel]) return;
    delete current[normalizedModel];
    writeStoredCooldownMap(scope, current);
  });
}
