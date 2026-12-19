// 3.5 Flash Lite 단일 모델에만 thinkingLevel LOW를 클라이언트 요청 config로 지정한다. (#1603 후보 1)
// 3.1 Lite는 thinking_level 지원 근거가 확인되지 않아 제외한다. 다른 모델 config는 변경하지 않는다.
export const LITE_35_THINKING_LOW_MODEL = 'gemini-3.5-flash-lite';

export function applyLite35ThinkingLow<T extends { config?: any }>(
  params: T,
  headModel: string,
  eligibleContext: boolean,
): T {
  if (!params || typeof params !== 'object') return params;
  if (!eligibleContext || String(headModel || '').trim() !== LITE_35_THINKING_LOW_MODEL) return params;
  const config = params.config && typeof params.config === 'object' ? params.config : {};
  return {
    ...params,
    config: { ...config, thinkingConfig: { ...(config.thinkingConfig || {}), thinkingLevel: 'LOW' } },
  };
}
