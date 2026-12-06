#!/usr/bin/env bash
# 2단계: Firebase 함수 publicationRelease431Production(asia-northeast3) 단일 함수 배포.
# Candidate(publicationRelease431Candidate)를 만든 preview 워크플로
# (.github/workflows/publication-signal-preview-release-431.yml @ preview)와 같은 격리 방식이다.
#
#  - 소스: preview 고정 SHA 4032e48 (Candidate 라이브 소스 = APP1526 함수 소스 업데이트 기준과 동일)
#  - 빌드: functions 정식 파이프라인 그대로(npm run build → prebuild: apply-*.cjs + build-secured-index.cjs + … → tsc)
#  - 배포 패키지: 빌드 결과 중 431 모듈 2개만 복사한 격리 패키지. export는 publicationRelease431Production 1개뿐.
#    (전체 securedIndex에는 48개 라이브 함수와 이 프로젝트에 없는 Stage420 secret 파라미터가 섞여 있어 사용하지 않는다.)
#  - 배포 명령: firebase deploy --only functions:publicationRelease431Production (Rules·Hosting·다른 함수 없음)
#  - 증명: 배포 전후 gcloud functions list 비교 → 정확히 +1개, 나머지 모든 함수 updateTime 동일
#
# 동작(각각 독립 실행):
#   build    고정 소스 추출·빌드·검증·격리 패키지 생성만(클라우드 접근 없음)
#   plan     (기본) 고정 소스 추출·빌드·검증·격리 패키지 생성·사전 확인. 배포 없음. Firebase 읽기만.
#   deploy   plan 전체 + 단일 함수 배포 + 영향 0 증명        S1_APPROVAL=DEPLOY_431_PRODUCTION_FUNCTION
#   verify   (읽기 전용) 함수 상태·secret·음성 서명 검사
#   rollback 이 함수 1개만 삭제(먼저 Worker endpoint를 되돌린 뒤)  S1_APPROVAL=DELETE_431_PRODUCTION_FUNCTION
#
# 필요: git, node 22, npm, gcloud(인증), npx firebase-tools@15.30.1(인증). Windows는 Git Bash.
set -euo pipefail

ACTION="${1:-plan}"
PROJECT=soridraw-app-866a5
REGION=asia-northeast3
FUNCTION_NAME=publicationRelease431Production
SECRET_NAME=SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET
SOURCE_SHA=4032e48fa7f1bdb2669f946c410cc8d440af5841
FIREBASE_TOOLS=firebase-tools@15.30.1
URL="https://${REGION}-${PROJECT}.cloudfunctions.net/${FUNCTION_NAME}"
REPO_ROOT="$(git rev-parse --show-toplevel)"
WORK="${S1_WORK_DIR:-$(mktemp -d "${TMPDIR:-/tmp}/soridraw-s1-431-XXXXXX")}"
mkdir -p "$WORK"
WORK="$(cd "$WORK" && pwd)"
echo "[S1 431fn] action=$ACTION work=$WORK"

need_approval() {
  if [ "${S1_APPROVAL:-}" != "$1" ]; then
    echo "승인 문구 불일치: S1_APPROVAL=$1 이 필요합니다." >&2
    exit 10
  fi
}

functions_snapshot() { # $1 = 출력 파일
  gcloud functions list --project "$PROJECT" --format=json > "$1"
  node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log("[S1 431fn] functions="+r.length)' "$1"
}

negative_probe() {
  local get post
  get="$(curl -s -o /dev/null -w '%{http_code}' -X GET "$URL")"
  post="$(curl -s -w '\n%{http_code}' -X POST "$URL" -H 'Content-Type: application/json' \
    -H "X-Soridraw-431-Publication-Signature: $(printf '0%.0s' $(seq 1 64))" --data '{}')"
  echo "[S1 431fn] GET=$get POST=$(echo "$post" | tail -1) body=$(echo "$post" | head -1)"
  test "$get" = 405
  test "$(echo "$post" | tail -1)" = 403
  echo "$post" | head -1 | grep -q '431_PUBLICATION_RELEASE_BAD_SIGNATURE'
  echo 'S1_431_FUNCTION_SIGNATURE_GATE=PASS'
}

