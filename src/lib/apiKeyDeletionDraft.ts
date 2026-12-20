// APP465: API Key 팝업의 "삭제 예정" 로컬 상태 순수 로직. 서버 호출은 하지 않는다.
export type ApiKeySaveAction = 'none' | 'save' | 'delete';

const MASK_CHAR = /^[•*●·]/;

/** 입력값이 마스킹 표시값(실제 키가 아님)처럼 보이면 저장 대상에서 제외한다. */
export function isMaskedKeyInput(value: string): boolean {
  return MASK_CHAR.test(value.trim());
}

export function hasKeyDraft(inputValue: string): boolean {
  return inputValue.trim().length > 0;
}

/** 저장된 키 또는 입력 draft가 있을 때만 휴지통 표시. 이미 삭제 예정이고 draft가 없으면 숨김. */
export function shouldShowTrash(input: { inputValue: string; registered: boolean; pendingDelete: boolean }): boolean {
  return hasKeyDraft(input.inputValue) || (input.registered && !input.pendingDelete);
}

/** 휴지통 클릭 결과(로컬 상태만): draft는 폐기, 저장된 키가 있으면 삭제 예정 설정. */
export function applyTrashClick(input: { registered: boolean }): { clearDraft: true; pendingDelete: boolean } {
  return { clearDraft: true, pendingDelete: input.registered };
}

/** 저장하기 클릭 시 실행할 동작. 새 키 입력은 삭제 예정이어도 교체(save)이며 빈 입력만으로는 삭제하지 않는다. */
export function resolveSaveAction(input: { inputValue: string; registered: boolean; pendingDelete: boolean }): ApiKeySaveAction {
  if (hasKeyDraft(input.inputValue)) return isMaskedKeyInput(input.inputValue) ? 'none' : 'save';
  if (input.pendingDelete && input.registered) return 'delete';
  return 'none';
}

export function canSubmitApiKey(input: { inputValue: string; registered: boolean; pendingDelete: boolean; isLoading: boolean }): boolean {
  return !input.isLoading && resolveSaveAction(input) !== 'none';
}

/** 서버 응답 처리 전, 요청 시작 계정과 현재 계정이 같은지 확인(계정 전환 격리). */
export function isSameAccount(requestUid: string | null | undefined, currentUid: string | null | undefined): boolean {
  return Boolean(requestUid) && requestUid === currentUid;
}
