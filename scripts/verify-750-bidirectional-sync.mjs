import assert from 'node:assert/strict';
import {assessApp750Sync} from './app750-bidirectional-sync-policy.mjs';
import {parseNameStatus,prepareApp750Sync} from './app750-bidirectional-sync-cli.mjs';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const A='a'.repeat(40),B='b'.repeat(40),C='c'.repeat(40);
const files=[{status:'M',path:'src/components/MusicCard.tsx'},{status:'A',path:'public/new-icon.svg'}];
const input={origin:'preview',sourceSha:A,sourceParentSha:B,sourceLiveHead:A,
 destinationSha:C,destinationLiveHead:C,parents:[B],changedFiles:files};
const plan=assessApp750Sync(input);
assert.equal(plan.status,'CODE_SYNC_PR_ONLY');
assert.equal(plan.destination,'production');
assert.equal(plan.productionDeployAuthorized,false);
assert.equal(plan.previewDeployAuthorized,false);
assert.equal(plan.fullBranchMergeAuthorized,false);
assert.equal(plan.branchName,'sync/app750-preview-aaaaaaaaaaaa');
const back=assessApp750Sync({...input,origin:'production'});
assert.equal(back.destination,'preview');
assert.equal(back.releaseOrder,'PREVIEW_VERIFICATION_THEN_PRODUCTION_GATED');
for(const [patch,reason] of [
 [{sourceLiveHead:C},'SOURCE_BRANCH_MOVED'],
 [{destinationLiveHead:A},'DESTINATION_BRANCH_MOVED'],
 [{parents:[B,C]},'NOT_EXACT_SINGLE_NONMERGE_COMMIT'],
 [{changedFiles:[]},'CHANGED_FILE_COUNT_OUT_OF_SCOPE'],
 [{changedFiles:[{status:'M',path:'.github/workflows/deploy.yml'}]},'PROTECTED_OR_UNSUPPORTED_CHANGE'],
 [{changedFiles:[{status:'M',path:'cloudflare/worker/index.js'}]},'PROTECTED_OR_UNSUPPORTED_CHANGE'],
 [{changedFiles:[{status:'M',path:'firebase.json'}]},'PROTECTED_OR_UNSUPPORTED_CHANGE'],
 [{changedFiles:[{status:'M',path:'.deploy/preview-app-release.trigger'}]},'PROTECTED_OR_UNSUPPORTED_CHANGE'],
 [{changedFiles:[{status:'M',path:'DOCS/CURRENT_RELEASE_STATE.md'}]},'PROTECTED_OR_UNSUPPORTED_CHANGE'],
 [{changedFiles:[{status:'M',path:'src/../../.env'}]},'PROTECTED_OR_UNSUPPORTED_CHANGE'],
 [{changedFiles:[{status:'R100',path:'src/New.tsx'}]},'PROTECTED_OR_UNSUPPORTED_CHANGE'],
 [{changedFiles:[{status:'M',path:'src/App.tsx'},{status:'M',path:'src/App.tsx'}]},'PROTECTED_OR_UNSUPPORTED_CHANGE'],
 ])assert.throws(()=>assessApp750Sync({...input,...patch}),new RegExp(reason));
assert.equal(assessApp750Sync({...input,changedFiles:[{status:'M',path:'src/services/follow.ts'}]}).requiresRuntimeCompatibilityCheck,true);
assert.equal(assessApp750Sync({...input,changedFiles:[{status:'D',path:'src/components/Old.tsx'}]}).requiresRuntimeCompatibilityCheck,true);
assert.deepEqual(parseNameStatus('M\0src/App.tsx\0A\0public/new.svg\0'),
 [{status:'M',path:'src/App.tsx'},{status:'A',path:'public/new.svg'}]);
assert.throws(()=>parseNameStatus('R100\0src/New.tsx\0'),/RENAMES_COPIES_TYPES_BLOCKED/);
const mockGit=(binary,args)=>{
 assert.equal(binary,'git');
 const action=args[0];
 if(action==='rev-parse')return args[1].endsWith('/preview')?A:C;
 if(action==='rev-list')return A+' '+B;
 if(action==='diff-tree')return 'M\0src/components/MusicCard.tsx\0A\0public/new-icon.svg\0';
 throw Error('DRY_RUN_MUST_NOT_WRITE: '+action);
};
const dry=prepareApp750Sync({origin:'preview',sourceSha:A,sourceParentSha:B,
 destinationSha:C,dryRun:true,git:mockGit});
