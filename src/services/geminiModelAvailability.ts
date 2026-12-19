// 일반 생성 경로의 Gemini 모델 가용성 정책(단일 지점).
// 재활성화하려면 아래 배열에서 해당 모델 ID만 제거한다. 관리자 진단(geminiAdminDiagnostic)은 이 정책과 무관하다.
export const GEMINI_GENERAL_SUSPENDED_MODELS: readonly string[] = ['gemini-4-hydrogen', 'gemini-3.8-flash'];
export const GEMINI_MANUAL_MODEL_MAX = 3;

export function isGeminiGeneralModelAvailable(model: unknown): boolean {
  return typeof model === 'string' && !GEMINI_GENERAL_SUSPENDED_MODELS.includes(model.trim());
}

export function filterGeminiGeneralModels<T extends string>(models: readonly T[]): T[] {
  return models.filter((model) => isGeminiGeneralModelAvailable(model));
}
