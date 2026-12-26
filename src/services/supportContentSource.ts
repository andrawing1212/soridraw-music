// #1603 고객지원 데이터 공급 지점. 화면은 이 인터페이스만 쓴다.
// 1단계는 번들에 든 정적 데이터뿐이다(Firestore·Worker 호출 0). 다음 단계에서 공개 문서 + 로컬 캐시로
// supportContentSource 구현만 바꾸고, 정적 데이터는 읽기 실패 시의 대체값으로 남긴다.
import { STATIC_SUPPORT_CONTENT, type SupportContent } from '../data/supportContent';

export type SupportContentSource = {
  /** 바로 그릴 수 있는 값(정적 데이터 또는 로컬 캐시). */
  getSnapshot(): SupportContent;
  /** 최신 값. 화면에 들어올 때 한 번만 부른다(리스너·폴링 없음). */
  load(): Promise<SupportContent>;
};

export const supportContentSource: SupportContentSource = {
  getSnapshot: () => STATIC_SUPPORT_CONTENT,
  load: () => Promise.resolve(STATIC_SUPPORT_CONTENT),
};
