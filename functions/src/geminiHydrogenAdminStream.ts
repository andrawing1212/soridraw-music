// SORIDRAW_GEMINI_HYDROGEN_ADMIN_SSE_DIAG
// 진단 후보 전용: gemini-4-hydrogen + 관리자 곡 시험 + 단일 체인 + 곡 생성 context에서만 쓰는 Interactions 스트리밍(SSE) 호출.
// 그 외 모든 요청은 기존 비스트리밍 callGeminiInteraction 경로를 그대로 쓴다.
// 로그·진단 응답에는 HTTP 상태·짧은 reason·소요시간·개수·길이만 남긴다(키·요청 본문·가사·프롬프트·uid 금지).
import { consumeGeminiInteractionSse } from "./geminiInteractionSse";

export const HYDROGEN_ADMIN_STREAM_MODEL = "gemini-4-hydrogen";

export const shouldUseHydrogenAdminStream = (input: {
  adminSongTrial: boolean;
  attemptModel: string;
  context: string;
  chainLength: number;
}): boolean => {
  const context = String(input.context || "").trim();
  return input.adminSongTrial === true
    && input.attemptModel === HYDROGEN_ADMIN_STREAM_MODEL
    && input.chainLength === 1
    && (context === "generateSong" || context.startsWith("generateSong v2"));
};

const boundedReason = (value: unknown): string =>
  String(value ?? "").replace(/[^A-Za-z0-9_.:-]/g, "").slice(0, 80);

const makeError = (message: string, code: string, status: number): Error => {
  const error = new Error(message);
  (error as any).code = code;
  (error as any).status = status;
  return error;
};

// ---- 관리자 진단(adminDiag): 클라이언트와 공유하는 응답 계약. 필드 이름 변경 금지. ----
export type AdminDiag = {
  path: "stream" | "non-stream";
  model: string;
  requestBytes: number;
  systemInstructionChars: number;
  events: { total: number; byType: Record<string, number> };
  firstByteMs: number;
  firstTextDeltaMs: number;
  lastTextDeltaMs: number;
  terminalMs: number;
  totalMs: number;
  textDeltaCount: number;
  textChars: number;
  usage: { input: number; output: number; thought: number; total: number } | null;
  thinkingLevelSent: string | null;
  outcome: "ok" | "timeout" | "client-abort" | "error" | null;
  httpStatus: number;
  code: string | null;
};

const MAX_EVENT_TYPES = 20;

export const createAdminDiag = (model: string, path: "stream" | "non-stream" = "non-stream"): AdminDiag => ({
  path,
  model: boundedReason(model),
  requestBytes: -1,
  systemInstructionChars: -1,
  events: { total: path === "stream" ? 0 : -1, byType: {} },
  firstByteMs: -1,
  firstTextDeltaMs: -1,
  lastTextDeltaMs: -1,
  terminalMs: -1,
  totalMs: -1,
  textDeltaCount: path === "stream" ? 0 : -1,
  textChars: path === "stream" ? 0 : -1,
  usage: null,
  thinkingLevelSent: null,
  outcome: null,
  httpStatus: -1,
  code: null,
});

const mapUsage = (usage: any): AdminDiag["usage"] => {
  if (!usage || typeof usage !== "object") return null;
  const input = Number(usage.total_input_tokens ?? usage.promptTokenCount ?? 0) || 0;
  const output = Number(usage.total_output_tokens ?? usage.candidatesTokenCount ?? 0) || 0;
  const thought = Number(usage.total_thought_tokens ?? usage.thoughtsTokenCount ?? 0) || 0;
  const total = Number(usage.total_tokens ?? usage.totalTokenCount ?? 0) || 0;
  if (!input && !output && !thought && !total) return null;
  return { input, output, thought, total };
};

// 비스트리밍 호출 시작 시각(응답 JSON에 들어가지 않도록 WeakMap에 보관).
const attemptStartedAtByDiag = new WeakMap<AdminDiag, number>();

