# `adminSetFeatureFlags` 전용 실행 서비스 계정 (#1603)

상태: **코드 지정만 완료. 계정·역할은 만들지 않았고 권한도 부여하지 않았다.** 아래 생성·부여·배포는 각각 별도 승인 대상이다.

## 1. 계정 이름

저장소에서 확인한 기존 기준은 `soridraw-[qa-]<용도>-<역할>`이다.
예: `soridraw-hosting-reader`, `soridraw-hosting-writer`, `soridraw-qa-gh-deployer`, 실행 계정은 `soridraw-qa-app518-runtime`.

| 후보 | 판단 |
|---|---|
| `soridraw-flags-runtime` | **권장, 현재 코드 값.** 실행 계정의 `-runtime` 기준과 같고 용도가 드러난다 |
| `soridraw-feature-flags-runtime` | 의미는 더 분명하지만 30자로 ID 길이 상한이다 |
| `soridraw-flags-publisher` | 동작은 드러나지만 기존 실행 계정 기준과 다르다 |

- 다른 이름으로 정하면 `functions/src/adminFeatureFlagsCore.ts`의 `FEATURE_FLAG_SERVICE_ACCOUNT_ID`와 `functions/scripts/test-admin-feature-flags-endpoint.cjs`의 기대값을 바꾼다. 계정 ID는 만든 뒤 바꿀 수 없으므로 생성 전에 확정한다.
- 계정은 함수를 배포할 Firebase 프로젝트에 만든다. 코드의 `이름@`은 배포 대상 프로젝트의 이메일로 풀린다.
- 운영에 같은 이름의 계정이 이미 있는지는 조회하지 않았다(미확인).

## 2. 기본 계정 fallback 금지

| 상황 | 결과 |
|---|---|
| 계정을 만들지 않고 배포 | 지정한 계정이 없으므로 배포 실패 예상(실제 배포로는 미검증) |
| 배포 계정에 `actAs` 없음 | 배포 실패 예상(실제 배포로는 미검증) |
| 코드에서 지정이 빠지거나 바뀜 | 배포 명세 시험 실패 |
| 그래도 기본 계정이나 다른 계정으로 실행됨 | 함수가 실제 실행 계정을 확인해 `failed-precondition`으로 거절. Remote Config 호출 0 |
| 실행 계정을 확인할 수 없음 | 위와 같이 거절 |

이 확인은 로그인·환경·마스터 검사 뒤, Remote Config 호출 직전에 한다. 그 전의 사용자 문서 읽기 1회는 막지 않는다.

**한계**: 확인하는 것은 Cloud Run에 연결된 계정이지, SDK가 실제로 쓰는 자격 증명이 아니다. 배포 환경에 `GOOGLE_APPLICATION_CREDENTIALS`가 있으면 SDK는 그 자격 증명 파일을 먼저 쓰므로, 확인을 통과한 뒤 다른 계정으로 호출할 수 있다. 배포 권한자가 환경 변수와 파일을 함께 넣어야 생기며 요청자가 만들 수는 없다. 현재 Functions 코드에는 이 설정이 없다. 코드로 막지 않으므로 배포할 때마다 이 변수와 키 파일이 없는지 확인한다(4장 2단계).

## 3. 권한

프로젝트 단위 사용자 지정 역할 1개에 아래 권한만 담아 전용 계정에 부여한다. 역할 ID 후보: `soridrawFlagsRuntime`.

