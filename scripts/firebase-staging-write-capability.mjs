import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const token=process.env.ACCESS_TOKEN, project='soridraw-app-866a5';
assert(token&&process.env.GITHUB_REF==='refs/heads/main'&&process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music');
const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
async function api(label,url,body,method=body?'POST':'GET'){const res=await fetch(url,{method,headers,redirect:'error',signal:AbortSignal.timeout(60000),...(body?{body:JSON.stringify(body)}:{})});const data=await res.json();if(!res.ok)throw Error(label+'_HTTP_'+res.status+'_'+(data.error?.status||'UNKNOWN'));console.log(label+'=PASS');return data;}
const froot='https://cloudfunctions.googleapis.com/v2/projects/'+project;
const rules='https://firebaserules.googleapis.com/v1/projects/'+project;
const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
let failed=0;
async function check(label,fn){try{await fn()}catch(e){failed++;console.error(label+'='+e.message);}}
await check('FUNCTIONS_STAGING',async()=>{
 const path=froot+'/locations/us-central1/functions/getSunoApiKeyStatus';
 const before=await api('FUNCTIONS_METADATA_BEFORE',path);
 const result=await api('FUNCTIONS_GENERATE_UPLOAD_URL',froot+'/locations/us-central1/functions:generateUploadUrl',{});
 const u=new URL(result.uploadUrl);assert(u.protocol==='https:'&&(u.hostname==='storage.googleapis.com'||u.hostname.endsWith('.storage.googleapis.com')));
 const zip=readFileSync(process.env.PROBE_ZIP);assert(zip.length>0&&zip.length<100000);
 const put=await fetch(u,{method:'PUT',headers:{'Content-Type':'application/zip','x-goog-content-length-range':'0,104857600'},body:zip,redirect:'error',signal:AbortSignal.timeout(60000)});
 assert(put.ok,'FUNCTIONS_SOURCE_PUT_HTTP_'+put.status);
 console.log('FUNCTIONS_SOURCE_PUT=PASS; SYNTHETIC_ARCHIVE_ONLY; NO_BUILD_OR_DEPLOY');
 assert.equal(hash(await api('FUNCTIONS_METADATA_AFTER',path)),hash(before),'LIVE_FUNCTION_DRIFT');
});
await check('FIRESTORE_STAGING',async()=>{
 const path=rules+'/releases/cloud.firestore';
 const before=await api('FIRESTORE_RELEASE_BEFORE',path);
 assert(before.rulesetName?.startsWith('projects/'+project+'/rulesets/'));
 const active=await api('FIRESTORE_SOURCE','https://firebaserules.googleapis.com/v1/'+before.rulesetName);
 assert(Array.isArray(active.source?.files)&&active.source.files.length);
 const created=await api('FIRESTORE_INACTIVE_RULESET_CREATE',rules+'/rulesets',{source:active.source});
 assert(created.name?.startsWith('projects/'+project+'/rulesets/'));
 console.log('FIRESTORE_INACTIVE_RULESET='+created.name);
 assert.equal(hash(await api('FIRESTORE_RELEASE_AFTER',path)),hash(before),'LIVE_RULES_DRIFT');
 console.log('FIRESTORE_ACTIVE_RELEASE_UNCHANGED=PASS');
});
if(failed)process.exitCode=1;