// 시도 직전 호출(관리자 시험 한정). 요청 크기·시스템 지시 길이·보낼 추론 수준을 기록한다.
// adminDiagThinking === "lowest": Hydrogen은 이미 공식 최저 low이므로 변화 없음, 3.8은 low로 지정,
// 3.6은 현재 서버 처리(generateContent)와 minimal 지원이 확인되지 않아 변경하지 않는다(no-op).
export const beginAdminDiagAttempt = (
  diag: AdminDiag,
  attemptPayload: any,
  attemptModel: string,
  adminDiagThinking: string | null,
  getSystemInstructionText: (value: any) => string,
): void => {
  attemptStartedAtByDiag.set(diag, Date.now());
  diag.path = "non-stream";
  diag.model = boundedReason(attemptModel);
  const config = attemptPayload?.config && typeof attemptPayload.config === "object" ? attemptPayload.config : {};
  if (adminDiagThinking === "lowest" && attemptModel === "gemini-3.8-flash") {
    const existing = config.thinkingConfig && typeof config.thinkingConfig === "object" ? config.thinkingConfig : {};
    attemptPayload.config = { ...config, thinkingConfig: { ...existing, thinkingLevel: "low" } };
  }
  const finalConfig = attemptPayload?.config && typeof attemptPayload.config === "object" ? attemptPayload.config : {};
  let systemChars = 0;
  try { systemChars = getSystemInstructionText(finalConfig.systemInstruction).length; } catch { systemChars = -1; }
  diag.systemInstructionChars = systemChars;
  try { diag.requestBytes = Buffer.byteLength(JSON.stringify(attemptPayload ?? {}), "utf8"); } catch { diag.requestBytes = -1; }
  const level = String(finalConfig?.thinkingConfig?.thinkingLevel || "").trim().toLowerCase();
  if (attemptModel === "gemini-4-hydrogen") diag.thinkingLevelSent = "low";
  else if (attemptModel === "gemini-3.8-flash") diag.thinkingLevelSent = level === "low" ? "low" : "medium";
  else diag.thinkingLevelSent = level ? boundedReason(level) : null;
};

// 응답 직전 호출. 스트리밍 경로는 runHydrogenAdminStream이 이미 확정한 값을 그대로 쓴다.
export const finalizeAdminDiag = (
  diag: AdminDiag,
  result: { response?: any; error?: any; status?: number },
): AdminDiag => {
  if (diag.outcome === null) {
    const startedAt = attemptStartedAtByDiag.get(diag);
    if (startedAt !== undefined) diag.totalMs = Math.max(0, Date.now() - startedAt);
    if (result.error === undefined) {
      diag.outcome = "ok";
      diag.httpStatus = 200;
      diag.usage = mapUsage(result.response?.usageMetadata);
    } else {
      const error = result.error as any;
      diag.outcome = error?.name === "TimeoutError" ? "timeout" : "error";
      const status = Number(result.status ?? error?.status);
      diag.httpStatus = Number.isFinite(status) ? status : -1;
      diag.code = (error?.name === "TimeoutError" ? "TimeoutError" : boundedReason(error?.code ?? error?.name)) || null;
    }
  }
  return { ...diag, events: { total: diag.events.total, byType: { ...diag.events.byType } }, usage: diag.usage ? { ...diag.usage } : null };
};

type StreamDeps = {
  apiKey: string;
  body: Record<string, any>;
  timeoutMs: number;
  clientSignal?: AbortSignal;
  parseRetryAfterMs: (headerValue: string | null, message: unknown) => number;
  fetchImpl?: typeof fetch;
  now?: () => number;
  diag?: AdminDiag | null;
};

