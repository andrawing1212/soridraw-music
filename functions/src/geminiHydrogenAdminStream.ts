// SORIDRAW_GEMINI_HYDROGEN_ADMIN_SSE_DIAG
// 진단 후보 전용: gemini-4-hydrogen + 관리자 곡 시험 + 단일 체인 + 곡 생성 context에서만 쓰는 Interactions 스트리밍(SSE) 호출.
// 그 외 모든 요청은 기존 비스트리밍 callGeminiInteraction 경로를 그대로 쓴다.
// 로그에는 HTTP 상태·짧은 reason·소요시간만 남긴다(키·요청 본문·가사·uid 금지).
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

type StreamDeps = {
  apiKey: string;
  body: Record<string, any>;
  timeoutMs: number;
  clientSignal?: AbortSignal;
  parseRetryAfterMs: (headerValue: string | null, message: unknown) => number;
  fetchImpl?: typeof fetch;
  now?: () => number;
};

export const runHydrogenAdminStream = async (deps: StreamDeps): Promise<any> => {
  const now = deps.now || Date.now;
  const doFetch = deps.fetchImpl || fetch;
  const startedAt = now();
  let firstByteMs = -1;
  const timeoutSignal = AbortSignal.timeout(Math.max(1, Math.round(deps.timeoutMs)));
  const signal = deps.clientSignal ? AbortSignal.any([timeoutSignal, deps.clientSignal]) : timeoutSignal;
  const logFailure = (error: any, httpStatus: number) => {
    console.error("[Gemini Hydrogen SSE diag]", {
      outcome: "error",
      httpStatus,
      reason: boundedReason(error?.reason || error?.code),
      code: boundedReason(error?.code),
      firstByteMs,
      totalMs: Math.max(0, now() - startedAt),
    });
  };
  try {
    let upstream: Response;
    try {
      upstream = await doFetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "text/event-stream",
          "x-goog-api-key": deps.apiKey,
        },
        body: JSON.stringify({ ...deps.body, stream: true, store: false }),
        signal,
      });
    } catch (fetchError: any) {
      if (deps.clientSignal?.aborted) throw makeError("Client aborted the Gemini request", "GEMINI_CLIENT_ABORTED", 499);
      if (fetchError?.name === "TimeoutError" || fetchError?.name === "AbortError") throw fetchError;
      throw makeError("Gemini connection failed before response", "GEMINI_UPSTREAM_CONNECT_FAILED", 502);
    }
    if (!upstream.ok) {
      firstByteMs = Math.max(0, now() - startedAt);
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
        firstByteMs = Math.max(0, now() - startedAt);
      });
    } catch (streamError: any) {
      if (deps.clientSignal?.aborted) throw makeError("Client aborted the Gemini request", "GEMINI_CLIENT_ABORTED", 499);
      // 우리 시간초과(TimeoutError/AbortError)와 Google이 보낸 terminal error(code 있음)는 그대로 전달한다.
      if (streamError?.name === "TimeoutError" || streamError?.name === "AbortError" || streamError?.code) throw streamError;
      throw makeError("Gemini stream was interrupted before completion", "GEMINI_STREAM_INTERRUPTED", 502);
    }
    const usage = completed.usage;
    console.info("[Gemini Hydrogen SSE diag]", {
      outcome: "ok",
      httpStatus: upstream.status,
      firstByteMs,
      totalMs: Math.max(0, now() - startedAt),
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
