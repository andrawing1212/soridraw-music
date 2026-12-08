# 431 정식 Functions 단독 생성 준비

Issue #1592의 431 준비 브랜치에서 사용한다. 현재 상태는 **HOLD**다. 기존 격리 compile/lock/load PASS는 Actions #47942273863에서 재사용한다.

## 로컬 아카이브

Node 22.2 이상인 Node 22에서 실행한다. exact-source는 971b666f078a310b79971da518b18a4fde4d26af를 LF로 체크아웃한 별도 디렉터리다. 아래 명령은 기존 PASS의 staged install과 export 검사를 반복하지 않고, 보관할 ZIP의 입력을 생성한다.

~~~sh
node scripts/prepare-431-production-isolated.mjs exact-source new-stage --archive-input-only
node scripts/431-production-archive.mjs new-stage publicationRelease431Production.zip
node scripts/verify-431-production-create-only.mjs new-stage publicationRelease431Production.zip
~~~

Windows의 npm 실행 경로가 필요한 경우 첫 명령을 `npm exec -- node scripts/prepare-431-production-isolated.mjs exact-source new-stage --archive-input-only`로 실행한다. ZIP은 다섯 파일만 포함한다. 체크인한 고정값은 파일별 SHA-256과 전체 ZIP SHA-256을 담는다.

## IAM 읽기 전용 검사

현재 활성 Google 로그인은 감사용이며, 기존 FIREBASE_SERVICE_ACCOUNT_SORIDRAW를 통해 발급한 발행 주체의 액세스 토큰은 배포 IAM 확인용이다. 실행 환경의 비밀 입력으로 각각 `SORIDRAW_431_AUDIT_TOKEN`, `SORIDRAW_431_DEPLOY_TOKEN`을 전달한다. 기존 인증 발급 경로에서 OAuth cloud-platform과 userinfo.email 범위를 사용한다.

~~~sh
node scripts/431-production-release-preflight.mjs --readonly-deploy-iam
node scripts/431-production-release-preflight.mjs --readonly-build-iam
~~~

첫 검사는 발행 주체, 프로젝트 수준 Functions 권한, 지정된 서비스 계정의 actAs, 고정 Secret 버전 메타데이터를 조회한다. 두 번째 검사는 현재 상위 조직이 없는 지정 프로젝트에서 deny 및 접근 경계, 빌드 계정과 Functions 서비스 에이전트의 프로젝트 역할, 지정 버킷의 객체 읽기, 이미지 저장소 pull/push, 로그 기록 및 Secret 버전 접근 정책을 확인한다. Policy Troubleshooter가 미사용 상태여서 해당 정책과 역할을 직접 읽는다. 요청 중 IAM 검사 POST는 읽기 전용이다. 조회 오류나 기준 변경이 있으면 HOLD다.

## 별도 승인 후 실행 경로

1. 별도로 승인된 작업에서만 고정 ZIP을 계획에 표시된 단일 소스 객체에 저장하고 실제 객체 generation을 기록한다. 최초 생성 조건 `ifGenerationMatch=0`으로 기존 객체를 보호한다. 이 준비 경로에는 업로더가 없다.
2. `node scripts/431-production-create-only.mjs --plan GENERATION`으로 생성 대상 및 요청 내용을 검토한다. 계획 다이제스트는 ZIP SHA-256, 저장소와 객체 이름 및 generation, 정확한 배포 요청 전체를 고정한다.
3. 디렉터가 정확한 계획을 승인하면 Issue #1592에 출력된 `APPROVE 431 CREATE ONLY <계획 SHA-256>` 한 줄을 새 댓글로 남긴다. 승인 댓글은 24시간 동안 유효하다.
4. 두 IAM 검사 PASS와 승인 댓글이 있는 경우 아래 명령을 사용한다. 기존 GitHub CLI 로그인으로 승인 댓글을 조회한다. 대상 Functions와 Cloud Run의 부재, 업로드된 해당 generation과 로컬의 정확한 ZIP 바이트를 검증한 뒤 Functions v2 create만 한 번 호출한다. 기존 이름은 API에서 ALREADY_EXISTS로 거절된다.

~~~sh
node scripts/431-production-create-only.mjs --create-approved GENERATION publicationRelease431Production.zip APPROVAL_COMMENT_ID
~~~

대상은 projects/soridraw-app-866a5/locations/asia-northeast3/functions/publicationRelease431Production 한 개다. 성공 시 대상 메타데이터, 같은 리전의 기존 함수들의 updateTime, 새 서비스의 공개 IAM 여부를 읽어 확인한다. 작업 실패 또는 시간 초과 시 출력된 operation과 대상을 조회하고 Worker 연결과 admission OFF를 유지한다. 자동 업데이트, 삭제 또는 재시도 경로는 없다.

이 승인으로 invoker IAM을 변경할 수 없다. 기존 HMAC 호출 계약을 이어야 한다면 새 Cloud Run 서비스 한 개의 roles/run.invoker 변경과 후속 호출 검증 범위를 별도로 승인받는다. Worker 연결, 실데이터 이벤트 또는 HMAC Secret 값 조회도 별도 범위다.

[Functions v2 create](https://docs.cloud.google.com/functions/docs/reference/rest/v2/projects.locations.functions/create) · [Cloud Build 빌드 자원](https://docs.cloud.google.com/functions/docs/building) · [Policy Troubleshooter](https://docs.cloud.google.com/iam/docs/troubleshoot-policies)
