// Feature Flag 저장·게시 callable (#1603 PR5). 규칙은 adminFeatureFlagsCore.ts.
// 호출당 비용: users/{uid} 읽기 1회 + Remote Config 템플릿 조회(게시 시 게시 1회). DB 쓰기·리스너 없음.
// 배포·게시는 별도 승인. SORIDRAW_FEATURE_FLAG_ENABLED_ENVIRONMENTS 가 없으면 모든 환경을 거절한다.
//
// [서비스 계정 요구사항] 배포 전 별도 승인. 이 코드는 IAM 을 바꾸지 않는다.
// - 이 함수만 쓰는 전용 서비스 계정을 onCall 옵션 serviceAccount 로 지정한다. 기본 실행 계정에 게시 권한을
//   주면 같은 계정을 쓰는 다른 함수도 그 권한을 얻는다. 기본 계정 fallback 은 없다: 실제 실행 계정이 다르면
//   Remote Config 를 호출하지 않는다. 계정 이름·권한 검증 계획: DOCS/FEATURE_FLAG_SERVICE_ACCOUNT.md
// - 필요 권한: cloudconfig.configs.get, cloudconfig.configs.update, users 문서 조회용 datastore.entities.get.
//   Owner·Editor·Firebase Admin 같은 넓은 역할과 서비스 계정 키 파일은 쓰지 않는다.
// - Remote Config 권한은 프로젝트 단위라 환경별 파라미터로 나뉘지 않는다. 환경 구분은 이 코드의 검사가 맡는다.
//
// [콘솔 복구 절차] "콘솔 복구가 필요합니다" 오류일 때(형식 깨짐·조건별 값·파라미터 그룹·rev 상한). 별도 승인 후 수동.
// 1. 현재 템플릿 버전 번호와 해당 환경 파라미터의 원문을 기록한다. 이미 정상값을 받은 기기는 그 값을 유지하고,
//    받은 적 없는 기기는 코드 기본값(페이지 공개, 새 기능 off)을 쓴다.
// 2. 그 파라미터만 고친다. 삭제하지 않는다(삭제는 OFF 가 아니다). 전체 버전 롤백도 쓰지 않는다(다른 파라미터까지 되돌아간다).
// 3. 조건별 값을 없애고 그룹 밖에 둔 뒤, 기본값을 {"v":1,"rev":N,"flags":{...}} 로 넣는다.
//    - 새 기능은 모두 "off" 로 명시한다. 닫아 둔 page.* 는 반드시 그 상태를 적는다(빠지면 공개가 기본값이다).
//    - 읽을 수 있는 나머지 키는 그대로 옮긴다. 호환 미확인 새 버전이 이미 공개됐다면 off 로 바꾸기 전에 데이터 호환을 확인한다.
//    - N 은 마지막 정상 rev + 1. 상한에 걸렸거나 알 수 없으면 1 (앱은 rev 크기를 비교하지 않는다).
// 4. 게시 전 변경 내용이 이 파라미터 하나인지 확인하고, 충돌하면 강제하지 말고 1 부터 다시 한다.
// 5. 관리자 화면에서 '서버 값 확인'으로 새 rev 를 확인한 뒤 필요한 기능만 다시 연다.
import { HttpsError, onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import * as admin from "firebase-admin";
import {
  FEATURE_FLAG_SERVICE_ACCOUNT_ID, FeatureFlagError, guardRemoteConfig, handleFeatureFlagRequest, type TemplateLike,
} from "./adminFeatureFlagsCore";

/** 이 인스턴스가 실제로 쓰는 서비스 계정(Cloud Run 메타데이터 서버 조회). */
async function readRuntimeServiceAccountEmail(): Promise<string> {
  const response = await fetch(
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/email",
    { headers: { "Metadata-Flavor": "Google" }, signal: AbortSignal.timeout(3000) },
  );
  return response.ok ? response.text() : "";
}

/** 응답에는 원문 오류를 담지 않으므로, 거절된 IAM 권한을 찾을 수 있게 서버 로그에만 남긴다. */
function logRemoteConfigError(error: unknown): never {
  const { code, message } = error as { code?: string; message?: string };
  logger.error("remote config request failed", { code, reason: message });
  throw error;
}

export const adminSetFeatureFlags = onCall({
  region: "us-central1",
  maxInstances: 1,
  // "이름@" 은 배포 대상 프로젝트의 계정으로 풀린다.
  serviceAccount: `${FEATURE_FLAG_SERVICE_ACCOUNT_ID}@`,
}, async (request) => {
  try {
    const result = await handleFeatureFlagRequest(
      { uid: request.auth?.uid, origin: request.rawRequest.headers.origin, data: request.data },
      {
        enabledEnvironments: String(process.env.SORIDRAW_FEATURE_FLAG_ENABLED_ENVIRONMENTS || "")
          .split(",").map((item) => item.trim()).filter(Boolean),
        getUserData: async (uid) => (await admin.firestore().collection("users").doc(uid).get()).data(),
        ...guardRemoteConfig(process.env, readRuntimeServiceAccountEmail, () => ({
          getTemplate: async () => await admin.remoteConfig().getTemplate().catch(logRemoteConfigError) as unknown as TemplateLike,
          publishTemplate: (template) => admin.remoteConfig().publishTemplate(
            template as unknown as admin.remoteConfig.RemoteConfigTemplate,
          ).catch(logRemoteConfigError),
        })),
      },
    );
    if (request.data?.action === "publish") {
      logger.info("feature flags published", {
        uid: request.auth?.uid, environment: result.environment, rev: result.rev, changes: request.data.changes,
      });
    }
    return result;
  } catch (error) {
    if (error instanceof FeatureFlagError) throw new HttpsError(error.code, error.message);
    logger.error("feature flag request failed", { name: (error as Error)?.name });
    throw new HttpsError("internal", "요청을 처리하지 못했습니다.");
  }
});
