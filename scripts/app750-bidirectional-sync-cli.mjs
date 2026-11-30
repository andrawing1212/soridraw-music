// APP750 source-to-target GitHub code handoff, invoked ONLY by the pinned
// owner-dispatched GitHub Actions workflow. Creates a reviewable PR; NO deploy.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {assessApp750Sync,verifyReverseReleaseProof} from './app750-bidirectional-sync-policy.mjs';
import {createHostingJournal} from './app738-hosting-writer-candidate.mjs';
import {createApp738HostingApi} from './app738-firebase-hosting-runtime.mjs';
const SHA=/^[0-9a-f]{40}$/;
const die=why=>{throw Error('APP750_PREPARE_HOLD_'+why)};
function run(bin,args,options={}){
  return execFileSync(bin,args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:30000,...options}).trim();
}
export function parseNameStatus(raw){
 const fields=raw.split('\0');if(fields.at(-1)==='')fields.pop();
 if(fields.length===0||fields.length%2!==0)die('DIFF_SHAPE');
 const files=[];
 for(let i=0;i<fields.length;i+=2){
  const status=fields[i],path=fields[i+1];
  // A rename/copy is deliberately not safe for automatic handoff.
  if(!['A','M','D'].includes(status))die('RENAMES_COPIES_TYPES_BLOCKED');
  files.push({status,path});
 }
 return files;
}
export function prepareApp750Sync({origin,sourceSha,sourceParentSha,destinationSha,
  dryRun=false,git=run,reverseProof}={}){
 for(const sha of [sourceSha,sourceParentSha,destinationSha])
  if(!SHA.test(sha||''))die('INVALID_SHA');
 if(!['preview','production'].includes(origin))die('INVALID_ORIGIN');
 const destination=origin==='preview'?'production':'preview';
 const sourceLiveHead=git('git',['rev-parse','refs/remotes/origin/'+origin]);
 const destinationLiveHead=git('git',['rev-parse','refs/remotes/origin/'+destination]);
 const parents=git('git',['rev-list','--parents','-n','1',sourceSha]).split(' ').slice(1);
 const diff=git('git',['diff-tree','--no-commit-id','--root','-r','--name-status','-z',sourceSha]);
 const changedFiles=parseNameStatus(diff);
 const policy=assessApp750Sync({origin,sourceSha,sourceParentSha,
  sourceLiveHead,destinationSha,destinationLiveHead,parents,changedFiles});
 if(origin==='production'){
  if(reverseProof?.sourceSha!==sourceSha||reverseProof?.destinationSha!==destinationSha||
    !SHA.test(reverseProof?.journalSha||'')||!SHA.test(reverseProof?.productionReceiptSha||''))die('REVERSE_LIVE_PROVENANCE_REQUIRED');
 }
 if(dryRun)return policy;
 // On reverse handoff reject any same-path divergence. Never silently
 // resolve a conflict or overwrite PREVIEW's newer version/config.
 if(origin==='production'){
  for(const {path} of changedFiles){
   if(path==='public/app-version.json')die('REVERSE_VERSION_REQUIRES_REVIEW');
   const entry=commit=>git('git',['ls-tree',commit,'--',path]);
   if(entry(sourceParentSha)!==entry(destinationSha))die('REVERSE_TARGET_PATH_DIVERGED');
   for(const commit of [sourceParentSha,sourceSha]){
    const row=entry(commit);
    if(row&&!/^100(644|755) blob [0-9a-f]{40}\t/.test(row))die('REVERSE_NONREGULAR_FILE');
   }
  }
 }
 const branch=policy.branchName;
 // Never update an existing branch or overwrite an existing PR.
 if(git('git',['ls-remote','--heads','origin',branch]))die('SYNC_BRANCH_ALREADY_EXISTS');
 git('git',['switch','--detach',destinationSha]);
 git('git',['switch','-c',branch]);
 git('git',['-c','core.hooksPath=/dev/null','cherry-pick','--no-commit',sourceSha]);
 const staged=parseNameStatus(git('git',['diff','--cached','--name-status','-z']));
 if(JSON.stringify(staged.sort((a,b)=>a.path.localeCompare(b.path)))!==
   JSON.stringify(changedFiles.sort((a,b)=>a.path.localeCompare(b.path))))
   die('CHERRY_PICK_CHANGED_FILE_SCOPE');
 const sha=git('git',['rev-parse','HEAD']);
 if(sha!==destinationSha)die('DESTINATION_DRIFT_BEFORE_COMMIT');
 const live=branch=>git('git',['ls-remote','origin','refs/heads/'+branch]).split(/\s+/)[0];
 if(live(origin)!==sourceSha||live(destination)!==destinationSha)
   die('REMOTE_SOURCE_OR_TARGET_MOVED_BEFORE_PUSH');
 if(origin==='production'&&live('hosting-release-journal')!==reverseProof.journalSha)die('REVERSE_JOURNAL_MOVED');
 git('git',['config','user.name','soridraw-release-bot']);
 git('git',['config','user.email','release-bot@soridraw.invalid']);
 git('git',['-c','core.hooksPath=/dev/null','commit','-m',
   'sync(APP750): '+origin+' '+sourceSha.slice(0,12)+' -> '+destination]);
 // Race-safe: push only the new nonexisting branch (no --force).
 git('git',['push','origin','refs/heads/'+branch+':refs/heads/'+branch]);
 return {...policy,createdCommit:git('git',['rev-parse','HEAD']),prHead:branch,...(reverseProof?{reverseProof}:{})};
}
// Read the latest production receipt, not an arbitrary matching historical
// receipt. PREVIEW commits may omit productionResult, so walk the append-only
// first-parent journal. A missing receipt (including legacy releases) is HOLD.
export function latestProductionReceipt(record,git=run){
 if(record?.state?.schema!==1||record.state.phase!=='idle'||!SHA.test(record.sha||''))die('REVERSE_JOURNAL_NOT_IDLE');
 const commits=git('git',['rev-list','--first-parent','--max-count=256',record.sha]).split(/\s+/);
 if(commits[0]!==record.sha)die('REVERSE_JOURNAL_HISTORY');
 for(const sha of commits){
  if(!SHA.test(sha))die('REVERSE_JOURNAL_HISTORY');
  const state=JSON.parse(git('git',['show','-s','--format=%B',sha]));
  if(state.schema!==1)die('REVERSE_JOURNAL_HISTORY');
  if(state.phase==='idle'&&Object.hasOwn(state,'productionResult'))return {sha,state};
 }
 die('REVERSE_PRODUCTION_RECEIPT_MISSING');
}
async function readReverseProof(sourceSha,destinationSha){
 const journal=createHostingJournal({cwd:process.cwd()}),record=journal.read();
 const productionReceipt=latestProductionReceipt(record);
 const api=createApp738HostingApi(process.env.FIREBASE_ACCESS_TOKEN||'');
 const [preview,production]=await Promise.all([api.snapshotLive('soridraw-preview'),api.snapshotLive('soridraw')]);
 if(journal.read().sha!==record.sha)die('REVERSE_JOURNAL_MOVED');
 return verifyReverseReleaseProof({sourceSha,destinationSha,record,productionReceipt,preview,production});
}
async function main(){
 const [origin,sourceSha,sourceParentSha,destinationSha]=process.argv.slice(2);
 if(!origin||!sourceSha||!sourceParentSha||!destinationSha)die('ARGUMENTS_REQUIRED');
 if(process.env.GITHUB_REPOSITORY!=='andrawing1212/soridraw-music'||
   process.env.GITHUB_ACTOR!==process.env.GITHUB_REPOSITORY_OWNER)
   die('OWNER_ONLY');
 const reverseProof=origin==='production'?await readReverseProof(sourceSha,destinationSha):undefined;
 const result=prepareApp750Sync({origin,sourceSha,sourceParentSha,destinationSha,reverseProof,
   dryRun:process.env.APP750_DRY_RUN==='1'});
 if(process.env.GITHUB_OUTPUT){
   writeFileSync(process.env.GITHUB_OUTPUT,'branch='+result.branchName+'\norigin='+origin+'\ndestination='+result.destination+'\n'+
     (reverseProof?'reverse_journal='+reverseProof.journalSha+'\nproduction_receipt='+reverseProof.productionReceiptSha+'\n':''),{flag:'a'});
 }
 console.log(JSON.stringify(result));
}
if(process.argv[1]?.endsWith('/app750-bidirectional-sync-cli.mjs')){
 main().catch(e=>{console.error(String(e?.message||e).replace(/Bearer \S+/g,'Bearer [REDACTED]'));process.exitCode=2});
}