| 권한 | 쓰는 곳 | 근거 |
|---|---|---|
| `cloudconfig.configs.get` | 템플릿 조회 | [Remote Config 권한](https://docs.cloud.google.com/iam/docs/roles-permissions/cloudconfig) |
| `cloudconfig.configs.update` | 템플릿 게시 | 위와 같음 |
| `datastore.entities.get` | `users/{uid}` 문서 1개 읽기 | [Firestore IAM](https://docs.cloud.google.com/firestore/native/docs/security/iam) |

### 승인된 3개로 시작한다

- **`serviceusage.services.use`: 실제 호출 미확인, 현재 승인 대상 아님.** 운영 검증(4장 3단계) 중 필요하다고 확인되면 그때 별도 승인을 받는다.
  - 잠금 버전 `firebase-admin` 12.7.0은 앱 옵션에 `projectId`가 있을 때만 `x-goog-user-project` 헤더를 붙인다. 현재 진입점 `functions/src/index.ts`는 `initializeApp`에 `databaseURL`만 넘기며, 인자를 넘기면 SDK가 `FIREBASE_CONFIG`를 읽지 않으므로 **이 헤더가 붙지 않는다.**
  - 격리 배포 패키지의 진입 파일이 인자 없이 초기화하거나 `projectId`를 넘기면 헤더가 붙을 수 있다. [공식 문서](https://docs.cloud.google.com/docs/quotas/set-quota-project)는 이 헤더를 쓰는 주체에게 이 권한을 요구한다. 격리 패키지도 현재 진입점과 같은 방식으로 초기화한다.
- [Firebase 권한 문서](https://firebase.google.com/docs/projects/iam/permissions)는 사용자 지정 역할에 `firebase.projects.get`, `resourcemanager.projects.get` 등 공통 권한도 넣으라고 안내한다. 이 함수가 부르는 API에 실제로 필요한지는 미확인이라 미리 넣지 않는다.
- 위 3개는 [공식 지원표](https://docs.cloud.google.com/iam/docs/custom-roles-permissions-support)에서 사용자 지정 역할에 `SUPPORTED`다.

### 쓰지 않는 것

- Owner, Editor, Firebase Admin, `roles/cloudconfig.admin`, `roles/datastore.user`, 서비스 계정 키 파일.
- `datastore.entities.list`·`create`·`update`·`delete`. 컬렉션 조회와 DB 쓰기가 없다.

`datastore.entities.get`과 `cloudconfig.*`는 프로젝트 단위다. 전용 계정도 모든 문서를 ID로 읽을 수 있고, preview와 production 파라미터를 권한으로 나눌 수 없다. 이 구분은 함수 코드가 맡는다.

## 4. 검증 계획 (모두 별도 승인 후)

승인 환경 변수가 비어 있으면 함수가 IAM 호출 전에 거절하므로, 권한이 충분한지는 3단계부터만 알 수 있다.

1. **생성 전(읽기 전용)**: 계정·역할 이름 중복 확인.
2. **생성·첫 배포**: 역할과 계정 생성 → 배포 계정에 이 계정에 한한 `iam.serviceAccounts.actAs` 부여 → 승인 환경을 비운 채 함수 1개 배포. 확인할 것:
   - 역할의 권한이 승인된 목록과 정확히 같고, 계정에 다른 역할과 키가 없다.
   - 배포된 함수의 `serviceConfig.serviceAccountEmail`이 전용 계정이다. 다르면 중단하고 함수를 제거한다.
   - 배포 패키지에 키 파일이 없고, 함수 환경 변수에 `GOOGLE_APPLICATION_CREDENTIALS`가 없다. 있으면 중단한다. 승인 환경을 넣어 재배포할 때도 다시 확인한다.
   - 배포 패키지의 `initializeApp`이 `projectId` 없이 초기화한다(3장).
   - 마스터 요청도 거절된다.
3. **조회 확인**: 승인 환경에 `production`을 넣어 재배포하고, 마스터가 게시 없이 '서버 값 확인'만 한다.
   - 성공하면 `cloudconfig.configs.get`과 `datastore.entities.get`이 충분하다.
   - 권한 오류면 함수 로그의 `remote config request failed`(원격 설정)를 보고(사용자 문서 읽기 실패는 `feature flag request failed`에 오류 종류만 남는다) **거절된 권한 이름을 확인**하고 그 권한 하나만 추가 승인을 요청한다. 넓은 역할로 우회하지 않는다. IAM 반영에는 몇 분이 걸릴 수 있다.
4. **게시 확인**: 별도 승인된 값 1건을 게시할 때 `cloudconfig.configs.update`를 확인한다. 권한 확인만을 위한 게시는 하지 않는다.
5. **과다 권한 확인**: IAM 정책 분석기로 이 계정의 권한이 승인 목록뿐인지, 계정을 가장할 수 있는 주체가 배포 계정뿐인지 확인한다.

## 5. 되돌리기

승인 환경을 비워 재배포하거나, 전용 계정의 역할 부여를 회수하면 이후 조회·게시가 거절된다. **이미 게시된 값은 꺼지지 않는다.** 값을 닫으려면 권한을 회수하기 전에 `off`를 게시하거나 `functions/src/adminFeatureFlags.ts` 상단의 콘솔 복구 절차를 쓴다.
