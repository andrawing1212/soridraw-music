// MyPage 개인 클리셰 chip 편집용 순수 로직(저장·서버 접근 없음).
// 저장 형식/정규화기(lyricClicheGuard)는 그대로 두고, 기존 제한(목록당 80개, 항목당 32자)만 따른다.
import { normalizeClicheTermList } from '../constants/lyricClicheGuard';

export const PERSONAL_CLICHE_TERM_LIMIT = 80;
export const PERSONAL_CLICHE_TERM_MAX_LENGTH = 32;

export type PersonalClicheDraft = { hardBanTerms: string[]; softBanTerms: string[] };

export const EMPTY_PERSONAL_CLICHE_DRAFT: PersonalClicheDraft = { hardBanTerms: [], softBanTerms: [] };

export const parsePersonalClicheTerms = (value: unknown) =>
  normalizeClicheTermList(value, PERSONAL_CLICHE_TERM_LIMIT);

export const samePersonalClicheTerms = (a: string[], b: string[]) =>
  a.length === b.length && a.every((item, index) => item === b[index]);

export const samePersonalCliche = (a: PersonalClicheDraft, b: PersonalClicheDraft) =>
  samePersonalClicheTerms(a.hardBanTerms, b.hardBanTerms) && samePersonalClicheTerms(a.softBanTerms, b.softBanTerms);

// 정규화기와 같은 규칙(대괄호·따옴표 제거, 연속 공백 정리)이되 32자 초과는 자르지 않고 거부 대상으로 남긴다.
const cleanTerm = (value: string) =>
  value.replace(/[\[\]{}]/g, ' ').replace(/["“”‘’]/g, '').replace(/\s+/g, ' ').trim();

export type ClicheTermAddResult = {
  next: string[];
  added: string[];
  duplicates: string[];
  tooLong: string[];
  overLimit: string[];
};

/** 쉼표·줄바꿈으로 나눈 입력을 기존 목록에 추가한다. 거부 항목은 버리지 않고 종류별로 돌려준다. */
export function addClicheTermsFromText(text: string, existing: string[]): ClicheTermAddResult {
  const next = [...existing];
  const seen = new Set(existing.map((item) => item.toLowerCase()));
  const result: ClicheTermAddResult = { next, added: [], duplicates: [], tooLong: [], overLimit: [] };
  for (const raw of String(text ?? '').split(/[\r\n,]+/)) {
    const term = cleanTerm(raw);
    if (!term) continue;
    if (term.length > PERSONAL_CLICHE_TERM_MAX_LENGTH) { result.tooLong.push(term); continue; }
    const key = term.toLowerCase();
    if (seen.has(key)) { result.duplicates.push(term); continue; }
    if (next.length >= PERSONAL_CLICHE_TERM_LIMIT) { result.overLimit.push(term); continue; }
    seen.add(key);
    next.push(term);
    result.added.push(term);
  }
  return result;
}

const preview = (items: string[]) => {
  const shown = items.slice(0, 5).map((item) => `"${item.length > 12 ? `${item.slice(0, 12)}…` : item}"`).join(', ');
  return items.length > 5 ? `${shown} 외 ${items.length - 5}개` : shown;
};

/** 추가 결과의 거부 사유를 한국어 안내문으로 만든다(없으면 빈 문자열). */
export function describeClicheAddResult(result: ClicheTermAddResult): string {
  const parts: string[] = [];
  if (result.tooLong.length) parts.push(`${PERSONAL_CLICHE_TERM_MAX_LENGTH}자를 넘어 추가하지 못함: ${preview(result.tooLong)}`);
  if (result.overLimit.length) parts.push(`목록당 최대 ${PERSONAL_CLICHE_TERM_LIMIT}개를 넘어 추가하지 못함: ${preview(result.overLimit)}`);
  if (result.duplicates.length) parts.push(`이미 있어 건너뜀: ${preview(result.duplicates)}`);
  return parts.join(' / ');
}

export type ClicheSyncState = {
  uid: string | null;
  saved: PersonalClicheDraft;
  draft: PersonalClicheDraft;
  hasPendingInput: boolean;
  remoteConflict: boolean;
};

export type ClicheSyncOutcome = {
  uid: string | null;
  saved: PersonalClicheDraft;
  draft: PersonalClicheDraft;
  remoteConflict: boolean;
  /** uid가 바뀌었거나 로그아웃 → 입력창·메시지까지 전부 초기화 */
  reset: boolean;
  /** draft를 원격 값으로 교체했는지 */
  draftReplaced: boolean;
};

/**
 * 계정 스냅샷(profile) 갱신 반영 규칙.
 * - uid 변경/로그아웃: 이전 계정 draft를 모두 버리고 새 값으로 초기화.
 * - 같은 uid + 편집 중(draft != saved 또는 입력창에 텍스트): draft 보존, 원격이 바뀌었으면 conflict 표시.
 * - 같은 uid + 편집 없음: draft도 최신 원격 값으로 교체.
 */
export function reconcileClicheSnapshot(
  state: ClicheSyncState,
  nextUid: string | null,
  remote: PersonalClicheDraft,
): ClicheSyncOutcome {
  if (!nextUid) {
    return { uid: null, saved: EMPTY_PERSONAL_CLICHE_DRAFT, draft: EMPTY_PERSONAL_CLICHE_DRAFT, remoteConflict: false, reset: true, draftReplaced: true };
  }
  if (nextUid !== state.uid) {
    return { uid: nextUid, saved: remote, draft: remote, remoteConflict: false, reset: true, draftReplaced: true };
  }
  const editing = !samePersonalCliche(state.draft, state.saved) || state.hasPendingInput;
  const remoteChanged = !samePersonalCliche(remote, state.saved);
  if (!editing) {
    return { uid: nextUid, saved: remote, draft: remote, remoteConflict: false, reset: false, draftReplaced: remoteChanged };
  }
  if (!remoteChanged) {
    return { uid: nextUid, saved: state.saved, draft: state.draft, remoteConflict: state.remoteConflict, reset: false, draftReplaced: false };
  }
  // 저장 echo(draft와 원격이 같음)는 충돌이 아니다.
  const echoed = samePersonalCliche(remote, state.draft);
  return {
    uid: nextUid,
    saved: remote,
    draft: state.draft,
    remoteConflict: echoed ? false : true,
    reset: false,
    draftReplaced: false,
  };
}
