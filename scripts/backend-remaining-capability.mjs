import assert from 'node:assert/strict';
const project='soridraw-app-866a5',account='e1a30fc9ef497fda1d34f4ab3dc1da45';
assert(process.env.GITHUB_REPOSITORY==='andrawing1212/soridraw-music'&&process.env.GITHUB_REF==='refs/heads/main');
let failures=0;
async function req(label,url,token,body){try{const res=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(30000),...(body?{body:JSON.stringify(body)}:{})});const j=await res.json();if(!res.ok||j.success===false)throw Error('HTTP_'+res.status+'_'+(j.error?.status||j.errors?.map(x=>x.code).join('_')||'UNKNOWN'));console.log(label+'=PASS');return j;}catch(e){console.log(label+'='+e.message);failures++;return null;}}
const g=process.env.ACCESS_TOKEN,c=process.env.CF_TOKEN;
assert(g&&c);
if(process.env.CF_ONLY!=='1'){
const iam=await req('PROJECT_IAM_POLICY','https://cloudresourcemanager.googleapis.com/v1/projects/'+project+':getIamPolicy',g,{});
const sa='serviceAccount:91309780603-compute@developer.gserviceaccount.com';
if(iam){const roles=(iam.bindings||[]).filter(b=>b.members?.includes(sa)).map(b=>({role:b.role,conditional:!!b.condition}));console.log('BUILD_SERVICE_ACCOUNT_PROJECT_ROLES='+JSON.stringify(roles));}
const services=['cloudbuild.googleapis.com','artifactregistry.googleapis.com','run.googleapis.com'];
for(const s of services){const j=await req('SERVICE_'+s,'https://serviceusage.googleapis.com/v1/projects/91309780603/services/'+s,g);if(j)console.log('SERVICE_STATE_'+s+'='+j.state);}
const root='https://api.cloudflare.com/client/v4/accounts/'+account;
const d=await req('D1_QUERY_AUTH',root+'/d1/database/217ef5b1-5d80-4f7c-afc7-9e07eb05c06b/query',c,{sql:'SELECT 1 AS capability_probe',params:[]});
if(d){assert(d.result?.[0]?.results?.[0]?.capability_probe===1);console.log('D1_SQL_READ_EXECUTION=PASS');}
}
const t=await req('CF_USER_TOKEN_VERIFY','https://api.cloudflare.com/client/v4/user/tokens/verify',c);
if(t)console.log('CF_TOKEN_STATUS='+t.result?.status);
console.log('NO_PRODUCTION_DATA_WRITES; NO_FUNCTIONS_BUILD_OR_DEPLOY; NO_IAM_CHANGES');
if(failures)process.exitCode=1;
