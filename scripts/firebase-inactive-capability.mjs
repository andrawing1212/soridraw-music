import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const token=process.env.ACCESS_TOKEN, project='soridraw-app-866a5';
assert(token&&process.env.GITHUB_REF==='refs/heads/main'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music');
const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
async function api(label,url,body){const res=await fetch(url,{method:body?'POST':'GET',headers,redirect:'error',signal:AbortSignal.timeout(60000),...(body?{body:JSON.stringify(body)}:{})});const data=await res.json();if(!res.ok)throw Error(label+'_HTTP_'+res.status+'_'+(data.error?.status||'UNKNOWN'));console.log(label+'=PASS');return data;}
const froot='https://cloudfunctions.googleapis.com/v2/projects/'+project;
const rules='https://firebaserules.googleapis.com/v1/projects/'+project;
const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
let failed=0;
async function check(label,fn){try{await fn()}catch(e){failed++;console.error(label+'='+e.message);}}
await check('FUNCTIONS_SOURCE',async()=>{
 const before=await api('FUNCTIONS_ACTIVE_METADATA',froot+'/locations/us-central1/functions/getSunoApiKeyStatus');
 const b=before.buildConfig||{},s=before.serviceConfig||{};
 console.log('FUNCTIONS_BUILD_IDENTITY='+JSON.stringify({buildServiceAccount:b.serviceAccount||null,runtimeServiceAccount:s.serviceAccountEmail||null,runtime:b.runtime||null}));
 const result=await api('FUNCTIONS_GENERATE_UPLOAD_URL',froot+'/locations/us-central1/functions:generateUploadUrl',{});
 assert(typeof result.uploadUrl==='string'&&result.uploadUrl.startsWith('https://')&&result.storageSource);
 // This is a temporary staging URL only; never output it or update a live function.
 const after=await api('FUNCTIONS_ACTIVE_METADATA_AFTER',froot+'/locations/us-central1/functions/getSunoApiKeyStatus');
 assert.equal(hash(after),hash(before),'LIVE_FUNCTION_DRIFT');
 console.log('FUNCTIONS_SOURCE_UPLOAD_AUTH=PASS; LIVE_FUNCTION_UNCHANGED');
});
await check('FIRESTORE_RULES',async()=>{
 const before=await api('FIRESTORE_ACTIVE_RELEASE',rules+'/releases/cloud.firestore');
 assert(before.rulesetName?.startsWith('projects/'+project+'/rulesets/'));
 const source=await api('FIRESTORE_ACTIVE_RULESET','https://firebaserules.googleapis.com/v1/'+before.rulesetName);
 assert(Array.isArray(source.source?.files)&&source.source.files.length);
 // Test exact active source without creating or releasing any ruleset.
 const result=await api('FIRESTORE_RULES_COMPILE',rules+':test',{source:source.source});
 const issues=result.issues||[];assert(!issues.some(x=>x.severity==='ERROR'),'RULES_COMPILE_ERROR');
 const after=await api('FIRESTORE_RELEASE_AFTER',rules+'/releases/cloud.firestore');
 assert.equal(hash(after),hash(before),'LIVE_RULES_DRIFT');
 console.log('FIRESTORE_ACTIVE_RULES_COMPILE=PASS; NO_RELEASE_CHANGE');
});
await check('RTDB_RULES',async()=>{
 const url='https://soridraw-app-866a5-default-rtdb.firebaseio.com/.settings/rules.json';
 const current=await api('RTDB_ACTIVE_RULES_READ',url);
 assert(current.rules&&typeof current.rules==='object');
 console.log('RTDB_ACTIVE_RULES_JSON=PASS; WRITE_NOT_TESTED');
});
if(failed)process.exitCode=1;
