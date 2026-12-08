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

## 승인 신뢰 경계

GitHub 소유자 계정은 에이전트도 사용할 수 있다. Issue 댓글은 실행 이력용이다. 생성기는 댓글과 함께 디렉터가 별도로 관리하는 Ed25519 개인 키로 만든 서명을 요구한다. 개인 키와 서명 환경은 디렉터만 관리한다. 에이전트는 승인 댓글 작성, 대리 서명, 임의 공개 키 등록, 운영 실행을 하지 않는다.

현재 운영 공개 키는 미등록 상태로 생성 모드가 즉시 HOLD된다. 실제 실행에 앞서 디렉터가 별도로 직접 인증한 채널에서 공개 키의 SPKI SHA-256 지문을 LEAD에게 전달한다. LEAD는 해당 지문과 공개 키를 대조하고 공개 키만 실행 소스에 고정한 리비전을 독립 검토에 올린다. 실행자는 독립 검토를 통과한 정확한 리비전을 사용한다. CLI 입력·환경 변수·Issue 댓글을 통한 공개 키 재정의 경로는 없다.

## 별도 승인 후 실행 경로

1. 별도로 승인된 작업에서만 고정 ZIP을 계획에 표시된 단일 소스 객체에 저장하고 실제 객체 generation을 기록한다. 최초 생성 조건 `ifGenerationMatch=0`으로 기존 객체를 보호한다.
2. `node scripts/431-production-create-only.mjs --plan GENERATION`으로 생성 대상 및 요청을 출력한다. 계획 다이제스트에는 ZIP SHA-256, 버킷·객체·generation, 정확한 배포 요청이 포함된다.
3. LEAD가 별도 인증 채널에서 디렉터 본인의 정확한 계획 승인을 확인한다. 디렉터가 직접 Issue #1592에 출력된 `APPROVE 431 CREATE ONLY <계획 SHA-256>` 한 줄을 새 댓글로 남긴다. 디렉터는 아래 명령으로 고정된 계획과 댓글 ID의 승인 메시지를 생성하고 개인 키를 관리하는 별도 환경에서 서명한다. 서명 파일과 댓글은 발행 시각부터 24시간 동안 함께 검증된다.

~~~sh
node scripts/431-production-create-only.mjs --approval-message GENERATION COMMENT_ID > approval-message.txt
openssl pkeyutl -sign -rawin -inkey DIRECTOR_ED25519_PRIVATE_KEY.pem -in approval-message.txt -out approval.sig
~~~

4. 디렉터 또는 지정 실행자가 승인된 리비전과 기존 인증을 사용해 아래 명령을 시행한다. 실행기는 두 IAM 검사, 대상 Functions와 Cloud Run의 부재, 정확한 generation의 ZIP 해시를 확인한다. Issue 기록과 독립 서명을 다시 검증한 후 Functions v2 create를 한 번 호출한다. 기존 이름은 API에서 ALREADY_EXISTS로 거절된다.

~~~sh
node scripts/431-production-create-only.mjs --create-approved GENERATION publicationRelease431Production.zip COMMENT_ID approval.sig
~~~

대상은 projects/soridraw-app-866a5/locations/asia-northeast3/functions/publicationRelease431Production 한 개다. 생성 완료 후 함수의 `buildConfig.source.storageSource` 또는 `buildConfig.sourceProvenance.resolvedStorageSource`가 승인 계획의 버킷·객체·generation 전체와 일치해야 한다. 두 응답 필드 사이에 충돌이 있거나 정확한 generation이 누락되면 검증을 중단한다. Google이 다른 관리 소스 위치만 반환해도 동일하게 중단한다. 대상 메타데이터, 기존 리전 함수의 updateTime 및 새 서비스의 공개 IAM도 확인한다. 실패나 시간 초과에는 출력된 operation을 확인하고 Worker 연결과 admission OFF를 유지한다. 자동 업데이트·삭제·재시도는 없다.

이 승인으로 invoker IAM을 변경할 수 없다. 기존 HMAC 호출 계약을 이어야 한다면 새 Cloud Run 서비스 한 개의 roles/run.invoker 변경과 후속 호출 검증 범위를 별도로 승인받는다. Worker 연결, 실데이터 이벤트 또는 HMAC Secret 값 조회도 별도 범위다.

[Functions v2 create](https://docs.cloud.google.com/functions/docs/reference/rest/v2/projects.locations.functions/create) · [Cloud Build 빌드 자원](https://docs.cloud.google.com/functions/docs/building) · [Policy Troubleshooter](https://docs.cloud.google.com/iam/docs/troubleshoot-policies)
