// Source-only candidate. The live entry point is restricted to an approved main workflow.
import {execFileSync} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync,mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {assertPinnedPlan511} from './app511-release-pin.mjs';
import {journalGitEnvironment511} from './app511-journal-auth.mjs';
import {createWorkerJournal511} from './app511-worker-journal.mjs';
import {assertEvidenceCommit511,assertVisibleRules511,assertEvidenceRecord511,TRUST_CONFIRM} from './app511-admin-evidence.mjs';
import {journal431,journalRulesetIds511,legacyJournal511,selectJournal511} from './app511-journal-profile.mjs';
export const REPO='andrawing1212/soridraw-music',REF=legacyJournal511.ref;
export const SOURCE=legacyJournal511.source,DIGEST=legacyJournal511.digest;
const EMPTY='4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const SHA=/^[a-f0-9]{40}$/,need=(ok,why)=>{if(!ok)throw Error('APP511_INIT_HOLD_'+why);};
export function assertInitContext511(e){
 const profile=selectJournal511(e.APP511_JOURNAL_PROFILE);
 journalRulesetIds511(profile);
 need(e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REPOSITORY_ID==='1188157610'&&e.GITHUB_REPOSITORY_OWNER_ID==='268937716','REPO');
 need(e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&e.GITHUB_ACTOR_ID==='268937716'&&e.GITHUB_RUN_ATTEMPT==='1','ACTOR_REF');
 need(e.GITHUB_WORKFLOW_REF===REPO+'/.github/workflows/'+profile.workflow+'@refs/heads/main','WORKFLOW');
 need(SHA.test(e.GITHUB_WORKFLOW_SHA||'')&&e.GITHUB_SHA===e.GITHUB_WORKFLOW_SHA&&e.APP511_APPROVED_MAIN===e.GITHUB_SHA,'APPROVED_MAIN');
 need(e.APP511_APPROVED_PLAN===profile.digest&&e.APP511_CONFIRM===TRUST_CONFIRM&&SHA.test(e.APP511_APPROVED_CODE||'')&&/^[a-f0-9]{64}$/.test(e.APP511_APPROVED_EVIDENCE||''),'APPROVAL');
 if(profile.id===journal431.id)need(SHA.test(e.APP511_APPROVED_GENESIS??''),'APPROVED_GENESIS');
 return profile;
}
export function assertRules511(protect,writer){
 const exact=(r,id)=>r?.id===id&&r.enforcement==='active'&&JSON.stringify(r.conditions?.ref_name?.include)===JSON.stringify([REF])&&JSON.stringify(r.conditions?.ref_name?.exclude)==='[]';
 const types=r=>r.rules?.map(x=>x.type).sort().join(',');
 need(exact(protect,28754646)&&types(protect)==='deletion,non_fast_forward'&&Array.isArray(protect.bypass_actors)&&protect.bypass_actors.length===0,'PROTECTION');
 need(exact(writer,28758248)&&types(writer)==='update'&&writer.bypass_actors?.length===1&&writer.bypass_actors[0].actor_type==='Integration'&&writer.bypass_actors[0].actor_id===6059763&&writer.bypass_actors[0].bypass_mode==='always','WRITER');
}
export function genesisRecord511(){return {schema:511,kind:'worker-transition-journal',sourceSha:SOURCE,planDigest:DIGEST,state:null,nonce:randomUUID()};}
function verifyPlan(profile){
 const bytes=readFileSync(new URL('./'+profile.planPath,import.meta.url));
 need(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')===profile.planBlob,'PLAN_BLOB');
 const r=JSON.parse(bytes);need(r.digest===profile.digest&&r.plan?.sourceSha===profile.source&&r.plan.releaseAllowed===false&&r.plan.approval===null,'PLAN');
 assertPinnedPlan511(r.plan,r.digest);
}
export function assertEffectiveJournalRules431(effective,profile=journal431){
 const [protectionId,writerId]=journalRulesetIds511(profile);
 const expected=['creation:'+writerId,'deletion:'+protectionId,'non_fast_forward:'+protectionId,'update:'+writerId].sort();
 need(Array.isArray(effective)&&JSON.stringify(effective.map(r=>r.type+':'+r.ruleset_id).sort())===JSON.stringify(expected),'EFFECTIVE_RULES');
}
async function preflight(e,expectedGenesis=null){
 const profile=assertInitContext511(e),refPath=profile.ref.slice('refs/'.length);
 const isNew=profile.id===journal431.id;
 const [protectionId,writerId]=journalRulesetIds511(profile);
 verifyPlan(profile);
 need(typeof e.APP511_READ_TOKEN==='string'&&e.APP511_READ_TOKEN.length>20,'READ_TOKEN');
 const get=async(path,absent=false)=>{
  const r=await fetch('https://api.github.com/repos/'+REPO+path,{method:'GET',headers:{Authorization:'Bearer '+e.APP511_READ_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(20000)});
  if(absent&&r.status===404)return null;
  need(r.status===200,'GET_'+r.status);return r.json();
 };
 const [repo,main,preview,protect,writer,journal,commit,legacy,effective]=await Promise.all([
  get(''),get('/git/ref/heads/main'),get('/git/ref/heads/preview'),get('/rulesets/'+protectionId),get('/rulesets/'+writerId),
  get('/git/ref/'+refPath,true),get('/commits/'+e.GITHUB_SHA),
  isNew?get('/git/ref/'+legacyJournal511.ref.slice('refs/'.length)):null,
  isNew?get('/rules/branches/'+encodeURIComponent(profile.ref.slice('refs/heads/'.length))):null,
 ]);
 if(isNew){
  need(legacy?.object?.sha===profile.legacyGenesis,'LEGACY_HEAD');
  assertEffectiveJournalRules431(effective,profile);
 }
 need(repo.id===1188157610&&repo.owner?.id===268937716,'REPO_ID');
 need(main.object?.sha===e.GITHUB_SHA&&preview.object?.sha===profile.source,'SOURCE_DRIFT');
 const record=assertEvidenceCommit511({bytes:readFileSync(new URL('../'+profile.evidencePath,import.meta.url)),commit,approvedMain:e.GITHUB_SHA,approvedCode:e.APP511_APPROVED_CODE,approvedEvidence:e.APP511_APPROVED_EVIDENCE,profile});
 assertVisibleRules511(record,protect,writer,Date.now(),profile);
 need(expectedGenesis===null?journal===null:journal?.object?.sha===expectedGenesis,'JOURNAL_REF');
 return record;
}
// Local Git only; a unique parentless commit cannot fast-forward any existing ref.
export function createEmptyGenesis511(cwd,{profile=legacyJournal511,evidence}={}){
 const isNew=profile.id===journal431.id;
 const env=journalGitEnvironment511();
 if(isNew){
  assertEvidenceRecord511(evidence,Date.parse(evidence?.observedAt),profile);
  env.GIT_AUTHOR_DATE=env.GIT_COMMITTER_DATE=evidence.observedAt;
 }
 const git=(args,input)=>execFileSync('git',args,{cwd,input,encoding:'utf8',stdio:[input===undefined?'ignore':'pipe','pipe','pipe'],env}).trim();
 git(['init','--bare','--object-format=sha1','.']);
 const tree=git(['mktree'],'');need(tree===EMPTY,'EMPTY_TREE');
 const record=isNew?{schema:511,kind:'worker-transition-journal',sourceSha:profile.source,
  planDigest:profile.digest,journalRef:profile.ref,state:null,nonce:evidence.genesisNonce}:genesisRecord511();
 const sha=git(['-c','user.name=APP511 journal','-c','user.email=app511@invalid.local','commit-tree',tree],JSON.stringify(record)+'\n');
 need(SHA.test(sha)&&git(['rev-list','--parents','-n','1',sha])===sha&&git(['rev-parse',sha+'^{tree}'])===EMPTY,'ROOT');
 return sha;
}
export function checkApprovedGenesis511(genesis,e,profile){
 if(profile.id===journal431.id)need(genesis===e.APP511_APPROVED_GENESIS,'GENESIS_APPROVAL_MISMATCH');
}
function tempRoot511(prefix){
 const root=realpathSync(tmpdir());
 const cwd=realpathSync(mkdtempSync(join(root,prefix)));
 need(dirname(cwd)===root,'TEMP_ROOT');
 return cwd;
}
async function initialize(e){
 const profile=assertInitContext511(e),{ref}=profile,isNew=profile.id===journal431.id;
 const reviewed=await preflight(e);
 need(e.APP511_APP_SLUG==='soridraw-app511-journal-writer'&&/^[1-9][0-9]*$/.test(e.APP511_INSTALLATION_ID||''),'APP_IDENTITY');
 const env=journalGitEnvironment511({network:true,token:e.APP511_JOURNAL_APP_TOKEN});
 const cwd=tempRoot511('app511-init-');
 try{
  const genesis=createEmptyGenesis511(cwd,{profile,evidence:reviewed});
  checkApprovedGenesis511(genesis,e,profile);
  const git=(args,network=false)=>{
   try{return execFileSync('git',args,{cwd,env:network?env:journalGitEnvironment511(),encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']}).trim();}
   catch{throw Error('APP511_INIT_HOLD_GIT_'+args[0]);}
  };
  git(['remote','add','origin','https://github.com/'+REPO]);
  const heads=()=>{
   const expected=['refs/heads/main','refs/heads/preview',ref];
   if(isNew)expected.push(legacyJournal511.ref);
   const raw=git(['ls-remote','--refs','origin',...expected],true);
   const entries=raw.split('\n').map(x=>x.split('\t'));
   need(entries.every(x=>x.length===2&&SHA.test(x[0])&&expected.includes(x[1])),'REF_RESPONSE');
   const m=new Map(entries.map(x=>[x[1],x[0]]));
   need(m.size===entries.length&&m.get('refs/heads/main')===e.GITHUB_SHA&&m.get('refs/heads/preview')===profile.source,'SOURCE_DRIFT');
   if(isNew)need(m.get(legacyJournal511.ref)===profile.legacyGenesis,'LEGACY_HEAD');
   return m;
  };
  need(!heads().has(ref),'ALREADY_EXISTS');
  const evidence=await preflight(e);
  assertEvidenceRecord511(evidence,Date.now(),profile);
  // Print the intended SHA before the single create attempt for ACK-unknown recovery.
  console.log('APP511_GENESIS_INTENT='+genesis);
  try{
   const pushed=git(['push','--porcelain','origin',genesis+':'+ref],true);
   if(isNew)need(pushed.split('\n').some(line=>line.startsWith('*\t')&&line.endsWith('\t[new branch]')),'GENESIS_CREATE_ACK');
   need(heads().get(ref)===genesis,'GENESIS_READBACK');
   if(!isNew){
    const reader=createWorkerJournal511({cwd,sourceSha:SOURCE,planDigest:DIGEST,genesisSha:genesis,pushToken:e.APP511_JOURNAL_APP_TOKEN});
    need(await reader.readJournal(randomUUID())===null&&heads().get(ref)===genesis,'GENESIS_STATE');
   }
   await preflight(e,genesis);
  }catch{throw Error('APP511_INIT_HOLD_ACK_UNKNOWN_NO_RETRY');}
  console.log('APP511_EMPTY_GENESIS_READBACK='+genesis+'; ADMIN_POSTCHECK_REQUIRED; RELEASE=HOLD');
 }finally{rmSync(cwd,{recursive:true,force:true});}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
  need(process.argv.length===3&&['--preflight','--initialize'].includes(process.argv[2]),'MODE');
  if(process.argv[2]==='--preflight'){
   const profile=assertInitContext511(process.env),evidence=await preflight(process.env);
   if(profile.id===journal431.id){
    const cwd=tempRoot511('app511-preflight-');
    try{checkApprovedGenesis511(createEmptyGenesis511(cwd,{profile,evidence}),process.env,profile);}
    finally{rmSync(cwd,{recursive:true,force:true});}
   }
   console.log('APP511_INIT_PREFLIGHT=PASS; NO_WRITE');
  }
  else await initialize(process.env);
 }catch(e){console.error(/^APP511_(INIT_HOLD|PINNED_PLAN|JOURNAL_AUTH_HOLD|JOURNAL_HOLD)_[A-Z0-9_]+$/.test(e?.message||'')?e.message:'APP511_INIT_HOLD_ERROR');process.exitCode=1;}
}