assert.equal(dry.status,'CODE_SYNC_PR_ONLY');
assert.equal(dry.fileCount,2);
console.log('APP750_BIDIRECTIONAL_SOURCE_CHANGE_PR_PLAN=PASS');
console.log('APP750_NO_FULL_BRANCH_MERGE_NO_LIVE_DEPLOY=PASS');
console.log('APP750_PROTECTED_BACKEND_AND_STALE_HEAD_HOLD=PASS');

// Real but isolated local git-only rehearsal: no GitHub, Hosting,
// credentials or user data. It exercises the full cherry-pick + push flow.
const tmp=mkdtempSync(join(tmpdir(),'soridraw-app750-'));
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
try{
 const remote=join(tmp,'remote.git'),cwd=join(tmp,'work');
 git(tmp,'init','-q','--bare',remote);
 git(tmp,'clone','-q',remote,cwd);
 git(cwd,'config','user.name','CI QA');
 git(cwd,'config','user.email','qa@invalid');
 mkdirSync(join(cwd,'src','components'),{recursive:true});
 writeFileSync(join(cwd,'src','components','MusicCard.tsx'),'old card');
 git(cwd,'add','.');git(cwd,'commit','-qm','base');
 git(cwd,'branch','-M','preview');git(cwd,'push','-q','origin','preview');
 const parent=git(cwd,'rev-parse','HEAD');
 git(cwd,'branch','production',parent);git(cwd,'push','-q','origin','production');
 writeFileSync(join(cwd,'src','components','MusicCard.tsx'),'new card');
 git(cwd,'add','.');git(cwd,'commit','-qm','one-safe-ui-change');
 const source=git(cwd,'rev-parse','HEAD');
 git(cwd,'push','-q','origin','preview');
 git(cwd,'fetch','-q','origin','preview','production');
 const inRepo=(bin,args)=>execFileSync(bin,args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const physical=prepareApp750Sync({origin:'preview',sourceSha:source,
  sourceParentSha:parent,destinationSha:parent,git:inRepo});
 assert.equal(physical.createdCommit.length,40);
 assert.equal(git(cwd,'show',physical.createdCommit+':src/components/MusicCard.tsx'),'new card');
 assert.equal(git(cwd,'rev-parse',physical.createdCommit+'^'),parent);
 assert.equal(git(cwd,'ls-remote','--heads','origin',physical.branchName).length>0,true);
 assert.throws(()=>prepareApp750Sync({origin:'preview',sourceSha:source,
  sourceParentSha:parent,destinationSha:parent,git:inRepo}),
  /SYNC_BRANCH_ALREADY_EXISTS/);
 console.log('APP750_LOCAL_GIT_ONE_COMMIT_CHERRY_PICK_AND_NO_FORCE_PUSH=PASS');
}finally{rmSync(tmp,{recursive:true,force:true})}

const {verifyReverseReleaseProof}=await import('./app750-bidirectional-sync-policy.mjs');
const {latestProductionReceipt}=await import('./app750-bidirectional-sync-cli.mjs');
const receipt=(site,sourceSha)=>({site,sourceSha,version:'sites/'+site+'/versions/exact',release:'sites/'+site+'/channels/live/releases/1',filesSha256:'d'.repeat(64),configSha256:'e'.repeat(64),evidenceSha256:'f'.repeat(64)});
const pr=receipt('soridraw',A),pv=receipt('soridraw-preview',C);
const record={sha:B,state:{schema:1,phase:'idle',result:pv}};
const productionReceipt={sha:A,state:{schema:1,phase:'idle',productionResult:pr}};
const reverseArgs={sourceSha:A,destinationSha:C,record,productionReceipt,preview:pv,production:pr};
assert.equal(verifyReverseReleaseProof(reverseArgs).journalSha,B);
for(const patch of [{sourceSha:B},{destinationSha:B},{record:{...record,state:{...record.state,phase:'pending'}}},{production:{...pr,release:'sites/soridraw/releases/foreign'}},{preview:{...pv,configSha256:'0'.repeat(64)}},{productionReceipt:{...productionReceipt,state:{schema:1,phase:'idle'}}}]){
 assert.throws(()=>verifyReverseReleaseProof({...reverseArgs,...patch}),/REVERSE_LIVE_PROVENANCE_UNVERIFIED/);
}
const history=(_bin,args)=>args[0]==='rev-list'?B+' '+A:JSON.stringify(args.at(-1)===B?record.state:productionReceipt.state);
assert.deepEqual(latestProductionReceipt(record,history),productionReceipt);
assert.throws(()=>latestProductionReceipt(record,(_bin,args)=>args[0]==='rev-list'?B:JSON.stringify(record.state)),/REVERSE_PRODUCTION_RECEIPT_MISSING/);
const reverseGit=(bin,args)=>args[0]==='rev-parse'?(args[1].endsWith('/production')?A:C):mockGit(bin,args);
assert.throws(()=>prepareApp750Sync({origin:'production',sourceSha:A,sourceParentSha:B,destinationSha:C,dryRun:true,git:reverseGit}),/REVERSE_LIVE_PROVENANCE_REQUIRED/);
assert.equal(prepareApp750Sync({origin:'production',sourceSha:A,sourceParentSha:B,destinationSha:C,dryRun:true,git:reverseGit,reverseProof:verifyReverseReleaseProof(reverseArgs)}).destination,'preview');
console.log('APP750_REVERSE_EXACT_LIVE_PROVENANCE_AND_LEGACY_HOLD=PASS_SYNTHETIC');

// Real local Git rehearsal: a production-only delta is applied on top of
// unrelated newer PREVIEW content; conflicting same-path edits remain intact.
const revRoot=mkdtempSync(join(tmpdir(),'app750-reverse-'));
try{
 const remote=join(revRoot,'remote.git'),cwd=join(revRoot,'work');
 git(revRoot,'init','-q','--bare',remote);git(revRoot,'clone','-q',remote,cwd);
 git(cwd,'config','user.name','QA');git(cwd,'config','user.email','qa@invalid');
 mkdirSync(join(cwd,'src'),{recursive:true});
 writeFileSync(join(cwd,'src','card.tsx'),'original');
 git(cwd,'add','.');git(cwd,'commit','-qm','base');
 const base=git(cwd,'rev-parse','HEAD');
 git(cwd,'branch','-M','production');git(cwd,'push','-q','origin','production');
 git(cwd,'branch','preview',base);
 git(cwd,'branch','hosting-release-journal',base);git(cwd,'push','-q','origin','hosting-release-journal');
 writeFileSync(join(cwd,'src','card.tsx'),'production hotfix');
 git(cwd,'add','.');git(cwd,'commit','-qm','hotfix');
 const source=git(cwd,'rev-parse','HEAD');git(cwd,'push','-q','origin','production');
 git(cwd,'switch','preview');writeFileSync(join(cwd,'src','new-feature.tsx'),'unfinished preview');
 git(cwd,'add','.');git(cwd,'commit','-qm','preview feature');
 const dest=git(cwd,'rev-parse','HEAD');git(cwd,'push','-q','origin','preview');
 git(cwd,'fetch','-q','origin','production','preview');
 const repoGit=(bin,args)=>execFileSync(bin,args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const proof={sourceSha:source,destinationSha:dest,journalSha:base,productionReceiptSha:base};
 const out=prepareApp750Sync({origin:'production',sourceSha:source,sourceParentSha:base,destinationSha:dest,reverseProof:proof,git:repoGit});
 assert.equal(git(cwd,'show',out.createdCommit+':src/card.tsx'),'production hotfix');
 assert.equal(git(cwd,'show',out.createdCommit+':src/new-feature.tsx'),'unfinished preview');
 assert.equal(git(cwd,'rev-parse',out.createdCommit+'^'),dest);
 assert.equal(git(cwd,'ls-remote','origin','refs/heads/preview').split(/\s+/)[0],dest);
 assert.equal(git(cwd,'ls-remote','origin','refs/heads/production').split(/\s+/)[0],source);
 git(cwd,'switch','preview');writeFileSync(join(cwd,'src','card.tsx'),'newer preview edit');
 git(cwd,'add','.');git(cwd,'commit','-qm','conflicting preview edit');
 const conflict=git(cwd,'rev-parse','HEAD');git(cwd,'push','-q','origin','preview');git(cwd,'fetch','-q','origin','preview');
 assert.throws(()=>prepareApp750Sync({origin:'production',sourceSha:source,sourceParentSha:base,destinationSha:conflict,reverseProof:{...proof,destinationSha:conflict},git:repoGit}),/REVERSE_TARGET_PATH_DIVERGED/);
 assert.equal(git(cwd,'show',conflict+':src/card.tsx'),'newer preview edit');
 console.log('APP750_REVERSE_LOCAL_GIT_DELTA_PRESERVES_PREVIEW_AND_CONFLICT_HOLD=PASS');
}finally{rmSync(revRoot,{recursive:true,force:true})}
