import type { GeminiAuditSession } from './geminiAuditLog';

export type GeminiAuditDisplayState = 'running' | 'success' | 'failed' | 'unconfirmed' | 'abandoned';

// An audit session is local browser history, not server job authority. If it
// has received no recorded activity for this long, do not show an endless
// spinner or claim the generation failed/succeeded without a terminal event.
export const GEMINI_AUDIT_QUIET_WARNING_MS = 5 * 60_000;

export function getGeminiAuditDisplayState(
  session: GeminiAuditSession,
  nowMs = Date.now(),
): GeminiAuditDisplayState {
  if (session.status === 'success' || session.status === 'failed') return session.status;
  if (session.status === 'abandoned') return 'abandoned';
  if (session.endedAt) return 'unconfirmed';

  const started = Date.parse(session.startedAt);
  if (!Number.isFinite(started)) return 'unconfirmed';
  let latestActivityMs = started;

  for (const call of session.calls || []) {
    const callStarted = Date.parse(call.startedAt);
    const duration = Math.max(0, Number(call.durationMs) || 0);
    if (Number.isFinite(callStarted)) {
      latestActivityMs = Math.max(latestActivityMs, callStarted + duration);
    }
  }
  for (const skip of session.modelSkips || []) {
    const at = Date.parse(skip.createdAt);
    if (Number.isFinite(at)) latestActivityMs = Math.max(latestActivityMs, at);
  }

  return Number.isFinite(nowMs) && nowMs - latestActivityMs >= GEMINI_AUDIT_QUIET_WARNING_MS
    ? 'unconfirmed'
    : 'running';
}
