// Offline candidate QA: no live Worker requests or user tokens. The only
// network GETs are immutable version source retrieval in the workflow.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {patchPinnedAuthCore,patchCanonicalAuth,HELPER} from './lib/patch-internal-auth-no-d1-20261130.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const pinHashes=[
 'bfc1f195228e8fbcb6ed12270315c06b9d58d61c29e860de3f4c1eadda95316c',
 'a1671fa71c1314ff018cb2baa0d6c334b87fdebc0673f69757993f5c57defc7c'
];
const [previewPath,prodPath,basePath,entryPath]=process.argv.slice(2);
assert.ok(previewPath&&prodPath&&basePath&&entryPath,'EXACT_INPUTS_REQUIRED');
const folder=mkdtempSync(join(tmpdir(),'soridraw-auth-candidate-'));
function syntax(name,s){
 const p=join(folder,name);writeFileSync(p,s);
 execFileSync(process.execPath,['--check',p],{stdio:'pipe'});
}
function validator(source){
 const start=source.indexOf('async function validateExploreAuth307(');
 const end=source.indexOf('\n}',start);
 assert.ok(start>=0&&end>start);
 return source.slice(start,end+2);
}
function publicRoute(source){
 const anchor=source.match(/if\s*\(url\.pathname\s*===\s*["']\/auth-test["']\s*&&\s*request\.method\s*===\s*["']POST["']\)/);
 assert.ok(anchor,'PUBLIC_AUTH_TEST_ANCHOR');
 const i=anchor.index;
 const j=source.indexOf('\n    }',i);
 assert.ok(j>i);
 const block=source.slice(i,j+6);
 assert.ok(block.includes('enforceUserRateLimit')&&block.includes('verifyFirebaseIdToken')&&block.includes('verifyFirebaseAppCheck'));
 return block;
}
async function testBoundary(candidate){
 const body=validator(candidate);
 assert.ok(!body.includes('/auth-test')&&!body.includes('baseWorker.fetch'));
 const calls={preauth:0,verify:0,edge:[],db:0,r2:0,do:0};
 let rejectPre=false, rejectAuth=false, uid='test-actor-A';
 const context=vm.createContext({
  Request,Response,Headers,JSON,
  ALLOWED_ORIGINS:new Set(['https://preview.soridraw.com','https://soridraw.com']),
  enforcePreAuthBurstLimit(){calls.preauth++;if(rejectPre)throw Error('burst');},
  async requireExploreAuth(req){
   calls.verify++;
   if(rejectAuth||req.headers.get('Authorization')!=='Bearer fixture-id'||req.headers.get('X-Firebase-AppCheck')!=='fixture-app')throw Error('token');
   return {uid,idToken:'fixture-id',appCheckToken:'fixture-app'};
  },
  curationHeaders307:()=>({'Content-Type':'application/json','Cache-Control':'no-store'})
 });
 const fn=vm.runInContext(HELPER+'\n'+body+'\nvalidateExploreAuth307',context);
 const deny=()=>{throw Error('storage called');};
 let outcome=true, failEdge=false;
 const env={
  get DB(){calls.db++;return deny();},get RATE_DB(){calls.db++;return deny();},
  get PROFILE_MEDIA(){calls.r2++;return deny();},
  get EXPLORE_LIKE_BATCH_SCHEDULER(){calls.do++;return deny();},
  LIKE_RATE_LIMITER:{async limit({key}){calls.edge.push(key);if(failEdge)throw Error('edge');return {success:outcome};}}
 };
 const req=(origin='https://soridraw.com',auth='Bearer fixture-id',app='fixture-app')=>new Request('https://worker.invalid/v1/me/notifications/inbox',{headers:{Origin:origin,Authorization:auth,'X-Firebase-AppCheck':app,'X-Soridraw-Internal-Auth':'true'}});
 const success=await fn(req(),env,{});
 assert.equal(success.ok,true);assert.equal(success.uid,uid);assert.equal(success.idToken,'fixture-id');assert.equal(success.appCheckToken,'fixture-app');
 assert.deepEqual(calls.edge,['auth-internal-20261130:test-actor-A']);
 assert.equal((await fn(req('https://preview.soridraw.com'),env,{})).ok,true);
 uid='test-actor-B';
 assert.equal((await fn(req(),env,{})).uid,uid);
 assert.equal(calls.edge.at(-1),'auth-internal-20261130:test-actor-B');
 const before=calls.edge.length;
 const denied=async(request,e=env,status=401)=>{
  const x=await fn(request,e,{});assert.equal(x.ok,false);assert.equal(x.response.status,status);
  const json=await x.response.json();assert.equal(json.error.code,'AUTHENTICATION_REQUIRED');
 };
 await denied(req('https://foreign.invalid'),env,403);
 await denied(req('https://soridraw.com',''),env);
 await denied(req('https://soridraw.com','Bearer fixture-id',''),env);
 rejectAuth=true;await denied(req());rejectAuth=false;
 rejectPre=true;await denied(req());rejectPre=false;
 assert.equal(calls.edge.length,before,'invalid identity must not consume UID quota');
 outcome=false;await denied(req());outcome=true;
 failEdge=true;await denied(req());failEdge=false;
 await denied(req(),{});
 await denied(req(),{LIKE_RATE_LIMITER:{limit:async()=>({})}});
 uid='';await denied(req());
 assert.equal(calls.db,0);assert.equal(calls.r2,0);assert.equal(calls.do,0);
 assert.ok(calls.preauth>0&&calls.verify>0);
 // The helper does not pretend the edge policy is globally identical.
 return {authStorageD1:0,authStorageR2:0,authStorageDO:0,distinctUidKey:true,missingLimiterDenied:true,invalidTokensDenied:true,foreignOriginDenied:true,preAuthGuardRetained:true};
}
try {
 const results=[];
 for(const [i,path] of [previewPath,prodPath].entries()){
  const source=readFileSync(path,'utf8');assert.equal(hash(source),pinHashes[i],'BASE_PIN');
  const out=patchPinnedAuthCore(source);
  assert.equal(publicRoute(out),publicRoute(source),'PUBLIC_AUTH_QUOTA_CHANGED');
  assert.ok(source.includes('authTest: 30')&&out.includes('authTest: 30'));
  assert.ok(source.includes('RATE_LIMIT_WINDOW_MS = 10 * 60 * 1e3'));
  assert.ok(out.includes("key: 'like:'")||out.includes("key: 'like:' +"));
  syntax(i===0?'preview-candidate.mjs':'prod-candidate.mjs',out);
  results.push({environment:i===0?'preview':'production',oldHash:hash(source),candidateHash:hash(out),...await testBoundary(out)});
 }
 const base=readFileSync(basePath,'utf8'),entry=readFileSync(entryPath,'utf8');
 const canonical=patchCanonicalAuth(base,entry);
 assert.equal(publicRoute(canonical.base),publicRoute(base));
 syntax('canonical-base.mjs',canonical.base);syntax('canonical-entry.mjs',canonical.entry);
 assert.ok(canonical.entry.includes('import baseWorker, {verifyInternalExploreAuth20261130}'));
 await testBoundary(canonical.entry);
 console.log(JSON.stringify({kind:'INTERNAL_AUTH_D1_FREE_SOURCE_CANDIDATE',results,canonicalSourceSyntax:true,publicAuthQuotaUnchanged:true,existingLikeLimiterKeyUnchanged:true,oldInternalQuota:'30/600s shared DB',proposedInternalQuota:'existing 60/60s per-location Edge + existing IP preauth guard; distinct UID key',quotaEquivalent:false,actualCryptoVerificationReused:true,syntheticBoundaryOnly:true,liveAuthenticatedOperationCostMeasured:false,sharedBackendActivationApproved:false,productionDeploymentApproved:false},null,2));
 console.log('INTERNAL_AUTH_SOURCE_CANDIDATE=PASS; POLICY_CHANGE_REVIEW_REQUIRED; DEPLOY=0');
} finally {rmSync(folder,{recursive:true,force:true});}
