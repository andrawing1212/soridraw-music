// #1603 서버 #2146(private-safe-098) 계약 감지.
// 사진 PUT 응답 data.profileMediaContract === 'private-safe-098'이면 신서버(사진 저장이 공개 전환하지 않음), data.isPublic은 저장 후 실제 공개 상태.
// 사전 감지용 엔드포인트가 없고 기존 서버 응답에도 신호가 없다. 그래서 두 경로로 해제한다:
//  (a) 사진 PUT 응답으로 계약을 확인(세션 메모리),
//  (b) 빌드 플래그 VITE_PROFILE_MEDIA_PRIVATE_SAFE_098=1 — 기본 OFF. Worker 098 선배포 이후 Hosting 빌드에서만 켠다(배포 순서 책임).
// (b)로 해제했는데 PUT 응답에 계약이 없으면(구서버) 이 세션에서 다시 제한하고 호출부가 경고를 보여준다.
export const PROFILE_MEDIA_PRIVATE_SAFE_CONTRACT = 'private-safe-098';

export type ProfileMediaContractInfo = { privateSafe: boolean; isPublic: boolean | null; contractMissing: boolean };

export const createProfileMediaContractTracker = (buildFlag: boolean) => {
  let seen = false;
  let missing = false;
  return {
    /** 미생성/비공개 계정의 사진 선택·저장을 허용해도 되는가 */
    isPrivateSafe: (): boolean => !missing && (seen || buildFlag),
    note: (data: unknown): ProfileMediaContractInfo => {
      const d = (data && typeof data === 'object' ? data : {}) as { profileMediaContract?: unknown; isPublic?: unknown };
      const privateSafe = d.profileMediaContract === PROFILE_MEDIA_PRIVATE_SAFE_CONTRACT;
      if (privateSafe) { seen = true; missing = false; }
      else if (buildFlag && !seen) missing = true;
      return {
        privateSafe,
        isPublic: privateSafe && typeof d.isPublic === 'boolean' ? d.isPublic : null,
        contractMissing: !privateSafe && buildFlag && !seen,
      };
    },
  };
};
