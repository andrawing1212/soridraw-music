# SORIDRAW — PREVIEW 기능의 PRODUCTION 수동 부분 이식·배포 기준

**현재 유효 기준:** 2026-12-06 KST  
**상위 문서:** AGENTS.md, DOCS/ENVIRONMENT_OPERATING_POLICY.md

## 목적
PREVIEW의 유효 기능과 UI를 정식앱에 안전하게 반영한다. 전체 브랜치 승격이 아니라 독립적으로 검증 가능한 작은 기능 단위로 이식한다.

## 기준 환경
- PREVIEW: 기능·UI·반응형 동작의 참조 원본.
- TEST: 온라인 PC·모바일 통합 검증 환경. 실제 Firebase/Auth/Firestore/RTDB/Storage와 Worker 자원이 PRODUCTION에서 분리된 것이 확인된 경우에만 데이터 쓰기 검증을 한다.
- PRODUCTION: 최종 서비스. soridraw.com 및 soridraw.web.app.
- 새 구현 기준은 최신 main이다. 실제 정식앱의 마지막 배포 태그/아티팩트와 main이 다를 수 있으므로 배포 직전 반드시 대조한다.

## 수동 부분 배포 절차
1. PREVIEW와 현재 정식앱의 차이, 컴포넌트·핸들러·서버 의존성을 확인한다.
2. 데이터·서버 의존성이 없는 독립 기능부터 최소 범위로 이식한다. PREVIEW 전체 CSS/브랜치/Hosting을 통째로 복제하지 않는다.
3. 변경 파일·호출 경로·기존 기능 영향 범위를 확인하고 관련 단위 검사, TypeScript, Vite build 및 필요한 회귀 검사를 수행한다. 기존 PASS는 변경 영향이 없으면 재사용한다.
4. TEST의 실제 연결 자원 격리를 확인한다. 격리가 확인되면 정확한 후보를 TEST에 적용해 PC·모바일 실기기와 기능 통합을 검증한다. 격리가 확인되지 않으면 TEST 로그인·쓰기·수정·삭제를 하지 않고, 읽기/로그아웃 화면 확인만 허용한다. 이 경우 통합 검증 PASS로 보고하지 않는다.
5. 현재 정식 Hosting의 live index/자산 해시, app version, Hosting release ID와 롤백 후보를 기록한다.
6. 디렉터의 명시 승인을 받은 뒤 기존 수동 Firebase Hosting 절차로 **Hosting만** 배포한다. 후보 SHA와 각 파일 해시가 검증되지 않거나 live 기준이 예상과 다르면 중단한다.
7. 배포 후 soridraw.com과 soridraw.web.app의 파일 동일성, 로그인/주요 화면, 대상 기능 및 PC·모바일 동작을 확인한다. 배포 후에만 가능한 실사용 검증은 사전 PASS와 구분해 PENDING으로 남긴다.
8. 실패 시 기록한 직전 Hosting artifact/release로 롤백하고 결과를 PR/Issue에 기록한다.

## 승인 경계
- 이 문서는 Hosting 부분 배포 원칙만 정의한다. Functions, RTDB Rules, Cloudflare Worker/DO, D1, R2, Firestore, Auth/App Check, 권한·보안, 사용자 원본 데이터 변경을 승인하지 않는다.
- PREVIEW와 PRODUCTION은 사용자 원본 데이터를 공유한다. 데이터 삭제·복사·대량수정·migration 및 공유 자원 변경은 별도 명시 승인이 필요하다.
- 정식 배포는 디렉터의 명시 승인 없이는 실행하지 않는다.
- APP738 direct-promotion workflow가 HOLD인 경우 해당 HOLD를 우회하거나 임의 해제하지 않는다. Hosting-only 수동 배포는 기존 승인된 수동 경로와 정확한 롤백 절차를 재사용하며, 서버 변경과 혼합하지 않는다.

## 개발 보류
- PREVIEW 자동 승격, PRODUCTION 역방향 PREVIEW 동기화, 새 배포 컨트롤러 등 복잡한 배포 자동화 신규 개발은 보류한다.
- 기존 수동 Hosting 배포와 검증된 롤백 절차를 재사용한다.