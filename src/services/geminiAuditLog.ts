export type GeminiAuditSessionStatus = 'running' | 'success' | 'failed' | 'abandoned';
export type GeminiAuditEndReason = 'ui_timeout' | 'page_left';
export type GeminiAuditCallStatus = 'success' | 'failed';
export type GeminiAuditModelSkipReason = 'cooldown' | 'in_flight' | 'slow_success' | 'other';

export interface GeminiAuditUsage {
  promptTokens: number;
  outputTokens: number;
  thoughtsTokens: number;
  cachedTokens: number;
  totalTokens: number;
}

export interface GeminiAuditCall {
  id: string;
  sessionId: string;
  sequence: number;
  context: string;
  model: string;
  status: GeminiAuditCallStatus;
  startedAt: string;
  durationMs: number;
  usage: GeminiAuditUsage;
  fallbackAttempt: number;
  errorMessage?: string;
}

export interface GeminiAuditModelSkip {
  id: string;
  context: string;
  model: string;
  reason: GeminiAuditModelSkipReason;
  detail?: string;
  remainingMs?: number;
  createdAt: string;
}

export interface GeminiAuditSession {
  id: string;
  operation: string;
  status: GeminiAuditSessionStatus;
  startedAt: string;
  endedAt?: string;
  abandonedAt?: string;
  endReason?: GeminiAuditEndReason;
  resultLabel?: string;
  errorMessage?: string;
  calls: GeminiAuditCall[];
  modelSkips?: GeminiAuditModelSkip[];
}

export const GEMINI_AUDIT_EVENT = 'soridraw:gemini-audit-updated';
const STORAGE_KEY = 'soridraw_gemini_audit_v1';
const MAX_SESSIONS = 80;
const MAX_ERROR_LENGTH = 500;
const MAX_SKIP_DETAIL_LENGTH = 180;

const emptyUsage = (): GeminiAuditUsage => ({
  promptTokens: 0,
  outputTokens: 0,
  thoughtsTokens: 0,
  cachedTokens: 0,
  totalTokens: 0,
});

