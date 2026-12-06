set -euo pipefail
test "$GITHUB_REPOSITORY" = andrawing1212/soridraw-music
test "$GITHUB_REF" = refs/heads/main
p=soridraw-app-866a5
region=us-central1
fn="capability-update-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
[[ "$fn" =~ ^capability-update-[0-9]+-[0-9]+$ ]]
mkdir -p "$RUNNER_TEMP/update-probe"
cd "$RUNNER_TEMP/update-probe"
if gcloud functions describe "$fn" --gen2 --region="$region" --project="$p" >before.txt 2>before.err; then exit 1; fi
grep -Eqi 'NOT_FOUND|not found|does not exist' before.err
cleanup(){
 if gcloud functions describe "$fn" --gen2 --region="$region" --project="$p" --format='value(name)' >owned.txt 2>cleanup.err; then
   grep -Fxq "projects/$p/locations/$region/functions/$fn" owned.txt
   gcloud functions delete "$fn" --gen2 --region="$region" --project="$p" --quiet
   echo TEMP_FUNCTION_DELETE=PASS
 elif ! grep -Eqi 'NOT_FOUND|not found|does not exist' cleanup.err; then cat cleanup.err; return 1; fi
}
trap cleanup EXIT
printf '%s\n' '{"name":"private-update-probe","version":"1.0.0","main":"index.js","dependencies":{"@google-cloud/functions-framework":"3.4.6"}}' >package.json
deploy(){
 gcloud functions deploy "$fn" --gen2 --project="$p" --region="$region" --runtime=nodejs22 --source=. --entry-point=probe --trigger-http --no-allow-unauthenticated --min-instances=0 --max-instances=1 --memory=256Mi --timeout=10s --service-account=91309780603-compute@developer.gserviceaccount.com --build-service-account="projects/$p/serviceAccounts/91309780603-compute@developer.gserviceaccount.com" --quiet
 gcloud functions describe "$fn" --gen2 --region="$region" --project="$p" --format=json >"$1.json"
 gcloud run services get-iam-policy "$fn" --region="$region" --project="$p" --format=json >policy.json
 python3 -c 'import json; d=json.load(open("policy.json")); assert not any(m in ("allUsers","allAuthenticatedUsers") for b in d.get("bindings",[]) for m in b.get("members",[]))'
}
printf '%s\n' 'exports.probe=(req,res)=>res.status(200).send("synthetic A");' >index.js
cp index.js "$RUNNER_TEMP/probe-A.js"
deploy a
printf '%s\n' 'exports.probe=(req,res)=>res.status(200).send("synthetic B");' >index.js
deploy b
cp "$RUNNER_TEMP/probe-A.js" index.js
deploy restored
python3 - <<'PY'
import json
a,b,c=[json.load(open(x+'.json')) for x in ('a','b','restored')]
assert all(x['state']=='ACTIVE' for x in (a,b,c))
r=[x['serviceConfig']['revision'] for x in (a,b,c)]
assert len(set(r))==3,r
print('FUNCTION_UPDATE=PASS')
print('FUNCTION_REDEPLOY_ORIGINAL_SOURCE=PASS')
PY
cleanup
trap - EXIT
