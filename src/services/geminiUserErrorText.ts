// Human-facing messages for known Gemini proxy failures.
// Keep original Error/status/code untouched for retry gates and admin diagnostics.
export function geminiUserErrorText(value: unknown): string | null {
  const error = value && typeof value === 'object' ? value as { message?: unknown; code?: unknown; status?: unknown } : null;
  const raw = String(error?.message || (typeof value === 'string' ? value : '') || '').trim();
  const code = String(error?.code || '').trim();
  const status = Number(error?.status || 0);
  const combined = [code, raw].filter(Boolean).join(' ');
  if (/GEMINI_KEY_NOT_FOUND|API Key가 등록되어 있지/i.test(combined)) return null;
  if (/INVALID_GEMINI_REQUEST|Unsupported Gemini request/i.test(combined)) {
    return '선택한 모델 또는 곡 생성 요청 형식을 현재 서버가 허용하지 않았습니다. 다른 모델로 변경해 다시 시도해 주세요.';
  }
  if (/GEMINI_UPSTREAM_UNAVAILABLE/i.test(combined) || (status === 503 && /Gemini/i.test(combined))) {
    return '선택한 Gemini 모델의 서버가 일시적으로 요청을 처리하지 못했습니다. 잠시 후 다시 시도하거나 다른 모델을 선택해 주세요.';
  }
  if (/GEMINI_MODEL_NOT_FOUND/i.test(combined)) {
    return '선택한 Gemini 모델을 현재 API 환경에서 찾을 수 없습니다. 다른 모델을 선택해 주세요.';
  }
  if (/GEMINI_RATE_LIMITED/i.test(combined) || (status === 429 && /Gemini/i.test(combined))) {
    return '선택한 Gemini 모델의 요청 한도에 도달했습니다. 사용량을 확인하고 잠시 후 다시 시도하거나 다른 모델을 선택해 주세요.';
  }
  return null;
}
