// 3.5 Flash Lite와 3.6 Flash(Interactions 경로)에만 thinkingLevel LOW를 클라이언트 요청 config로 지정한다. (#1603 후보 1·P1)
// 3.1 Lite는 thinking_level 지원 근거가 확인되지 않아 제외한다. 3.8·Hydrogen 등 다른 모델 config는 변경하지 않는다.
export const LITE_35_THINKING_LOW_MODEL = 'gemini-3.5-flash-lite';
export const FLASH_36_THINKING_LOW_MODEL = 'gemini-3.6-flash';
const THINKING_LOW_MODELS: ReadonlySet<string> = new Set([LITE_35_THINKING_LOW_MODEL, FLASH_36_THINKING_LOW_MODEL]);

export function applyLite35ThinkingLow<T extends { config?: any }>(
  params: T,
  headModel: string,
  eligibleContext: boolean,
): T {
  if (!params || typeof params !== 'object') return params;
  if (!eligibleContext || !THINKING_LOW_MODELS.has(String(headModel || '').trim())) return params;
  const config = params.config && typeof params.config === 'object' ? params.config : {};
  return {
    ...params,
    config: { ...config, thinkingConfig: { ...(config.thinkingConfig || {}), thinkingLevel: 'LOW' } },
  };
}
