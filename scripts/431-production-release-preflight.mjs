// Read-only IAM preflight and hard release hold. No deployment or IAM mutation.
import {execFileSync} from 'node:child_process';
import {readFileSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const project='soridraw-app-866a5',region='asia-northeast3',target='publicationRelease431Production';
const principal='github-action-1188157610@soridraw.iam.gserviceaccount.com';
const sa='91309780603-compute@developer.gserviceaccount.com';
const source='971b666f078a310b79971da518b18a4fde4d26af';
const files=['package.json','package-lock.json','lib/index.js','lib/explorePublicationReleaseEndpoint431.js','lib/explorePublicationRelease431.js'];
const stage=resolve(process.argv[2]||'.');
const manifest=JSON.parse(readFileSync(resolve(stage,'PREPARATION.json'),'utf8'));
if(manifest.source!==source||manifest.target!==target||manifest.runtimeServiceAccount!==sa||manifest.secretVersion!=='1'||manifest.releaseAllowed!==false||manifest.approval!==null||manifest.compiledArtifactProvenanceVerified!==true)throw Error('Invalid preparation or approval state');
if(Object.keys(manifest.files).sort().join(',')!==files.slice().sort().join(','))throw Error('Unexpected artifact files');
for(const file of files){
 const p=resolve(stage,file);
 if(!lstatSync(p).isFile()||createHash('sha256').update(readFileSync(p)).digest('hex')!==manifest.files[file])throw Error('Artifact drift '+file);
}
const plan={project,region,target,source,principal,buildServiceAccount:sa,runtimeServiceAccount:sa,secret:'SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET:1',runtime:'nodejs22',timeoutSeconds:15,memory:'256Mi',createOnly:true,invokerChangeAllowed:false,releaseAllowed:false};
console.log(JSON.stringify(plan,null,2));
if(process.argv[3]!=='--readonly-iam') {console.log('431_APPROVAL_HOLD');process.exit(0);}
const gc=(args)=>execFileSync('gcloud',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
if(gc(['auth','list','--filter=status:ACTIVE','--format=value(account)'])!==principal)throw Error('Wrong active identity');
const token=gc(['auth','print-access-token','--account='+principal]);
const request=async(url,body)=>{
 const res=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 if(!res.ok)throw Error('Read-only API request failed '+res.status);
 return res.json();
};
const base='https://cloudfunctions.googleapis.com/v2/projects/'+project+'/locations/'+region;
const inventory=await request(base+'/functions?pageSize=100');
if(inventory.nextPageToken)throw Error('Incomplete inventory');
if(!Array.isArray(inventory.functions)||inventory.functions.some(f=>f.name===base.replace('https://cloudfunctions.googleapis.com/v2/','')+'/functions/'+target))throw Error('Target exists or inventory unknown');
const candidate=inventory.functions.find(f=>f.name.endsWith('/publicationRelease431Candidate'));
if(!candidate||candidate.state!=='ACTIVE'||candidate.serviceConfig?.serviceAccountEmail!==sa)throw Error('Candidate configuration drift');
const permissions=['cloudfunctions.functions.create','cloudfunctions.functions.get','cloudfunctions.functions.list','cloudfunctions.functions.sourceCodeSet'];
const effective=await request('https://cloudresourcemanager.googleapis.com/v1/projects/'+project+':testIamPermissions',{permissions});
if(permissions.some(p=>!effective.permissions?.includes(p)))throw Error('Missing deployment permission');
const actAs=await request('https://iam.googleapis.com/v1/projects/'+project+'/serviceAccounts/'+sa+':testIamPermissions',{permissions:['iam.serviceAccounts.actAs']});
if(!actAs.permissions?.includes('iam.serviceAccounts.actAs'))throw Error('Missing actAs permission');
const secret=await request('https://secretmanager.googleapis.com/v1/projects/'+project+'/secrets/SORIDRAW_PRIVATE_BATCH416_HMAC_SECRET/versions/1');
if(secret.state!=='ENABLED')throw Error('Secret version not enabled');
console.log('431_READONLY_DEPLOY_PRINCIPAL_PREFLIGHT_PASS; BUILD_RESOURCE_IAM_AND_NEW_INVOKER_UNVERIFIED; APPROVAL_HOLD');