export const runHydrogenAdminStream = async (deps: StreamDeps): Promise<any> => {
  const now = deps.now || Date.now;
  const doFetch = deps.fetchImpl || fetch;
  const startedAt = now();
  const diag = deps.diag || createAdminDiag(String(deps.body?.model || ""), "stream");
  diag.path = "stream";
  if (diag.events.total < 0) diag.events.total = 0;
  if (diag.textDeltaCount < 0) diag.textDeltaCount = 0;
  if (diag.textChars < 0) diag.textChars = 0;
  diag.model = boundedReason(deps.body?.model || diag.model);
  const timeoutSignal = AbortSignal.timeout(Math.max(1, Math.round(deps.timeoutMs)));
  const signal = deps.clientSignal ? AbortSignal.any([timeoutSignal, deps.clientSignal]) : timeoutSignal;
  const elapsed = (): number => Math.max(0, now() - startedAt);
  const diagLogFields = () => ({
    requestBytes: diag.requestBytes,
    systemInstructionChars: diag.systemInstructionChars,
    thinkingLevelSent: diag.thinkingLevelSent,
    events: diag.events.total,
    eventTypes: diag.events.byType,
    firstTextDeltaMs: diag.firstTextDeltaMs,
    lastTextDeltaMs: diag.lastTextDeltaMs,
    terminalMs: diag.terminalMs,
    textDeltaCount: diag.textDeltaCount,
    textChars: diag.textChars,
    usage: diag.usage,
  });
  const logFailure = (error: any, httpStatus: number) => {
    diag.totalMs = elapsed();
    diag.httpStatus = httpStatus;
    diag.code = (error?.name === "TimeoutError" ? "TimeoutError" : boundedReason(error?.code ?? error?.name)) || null;
    diag.outcome = error?.name === "TimeoutError" ? "timeout"
      : error?.code === "GEMINI_CLIENT_ABORTED" ? "client-abort" : "error";
    console.error("[Gemini Hydrogen SSE diag]", {
      outcome: "error",
      httpStatus,
      reason: boundedReason(error?.reason || error?.code),
      code: boundedReason(error?.code),
      firstByteMs: diag.firstByteMs,
      totalMs: diag.totalMs,
      ...diagLogFields(),
    });
  };
  try {
    let upstream: Response;
    const requestBody = JSON.stringify({ ...deps.body, stream: true, store: false });
    diag.requestBytes = Buffer.byteLength(requestBody, "utf8");
    diag.systemInstructionChars = typeof deps.body?.system_instruction === "string" ? deps.body.system_instruction.length : 0;
    diag.thinkingLevelSent = deps.body?.generation_config?.thinking_level
      ? boundedReason(deps.body.generation_config.thinking_level) : null;
    try {
      upstream = await doFetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "text/event-stream",
          "x-goog-api-key": deps.apiKey,
        },
        body: requestBody,
        signal,
      });
    } catch (fetchError: any) {
      if (deps.clientSignal?.aborted) throw makeError("Client aborted the Gemini request", "GEMINI_CLIENT_ABORTED", 499);
      if (fetchError?.name === "TimeoutError" || fetchError?.name === "AbortError") throw fetchError;
      throw makeError("Gemini connection failed before response", "GEMINI_UPSTREAM_CONNECT_FAILED", 502);
    }
    if (!upstream.ok) {
      diag.firstByteMs = elapsed();
      const payload = await upstream.json().catch(() => null);
      const error = new Error(String(payload?.error?.message || `Gemini interaction failed (${upstream.status})`));
      const upstreamReason = Array.isArray(payload?.error?.details)
        ? String(payload.error.details.find((detail: any) => typeof detail?.reason === "string")?.reason || "")
        : "";
      (error as any).status = upstream.status;
      (error as any).code = payload?.error?.status || upstream.status;
      (error as any).reason = upstreamReason;
      (error as any).retryAfterMs = deps.parseRetryAfterMs(upstream.headers.get("retry-after"), (error as Error).message);
      throw error;
    }
    let completed;
    try {
      completed = await consumeGeminiInteractionSse(upstream, String(deps.body?.model || ""), () => {
        diag.firstByteMs = elapsed();
      }, (info) => {
        diag.events.total += 1;
        const kind = boundedReason(info.kind) || "unknown";
        const types = diag.events.byType;
        const key = kind in types || Object.keys(types).length < MAX_EVENT_TYPES ? kind : "other";
        types[key] = (types[key] || 0) + 1;
        if (info.textDelta) {
          const at = elapsed();
          if (diag.firstTextDeltaMs < 0) diag.firstTextDeltaMs = at;
          diag.lastTextDeltaMs = at;
          diag.textDeltaCount += 1;
          diag.textChars += info.textChars;
        }
        if (info.terminal) {
          diag.terminalMs = elapsed();
          diag.usage = mapUsage(info.usage);
        }
      });
    } catch (streamError: any) {
      if (deps.clientSignal?.aborted) throw makeError("Client aborted the Gemini request", "GEMINI_CLIENT_ABORTED", 499);
      // 우리 시간초과(TimeoutError/AbortError)와 Google이 보낸 terminal error(code 있음)는 그대로 전달한다.
      if (streamError?.name === "TimeoutError" || streamError?.name === "AbortError" || streamError?.code) throw streamError;
      throw makeError("Gemini stream was interrupted before completion", "GEMINI_STREAM_INTERRUPTED", 502);
    }
    const usage = completed.usage;
    diag.totalMs = elapsed();
    diag.outcome = "ok";
    diag.httpStatus = upstream.status;
    diag.code = null;
    diag.usage = mapUsage(usage) || diag.usage;
    console.info("[Gemini Hydrogen SSE diag]", {
      outcome: "ok",
      httpStatus: upstream.status,
      firstByteMs: diag.firstByteMs,
      totalMs: diag.totalMs,
      ...diagLogFields(),
    });
    return {
      candidates: [{ content: { role: "model", parts: [{ text: completed.text }] } }],
      usageMetadata: {
        promptTokenCount: Number(usage.total_input_tokens || 0) || undefined,
        candidatesTokenCount: Number(usage.total_output_tokens || 0) || undefined,
        thoughtsTokenCount: Number(usage.total_thought_tokens || 0) || undefined,
        cachedContentTokenCount: Number(usage.total_cached_tokens || 0) || undefined,
        totalTokenCount: Number(usage.total_tokens || 0) || undefined,
      },
      modelVersion: completed.model,
      responseId: completed.responseId,
    };
  } catch (error: any) {
    const status = Number(error?.status);
    logFailure(error, Number.isFinite(status) ? status : (error?.name === "TimeoutError" ? 504 : 0));
    throw error;
  }
};