function createId(prefix: string): string {
  const random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`;
}

function safeNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

function normalizeUsageMetadata(metadata: any): GeminiAuditUsage {
  if (!metadata || typeof metadata !== 'object') return emptyUsage();
  const promptTokens = safeNumber(metadata.promptTokenCount ?? metadata.inputTokenCount);
  const outputTokens = safeNumber(metadata.candidatesTokenCount ?? metadata.outputTokenCount);
  const thoughtsTokens = safeNumber(metadata.thoughtsTokenCount);
  const cachedTokens = safeNumber(metadata.cachedContentTokenCount);
  const reportedTotal = safeNumber(metadata.totalTokenCount);
  return {
    promptTokens,
    outputTokens,
    thoughtsTokens,
    cachedTokens,
    totalTokens: reportedTotal || promptTokens + outputTokens + thoughtsTokens,
  };
}

function normalizeError(error: unknown): string {
  if (!error) return '';
  const message = error instanceof Error
    ? error.message
    : typeof error === 'string'
      ? error
      : (() => {
          try {
            return JSON.stringify(error);
          } catch {
            return String(error);
          }
        })();
  return String(message || '').replace(/\s+/g, ' ').trim().slice(0, MAX_ERROR_LENGTH);
}

function normalizeSkipReason(value: unknown): GeminiAuditModelSkipReason {
  const clean = String(value || '').trim();
  if (clean === 'cooldown' || clean === 'in_flight' || clean === 'slow_success') return clean;
  return 'other';
}

function extractModelSkips(value: any, fallbackContext: string): GeminiAuditModelSkip[] {
  if (!value || typeof value !== 'object') return [];
  const raw = Array.isArray(value?.__soridrawModelSkips)
    ? value.__soridrawModelSkips
    : Array.isArray(value?.modelSkips)
      ? value.modelSkips
      : [];
  return raw
    .map((skip: any) => {
      const createdAtMs = Number(skip?.createdAtMs || 0);
      return {
        id: String(skip?.id || '').trim() || createId('gemini-skip'),
        context: String(skip?.context || fallbackContext || 'Gemini 호출').trim() || 'Gemini 호출',
        model: String(skip?.model || '').trim(),
        reason: normalizeSkipReason(skip?.reason),
        detail: String(skip?.detail || '').replace(/\s+/g, ' ').trim().slice(0, MAX_SKIP_DETAIL_LENGTH) || undefined,
        remainingMs: safeNumber(skip?.remainingMs) || undefined,
        createdAt: Number.isFinite(createdAtMs) && createdAtMs > 0
          ? new Date(createdAtMs).toISOString()
          : new Date().toISOString(),
      } satisfies GeminiAuditModelSkip;
    })
    .filter((skip: GeminiAuditModelSkip) => Boolean(skip.model));
}

function mergeModelSkips(
  current: GeminiAuditModelSkip[] | undefined,
  incoming: GeminiAuditModelSkip[],
): GeminiAuditModelSkip[] | undefined {
  if (!incoming.length) return current;
  const merged = [...(current || [])];
  // 852: the same skip may be observed at the pre-request decision point and again
  // on the proxy response. Keep one logical audit row instead of duplicating it.
  const skipKey = (skip: GeminiAuditModelSkip) =>
    `${skip.context}|${skip.model}|${skip.reason}|${skip.detail || ''}`;
  const keys = new Set(merged.map(skipKey));
  incoming.forEach((skip) => {
    const key = skipKey(skip);
    if (keys.has(key)) return;
    keys.add(key);
    merged.push(skip);
  });
  return merged.slice(-40);
}

// Keep the current tab's audit history intact when browser storage temporarily
// rejects a write (quota, privacy mode or denied access). Without this fallback
// a successful Gemini call can appear as a successful session with zero calls.
let volatileSessions: GeminiAuditSession[] | null = null;
// The last persistent value seen before a storage write failure. Once that value
// changes, a different tab is authoritative: never replay this tab's stale audit.
let volatileBaseRaw: string | null | undefined;

function persistentRaw(): string | null | undefined {
  try { return window.localStorage.getItem(STORAGE_KEY); } catch { return undefined; }
}

function otherTabChangedAudit(): boolean {
  if (volatileSessions === null) return false;
  const raw = persistentRaw();
  return raw !== undefined && (volatileBaseRaw === undefined || raw !== volatileBaseRaw);
}

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

function readSessions(): GeminiAuditSession[] {
  if (!isBrowser()) return [];
  if (volatileSessions !== null) {
    if (!otherTabChangedAudit()) return volatileSessions;
    // Another tab changed or deleted history. Prefer its persistent authority;
    // do not resurrect deleted sessions from an old in-memory snapshot.
    volatileSessions = null;
    volatileBaseRaw = undefined;
  }
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSessions(sessions: GeminiAuditSession[]): void {
  if (!isBrowser()) return;
  const trimmed = sessions
    .slice()
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
    .slice(0, MAX_SESSIONS);
  if (volatileSessions !== null) {
    // localStorage has no atomic compare-and-swap. After one failed write, keep
    // this tab's updates volatile rather than overwrite another tab on recovery.
    if (otherTabChangedAudit()) {
      volatileSessions = null;
      volatileBaseRaw = undefined;
    } else {
      volatileSessions = trimmed;
    }
    window.dispatchEvent(new CustomEvent(GEMINI_AUDIT_EVENT));
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    volatileBaseRaw = undefined;
  } catch (error) {
    volatileBaseRaw = persistentRaw();
    volatileSessions = trimmed;
    console.warn('[SORIDRAW Gemini Audit] local storage unavailable; keeping this tab\'s audit records in memory (not persisted across refresh):', error);
  }
  window.dispatchEvent(new CustomEvent(GEMINI_AUDIT_EVENT));
}

export function getGeminiAuditSessions(): GeminiAuditSession[] {
  return readSessions()
    .slice()
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
}

export function clearGeminiAuditSessions(): void {
  if (!isBrowser()) return;
  ownedRunningSessions.clear();
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    volatileSessions = null;
    volatileBaseRaw = undefined;
  } catch (error) {
    // Clearing must still take effect in this tab when persistent storage is denied.
    volatileBaseRaw = persistentRaw();
    volatileSessions = [];
    console.warn('[SORIDRAW Gemini Audit] failed to clear persistent audit history:', error);
  }
  window.dispatchEvent(new CustomEvent(GEMINI_AUDIT_EVENT));
}

const ownedRunningSessions = new Set<string>();

export function markGeminiAuditSessionAbandoned(sessionId: string | undefined, reason: GeminiAuditEndReason): void {
  if (!sessionId || !ownedRunningSessions.has(sessionId)) return;
  const sessions = readSessions();
  const index = sessions.findIndex(session => session.id === sessionId);
  if (index < 0 || sessions[index].status !== 'running') return;
  sessions[index] = {...sessions[index], status: 'abandoned', endReason: reason, abandonedAt: new Date().toISOString()};
  writeSessions(sessions);
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('pagehide', () => {
    const sessions = readSessions();
    const abandonedAt = new Date().toISOString();
    let changed = false;
    const next = sessions.map(session => {
      if (!ownedRunningSessions.has(session.id) || session.status !== 'running') return session;
      changed = true;
      return {...session, status: 'abandoned' as const, endReason: 'page_left' as const, abandonedAt};
    });
    if (changed) writeSessions(next);
  });
}

export function startGeminiAuditSession(operation: string): string {
  const id = createId('gemini-session');
  const session: GeminiAuditSession = {
    id,
    operation: String(operation || 'Gemini 작업').trim() || 'Gemini 작업',
    status: 'running',
    startedAt: new Date().toISOString(),
    calls: [],
    modelSkips: [],
  };
  ownedRunningSessions.add(id);
  writeSessions([session, ...readSessions()]);
  return id;
}

export function finishGeminiAuditSession(
  sessionId: string | undefined,
  status: 'success' | 'failed',
  options?: { resultLabel?: string; error?: unknown },
): void {
  if (!sessionId) return;
  ownedRunningSessions.delete(sessionId);
  const sessions = readSessions();
  const index = sessions.findIndex((session) => session.id === sessionId);
  if (index < 0 || !['running', 'abandoned'].includes(sessions[index].status)) return;
  sessions[index] = {
    ...sessions[index],
    status,
    endedAt: new Date().toISOString(),
    resultLabel: String(options?.resultLabel || '').trim().slice(0, 120) || undefined,
    errorMessage: normalizeError(options?.error) || undefined,
  };
  writeSessions(sessions);
}

export function recordGeminiAuditModelSkips(input: {
  sessionId?: string;
  context: string;
  skips?: Array<{
    id?: string;
    model?: string;
    reason?: GeminiAuditModelSkipReason | string;
    detail?: string;
    remainingMs?: number;
    createdAtMs?: number;
  }>;
}): void {
  if (!input.sessionId || !Array.isArray(input.skips) || !input.skips.length) return;
  const sessions = readSessions();
  const index = sessions.findIndex((session) => session.id === input.sessionId);
  if (index < 0) return;
  const context = String(input.context || 'Gemini 호출').trim() || 'Gemini 호출';
  const incoming = input.skips
    .map((skip) => {
      const createdAtMs = Number(skip?.createdAtMs || 0);
      return {
        id: String(skip?.id || '').trim() || createId('gemini-skip'),
        context,
        model: String(skip?.model || '').trim(),
        reason: normalizeSkipReason(skip?.reason),
        detail: String(skip?.detail || '').replace(/\s+/g, ' ').trim().slice(0, MAX_SKIP_DETAIL_LENGTH) || undefined,
        remainingMs: safeNumber(skip?.remainingMs) || undefined,
        createdAt: Number.isFinite(createdAtMs) && createdAtMs > 0
          ? new Date(createdAtMs).toISOString()
          : new Date().toISOString(),
      } satisfies GeminiAuditModelSkip;
    })
    .filter((skip) => Boolean(skip.model));
  if (!incoming.length) return;
  const session = sessions[index];
  sessions[index] = {
    ...session,
    modelSkips: mergeModelSkips(session.modelSkips, incoming),
  };
  writeSessions(sessions);
}

export function recordGeminiAuditCall(input: {
  sessionId?: string;
  context: string;
  model: string;
  status: GeminiAuditCallStatus;
  startedAtMs: number;
  response?: any;
  fallbackAttempt?: number;
  durationMs?: number;
  error?: unknown;
}): void {
  if (!input.sessionId) return;
  const sessions = readSessions();
  const index = sessions.findIndex((session) => session.id === input.sessionId);
  if (index < 0) return;
  const session = sessions[index];
  const call: GeminiAuditCall = {
    id: createId('gemini-call'),
    sessionId: input.sessionId,
    sequence: session.calls.length + 1,
    context: String(input.context || 'Gemini 호출').trim() || 'Gemini 호출',
    model: String(input.model || 'unknown').trim() || 'unknown',
    status: input.status,
    startedAt: new Date(input.startedAtMs).toISOString(),
    durationMs: Number.isFinite(Number(input.durationMs))
      ? Math.max(0, Math.round(Number(input.durationMs)))
      : Math.max(0, Date.now() - input.startedAtMs),
    usage: normalizeUsageMetadata(input.response?.usageMetadata),
    fallbackAttempt: Math.max(1, Math.round(Number(input.fallbackAttempt) || 1)),
    errorMessage: normalizeError(input.error) || undefined,
  };
  const responseSkips = extractModelSkips(input.response, call.context);
  const errorSkips = extractModelSkips(input.error as any, call.context);
  sessions[index] = {
    ...session,
    calls: [...session.calls, call],
    modelSkips: mergeModelSkips(session.modelSkips, [...responseSkips, ...errorSkips]),
  };
  writeSessions(sessions);
}

export function mergeGeminiAuditSessionIntoParent(
  childSessionId: string | undefined,
  parentSessionId: string | undefined,
): void {
  const childId = String(childSessionId || '').trim();
  const parentId = String(parentSessionId || '').trim();
  if (!childId || !parentId || childId === parentId) return;
  ownedRunningSessions.delete(childId);
  const sessions = readSessions();
  const child = sessions.find((session) => session.id === childId);
  const parent = sessions.find((session) => session.id === parentId);
  if (!child || !parent) return;
  const appendedCalls = child.calls.map((call, index) => ({
    ...call,
    sessionId: parentId,
    sequence: parent.calls.length + index + 1,
  }));
  const updatedParent: GeminiAuditSession = {
    ...parent,
    calls: [...parent.calls, ...appendedCalls],
    modelSkips: mergeModelSkips(parent.modelSkips, child.modelSkips || []),
  };
  writeSessions(
    sessions
      .filter((session) => session.id !== childId)
      .map((session) => session.id === parentId ? updatedParent : session),
  );
}

export function summarizeGeminiAuditSession(session: GeminiAuditSession): GeminiAuditUsage & {
  callCount: number;
  failedCallCount: number;
  durationMs: number;
} {
  const totals = session.calls.reduce<GeminiAuditUsage>((acc, call) => ({
    promptTokens: acc.promptTokens + call.usage.promptTokens,
    outputTokens: acc.outputTokens + call.usage.outputTokens,
    thoughtsTokens: acc.thoughtsTokens + call.usage.thoughtsTokens,
    cachedTokens: acc.cachedTokens + call.usage.cachedTokens,
    totalTokens: acc.totalTokens + call.usage.totalTokens,
  }), emptyUsage());
  const started = new Date(session.startedAt).getTime();
  const ended = session.endedAt ? new Date(session.endedAt).getTime() : session.abandonedAt ? new Date(session.abandonedAt).getTime() : Date.now();
  return {
    ...totals,
    callCount: session.calls.length,
    failedCallCount: session.calls.filter((call) => call.status === 'failed').length,
    durationMs: Number.isFinite(started) && Number.isFinite(ended) ? Math.max(0, ended - started) : 0,
  };
}
