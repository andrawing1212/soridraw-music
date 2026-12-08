// APP511 controller journal: reuse APP738's append-only Git CAS pattern.
// No CLI, credential creation, ref creation, provider calls or activation.
// The caller must independently verify dedicated ref protection and authority.
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {journalGitEnvironment511} from './app511-journal-auth.mjs';
import {assertExclusiveJournal431,assertJournalBinding511,journal431,journalRulesetIds511,legacyJournal511,selectJournal511} from './app511-journal-profile.mjs';
const ORIGIN='https://github.com/andrawing1212/soridraw-music';
const EMPTY='4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const SHA=/^[a-f0-9]{40}$/,HEX=/^[a-f0-9]{64}$/,UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const need=(ok,reason)=>{if(!ok)throw Error('APP511_JOURNAL_HOLD_'+reason);};
export function createWorkerJournal511({cwd,sourceSha,planDigest,genesisSha,fixtureOrigin,pushToken,profileId,journalRef,readExclusiveAuthority}={}){
 need(typeof cwd==='string'&&cwd&&SHA.test(sourceSha)&&HEX.test(planDigest)&&SHA.test(genesisSha),'PINS');
 const profile=selectJournal511(profileId);
 const isNew=profile.id===journal431.id,ref=journalRef??profile.ref;
 assertJournalBinding511(profile,ref,sourceSha,planDigest);
 if(isNew){
  journalRulesetIds511(profile);
  need(typeof readExclusiveAuthority==='function','EXCLUSIVE_AUTHORITY');
 }
 const auth=network=>journalGitEnvironment511({fixture:fixtureOrigin!==undefined,token:pushToken,network});
 const git=(args,input)=>{
  const env=auth(['ls-remote','fetch','push'].includes(args[0]));
  try{return execFileSync('git',args,{cwd,input,encoding:'utf8',timeout:20000,stdio:[input===undefined?'ignore':'pipe','pipe','pipe'],env}).trim();}
  catch{throw Error('APP511_JOURNAL_HOLD_GIT_'+args[0]);}
 };
 const origin=git(['remote','get-url','origin']),push=git(['remote','get-url','--push','origin']);
 need(origin===push&&(fixtureOrigin===undefined?[ORIGIN,ORIGIN+'.git'].includes(origin):origin===fixtureOrigin&&origin.startsWith('/')),'ORIGIN');
 // Fail before network access when the dedicated App token is absent.
 auth(true);
 const pin={schema:511,kind:'worker-transition-journal',sourceSha,planDigest};
 if(isNew)pin.journalRef=ref;
 const samePin=x=>x?.schema===pin.schema&&x.kind===pin.kind&&x.sourceSha===sourceSha&&x.planDigest===planDigest&&x.journalRef===pin.journalRef;
 function remote(target=ref){
  const a=git(['ls-remote','--exit-code','origin',target]).split(/\s+/);
  need(a.length===2&&SHA.test(a[0])&&a[1]===target,'REF');return a[0];
 }
 function at(sha){
  need(git(['rev-parse',sha+'^{tree}'])===EMPTY,'TREE');
  const x=JSON.parse(git(['show','-s','--format=%B',sha]));
  need(samePin(x),'STATE_PIN');
  if(sha===genesisSha)need(x.state===null&&git(['rev-list','--parents','-n','1',sha])===sha,'GENESIS');
  else need(x.state&&UUID.test(x.state.attempt)&&x.state.planDigest===planDigest&&Number.isSafeInteger(x.state.revision)&&x.state.revision>=0&&UUID.test(x.nonce)&&git(['rev-list','--parents','-n','1',sha]).split(/\s+/).length===2,'STATE');
  return x.state;
 }
 function read(){
  const sha=remote();git(['fetch','--no-tags','origin',sha]);
  git(['merge-base','--is-ancestor',genesisSha,sha]);at(genesisSha);
  const state=at(sha);need(remote()===sha,'READ_DRIFT');return {sha,state};
 }
 async function exclusive(attempt){
  if(!isNew)return;
  const leases=await readExclusiveAuthority({attempt,ref,planDigest});
  assertExclusiveJournal431(leases,attempt);
  need(remote(legacyJournal511.ref)===profile.legacyGenesis,'LEGACY_HEAD');
 }
 return {
  async readJournal(attempt){need(UUID.test(attempt),'ATTEMPT');await exclusive(attempt);const {state}=read();need(!state||state.attempt===attempt,'OTHER_ATTEMPT');return state;},
  async compareAndSwapJournal(attempt,expected,next){
   need(UUID.test(attempt)&&next?.attempt===attempt&&next.planDigest===planDigest&&Number.isSafeInteger(next.revision)&&next.revision>=0,'NEXT');
   await exclusive(attempt);
   const before=read(),old=before.state;
   if(old&&old.attempt!==attempt|| (old?.revision??null)!==expected)return false;
   need(next.revision===(expected===null?0:expected+1),'REVISION');
   need(!old||(!old.everOnIntent||next.everOnIntent===true)&&(!old.fenceId||next.fenceId===old.fenceId)&&(!old.legacyHandoffDigest||next.legacyHandoffDigest===old.legacyHandoffDigest),'SAFETY_REGRESSION');
   need(expected!==null||next.everOnIntent===false&&next.pending===null&&next.phase==='OFF'&&next.status==='PENDING_APPROVAL','INITIAL_STATE');
   const record=JSON.stringify({...pin,state:next,nonce:randomUUID()});need(Buffer.byteLength(record)<=65536,'RECORD_LIMIT');
   const child=git(['-c','user.name=APP511 journal','-c','user.email=app511@invalid.local','commit-tree',EMPTY,'-p',before.sha],record+'\n');
   await exclusive(attempt);
   need(SHA.test(child)&&child!==before.sha&&remote()===before.sha,'APPEND_DRIFT');
   // Normal non-force fast-forward push. Protected ref must prohibit deletion
   // and rewind. A sibling or ambiguous acknowledgement stops the controller.
   try{git(['push','--porcelain','origin',child+':'+ref]);}catch{throw Error('APP511_JOURNAL_HOLD_PUSH_UNCERTAIN');}
   const after=read();need(after.sha===child&&JSON.stringify(after.state)===JSON.stringify(next),'ACK');return true;
  }
 };
}
