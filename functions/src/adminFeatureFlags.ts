// Feature Flag 저장·게시 callable (#1603 PR5). 규칙은 adminFeatureFlagsCore.ts.
// 호출당 비용: users/{uid} 읽기 1회 + Remote Config 템플릿 조회(게시 시 게시 1회). DB 쓰기·리스너 없음.
// 배포·게시는 별도 승인. SORIDRAW_FEATURE_FLAG_ENABLED_ENVIRONMENTS 가 없으면 모든 환경을 거절한다.
import { HttpsError, onCall } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import * as admin from "firebase-admin";
import { FeatureFlagError, handleFeatureFlagRequest, type TemplateLike } from "./adminFeatureFlagsCore";

export const adminSetFeatureFlags = onCall({ region: "us-central1", maxInstances: 1 }, async (request) => {
  try {
    const result = await handleFeatureFlagRequest(
      { uid: request.auth?.uid, origin: request.rawRequest.headers.origin, data: request.data },
      {
        enabledEnvironments: String(process.env.SORIDRAW_FEATURE_FLAG_ENABLED_ENVIRONMENTS || "")
          .split(",").map((item) => item.trim()).filter(Boolean),
        getUserData: async (uid) => (await admin.firestore().collection("users").doc(uid).get()).data(),
        getTemplate: async () => await admin.remoteConfig().getTemplate() as unknown as TemplateLike,
        publishTemplate: (template) => admin.remoteConfig().publishTemplate(
          template as unknown as admin.remoteConfig.RemoteConfigTemplate,
        ),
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