build_isolated() {
  # 1) 고정 소스 추출(작업 폴더/공유 git 설정을 건드리지 않도록 git archive 사용)
  git -C "$REPO_ROOT" fetch -q origin "$SOURCE_SHA" 2>/dev/null || true
  git -C "$REPO_ROOT" cat-file -e "${SOURCE_SHA}^{commit}"
  rm -rf "$WORK/src" && mkdir -p "$WORK/src"
  git -C "$REPO_ROOT" archive "$SOURCE_SHA" | tar -x -C "$WORK/src"
  cd "$WORK/src"
  grep -q 'export const publicationRelease431Production=makePublicationRelease431();' functions/src/explorePublicationReleaseEndpoint431.ts

  # 2) 정식 빌드 파이프라인(prebuild → build-secured-index.cjs 포함) 그대로 실행
  # 루트 의존성은 검증 스크립트의 typescript만 쓴다. Node 22/npm 10(CI 기준)에서는 npm ci가 통과한다.
  # npm 11은 lockfile의 플랫폼 선택 의존성 검사로 실패하므로, lock에 고정된 typescript만 따로 설치한다.
  if ! npm ci --no-audit --no-fund; then
    local tsv
    tsv="$(node -p "require('./package-lock.json').packages['node_modules/typescript'].version")"
    echo "[S1 431fn] 루트 npm ci 실패 → typescript@$tsv 만 격리 설치"
    npm install --prefix "$WORK/tsroot" --no-audit --no-fund "typescript@$tsv"
    mkdir -p node_modules && rm -rf node_modules/typescript
    cp -r "$WORK/tsroot/node_modules/typescript" node_modules/typescript
  fi
  npm --prefix functions ci --no-audit --no-fund
  npm --prefix functions run build
  test -s functions/lib/securedIndex.js
  node scripts/verify-431-server-publication-signal.mjs
  node scripts/verify-432-publication-live-delta.mjs
  node scripts/verify-433-publication-audit-fixes.mjs
  node scripts/verify-434-publication-signal-version-order.mjs

  # 3) 격리 패키지: 431 모듈 2개 + 단일 export index + 고정 의존성
  local stage=".production-publication431-functions"
  rm -rf "$stage" && mkdir -p "$stage/lib"
  for module in explorePublicationReleaseEndpoint431 explorePublicationRelease431; do
    test -s "functions/lib/$module.js"
    cp "functions/lib/$module.js" "$stage/lib/$module.js"
    cmp "functions/lib/$module.js" "$stage/lib/$module.js"
  done
  node - "$stage/package.json" <<'NODE'
const fs=require('node:fs');
const lock=JSON.parse(fs.readFileSync('functions/package-lock.json','utf8'));
const exact=(name)=>{const v=lock.packages?.['node_modules/'+name]?.version;
  if(!/^\d+\.\d+\.\d+$/.test(String(v||'')))throw Error('431_PINNED_DEPENDENCY_MISSING '+name);return v;};
fs.writeFileSync(process.argv[2],JSON.stringify({name:'soridraw-production-publication431',private:true,
  main:'lib/index.js',engines:{node:'22'},
  dependencies:{'firebase-admin':exact('firebase-admin'),'firebase-functions':exact('firebase-functions')}},null,2)+'\n');
NODE
  cat > "$stage/lib/index.js" <<'NODE'
'use strict';
const admin=require('firebase-admin');
admin.initializeApp({databaseURL:'https://soridraw-app-866a5-default-rtdb.firebaseio.com'});
const entry=require('./explorePublicationReleaseEndpoint431');
exports.publicationRelease431Production=entry.publicationRelease431Production;
if(Object.keys(exports).join(',')!=='publicationRelease431Production')throw Error('431_EXACT_SINGLE_EXPORT_DRIFT');
NODE
  printf '{"functions":{"source":"%s"}}\n' "$stage" > production.publication431.firebase.json
  if grep -Fl 'SORIDRAW_LIKE_GUARD_HMAC_V1_SECRET' "$stage"/lib/*.js; then
    echo '431_UNRELATED_STAGE420_SECRET_DETECTED'; exit 43
  fi
  npm install --prefix "$stage" --omit=dev --no-audit --no-fund --ignore-scripts
  node -e '
const e=require("./.production-publication431-functions/lib/index.js");
if(Object.keys(e).join(",")!=="publicationRelease431Production"||typeof e.publicationRelease431Production!=="function")
  throw Error("431_EXACT_SINGLE_EXPORT_INVALID");
console.log("S1_431_EXACT_SINGLE_EXPORT=PASS");'
  sha256sum "$stage"/lib/*.js | tee "$WORK/isolated-modules.sha256"
}

preflight() {
  gcloud secrets describe "$SECRET_NAME" --project "$PROJECT" --format='value(name)' >/dev/null
  echo "S1_431_SECRET_EXISTS=PASS ($SECRET_NAME, 값은 읽지 않음)"
  functions_snapshot "$WORK/functions-before.json"
  if gcloud functions describe "$FUNCTION_NAME" --gen2 --region "$REGION" --project "$PROJECT" \
      --format=json > "$WORK/existing.json" 2>"$WORK/existing.err"; then
    echo "S1_431_FUNCTION_ALREADY_EXISTS=STOP (이미 존재. 소스 갱신은 이 스크립트 범위 밖)"; exit 41
  fi
  grep -Eiq 'NOT_FOUND|not found|does not exist' "$WORK/existing.err" || { cat "$WORK/existing.err" >&2; exit 42; }
  echo 'S1_431_INITIAL_CREATE_PREFLIGHT=PASS'
}

prove_delta() {
  functions_snapshot "$WORK/functions-after.json"
  node - "$WORK/functions-before.json" "$WORK/functions-after.json" "$FUNCTION_NAME" "$SECRET_NAME" <<'NODE'
const fs=require('fs');
const [before,after]=[2,3].map(i=>JSON.parse(fs.readFileSync(process.argv[i],'utf8')));
const target=process.argv[4],secret=process.argv[5];
const key=r=>String(r?.name||'');
const b=new Map(before.map(r=>[key(r),r])),a=new Map(after.map(r=>[key(r),r]));
const rows=after.filter(r=>key(r).endsWith('/'+target));
if(rows.length!==1)throw Error('431_TARGET_FUNCTION_COUNT_INVALID');
const f=rows[0];
if(f.state!=='ACTIVE'||f.buildConfig?.runtime!=='nodejs22'||
   !f.serviceConfig?.secretEnvironmentVariables?.some(x=>String(x.secret||'').includes(secret)))
  throw Error('431_TARGET_FUNCTION_POLICY_INVALID');
if(before.some(r=>key(r).endsWith('/'+target)))throw Error('431_TARGET_WAS_NOT_INITIAL_CREATE');
for(const [name,row] of b){
  const next=a.get(name);
  if(!next)throw Error('431_UNRELATED_FUNCTION_REMOVED '+name);
  if(String(row.updateTime||'')!==String(next.updateTime||''))throw Error('431_UNRELATED_FUNCTION_CHANGED '+name);
}
if(after.length!==before.length+1)throw Error('431_FUNCTION_INVENTORY_DELTA_INVALID');
console.log('S1_431_ONLY_APPROVED_FUNCTION_CHANGED=PASS before='+before.length+' after='+after.length);
NODE
}

case "$ACTION" in
  build)
    build_isolated
    echo 'S1_431_FUNCTION_BUILD=PASS (클라우드 접근 없음)'
    ;;
  plan)
    build_isolated
    preflight
    echo "S1_431_FUNCTION_PLAN=READY (배포하지 않음). 배포: S1_APPROVAL=DEPLOY_431_PRODUCTION_FUNCTION S1_WORK_DIR=$WORK bash ops/server-s1/30-functions-431-production.sh deploy"
    ;;
  deploy)
    need_approval DEPLOY_431_PRODUCTION_FUNCTION
    build_isolated
    preflight
    cd "$WORK/src"
    npx --yes "$FIREBASE_TOOLS" deploy --project "$PROJECT" \
      --config production.publication431.firebase.json \
      --only "functions:$FUNCTION_NAME" --non-interactive
    prove_delta
    negative_probe
    echo 'S1_431_PRODUCTION_FUNCTION_DEPLOY=PASS (Rules·Hosting·Worker·D1·사용자 데이터 변경 없음)'
    ;;
  verify)
    gcloud functions describe "$FUNCTION_NAME" --gen2 --region "$REGION" --project "$PROJECT" \
      --format='json(state,updateTime,buildConfig.runtime,buildConfig.entryPoint,serviceConfig.secretEnvironmentVariables,serviceConfig.uri)'
    negative_probe
    ;;
  rollback)
    need_approval DELETE_431_PRODUCTION_FUNCTION
    functions_snapshot "$WORK/functions-before-delete.json"
    npx --yes "$FIREBASE_TOOLS" functions:delete "$FUNCTION_NAME" --region "$REGION" --project "$PROJECT" --force
    functions_snapshot "$WORK/functions-after-delete.json"
    echo 'S1_431_PRODUCTION_FUNCTION_DELETED (다른 함수 수는 -1만 변해야 함)'
    ;;
  *) echo "알 수 없는 동작: $ACTION" >&2; exit 2 ;;
esac
